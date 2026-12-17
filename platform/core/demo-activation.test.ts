// « Mettre ce site en ligne » depuis une démo (17/12/2026) : l'agence ouvre le paiement en ligne, le prospect crée son
// compte et accepte, la page passe à son nom en brouillon privé (à payer), sans action de l'agence.
import { describe, it, expect, beforeEach } from 'vitest';
import { memoryStore, type PlatformStore } from './store';
import { createSite, getSiteDetail, resolveHost, updateDemoLink } from './sites';
import { acceptInvite, inviteByToken, startDemoActivation } from './spaces';
import { createInputFrom } from '../input';
import type { Operator } from '../auth/nexus';
import type { Site } from './types';

const BASE = 'piklo.test';
const NOW = new Date('2026-12-17T10:00:00Z');
const AGENCIES = [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }];
const op = (over: Partial<Operator>): Operator => ({
  userId: 'u', name: 'Personne', email: null, workspaceId: 'ws', workspaceName: null, role: 'owner', capabilities: ['read', 'edit', 'publish'],
  via: 'nexus', label: 'Personne', tier: 'libre', ...over,
});
const UGM = op({ userId: 'u_ugm', name: 'Léa', workspaceId: 'ws_ugm', workspaceName: 'UGM', tier: 'agence' });
const PROSPECT = op({ userId: 'u_p', name: 'Paul', workspaceId: 'ws_paul', workspaceName: 'Plomberie Paul' });

const activationOf = async (store: PlatformStore, host: string) => {
  const r = await resolveHost(store, host, { now: NOW, accessCode: 'Paul-26' });
  return r.kind === 'site' && Boolean(r.site.activation);
};

describe('mise en ligne depuis la démo', () => {
  let store: PlatformStore;
  let siteId: string;
  let host: string;
  beforeEach(async () => {
    store = memoryStore();
    const out = await createSite(store, createInputFrom({ preset: 'vitrine', name: 'Plomberie Paul', kind: 'demo', accessCode: 'Paul-26' }, UGM, BASE), NOW);
    siteId = out.siteId; host = `${out.slug}.${BASE}`;
  });

  it('fermée tant que l\'agence ne l\'ouvre pas', async () => {
    expect(await activationOf(store, host)).toBe(false);
    await expect(startDemoActivation(store, siteId, AGENCIES, NOW)).rejects.toThrow(/contactez/);
  });

  it('ouverte : lien de transfert au nom de l\'agence, puis la page passe au prospect, à payer', async () => {
    const opened = await updateDemoLink(store, 'ws_ugm', siteId, { checkout: { enabled: true, by: UGM.userId, byName: 'UGM' } }, NOW);
    expect(opened.checkout).toBe(true);
    expect((await getSiteDetail(store, 'ws_ugm', siteId, NOW)).demo?.checkout).toBe(true);
    // Le bouton n'apparaît qu'une fois la démo ouverte avec son code
    expect(await resolveHost(store, host, { now: NOW })).toMatchObject({ kind: 'locked' });
    expect(await resolveHost(store, host, { now: NOW, accessCode: 'Paul-26' })).toMatchObject({ kind: 'site', site: { activation: true } });

    const { token, path } = await startDemoActivation(store, siteId, AGENCIES, NOW);
    expect(path).toBe(`/admin/rejoindre/${token}`);
    expect(await inviteByToken(store, token, NOW)).toMatchObject({ kind: 'transfer', agencyName: 'UGM Communication', siteName: 'Plomberie Paul', status: 'pending' });
    // Un second clic remplace le premier lien
    const second = await startDemoActivation(store, siteId, AGENCIES, NOW);
    expect((await inviteByToken(store, token, NOW))?.status).toBe('canceled');

    const accepted = await acceptInvite(store, PROSPECT, second.token, NOW);
    expect(accepted.next).toBe(`/admin/sites/${siteId}/publier?transfert=1`);
    const site = await store.get<Site>('sites', siteId);
    expect(site).toMatchObject({ workspaceId: 'ws_paul', status: 'active', selfServe: { ownerUserId: 'u_p', unlockedAt: null } });
    // Plus servie au public tant qu'elle n'est pas payée ; plus de démo à activer
    expect((await resolveHost(store, host, { now: NOW, accessCode: 'Paul-26' })).kind).toBe('not_found');
    await expect(startDemoActivation(store, siteId, AGENCIES, NOW)).rejects.toThrow();
  });

  it('refuse une démo expirée et limite les demandes', async () => {
    await updateDemoLink(store, 'ws_ugm', siteId, { checkout: { enabled: true, by: UGM.userId, byName: 'UGM' } }, NOW);
    await expect(startDemoActivation(store, siteId, AGENCIES, new Date('2027-02-01T00:00:00Z'))).rejects.toThrow();
    for (let i = 0; i < 10; i++) await startDemoActivation(store, siteId, AGENCIES, NOW);
    await expect(startDemoActivation(store, siteId, AGENCIES, NOW)).rejects.toThrow(/Trop de demandes/);
    // Fermée de nouveau par l'agence
    await updateDemoLink(store, 'ws_ugm', siteId, { checkout: { enabled: false, by: UGM.userId, byName: 'UGM' } }, NOW);
    expect(await activationOf(store, host)).toBe(false);
  });
});
