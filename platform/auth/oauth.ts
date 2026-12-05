/**
 * Serveur d'autorisation OAuth 2.1 de Piklo, pour les assistants IA qui se connectent au serveur MCP (/api/mcp) sans
 * clé (ChatGPT, Claude.ai…). Calqué sur blog-engine/server/oauth.ts, adapté au multi-sites :
 *   1. /api/mcp sans jeton → 401 + WWW-Authenticate (resource_metadata) ;
 *   2. /.well-known/oauth-protected-resource → serveur d'autorisation = l'application Piklo ;
 *   3. /.well-known/oauth-authorization-server → points d'accès ;
 *   4. inscription dynamique du client : POST /api/oauth/register (RFC 7591) ;
 *   5. /admin/oauth/authorize : un opérateur connecté par Nexus choisit son workspace et coche les accès (PKCE S256) ;
 *   6. POST /api/oauth/token : code → jeton d'accès (1 h) + renouvellement (60 j, à usage unique ; réutilisation →
 *      autorisation révoquée).
 * Une autorisation est liée à UN workspace et ne donne jamais plus que le rôle Nexus de celui qui l'a accordée.
 * Jetons hachés (SHA-256) dans les collections `oauth_*` du magasin (piklo_oauth_* dans Firestore).
 */
import { createHash, randomBytes } from 'node:crypto';
import type { PlatformStore } from '../core/store';
import { ROLE_CAPABILITIES, type Capability, type Operator, type Role } from './nexus';
import { platformSettings } from '../core/settings';
import { workspaceTierOf } from '../core/spaces';

export interface OAuthScope { label: string; capabilities: Capability[]; sensible?: boolean }
export const OAUTH_SCOPES: Record<string, OAuthScope> = {
  'sites:read': { label: 'Voir vos sites : contenu, brouillons, adresses.', capabilities: ['read'] },
  'sites:write': { label: 'Créer des sites et modifier les brouillons (sections, thème, pages). Rien n\'est mis en ligne sans publication.', capabilities: ['read', 'edit'] },
  'sites:publish': { label: 'Publier les brouillons (mise en ligne immédiate).', capabilities: ['read', 'publish'], sensible: true },
};

const ACCESS_TTL_S = 3600;
const REFRESH_TTL_MS = 60 * 86_400_000;
const CODE_TTL_MS = 5 * 60_000;

export class OAuthError extends Error {
  constructor(public error: string, public description: string, public status = 400) { super(description); }
}

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const newToken = (prefix: string) => `${prefix}${randomBytes(32).toString('base64url')}`;

// ─── Adresses ───────────────────────────────────────────────────────────────

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host).split(',')[0].trim();
  const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).split(',')[0].trim();
  return `${proto}://${host}`;
}

export const mcpResource = (origin: string) => `${origin}/api/mcp`;
export const resourceMetadataUrl = (origin: string) => `${origin}/.well-known/oauth-protected-resource/api/mcp`;

export function authorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/admin/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: Object.keys(OAUTH_SCOPES),
  };
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: mcpResource(origin),
    authorization_servers: [origin],
    scopes_supported: Object.keys(OAUTH_SCOPES),
    bearer_methods_supported: ['header'],
    resource_name: 'Piklo — création de sites',
  };
}

// ─── Clients ────────────────────────────────────────────────────────────────

export interface OAuthClient { client_id: string; client_name: string; redirect_uris: string[] }

function isValidRedirectUri(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const url = new URL(value);
    if (url.hash) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname); // développement local
  } catch { return false; }
}

const cleanName = (value: unknown, fallback: string) =>
  (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').trim().slice(0, 100) : '') || fallback;

const registrations = new Map<string, { windowStart: number; count: number }>();

export async function registerClient(store: PlatformStore, body: unknown, ip: string, now = Date.now()) {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const uris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
  if (uris.length === 0 || uris.length > 5 || !uris.every(isValidRedirectUri)) {
    throw new OAuthError('invalid_redirect_uri', 'redirect_uris : 1 à 5 adresses https (http seulement en local), sans fragment.');
  }
  const window = registrations.get(ip);
  if (window && now - window.windowStart < 3600_000) {
    if (++window.count > 20) throw new OAuthError('invalid_client_metadata', 'Trop d\'inscriptions depuis cette adresse, réessayez plus tard.', 429);
  } else {
    if (registrations.size > 5000) registrations.clear();
    registrations.set(ip, { windowStart: now, count: 1 });
  }
  const client: OAuthClient = { client_id: `pkoc_${randomBytes(16).toString('hex')}`, client_name: cleanName(input.client_name, 'Client OAuth'), redirect_uris: uris as string[] };
  await store.transaction(async (tx) => { tx.set('oauth_clients', client.client_id, { ...client, createdAt: new Date(now).toISOString(), ipHash: sha(ip).slice(0, 16) }); });
  return { ...client, client_id_issued_at: Math.floor(now / 1000), token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] };
}

