// Frontière Piklo / UGM (24/12/2026) : UGM n'apparaît qu'à ses clients, ses démos portent son offre dès la création, et
// l'agence retrouve les pages de ses clients dans le MCP, avec les droits qu'ils ont donnés.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { NextRequest } from 'next/server';
import { middleware } from '../../middleware';
import { PRESETS } from '../presets';
import { buildMcpServer } from '../mcp/server';
import { memoryStore, type PlatformStore } from './store';
import { createSite, getSiteDetail, setSiteOffer } from './sites';
import { acceptInvite, createInvite, workspaceTierOf } from './spaces';
import { billingStatus, startPageCheckout, type BillingDeps } from './billing';
import { createInputFrom } from '../input';
import { appHosts, isUgmHost } from './hosts';
import { demoOffer, linkOrigin, offersOfAgency, visibleAgencies } from './partner';
import { reserve } from './studio';
import { openSale, setClientOffer } from './sale';
import type { Operator } from '../auth/nexus';
import type { Site } from './types';

const AGENCIES = [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }, { workspaceId: 'ws_autre', name: 'Agence Lune' }];
const op = (over: Partial<Operator>): Operator => ({
  userId: 'u', name: 'Personne', email: null, workspaceId: 'ws', workspaceName: null, role: 'owner', capabilities: ['read', 'edit', 'publish'],
  via: 'nexus', label: 'Personne', tier: 'libre', ...over,
});
const UGM = op({ userId: 'u_ugm', workspaceId: 'ws_ugm', workspaceName: 'UGM', tier: 'agence' });
const LUNE = op({ userId: 'u_lune', workspaceId: 'ws_autre', workspaceName: 'Agence Lune', tier: 'agence' });
const CLIENT = op({ userId: 'u_c', workspaceId: 'ws_client', workspaceName: 'Salon Iris' });

beforeEach(() => { vi.stubEnv('PIKLO_ALLOWED_WORKSPACES', 'ws_ugm'); vi.stubEnv('PIKLO_UGM_HOST', 'sites.exemple.test'); });
afterEach(() => vi.unstubAllEnvs());

const demo = async (store: PlatformStore, who = UGM, preset = 'salon') => (await createSite(store, createInputFrom({ preset, name: 'Salon Iris', kind: 'demo' }, who, 'piklo.test'))).siteId;
async function transfer(store: PlatformStore, siteId: string, permission: string, who = UGM) {
  const { path } = await createInvite(store, who, { kind: 'transfer', siteId, permission }, AGENCIES);
  await acceptInvite(store, CLIENT, path.split('/').pop()!);
}
async function mcp(store: PlatformStore, who: Operator) {
  const server = buildMcpServer(who, { store, baseHost: 'piklo.test', appOrigin: 'https://app.piklo.test' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args }) as { content: Array<{ text: string }>; isError?: boolean };
    return { error: r.isError ? r.content[0].text : null, data: r.isError ? null : JSON.parse(r.content[0].text) };
  };
}

describe('marque et adresse', () => {
  it('les liens d\'UGM partent sur son adresse, ceux des autres sur celle de Piklo', () => {
    expect(linkOrigin('ws_ugm', 'https://app.piklo.test')).toBe('https://sites.exemple.test');
    expect(linkOrigin('ws_autre', 'https://app.piklo.test/')).toBe('https://app.piklo.test');
    vi.stubEnv('PIKLO_UGM_HOST', '');
    expect(linkOrigin('ws_ugm', 'https://app.piklo.test')).toBe('https://app.piklo.test');
    expect(isUgmHost('')).toBe(false);
  });
  it('l\'adresse d\'UGM sert l\'application, jamais un site de client', () => {
    expect(appHosts().has('sites.exemple.test')).toBe(true);
    expect(isUgmHost('sites.exemple.test')).toBe(true);
    expect(isUgmHost('app.piklo.test')).toBe(false);
  });
  it('UGM n\'est proposée qu\'à un client déjà relié', () => {
    expect(visibleAgencies(AGENCIES).map((a) => a.workspaceId)).toEqual(['ws_autre']);
    expect(visibleAgencies(AGENCIES, ['ws_ugm']).map((a) => a.workspaceId)).toEqual(['ws_ugm', 'ws_autre']);
  });
});

