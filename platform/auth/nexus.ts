/**
 * Opérateurs authentifiés par Nexus (nexus-core) : le jeton est un JWT de Nexus, l'appartenance au workspace et le rôle
 * sont vérifiés par Nexus lui-même (GET /api/auth/me avec `x-workspace-id`). Piklo ne connaît pas le secret JWT et
 * n'accède pas au Firebase de Nexus.
 *
 * Attention : /api/auth/me retombe sur un AUTRE workspace si celui demandé n'est pas accessible ; on exige donc que le
 * workspace renvoyé soit exactement celui demandé.
 */
import { createHash } from 'node:crypto';

export type Role = 'owner' | 'admin' | 'member' | 'viewer';
/** read : voir les sites ; edit : créer des sites et modifier les brouillons ; publish : publier, activer, archiver. */
export type Capability = 'read' | 'edit' | 'publish';

export const ROLE_CAPABILITIES: Record<Role, Capability[]> = {
  owner: ['read', 'edit', 'publish'],
  admin: ['read', 'edit', 'publish'],
  member: ['read', 'edit'],
  viewer: ['read'],
};

export interface Operator {
  userId: string;
  name: string;
  email: string | null;
  workspaceId: string;
  workspaceName: string | null;
  role: Role;
  capabilities: Capability[];
  /** nexus : session ou jeton Nexus ; oauth : assistant IA autorisé (portées accordées). */
  via: 'nexus' | 'oauth';
  /** Libellé pour le journal (« Léa (ChatGPT) »…). */
  label: string;
  /**
   * agence (défaut) : workspace d'UGM, toutes les fonctions (démos, prospection, sites actifs) ;
   * libre : client en libre-service, seulement des landings en brouillon privé, publiées après paiement.
   */
  tier?: Tier;
}

export type Tier = 'agence' | 'libre';

export interface NexusConfig {
  baseUrl: string;
  fetcher?: typeof fetch;
  /** Durée de cache d'une vérification réussie (défaut 60 s). */
  cacheMs?: number;
  /**
   * Niveau d'un workspace d'après les réglages de la plateforme (piklo_settings, voir `platform/server.ts`) ; à défaut,
   * d'après l'environnement seul (`workspaceTier`).
   */
  tierOf?: (workspaceId: string) => Promise<Tier | null>;
}

export const WORKSPACE_ID = /^[A-Za-z0-9_-]{3,64}$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export const isNexusToken = (token: string) => token.length < 4096 && JWT.test(token);

export function nexusConfigFromEnv(env: NodeJS.ProcessEnv = process.env): NexusConfig | null {
  const baseUrl = String(env.NEXUS_API_URL || '').replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+$/.test(baseUrl)) return null;
  if (baseUrl.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseUrl)) return null; // http seulement en local
  return { baseUrl };
}

export const normalizeRole = (role: unknown): Role | null => {
  const r = String(role || '').toLowerCase();
  if (r === 'owner' || r === 'admin' || r === 'member' || r === 'viewer') return r;
  if (r === 'editor') return 'admin';
  if (r === 'contributor') return 'member';
  return null;
};

const cache = new Map<string, { operator: Operator; expiresAt: number }>();
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