export async function resolveClient(store: PlatformStore, clientId: string): Promise<OAuthClient> {
  if (!/^pkoc_[a-f0-9]{32}$/.test(clientId)) throw new OAuthError('invalid_client', 'client_id inconnu : le client doit d\'abord s\'inscrire.');
  const data = await store.get<OAuthClient>('oauth_clients', clientId);
  if (!data) throw new OAuthError('invalid_client', 'Client inconnu : il doit d\'abord s\'inscrire.');
  return { client_id: clientId, client_name: data.client_name, redirect_uris: data.redirect_uris };
}

// ─── Autorisation ───────────────────────────────────────────────────────────

export interface AuthorizationRequest {
  client: OAuthClient;
  redirectUri: string;
  state: string | null;
  scope: string[];
  codeChallenge: string;
  resource: string | null;
}

/** Erreur renvoyable au client (redirect_uri vérifiée) ou seulement affichable. */
export class RedirectableOAuthError extends OAuthError {
  constructor(error: string, description: string, public redirectUri: string, public state: string | null) { super(error, description); }
}

export async function checkAuthorizationRequest(store: PlatformStore, params: URLSearchParams, origin: string): Promise<AuthorizationRequest> {
  const client = await resolveClient(store, params.get('client_id') || '');
  const redirectUri = params.get('redirect_uri') || '';
  if (!client.redirect_uris.includes(redirectUri)) throw new OAuthError('invalid_request', 'Adresse de retour (redirect_uri) non déclarée par ce client.');
  const fail = (error: string, description: string): never => { throw new RedirectableOAuthError(error, description, redirectUri, params.get('state')); };
  if (params.get('response_type') !== 'code') fail('unsupported_response_type', 'Seul response_type=code est accepté.');
  const challenge = params.get('code_challenge') || '';
  if (params.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) fail('invalid_request', 'PKCE obligatoire : code_challenge et code_challenge_method=S256.');
  const requested = [...new Set((params.get('scope') || '').split(/\s+/).filter((s) => OAUTH_SCOPES[s]))];
  const scope = requested.length ? requested : Object.keys(OAUTH_SCOPES);
  const resource = params.get('resource');
  if (resource && ![mcpResource(origin), origin, `${origin}/`].includes(resource)) fail('invalid_target', 'Ce serveur ne délivre des jetons que pour son propre serveur MCP.');
  return { client, redirectUri, state: params.get('state'), scope, codeChallenge: challenge, resource };
}

export function redirectWith(redirectUri: string, values: Record<string, string | null | undefined>, origin: string) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries({ ...values, iss: origin })) if (v) url.searchParams.set(k, v);
  return url.toString();
}

/** Portées qu'un rôle peut accorder (jamais plus que ses propres capacités). */
export const grantableScopes = (role: Role) => Object.keys(OAUTH_SCOPES).filter((s) => OAUTH_SCOPES[s].capabilities.every((c) => ROLE_CAPABILITIES[role].includes(c)));

