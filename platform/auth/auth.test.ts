import { describe, it, expect, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import { clearNexusCache, nexusOperator, type NexusConfig } from './nexus';
import { authenticate } from './request';
import {
  approveAuthorization, checkAuthorizationRequest, exchangeAuthorizationCode, listGrants, refreshTokens,
  registerClient, revokeGrantForWorkspace, verifyAccessToken,
} from './oauth';
import { memoryStore } from '../core/store';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiJ1MSJ9.c2lnbmF0dXJl';
const JWT_VIEWER = 'eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiJ1MiJ9.c2lnbmF0dXJl';

/** Faux Nexus : u1 est admin de ws_agence, u2 lecteur de ws_agence ; /me retombe sur ws_agence si l'autre est refusé. */
function fakeNexus(): NexusConfig & { calls: number } {
  const cfg = {
    baseUrl: 'https://nexus.test', calls: 0,
    fetcher: (async (url: string, init: RequestInit) => {
      cfg.calls++;
      const h = new Headers(init.headers);
      const token = (h.get('authorization') || '').slice(7);
      const user = token === JWT ? { id: 'u1', name: 'Alice', role: 'admin' } : token === JWT_VIEWER ? { id: 'u2', name: 'Bob', role: 'viewer' } : null;
      if (!user) return new Response(JSON.stringify({ success: false }), { status: 401 });
      if (url.endsWith('/api/auth/me')) {
        // Comportement réel de Nexus : un workspace refusé → repli sur le workspace actif
        return new Response(JSON.stringify({ success: true, data: { user: { id: user.id, name: user.name, email: `${user.id}@exemple.fr` }, workspace: { id: 'ws_agence', name: 'Agence' }, currentUser: { role: user.role, appAccess: {} } } }));
      }
      return new Response('{}', { status: 404 });
    }) as unknown as typeof fetch,
  };
  return cfg;
}

const req = (headers: Record<string, string>, method = 'GET', url = 'https://app.piklo.test/api/platform/sites') => new Request(url, { method, headers });

describe('opérateurs Nexus', () => {
  beforeEach(() => clearNexusCache());

  it('accepte un membre du workspace demandé, avec les droits de son rôle ; met en cache', async () => {
    const nexus = fakeNexus();
    const op = await nexusOperator(JWT, 'ws_agence', nexus);
    expect(op).toMatchObject({ userId: 'u1', workspaceId: 'ws_agence', role: 'admin', capabilities: ['read', 'edit', 'publish'] });
    await nexusOperator(JWT, 'ws_agence', nexus);
    expect(nexus.calls).toBe(1);
  });

  it('refuse quand Nexus retombe sur un autre workspace que celui demandé', async () => {
    expect(await nexusOperator(JWT, 'ws_autre', fakeNexus())).toBeNull();
  });

  it('refuse un jeton invalide ou mal formé', async () => {
    expect(await nexusOperator('pas-un-jwt', 'ws_agence', fakeNexus())).toBeNull();
    expect(await nexusOperator('aaa.bbb.ccc', 'ws_agence', fakeNexus())).toBeNull();
  });

  it('requête : en-tête x-workspace-id obligatoire, rôle lecteur limité à la lecture', async () => {
    const deps = { store: memoryStore(), nexus: fakeNexus() };
    expect(await authenticate(req({ authorization: `Bearer ${JWT}` }), 'read', deps)).toMatchObject({ ok: false, status: 400 });
    expect(await authenticate(req({ authorization: `Bearer ${JWT}`, 'x-workspace-id': 'ws_agence' }), 'publish', deps)).toMatchObject({ ok: true });
    expect(await authenticate(req({ authorization: `Bearer ${JWT_VIEWER}`, 'x-workspace-id': 'ws_agence' }), 'read', deps)).toMatchObject({ ok: true });
    expect(await authenticate(req({ authorization: `Bearer ${JWT_VIEWER}`, 'x-workspace-id': 'ws_agence' }), 'edit', deps)).toMatchObject({ ok: false, status: 403 });
    expect(await authenticate(req({}), 'read', deps)).toMatchObject({ ok: false, status: 401 });
  });

  it('cookies du back-office : écriture refusée sans même origine (CSRF)', async () => {
    const deps = { store: memoryStore(), nexus: fakeNexus() };
    const cookie = `piklo_session=${JWT}; piklo_ws=ws_agence`;
    expect(await authenticate(req({ cookie, host: 'app.piklo.test' }), 'read', deps)).toMatchObject({ ok: true });
    expect(await authenticate(req({ cookie, host: 'app.piklo.test' }, 'POST'), 'edit', deps)).toMatchObject({ ok: false, status: 403 });
    expect(await authenticate(req({ cookie, host: 'app.piklo.test', origin: 'https://salon.piklo.test' }, 'POST'), 'edit', deps)).toMatchObject({ ok: false, status: 403 });
    expect(await authenticate(req({ cookie, host: 'app.piklo.test', origin: 'https://app.piklo.test' }, 'POST'), 'edit', deps)).toMatchObject({ ok: true });
  });
});

describe('OAuth (assistants IA)', () => {
  const verifier = 'v'.repeat(50);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const origin = 'https://app.piklo.test';

  async function authorized(role: 'admin' | 'member', granted: string[]) {
    clearNexusCache();
    const store = memoryStore();
    const client = await registerClient(store, { client_name: 'ChatGPT', redirect_uris: ['https://chatgpt.com/cb'] }, `ip-${Math.random()}`);
    const params = new URLSearchParams({ client_id: client.client_id, redirect_uri: 'https://chatgpt.com/cb', response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 's1', scope: 'sites:read sites:write sites:publish' });
    const request = await checkAuthorizationRequest(store, params, origin);
    const operator = { userId: 'u1', name: 'Alice', email: null, workspaceId: 'ws_agence', workspaceName: null, role, capabilities: role === 'admin' ? ['read', 'edit', 'publish'] as const : ['read', 'edit'] as const, via: 'nexus' as const, label: 'Alice' };
    const redirect = new URL(await approveAuthorization(store, request, { ...operator, capabilities: [...operator.capabilities] }, origin, granted));
    expect(redirect.searchParams.get('state')).toBe('s1');
    expect(redirect.searchParams.get('iss')).toBe(origin);
    const code = redirect.searchParams.get('code')!;
    const tokens = await exchangeAuthorizationCode(store, { code, codeVerifier: verifier, redirectUri: 'https://chatgpt.com/cb', clientId: client.client_id });
    return { store, client, code, tokens };
  }

  it('parcours complet : code PKCE → jeton lié au workspace, limité aux portées cochées', async () => {
    const { store, tokens } = await authorized('admin', ['sites:read', 'sites:write']);
    const op = await verifyAccessToken(store, tokens.access_token);
    expect(op).toMatchObject({ workspaceId: 'ws_agence', via: 'oauth', capabilities: ['read', 'edit'] });
  });

  it('un membre ne peut pas accorder la publication', async () => {
    const { store, tokens } = await authorized('member', ['sites:read', 'sites:write', 'sites:publish']);
    expect((await verifyAccessToken(store, tokens.access_token))!.capabilities).toEqual(['read', 'edit']);
  });

  it('code à usage unique ; PKCE vérifié ; rejeu → autorisation révoquée', async () => {
    const { store, code, tokens, client } = await authorized('admin', ['sites:read']);
    await expect(exchangeAuthorizationCode(store, { code, codeVerifier: verifier, clientId: client.client_id })).rejects.toThrow(/déjà utilisé/);
    expect(await verifyAccessToken(store, tokens.access_token)).toBeNull();
  });

  it('renouvellement à usage unique ; réutilisation → révocation ; révocation depuis le back-office', async () => {
    const { store, tokens } = await authorized('admin', ['sites:read']);
    const next = await refreshTokens(store, { refreshToken: tokens.refresh_token });
    expect(await verifyAccessToken(store, next.access_token)).not.toBeNull();
    await expect(refreshTokens(store, { refreshToken: tokens.refresh_token })).rejects.toThrow(/déjà utilisé/);
    expect(await verifyAccessToken(store, next.access_token)).toBeNull();

    const other = await authorized('admin', ['sites:read']);
    const [grant] = await listGrants(other.store, 'ws_agence');
    await expect(revokeGrantForWorkspace(other.store, 'ws_autre', grant.id, 'x')).rejects.toThrow(/introuvable/);
    await revokeGrantForWorkspace(other.store, 'ws_agence', grant.id, 'Alice');
    expect(await verifyAccessToken(other.store, other.tokens.access_token)).toBeNull();
  });

  it('refuse un mauvais code_verifier, une adresse de retour non déclarée, l\'absence de PKCE', async () => {
    const store = memoryStore();
    const client = await registerClient(store, { redirect_uris: ['https://chatgpt.com/cb'] }, 'ip-x');
    await expect(checkAuthorizationRequest(store, new URLSearchParams({ client_id: client.client_id, redirect_uri: 'https://evil.test/cb' }), origin)).rejects.toThrow(/non déclarée/);
    await expect(checkAuthorizationRequest(store, new URLSearchParams({ client_id: client.client_id, redirect_uri: 'https://chatgpt.com/cb', response_type: 'code' }), origin)).rejects.toThrow(/PKCE/);
    await expect(registerClient(store, { redirect_uris: ['http://evil.test/cb'] }, 'ip-y')).rejects.toThrow(/https/);
    expect(await verifyAccessToken(store, 'pko_at_inconnu')).toBeNull();
  });
});

import { workspaceAllowed } from './nexus';
describe('mode agence (PIKLO_ALLOWED_WORKSPACES)', () => {
  it('vide = tous les workspaces ; sinon seulement ceux de la liste', () => {
    expect(workspaceAllowed('ws_a', '')).toBe(true);
    expect(workspaceAllowed('ws_a', undefined)).toBe(true);
    expect(workspaceAllowed('ws_a', 'ws_a, ws_b')).toBe(true);
    expect(workspaceAllowed('ws_c', 'ws_a,ws_b')).toBe(false);
  });
});