async function call(config: NexusConfig, path: string, init: RequestInit): Promise<{ status: number; body: Record<string, any> | null }> {
  const fetcher = config.fetcher ?? fetch;
  try {
    const res = await fetcher(`${config.baseUrl}${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000) } as RequestInit);
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  } catch {
    return { status: 503, body: null };
  }
}

/** Vérifie un jeton Nexus pour un workspace donné ; null si refusé (jeton invalide, pas membre, autre workspace). */
/**
 * Version « environnement seul » (tests, scripts). En production, le niveau vient des réglages de la plateforme
 * (`platform/core/settings.ts` → `tierOf`), qui reprennent ces variables tant qu'ils n'ont pas été enregistrés.
 * Mode agence : si `PIKLO_ALLOWED_WORKSPACES` est posé (ids Nexus séparés par des virgules), seuls ces workspaces ouvrent
 * le back-office et l'API (les autres membres Nexus sont refusés, même avec un compte valide). Vide = tous les workspaces.
 */
export function workspaceAllowed(workspaceId: string, env: string | undefined = process.env.PIKLO_ALLOWED_WORKSPACES, selfServe: string | undefined = process.env.PIKLO_SELF_SERVE): boolean {
  return workspaceTier(workspaceId, env, selfServe) !== null;
}

/**
 * Niveau d'accès d'un workspace :
 *  - liste `PIKLO_ALLOWED_WORKSPACES` (ou liste vide sans libre-service) → « agence » ;
 *  - `PIKLO_SELF_SERVE=1` → tout autre workspace Nexus entre en « libre » (landings payantes uniquement) ;
 *  - sinon null (refusé).
 */
export function workspaceTier(workspaceId: string, env: string | undefined = process.env.PIKLO_ALLOWED_WORKSPACES, selfServe: string | undefined = process.env.PIKLO_SELF_SERVE): Tier | null {
  const list = String(env || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (list.includes(workspaceId)) return 'agence';
  if (selfServe === '1') return 'libre';
  return list.length === 0 ? 'agence' : null;
}

export const selfServeEnabled = (env: NodeJS.ProcessEnv = process.env) => env.PIKLO_SELF_SERVE === '1';

const tierFor = (workspaceId: string, config: NexusConfig) => (config.tierOf ? config.tierOf(workspaceId) : Promise.resolve(workspaceTier(workspaceId)));

export async function nexusOperator(token: string, workspaceId: string, config: NexusConfig): Promise<Operator | null> {
  const tier = WORKSPACE_ID.test(workspaceId) ? await tierFor(workspaceId, config) : null;
  if (!isNexusToken(token) || !tier) return null;
  const key = `${sha(token)}|${workspaceId}`;
  const hit = cache.get(key);
  // Le niveau est relu à chaque fois (réglages modifiés : effet sans attendre la fin du cache).
  if (hit && hit.expiresAt > Date.now()) return { ...hit.operator, tier };
  const { status, body } = await call(config, '/api/auth/me', {
    headers: { Authorization: `Bearer ${token}`, 'x-workspace-id': workspaceId, 'x-app-id': 'piklo' },
  });
  if (status !== 200 || !body?.success) return null;
  const data = body.data || {};
  if (!data.workspace || data.workspace.id !== workspaceId) return null; // repli de Nexus sur un autre workspace : refus
  const role = normalizeRole(data.currentUser?.role);
  const userId = String(data.user?.id || data.user?.uid || '');
  if (!role || !userId) return null;
  const name = String(data.user?.name || data.user?.email || 'Opérateur').slice(0, 100);
  const operator: Operator = {
    userId, name, email: data.user?.email ? String(data.user.email) : null,
    workspaceId, workspaceName: data.workspace.name ? String(data.workspace.name).slice(0, 100) : null,
    role, capabilities: ROLE_CAPABILITIES[role], via: 'nexus', label: name, tier,
  };
  if (cache.size > 500) cache.clear();
  cache.set(key, { operator, expiresAt: Date.now() + (config.cacheMs ?? 60_000) });
  return operator;
}

export function clearNexusCache() { cache.clear(); }

/** Connexion par e-mail et mot de passe Nexus (appel serveur à serveur) → jeton d'accès Nexus. */
export async function nexusLogin(email: string, password: string, config: NexusConfig): Promise<{ ok: true; accessToken: string } | { ok: false; status: number; error: string }> {
  const { status, body } = await call(config, '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app-id': 'piklo' }, body: JSON.stringify({ email, password }),
  });
  const token = body?.data?.accessToken;
  if (status === 200 && body?.success && typeof token === 'string' && isNexusToken(token)) return { ok: true, accessToken: token };
  if (status === 503) return { ok: false, status: 503, error: 'Nexus est injoignable, réessayez.' };
  return { ok: false, status: 401, error: 'E-mail ou mot de passe incorrect.' };
}

/**
 * Création de compte (libre-service) : POST /api/auth/register de Nexus crée l'utilisateur et son workspace, puis
 * renvoie un jeton d'accès. Un e-mail déjà connu est renvoyé vers la connexion.
 */
export async function nexusRegister(input: { email: string; password: string; name: string }, config: NexusConfig): Promise<{ ok: true; accessToken: string } | { ok: false; status: number; error: string }> {
  const { status, body } = await call(config, '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app-id': 'piklo' },
    body: JSON.stringify({ email: input.email, password: input.password, name: input.name, appId: 'piklo' }),
  });
  const token = body?.data?.accessToken;
  if (status < 300 && body?.success && typeof token === 'string' && isNexusToken(token)) return { ok: true, accessToken: token };
  if (status === 503) return { ok: false, status: 503, error: 'Nexus est injoignable, réessayez.' };
  if (status === 409 || body?.status === 'ACCOUNT_EXISTS' || body?.status === 'MODULE_ALREADY_ACTIVE' || body?.shouldLogin) return { ok: false, status: 409, error: 'Un compte existe déjà avec cet e-mail : connectez-vous.' };
  if (status === 400) return { ok: false, status: 400, error: 'Vérifiez le nom, l\'e-mail et le mot de passe (6 caractères au moins).' };
  return { ok: false, status: 502, error: 'La création du compte a échoué, réessayez.' };
}

/** Workspaces de l'utilisateur (possédés ou membre) qui ouvrent Piklo ; `all` : tous, sans ce filtre. */
export async function nexusWorkspaces(token: string, config: NexusConfig, opts: { all?: boolean } = {}): Promise<Array<{ id: string; name: string }> | null> {
  if (!isNexusToken(token)) return null;
  const { status, body } = await call(config, '/api/workspaces', { headers: { Authorization: `Bearer ${token}` } });
  if (status !== 200 || !body?.success || !Array.isArray(body.data)) return null;
  const rows = body.data
    .filter((w: any) => w && WORKSPACE_ID.test(String(w.id || '')))
    .map((w: any) => ({ id: String(w.id), name: String(w.name || w.id).slice(0, 100) }));
  if (opts.all) return rows;
  const tiers = await Promise.all(rows.map((w: { id: string }) => tierFor(w.id, config)));
  return rows.filter((_: unknown, i: number) => tiers[i] !== null);
}

export const can = (operator: Pick<Operator, 'capabilities'>, capability: Capability) => operator.capabilities.includes(capability);