/** Accord par un opérateur Nexus connecté : code à usage unique (5 min), lié au client, au PKCE et à son workspace. */
export async function approveAuthorization(store: PlatformStore, request: AuthorizationRequest, operator: Operator, origin: string, granted: string[], now = Date.now()) {
  if (operator.via !== 'nexus') throw new OAuthError('access_denied', 'Seul un opérateur connecté peut accorder un accès.', 403);
  const allowed = grantableScopes(operator.role);
  const scope = request.scope.filter((s) => granted.includes(s) && allowed.includes(s));
  if (!scope.length) throw new OAuthError('invalid_scope', 'Cochez au moins un accès que votre rôle permet d\'accorder.');
  const code = newToken('pkc_');
  await store.transaction(async (tx) => {
    tx.set('oauth_codes', sha(code), {
      clientId: request.client.client_id, clientName: request.client.client_name, redirectUri: request.redirectUri,
      codeChallenge: request.codeChallenge, scope, resource: request.resource || mcpResource(origin),
      workspaceId: operator.workspaceId, userId: operator.userId, userName: operator.name, role: operator.role,
      expiresAt: now + CODE_TTL_MS, used: false,
    });
  });
  return redirectWith(request.redirectUri, { code, state: request.state }, origin);
}

// ─── Jetons ─────────────────────────────────────────────────────────────────

function issue(tx: Parameters<Parameters<PlatformStore['transaction']>[0]>[0], grantId: string, workspaceId: string, scope: string[], now: number) {
  const accessToken = newToken('pko_at_');
  const refreshToken = newToken('pko_rt_');
  tx.set('oauth_tokens', sha(accessToken), { grantId, workspaceId, kind: 'access', expiresAt: now + ACCESS_TTL_S * 1000 });
  tx.set('oauth_tokens', sha(refreshToken), { grantId, workspaceId, kind: 'refresh', used: false, expiresAt: now + REFRESH_TTL_MS });
  return { access_token: accessToken, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refreshToken, scope: scope.join(' ') };
}

async function revokeGrant(store: PlatformStore, grantId: string, reason: string, now = Date.now()) {
  await store.transaction(async (tx) => {
    const g = await tx.get('oauth_grants', grantId);
    if (g) tx.set('oauth_grants', grantId, { ...g, revoked: true, revokedAt: new Date(now).toISOString(), revokedReason: reason });
  });
}

export async function exchangeAuthorizationCode(store: PlatformStore, input: { code?: string; codeVerifier?: string; redirectUri?: string; clientId?: string }, now = Date.now()) {
  if (!input.code || !input.codeVerifier) throw new OAuthError('invalid_request', 'code et code_verifier sont obligatoires.');
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(input.codeVerifier)) throw new OAuthError('invalid_grant', 'code_verifier invalide.');
  const codeId = sha(input.code);
  const grantId = `grant_${randomBytes(12).toString('hex')}`;
  const outcome = await store.transaction(async (tx) => {
    const data = await tx.get<Record<string, any>>('oauth_codes', codeId);
    if (!data) return { error: 'Code inconnu.' } as const;
    if (data.used) return { error: 'Code déjà utilisé.', replayedGrant: data.grantId as string | undefined } as const;
    if (data.expiresAt < now) return { error: 'Code expiré.' } as const;
    if (input.clientId && input.clientId !== data.clientId) return { error: 'Code délivré à un autre client.' } as const;
    if (input.redirectUri && input.redirectUri !== data.redirectUri) return { error: 'redirect_uri différente de celle de la demande.' } as const;
    const expected = createHash('sha256').update(input.codeVerifier!).digest('base64url');
    if (expected !== data.codeChallenge) return { error: 'Vérification PKCE échouée.' } as const;
    tx.set('oauth_codes', codeId, { ...data, used: true, grantId });
    tx.set('oauth_grants', grantId, {
      id: grantId, clientId: data.clientId, clientName: data.clientName, scope: data.scope, resource: data.resource,
      workspaceId: data.workspaceId, userId: data.userId, userName: data.userName, role: data.role,
      revoked: false, createdAt: new Date(now).toISOString(), lastUsedAt: null,
    });
    return { tokens: issue(tx, grantId, data.workspaceId, data.scope, now) } as const;
  });
  if ('error' in outcome) {
    if ('replayedGrant' in outcome && outcome.replayedGrant) await revokeGrant(store, outcome.replayedGrant, 'code rejoué');
    throw new OAuthError('invalid_grant', String(outcome.error));
  }
  return outcome.tokens;
}