describe('adresses officielles (24/12/2026 : projet Vercel renommé, application introuvable)', () => {
  const at = (url: string) => middleware(new NextRequest(url, { headers: { host: new URL(url).host } }));
  beforeEach(() => { delete process.env.PIKLO_UGM_HOST; vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('PLATFORM_APP_HOSTS', 'une-ancienne-adresse.vercel.app'); });
  it('Piklo et UGM répondent sans aucune variable ; l\'ancienne adresse n\'est plus dans le code', () => {
    for (const h of ['piklo-nexus.vercel.app', 'sites.ugm-communication.com']) expect(appHosts().has(h), h).toBe(true);
    expect(linkOrigin('ws_ugm', 'https://piklo-nexus.vercel.app')).toBe('https://sites.ugm-communication.com');
    expect(linkOrigin('ws_autre', 'https://piklo-nexus.vercel.app')).toBe('https://piklo-nexus.vercel.app');
  });
  it('l\'adresse d\'UGM ouvre son accueil, sans /ugm dans l\'adresse', () => {
    expect(at('https://sites.ugm-communication.com/').headers.get('x-middleware-rewrite')).toBe('https://sites.ugm-communication.com/ugm');
    expect(at('https://sites.ugm-communication.com/ugm').headers.get('location')).toBe('https://sites.ugm-communication.com/');
    expect(at('https://sites.ugm-communication.com/s/nails-lea').headers.get('x-middleware-next')).toBe('1');
    expect(at('https://piklo-nexus.vercel.app/').headers.get('x-middleware-next')).toBe('1');
    expect(at('https://piklo-nexus.vercel.app/ugm').headers.get('x-middleware-next')).toBe('1');
  });
  it('le domaine d\'un client sert son site à la racine, sans /s/', () => {
    expect(at('https://www.nails-lea.fr/').headers.get('x-middleware-rewrite')).toBe('https://www.nails-lea.fr/sites/www.nails-lea.fr');
    expect(at('https://www.nails-lea.fr/contact').headers.get('x-middleware-rewrite')).toBe('https://www.nails-lea.fr/sites/www.nails-lea.fr/contact');
    expect(at('https://www.nails-lea.fr/api/mcp').status).toBe(404);
  });
});

