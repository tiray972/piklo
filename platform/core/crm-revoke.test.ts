import { expect, it, vi } from 'vitest';
import { memoryStore } from './store';
import { createSite } from './sites';
import { autoConnectCrm, connectCrm, crmStatus, disconnectCrm } from './leads';
import { PRESETS } from '../presets';

it('déconnecter un site révoque sa clé et elle seule ; une clé collée à la main n\'est pas touchée', async () => {
  const store = memoryStore(), nexusBaseUrl = 'http://127.0.0.1:1', make = (name: string) => createSite(store, { workspaceId: 'ws_a', createdBy: 'u', preset: PRESETS.salon, name, kind: 'site', baseHost: 'piklo.test' });
  let n = 0; const calls: string[] = [];
  const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'DELETE') { calls.push((init.headers as Record<string, string>)['x-nexus-api-key']); return new Response('{}'); }
    return new Response(JSON.stringify({ success: true, apiKey: `nxk_${String(++n).padStart(48, 'a')}` }));
  }) as unknown as typeof fetch;
  const [un, deux, trois] = [await make('Un'), await make('Deux'), await make('Trois')], deps = { nexusBaseUrl, token: 't', by: 'u', fetcher };
  await autoConnectCrm(store, 'ws_a', un.siteId, deps); await autoConnectCrm(store, 'ws_a', deux.siteId, deps);
  await connectCrm(store, 'ws_a', trois.siteId, { apiKey: `nxk_${'b'.repeat(48)}` }, 'u');
  expect(await disconnectCrm(store, 'ws_a', un.siteId, { nexusBaseUrl, fetcher })).toEqual({ connected: false, keyRevoked: true });
  expect(calls).toEqual([`nxk_${'1'.padStart(48, 'a')}`]);
  expect((await crmStatus(store, 'ws_a', deux.siteId)).connected).toBe(true);
  expect(await disconnectCrm(store, 'ws_a', trois.siteId, { nexusBaseUrl, fetcher })).toEqual({ connected: false }); expect(calls).toHaveLength(1);
  // CRM injoignable : le site se déconnecte quand même, et le dit.
  expect(await disconnectCrm(store, 'ws_a', deux.siteId, { nexusBaseUrl, fetcher: (async () => { throw new Error('panne'); }) as typeof fetch })).toEqual({ connected: false, keyRevoked: false });
});
