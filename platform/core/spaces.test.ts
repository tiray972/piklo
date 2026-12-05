// Lot 13 — espaces client, agence et plateforme : lien agence ↔ client par client, exceptions page par page,
// transfert d'une démo au client, invitations, demande de statut agence validée par la plateforme. Tout est vérifié
// côté serveur (siteAccess, noyau), y compris l'isolation entre clients et entre agences.
import { describe, it, expect, beforeEach } from 'vitest';
import { memoryStore, siteCol, type PlatformStore } from './store';
import { createSite, getSiteDetail, resolveHost } from './sites';
import { connectCrm } from './leads';
import { grantShare, sharedWith, siteAccess } from './access';
import { ownerDenial } from './billing';
import { readSettings, saveSettings, tierOf } from './settings';
import {
  acceptInvite, agenciesOfClient, cancelInvite, clientsOfAgency, createInvite, decideAgencyRequest, dropClient, inviteByToken,
  linkAgency, listAgencyRequests, requestAgency, unlinkAgency, workspaceTierOf, type Invite,
} from './spaces';
import { createInputFrom } from '../input';
import type { Operator } from '../auth/nexus';
import type { Demo, Site } from './types';

const BASE = 'piklo.test';
const ENV = { PIKLO_ALLOWED_WORKSPACES: 'ws_ugm' };
const AGENCIES = [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }, { workspaceId: 'ws_autre_agence', name: 'Autre Agence' }];
const op = (over: Partial<Operator>): Operator => ({
  userId: 'u', name: 'Personne', email: null, workspaceId: 'ws', workspaceName: null, role: 'owner', capabilities: ['read', 'edit', 'publish'],
  via: 'nexus', label: 'Personne', tier: 'libre', ...over,
});
const UGM = op({ userId: 'u_ugm', name: 'Léa (UGM)', label: 'Léa (UGM)', workspaceId: 'ws_ugm', workspaceName: 'UGM', tier: 'agence' });
const AUTRE_AGENCE = op({ userId: 'u_aa', name: 'Max', workspaceId: 'ws_autre_agence', workspaceName: 'Autre Agence', tier: 'agence' });
const CLIENT = op({ userId: 'u_client', name: 'Alice', workspaceId: 'ws_client', workspaceName: 'Atelier Lune' });
const CLIENT_B = op({ userId: 'u_b', name: 'Bob', workspaceId: 'ws_b', workspaceName: 'Boulangerie Bob' });
const MEMBRE = op({ userId: 'u_membre', name: 'Membre', workspaceId: 'ws_client', role: 'member', capabilities: ['read', 'edit'] });

const landing = async (store: PlatformStore, who: Operator, name: string) => (await createSite(store, createInputFrom({ preset: 'vitrine', name, kind: 'site' }, who, BASE))).siteId;
const demo = async (store: PlatformStore, name: string) => (await createSite(store, createInputFrom({ preset: 'vitrine', name, kind: 'demo', prospectRef: 'crm_contact_42' }, UGM, BASE))).siteId;
const access = (store: PlatformStore, who: Operator, siteId: string, need: 'read' | 'edit' | 'publish' = 'read', area = '') => siteAccess(store, who, siteId, need, area);