describe('offre UGM dès la création', () => {
  it('démo d\'UGM : landing ou vitrine selon les pages ; choix du client seulement s\'il est explicite', async () => {
    const store = memoryStore();
    const id = await demo(store);
    const site = (await store.get<Site>('sites', id))!;
    expect(demoOffer({ draft: { pages: [1] } }, 'ws_ugm')).toBe('ugm_landing');
    expect(demoOffer({ draft: { pages: [1, 2] } }, 'ws_ugm')).toBe('ugm_vitrine');
    // Accueil + page de rendez-vous : une landing à 29 €/mois, pas un site vitrine à 590 €.
    for (const id of ['salon', 'barbier', 'ongles', 'institut']) expect(demoOffer({ draft: PRESETS[id].build('Test') }, 'ws_ugm'), id).toBe('ugm_landing');
    expect(demoOffer({ draft: PRESETS.vitrine.build('Test') }, 'ws_ugm')).toBe('ugm_vitrine');
    expect(demoOffer({ offer: null, draft: { pages: [1] } }, 'ws_ugm')).toBeNull();
    expect(demoOffer({ draft: { pages: [1] } }, 'ws_autre')).toBeNull();
    expect((await getSiteDetail(store, 'ws_ugm', id)).offer).toBe(demoOffer(site, 'ws_ugm'));
  });
  it('la formule suit la page chez le client, jamais la grille Piklo par oubli', async () => {
    const store = memoryStore();
    const id = await demo(store);
    const expected = demoOffer((await store.get<Site>('sites', id))!, 'ws_ugm');
    await transfer(store, id, 'publication');
    expect((await store.get<Site>('sites', id))).toMatchObject({ workspaceId: 'ws_client', offer: expected });
  });
  it('« au choix du client » est respecté au transfert', async () => {
    const store = memoryStore();
    const id = await demo(store);
    await setSiteOffer(store, 'ws_ugm', id, null);
    await transfer(store, id, 'lecture');
    expect((await store.get<Site>('sites', id))?.offer ?? null).toBeNull();
  });
  it('une autre agence ne peut pas vendre une offre UGM', async () => {
    const store = memoryStore();
    const id = await demo(store, LUNE);
    expect(offersOfAgency('ws_autre')).not.toContain('ugm_landing');
    await expect(openSale(store, LUNE, id, { offer: 'ugm_landing' })).rejects.toThrow(/inconnue/);
    expect((await openSale(store, LUNE, id)).offer).toBeNull();
  });
  it('sans paiement branché : aucun bouton sur la démo, et la raison est donnée', async () => {
    const store = memoryStore();
    const id = await demo(store);
    expect((await openSale(store, UGM, id)).onlinePayment).toBe(false);
    expect(await openSale(store, UGM, id, { onlinePayment: true })).toMatchObject({ onlinePayment: false, note: expect.stringMatching(/pas encore branché/) });
  });
  it('l\'ancien paiement unique n\'est jamais proposé quand l\'agence a fixé la formule', async () => {
    const store = memoryStore();
    const id = await demo(store);
    await transfer(store, id, 'publication');
    const deps = { provider: {}, offer: { amount: 4900, currency: 'eur', name: 'Page', includes: [] }, appOrigin: 'https://app.piklo.test' } as unknown as BillingDeps;
    const status = await billingStatus(store, CLIENT, id, deps);
    expect(status.offer).toBeNull();
    expect(status.payments.ready).toBe(false);
    expect(status.agencyOffer?.price).toMatch(/29 €\/mois/);
    await expect(startPageCheckout(store, CLIENT, id, deps)).rejects.toThrow(/fixée par votre agence/);
  });
});

it('une commande reprise depuis une autre adresse garde sa référence et son adresse de retour : un seul paiement', async () => {
  const store = memoryStore();
  const id = await demo(store);
  await transfer(store, id, 'publication');
  const site = (await store.get<Site>('sites', id))!;
  const first = reserve(site, 'ugm_landing', 1000, 'https://sites.exemple.test');
  expect(first.origin).toBe('https://sites.exemple.test');
  expect(reserve({ ...site, membership: first }, 'ugm_landing', 1200, 'https://app.piklo.test')).toEqual(first);
});

it('inscription refermée : un client garde l\'accès à ses pages, un inconnu non', async () => {
  const store = memoryStore(), closed = { selfServe: false, agencies: AGENCIES };
  expect(await workspaceTierOf(store, closed, 'ws_client')).toBeNull();
  await createSite(store, createInputFrom({ preset: 'vitrine', name: 'Atelier Paul', kind: 'self' }, CLIENT, 'piklo.test'));
  expect(await workspaceTierOf(store, closed, 'ws_client')).toBe('libre');
  expect(await workspaceTierOf(store, closed, 'ws_inconnu')).toBeNull();
});