export async function refreshTokens(store: PlatformStore, input: { refreshToken?: string; clientId?: string }, now = Date.now()) {
  if (!input.refreshToken?.startsWith('pko_rt_')) throw new OAuthError('invalid_grant', 'refresh_token invalide.');
  const id = sha(input.refreshToken);
  const outcome = await store.transaction(async (tx) => {
    const data = await tx.get<Record<string, any>>('oauth_tokens', id);
    if (!data || data.kind !== 'refresh') return { error: 'refresh_token inconnu.' } as const;
    if (data.used) return { error: 'refresh_token déjà utilisé : autorisation révoquée par sécurité.', reused: data.grantId as string } as const;
    if (data.expiresAt < now) return { error: 'refresh_token expiré : reconnectez le client.' } as const;
    const grant = await tx.get<Record<string, any>>('oauth_grants', data.grantId);
    if (!grant || grant.revoked) return { error: 'Autorisation révoquée.' } as const;
    if (input.clientId && input.clientId !== grant.clientId) return { error: 'Jeton délivré à un autre client.' } as const;
    tx.set('oauth_tokens', id, { ...data, used: true, usedAt: now });
    return { tokens: issue(tx, data.grantId, grant.workspaceId, grant.scope, now) } as const;
  });
  if ('error' in outcome) {
    if ('reused' in outcome && outcome.reused) await revokeGrant(store, outcome.reused, 'jeton de renouvellement réutilisé');
    throw new OAuthError('invalid_grant', String(outcome.error));
  }
  return outcome.tokens;
}

/** Jeton d'accès valide → opérateur « assistant » de son workspace, limité aux portées accordées et au rôle d'origine. */
export async function verifyAccessToken(store: PlatformStore, raw: string, now = Date.now()): Promise<Operator | null> {
  if (!raw.startsWith('pko_at_') || raw.length > 200) return null;
  const data = await store.get<Record<string, any>>('oauth_tokens', sha(raw));
  if (!data || data.kind !== 'access' || data.expiresAt < now) return null;
  const grant = await store.get<Record<string, any>>('oauth_grants', data.grantId);
  if (!grant || grant.revoked || grant.workspaceId !== data.workspaceId) return null;
  const tier = await workspaceTierOf(store, await platformSettings(store), String(grant.workspaceId));
  if (!tier) return null; // workspace retiré de la liste de l'agence (et libre-service fermé)
  const role = grant.role as Role;
  const roleCaps = ROLE_CAPABILITIES[role] ?? [];
  const scope: string[] = (Array.isArray(grant.scope) ? grant.scope : []).filter((s: string) => OAUTH_SCOPES[s]);
  const capabilities = [...new Set(scope.flatMap((s) => OAUTH_SCOPES[s].capabilities))].filter((c) => roleCaps.includes(c));
  // Dernière utilisation : au plus une écriture par minute.
  if (!grant.lastUsedAt || Date.parse(grant.lastUsedAt) < now - 60_000) {
    store.transaction(async (tx) => { const g = await tx.get('oauth_grants', grant.id); if (g) tx.set('oauth_grants', grant.id, { ...g, lastUsedAt: new Date(now).toISOString() }); }).catch(() => {});
  }
  return {
    userId: String(grant.userId), name: String(grant.userName || ''), email: null,
    workspaceId: String(grant.workspaceId), workspaceName: null, role, capabilities, via: 'oauth',
    label: `${grant.userName || 'Opérateur'} (${grant.clientName || 'assistant IA'})`, tier,
  };
}

// ─── Administration (back-office) ───────────────────────────────────────────

export async function listGrants(store: PlatformStore, workspaceId: string) {
  const rows = await store.find<Record<string, any>>('oauth_grants', 'workspaceId', workspaceId, 200);
  return rows.filter((g) => !g.revoked)
    .map((g) => ({ id: String(g.id), clientName: String(g.clientName || 'Client OAuth'), scope: (g.scope || []) as string[], userName: String(g.userName || ''), createdAt: g.createdAt as string, lastUsedAt: (g.lastUsedAt || null) as string | null }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function revokeGrantForWorkspace(store: PlatformStore, workspaceId: string, grantId: string, by: string) {
  if (!/^grant_[a-f0-9]{24}$/.test(grantId)) throw new OAuthError('not_found', 'Autorisation introuvable.', 404);
  const grant = await store.get<Record<string, any>>('oauth_grants', grantId);
  if (!grant || grant.workspaceId !== workspaceId) throw new OAuthError('not_found', 'Autorisation introuvable.', 404);
  await revokeGrant(store, grantId, `révoquée par ${by}`);
}