describe('lien agence ↔ client (toutes les pages du client)', () => {
  let store: PlatformStore;
  beforeEach(() => { store = memoryStore(); });

  it('le client confie son espace : l\'agence voit TOUTES ses pages, avec les droits choisis, jamais celles d\'un autre client', async () => {
    const [p1, p2, pb] = [await landing(store, CLIENT, 'Atelier Lune'), await landing(store, CLIENT, 'Atelier Soleil'), await landing(store, CLIENT_B, 'Bob')];
    expect((await access(store, UGM, p1)).ok).toBe(false);
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'modification' }, AGENCIES);
    const seen = (await sharedWith(store, 'ws_ugm')).map((x) => x.site.siteId).sort();
    expect(seen).toEqual([p1, p2].sort());
    expect((await sharedWith(store, 'ws_ugm'))[0].share).toMatchObject({ via: 'espace', clientName: 'Atelier Lune', permission: 'modification' });
    const edit = await access(store, UGM, p2, 'edit', 'draft');
    expect(edit).toMatchObject({ ok: true, operator: { workspaceId: 'ws_client', capabilities: ['read', 'edit'], tier: 'libre' } });
    expect(await access(store, UGM, p1, 'publish', 'publish')).toMatchObject({ ok: false, status: 403 });
    // Paiements, domaines, accès : jamais pour l'agence, quels que soient les droits.
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES);
    for (const area of ['billing', 'domains', 'access', '']) expect(await access(store, UGM, p1, 'publish', area)).toMatchObject({ ok: false, status: 403 });
    expect((await access(store, UGM, p1, 'publish', 'publish')).ok).toBe(true);
    // Client B n'a rien partagé : introuvable pour l'agence, et pour l'autre agence rien du tout.
    expect(await access(store, UGM, pb)).toMatchObject({ ok: false, status: 404 });
    expect(await access(store, AUTRE_AGENCE, p1)).toMatchObject({ ok: false, status: 404 });
    expect(await sharedWith(store, 'ws_autre_agence')).toEqual([]);
    // Un client ne voit pas les pages d'un autre client, lien ou pas.
    expect(await access(store, CLIENT_B, p1)).toMatchObject({ ok: false, status: 404 });
    expect(await access(store, CLIENT, pb, 'edit', 'draft')).toMatchObject({ ok: false, status: 404 });
  });

  it('exception page par page : « aucun accès » cache la page, d\'autres droits l\'emportent sur le lien', async () => {
    const [p1, p2] = [await landing(store, CLIENT, 'Lune'), await landing(store, CLIENT, 'Soleil')];
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES);
    await grantShare(store, CLIENT, p1, { workspaceId: 'ws_ugm', permission: 'aucun' }, AGENCIES);
    await grantShare(store, CLIENT, p2, { workspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES);
    expect(await access(store, UGM, p1)).toMatchObject({ ok: false, status: 404 });
    expect((await access(store, UGM, p2, 'publish', 'publish')).ok).toBe(true);
    expect((await sharedWith(store, 'ws_ugm')).map((x) => [x.site.siteId, x.share.via])).toEqual([[p2, 'page']]);
  });

  it('le client retire son agence : plus aucun accès (lien et exceptions), ses pages restent à lui', async () => {
    const p1 = await landing(store, CLIENT, 'Lune');
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES);
    await grantShare(store, CLIENT, p1, { workspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES);
    expect(await unlinkAgency(store, CLIENT, 'ws_ugm')).toEqual([]);
    expect(await access(store, UGM, p1)).toMatchObject({ ok: false, status: 404 });
    expect(await store.find('shares', 'workspaceId', 'ws_ugm')).toEqual([]);
    expect((await store.get<Site>('sites', p1))?.workspaceId).toBe('ws_client');
    await expect(unlinkAgency(store, CLIENT, 'ws_ugm')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('l\'agence peut cesser de suivre un client ; seuls le propriétaire ou un admin gèrent les liens', async () => {
    await landing(store, CLIENT, 'Lune');
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES);
    expect(await clientsOfAgency(store, 'ws_ugm')).toMatchObject([{ clientName: 'Atelier Lune', pages: 1, unpaid: 1 }]);
    await expect(dropClient(store, CLIENT_B, 'ws_client')).rejects.toMatchObject({ code: 'FORBIDDEN' }); // pas une agence
    await expect(dropClient(store, AUTRE_AGENCE, 'ws_client')).rejects.toMatchObject({ code: 'NOT_FOUND' }); // pas son client
    expect(await dropClient(store, UGM, 'ws_client')).toEqual([]);
    for (const who of [MEMBRE, { ...CLIENT, via: 'oauth' as const }]) {
      await expect(linkAgency(store, who, { agencyWorkspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_inconnue', permission: 'lecture' }, AGENCIES)).rejects.toMatchObject({ code: 'INVALID' });
    await expect(linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'aucun' }, AGENCIES)).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('un client relié entre dans Piklo même libre-service fermé ; un inconnu reste dehors', async () => {
    const closed = { selfServe: false, agencies: AGENCIES };
    expect(await workspaceTierOf(store, closed, 'ws_client')).toBeNull();
    await linkAgency(store, CLIENT, { agencyWorkspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES);
    expect(await workspaceTierOf(store, closed, 'ws_client')).toBe('libre');
    expect(await workspaceTierOf(store, closed, 'ws_b')).toBeNull();
    expect(await workspaceTierOf(store, closed, 'ws_ugm')).toBe('agence');
  });
});

describe('invitation et transfert d\'une démo au client', () => {
  let store: PlatformStore;
  beforeEach(() => { store = memoryStore(); });

  it('la démo passe dans l\'espace du client : propriétaire, brouillon privé, démo close, CRM de l\'agence retiré, prospect gardé côté agence', async () => {
    const siteId = await demo(store, 'Plomberie Durand');
    await connectCrm(store, 'ws_ugm', siteId, { apiKey: 'nx_inbound_cle_de_test_1234' }, 'u_ugm');
    const { token, path } = await createInvite(store, UGM, { kind: 'transfer', siteId, permission: 'publication', email: 'durand@example.test' }, AGENCIES);
    expect(path).toBe(`/admin/rejoindre/${token}`);
    expect(await inviteByToken(store, token)).toMatchObject({ kind: 'transfer', agencyName: 'UGM Communication', siteName: 'Plomberie Durand', status: 'pending' });
    // Tant qu'il n'a pas accepté, la page reste à l'agence.
    expect(await access(store, CLIENT, siteId)).toMatchObject({ ok: false, status: 404 });

    const out = await acceptInvite(store, CLIENT, token);
    expect(out).toEqual({ siteId, agencyName: 'UGM Communication', next: `/admin/sites/${siteId}/publier?transfert=1` });
    const site = (await store.get<Site>('sites', siteId))!;
    expect(site).toMatchObject({ workspaceId: 'ws_client', status: 'active', selfServe: { ownerUserId: 'u_client', unlockedAt: null } });
    expect(await store.get<Demo>('demos', siteId)).toBeNull();
    expect(await store.get(siteCol(siteId, 'private'), 'crm')).toBeNull();
    expect((await getSiteDetail(store, 'ws_client', siteId)).prospectRef).toBeNull();
    expect((await store.find<Invite>('invites', 'siteId', siteId))[0]).toMatchObject({ status: 'accepted', prospectRef: 'crm_contact_42', acceptedWorkspaceId: 'ws_client' });
    // Privée jusqu'au paiement : plus servie au public.
    expect((await resolveHost(store, `${site.slug}.${BASE}`)).kind).toBe('not_found');
    // Le client paie (propriétaire) ; l'agence garde ses droits, sans paiement ni domaine.
    expect(ownerDenial(site, CLIENT)).toBeNull();
    expect(ownerDenial(site, MEMBRE)).not.toBeNull();
    expect((await access(store, UGM, siteId, 'publish', 'draft')).ok).toBe(true);
    expect(await access(store, UGM, siteId, 'publish', 'billing')).toMatchObject({ ok: false, status: 403 });
    expect(await agenciesOfClient(store, 'ws_client')).toMatchObject([{ agencyWorkspaceId: 'ws_ugm', permission: 'publication', initiatedBy: 'agence' }]);
    // L'agence n'a plus la page dans SON espace (seulement comme page de client).
    await expect(getSiteDetail(store, 'ws_ugm', siteId)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un lien sert une fois, expire, s\'annule ; un nouveau lien de transfert remplace l\'ancien', async () => {
    const siteId = await demo(store, 'Garage');
    const first = await createInvite(store, UGM, { kind: 'transfer', siteId, permission: 'modification' }, AGENCIES);
    const second = await createInvite(store, UGM, { kind: 'transfer', siteId, permission: 'modification' }, AGENCIES);
    expect((await inviteByToken(store, first.token))?.status).toBe('canceled');
    await expect(acceptInvite(store, CLIENT, first.token)).rejects.toMatchObject({ code: 'CONFLICT' });
    // L'agence ne peut pas accepter dans son propre espace.
    await expect(acceptInvite(store, UGM, second.token)).rejects.toMatchObject({ code: 'INVALID' });
    await acceptInvite(store, CLIENT, second.token);
    await expect(acceptInvite(store, CLIENT_B, second.token)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await store.get<Site>('sites', siteId))?.workspaceId).toBe('ws_client');

    const later = await createInvite(store, UGM, { kind: 'client', permission: 'lecture' }, AGENCIES, new Date('2026-12-01T00:00:00Z'));
    await expect(acceptInvite(store, CLIENT_B, later.token, new Date('2026-12-20T00:00:00Z'))).rejects.toMatchObject({ code: 'EXPIRED' });
    const c = await createInvite(store, UGM, { kind: 'client', permission: 'lecture' }, AGENCIES);
    const pending = c.invites.find((i) => i.kind === 'client' && Date.parse(i.expiresAt) > Date.now())!;
    await cancelInvite(store, UGM, pending.id);
    await expect(cancelInvite(store, AUTRE_AGENCE, pending.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(acceptInvite(store, CLIENT_B, c.token)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await inviteByToken(store, 'pkinv_faux')).toBeNull();
  });

  it('seule une agence invite, et seulement pour ses propres pages ; un membre ne peut pas accepter', async () => {
    const siteId = await demo(store, 'Garage');
    const landingId = await landing(store, CLIENT, 'Lune');
    await expect(createInvite(store, CLIENT, { kind: 'client', permission: 'lecture' }, AGENCIES)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(createInvite(store, AUTRE_AGENCE, { kind: 'transfer', siteId, permission: 'lecture' }, AGENCIES)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(createInvite(store, UGM, { kind: 'transfer', siteId: landingId, permission: 'lecture' }, AGENCIES)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(createInvite(store, UGM, { kind: 'client', permission: 'lecture', email: 'pas-un-email' }, AGENCIES)).rejects.toMatchObject({ code: 'INVALID' });
    const { token } = await createInvite(store, UGM, { kind: 'client', permission: 'lecture' }, AGENCIES);
    await expect(acceptInvite(store, MEMBRE, token)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await acceptInvite(store, CLIENT_B, token)).toMatchObject({ siteId: null, next: '/admin' });
    expect(await agenciesOfClient(store, 'ws_b')).toMatchObject([{ agencyName: 'UGM Communication', permission: 'lecture' }]);
  });
});

describe('statut agence demandé par un espace, validé par la plateforme', () => {
  let store: PlatformStore;
  beforeEach(() => { store = memoryStore(); });

  it('la plateforme accepte : l\'espace devient agence, sans accès aux réglages ni aux décisions', async () => {
    await saveSettings(store, UGM, { selfServe: true, agencies: [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }], page: { priceCents: 4900 } }, ENV);
    const req = await requestAgency(store, CLIENT_B, { name: 'Studio Bob', message: 'Agence web à Lyon' });
    expect(req).toMatchObject({ status: 'pending', name: 'Studio Bob', workspaceName: 'Boulangerie Bob' });
    expect(await listAgencyRequests(store)).toHaveLength(1);
    // Une agence qui n'est pas la plateforme ne décide pas.
    await expect(decideAgencyRequest(store, AUTRE_AGENCE, 'ws_b', true, ENV)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await decideAgencyRequest(store, UGM, 'ws_b', true, ENV);
    const settings = await readSettings(store, ENV);
    expect(settings.agencies).toContainEqual({ workspaceId: 'ws_b', name: 'Studio Bob' });
    expect(settings.page.priceCents).toBe(4900);
    expect(tierOf(settings, 'ws_b')).toBe('agence');
    // Nouvelle agence : pas les réglages de la plateforme.
    const bobAgence = { ...CLIENT_B, tier: 'agence' as const };
    await expect(saveSettings(store, bobAgence, { ...settings }, ENV)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(requestAgency(store, CLIENT_B, { name: 'Encore' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(decideAgencyRequest(store, UGM, 'ws_b', true, ENV)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refus, et demande réservée au propriétaire ou à un admin d\'un espace non agence', async () => {
    await expect(requestAgency(store, MEMBRE, { name: 'X Agence' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(requestAgency(store, UGM, { name: 'UGM' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(requestAgency(store, CLIENT, { name: 'x' })).rejects.toMatchObject({ code: 'INVALID' });
    await requestAgency(store, CLIENT, { name: 'Lune Studio' });
    expect(await decideAgencyRequest(store, UGM, 'ws_client', false, ENV)).toEqual([]);
    expect((await store.get('agency_requests', 'ws_client'))).toMatchObject({ status: 'rejected', decidedBy: 'Léa (UGM)' });
    expect(tierOf(await readSettings(store, ENV), 'ws_client')).toBeNull();
  });
});