describe('pages des clients dans le MCP', () => {
  it('l\'agence retrouve la page, la modifie, change sa formule avant paiement', async () => {
    const store = memoryStore();
    const id = await demo(store);
    await transfer(store, id, 'publication');
    const call = await mcp(store, UGM);
    const row = (await call('list_sites')).data.find((s: { siteId: string }) => s.siteId === id);
    expect(row).toMatchObject({ paid: false, payUrl: `https://sites.exemple.test/admin/payer/${id}` });
    expect((await call('update_theme', { siteId: id, accent: '#aa0000' })).data.theme.accent).toBe('#aa0000');
    expect((await store.get<Site>('sites', id))).toMatchObject({ workspaceId: 'ws_client', draft: { theme: { accent: '#aa0000' } } });
    expect((await call('set_client_offer', { siteId: id, offer: 'ugm_vitrine' })).data.offer).toBe('ugm_vitrine');
    expect((await store.get<Site>('sites', id))?.offer).toBe('ugm_vitrine');
    // Réservé au client : copie, domaines, et mise en ligne avant paiement
    expect((await call('duplicate_site', { siteId: id, name: 'Copie' })).error).toBeTruthy();
    expect((await call('publish_site', { siteId: id })).error).toBeTruthy();
  });
  it('accès « lecture » : la page se lit, rien ne change', async () => {
    const store = memoryStore();
    const id = await demo(store);
    await transfer(store, id, 'lecture');
    const call = await mcp(store, UGM);
    expect((await call('get_site', { siteId: id })).data.siteId).toBe(id);
    expect((await call('update_theme', { siteId: id, accent: '#aa0000' })).error).toBeTruthy();
    expect((await call('set_client_offer', { siteId: id, offer: 'ugm_vitrine' })).error).toBeTruthy();
  });
  it('sans lien avec le client : page introuvable, et le client ne fixe pas son propre prix', async () => {
    const store = memoryStore();
    const id = await demo(store);
    await transfer(store, id, 'publication');
    const lune = await mcp(store, LUNE);
    for (const [tool, args] of [['get_site', {}], ['update_theme', { accent: '#aa0000' }], ['list_leads', {}], ['set_client_offer', { offer: 'site' }]] as const)
      expect((await lune(tool, { siteId: id, ...args })).error, tool).toBeTruthy();
    expect((await lune('list_sites')).data).toEqual([]);
    await expect(setClientOffer(store, CLIENT, id, 'site')).rejects.toThrow(/réservée aux agences/);
    expect((await (await mcp(store, CLIENT))('set_client_offer', { siteId: id, offer: 'site' })).error).toBeTruthy();
  });
  it('aucun outil n\'atteint la page d\'un autre espace (tous les outils passés en revue)', async () => {
    const store = memoryStore();
    const id = await demo(store), before = JSON.stringify(await store.get('sites', id));
    for (const who of [LUNE, CLIENT]) {
      const server = buildMcpServer(who, { store, baseHost: 'piklo.test', appOrigin: 'https://app.piklo.test' });
      const [a, b] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'test', version: '1' });
      await Promise.all([server.connect(a), client.connect(b)]);
      const sample: Record<string, unknown> = { page: '', path: 'x', sectionId: 'hero', type: 'cta', settings: {}, position: 0, name: 'Copie', title: 'Titre', limit: 5, property: { title: 'Bien', transaction: 'sale', price: 1000 }, propertyId: 'bien_1', articleId: 'art_1', status: 'draft', style: {}, libraryId: 'lib_1', mode: 'copy', offer: 'site', blocks: [{ kind: 'texte', text: 'x' }], body: 'Un texte assez long pour être accepté par l\'outil.', accent: '#aa0000' };
      let seen = 0;
      for (const t of (await client.listTools()).tools) {
        const props = (t.inputSchema.properties ?? {}) as Record<string, { enum?: unknown[] }>;
        if (!props.siteId) continue;
        const args = Object.fromEntries(Object.keys(props).filter((k) => k in sample || props[k].enum).map((k) => [k, props[k].enum ? props[k].enum![0] : sample[k]]));
        const r = await client.callTool({ name: t.name, arguments: { ...args, siteId: id } }) as { isError?: boolean; content: Array<{ text: string }> };
        expect(r.isError, `${t.name} (${who.workspaceId})`).toBe(true);
        expect(r.content[0].text, t.name).not.toContain('Salon Iris');
        expect(r.content[0].text, t.name).toMatch(/introuvable|autre workspace|réservée aux agences/); // refus d'accès, pas saisie invalide
        seen++;
      }
      expect(seen).toBeGreaterThan(20);
    }
    expect(JSON.stringify(await store.get('sites', id))).toBe(before);
  });
  it('create_prospect_landings annonce la formule et donne un lien sur l\'adresse d\'UGM', async () => {
    const call = await mcp(memoryStore(), UGM);
    const { data } = await call('create_prospect_landings', { prospects: [{ company: 'Garage Test', preset: 'vitrine' }] });
    const text = JSON.stringify(data);
    expect(text).toMatch(/https:\/\/sites\.exemple\.test\/s\/garage-test/);
    expect(text).toMatch(/"sale":\{"offer":"ugm_/);
  });
});
