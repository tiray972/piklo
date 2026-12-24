// Lot 12 — libre-service : brouillon privé, paiement confirmé par webhook, annulation, modification après
// publication, domaine (connexion et achat), propriétaire seul.
import { describe, it, expect, vi } from 'vitest';
import Stripe from 'stripe';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { memoryStore, type PlatformStore } from './store';
import { createSite, duplicateSite, editDraft, getSiteDetail, listSites, publish, resolveHost } from './sites';
import { addDomain, checkDomain, listDomains, type DomainDeps } from './domains';
import {
  applyPaymentEvent, billingStatus, cancelCheckout, ownerDenial, pageOfferFromEnv, quoteDomain, startDomainCheckout,
  startPageCheckout, syncDomainOrder, type BillingDeps,
} from './billing';
import { paymentsFromEnv, stripeProvider, type CheckoutInput, type PaymentEvent, type PaymentProvider } from './payments';
import { registrarFromEnv, type Registrar } from './registrar';
import { createInputFrom } from '../input';
import { workspaceTier, type Operator } from '../auth/nexus';
import { buildMcpServer } from '../mcp/server';
import { PRESETS } from '../presets';
import type { Order, Site } from './types';
import { agencyDirectory, grantShare, listShares, revokeShare, sharedWith, siteAccess } from './access';
import { deleteSite } from './sites';

const BASE = 'piklo.test';
const OWNER = { userId: 'u_client', workspaceId: 'ws_client', email: 'client@example.test' };
const MEMBER = { userId: 'u_autre', workspaceId: 'ws_client' };

/** Faux prestataire : enregistre les sessions ouvertes, fermées et les remboursements. */
function fakeProvider() {
  const sessions: CheckoutInput[] = [];
  const expired: string[] = [];
  const refunds: string[] = [];
  const provider: PaymentProvider = {
    name: 'stripe', live: false,
    async createCheckout(input) { sessions.push(input); return { id: `cs_test_${sessions.length}`, url: `https://checkout.example.test/${sessions.length}` }; },
    async expireCheckout(id) { expired.push(id); return true; },
    async refund(pi) { refunds.push(pi); },
    parseEvent() { throw new Error('non utilisé'); },
  };
  return { provider, sessions, expired, refunds };
}

function fakeRegistrar(over: Partial<Registrar> = {}) {
  const bought: Array<{ domain: string; expectedPrice: number }> = [];
  const registrar: Registrar = {
    name: 'faux',
    async quote(domain) { return { available: domain !== 'pris.fr', years: 1, purchasePrice: 1200, renewalPrice: 1500, currency: 'usd' }; },
    async buy(domain, input) { bought.push({ domain, expectedPrice: input.expectedPrice }); return { orderId: 'rgo_1' }; },
    async order() { return { status: 'completed' }; },
    ...over,
  };
  return { registrar, bought };
}

const domainDeps = (over: Partial<DomainDeps> = {}): DomainDeps => ({ baseHost: BASE, appHosts: new Set(['app.piklo.test']), vercel: null, dns: async () => false, https: async () => true, ...over });
const OFFER = pageOfferFromEnv({ PIKLO_PAGE_PRICE_CENTS: '4900', PIKLO_PAGE_CURRENCY: 'eur' })!;

function deps(over: Partial<BillingDeps> = {}): BillingDeps & { fake: ReturnType<typeof fakeProvider> } {
  const fake = fakeProvider();
  return { provider: fake.provider, offer: OFFER, registrar: null, appOrigin: 'https://app.piklo.test', domains: domainDeps(), fake, ...over };
}

async function newLanding(store: PlatformStore = memoryStore()) {
  const op: Operator = { ...OWNER, name: 'Client', workspaceName: null, role: 'owner', capabilities: ['read', 'edit', 'publish'], via: 'nexus', label: 'Client', tier: 'libre' };
  // Même lecture que l'API et le MCP : un client en libre-service demande un « site », il obtient une landing privée.
  const site = await createSite(store, createInputFrom({ preset: 'vitrine', name: 'Atelier Lune', kind: 'site' }, op, BASE));
  return { store, siteId: site.siteId, slug: site.slug };
}

/** Événement « paiement confirmé » tel que le webhook le reçoit (signature déjà vérifiée). */
const paidEvent = (order: Order, over: Partial<NonNullable<PaymentEvent['session']>> = {}, type = 'checkout.session.completed'): PaymentEvent => ({
  id: `evt_${Math.random().toString(36).slice(2)}`, type, livemode: false,
  session: { id: order.checkoutId!, orderId: order.id, paymentStatus: 'paid', amountTotal: order.amount, currency: order.currency, paymentIntentId: 'pi_test_1', ...over },
});

async function pay(store: PlatformStore, siteId: string, d: BillingDeps) {
  const { orderId } = await startPageCheckout(store, OWNER, siteId, d);
  const order = (await store.get<Order>('orders', orderId))!;
  return { order, result: await applyPaymentEvent(store, paidEvent(order), d) };
}

describe('brouillon privé', () => {
  it('une landing créée en libre-service n\'est pas publique, se modifie et ne se publie pas sans paiement', async () => {
    const { store, siteId, slug } = await newLanding();
    const site = (await store.get<Site>('sites', siteId))!;
    expect(site.selfServe).toEqual({ ownerUserId: OWNER.userId, unlockedAt: null });
    expect(site.published).toBeNull();
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
    await editDraft(store, OWNER.workspaceId, siteId, (d) => ({ ...d, name: 'Atelier Lune Paris' }));
    expect((await getSiteDetail(store, OWNER.workspaceId, siteId)).draft.name).toBe('Atelier Lune Paris');
    await expect(publish(store, OWNER.workspaceId, siteId)).rejects.toThrow(/brouillon privé/);
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
    const [summary] = await listSites(store, OWNER.workspaceId);
    expect(summary.selfServe).toEqual({ unlocked: false, ownerUserId: OWNER.userId });
  });

  it('le client en libre-service ne crée ni démo ni site actif ; l\'agence garde ses démos', () => {
    const libre = { userId: 'u', workspaceId: 'ws_c', tier: 'libre' } as Operator;
    expect(createInputFrom({ preset: 'vitrine', name: 'X', kind: 'demo', prospectRef: 'p', accessCode: 'c' }, libre, BASE)).toMatchObject({ kind: 'self', prospectRef: null, accessCode: null });
    expect(createInputFrom({ preset: 'vitrine', name: 'X', kind: 'demo' }, { ...libre, tier: 'agence' }, BASE).kind).toBe('demo');
    expect(workspaceTier('ws_ugm', 'ws_ugm', '1')).toBe('agence');
    expect(workspaceTier('ws_client', 'ws_ugm', '1')).toBe('libre');
    expect(workspaceTier('ws_client', 'ws_ugm', undefined)).toBeNull();
    expect(workspaceTier('ws_client', '', undefined)).toBe('agence');
  });

  it('dupliquer une landing payée donne une nouvelle landing privée', async () => {
    const { store, siteId } = await newLanding();
    const d = deps();
    await pay(store, siteId, d);
    const copy = await duplicateSite(store, OWNER.workspaceId, siteId, { name: 'Copie', kind: 'self', by: OWNER.userId, ownerUserId: OWNER.userId, baseHost: BASE });
    expect((await resolveHost(store, `${copy.slug}.${BASE}`)).kind).toBe('not_found');
  });
});

describe('paiement', () => {
  it('le prix et ce qu\'il comprend viennent de la configuration ; sans tarif ni prestataire, rien ne s\'ouvre', async () => {
    expect(pageOfferFromEnv({})).toBeNull();
    expect(pageOfferFromEnv({ PIKLO_PAGE_PRICE_CENTS: 'abc' })).toBeNull();
    expect(OFFER).toMatchObject({ amount: 4900, currency: 'eur' });
    expect(OFFER.includes.length).toBeGreaterThan(2);
    const { store, siteId } = await newLanding();
    const status = await billingStatus(store, OWNER, siteId, deps());
    expect(status.offer?.price).toMatch(/49,00/);
    expect(status).toMatchObject({ selfServe: true, owner: true, unlocked: false, publicUrl: null });
    await expect(startPageCheckout(store, OWNER, siteId, deps({ offer: null }))).rejects.toThrow(/tarif/);
    await expect(startPageCheckout(store, OWNER, siteId, deps({ provider: null }))).rejects.toThrow(/pas encore configuré/);
    expect(paymentsFromEnv({}).provider).toBeNull();
    expect(paymentsFromEnv({ PIKLO_STRIPE_SECRET_KEY: 'sk_live_x', PIKLO_STRIPE_WEBHOOK_SECRET: 'whsec_x' }).missing.join()).toMatch(/live refusée/);
  });

  it('paiement confirmé par le webhook : page débloquée, publiée, lien public ; événement rejoué sans effet', async () => {
    const { store, siteId, slug } = await newLanding();
    const d = deps();
    const { orderId, url } = await startPageCheckout(store, OWNER, siteId, d);
    expect(url).toMatch(/^https:\/\/checkout\.example\.test\//);
    expect(d.fake.sessions[0]).toMatchObject({ amount: 4900, currency: 'eur', metadata: { orderId, siteId, kind: 'page' } });
    expect(d.fake.sessions[0].successUrl).toContain(`/admin/sites/${siteId}/publier?paiement=retour`);
    // Retour « succès » du navigateur : rien n'est débloqué tant que le webhook n'est pas arrivé.
    expect((await billingStatus(store, OWNER, siteId, d)).unlocked).toBe(false);
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
    const order = (await store.get<Order>('orders', orderId))!;
    expect(order).toMatchObject({ status: 'open', checkoutId: 'cs_test_1' });
    const event = paidEvent(order);
    expect((await applyPaymentEvent(store, event, d)).result).toBe('page débloquée');
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('site');
    const status = await billingStatus(store, OWNER, siteId, d);
    expect(status).toMatchObject({ unlocked: true, publishedVersion: 1, publicUrl: `https://app.piklo.test/s/${slug}`, lastPageOrder: { status: 'paid' } });
    expect((await billingStatus(store, OWNER, siteId, { ...d, subdomains: true })).publicUrl).toBe(`https://${slug}.${BASE}`);
    expect((await applyPaymentEvent(store, event, d)).result).toBe('déjà débloquée');
    expect((await store.get<Site>('sites', siteId))!.published!.version).toBe(1);
    await expect(startPageCheckout(store, OWNER, siteId, d)).rejects.toThrow(/déjà débloquée/);
  });

  it('webhook refusé : montant différent, session étrangère, mode live, paiement différé', async () => {
    const { store, siteId, slug } = await newLanding();
    const d = deps();
    const { orderId } = await startPageCheckout(store, OWNER, siteId, d);
    const order = (await store.get<Order>('orders', orderId))!;
    expect((await applyPaymentEvent(store, paidEvent(order, { id: 'cs_autre' }), d)).result).toMatch(/session inattendue/);
    expect((await applyPaymentEvent(store, { ...paidEvent(order), livemode: true }, d)).result).toMatch(/mode/);
    expect((await applyPaymentEvent(store, paidEvent(order, { paymentStatus: 'unpaid' }), d)).result).toMatch(/en attente/);
    expect((await applyPaymentEvent(store, paidEvent(order, { amountTotal: 100 }), d)).result).toMatch(/montant/);
    expect((await store.get<Order>('orders', orderId))!.status).toBe('failed');
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
  });

  it('signature Stripe vérifiée (vraie bibliothèque) ; fausse signature refusée', () => {
    const secret = 'whsec_test_secret_local';
    const provider = stripeProvider('sk_test_fictif', secret);
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'checkout.session.completed', livemode: false, data: { object: {
      id: 'cs_test_9', object: 'checkout.session', payment_status: 'paid', amount_total: 4900, currency: 'eur', payment_intent: 'pi_9', metadata: { orderId: 'ord_1' }, client_reference_id: 'ord_1',
    } } });
    const header = new Stripe('sk_test_fictif', { apiVersion: '2023-08-16' }).webhooks.generateTestHeaderString({ payload, secret });
    expect(provider.parseEvent(payload, header)).toMatchObject({ type: 'checkout.session.completed', session: { id: 'cs_test_9', orderId: 'ord_1', amountTotal: 4900, paymentIntentId: 'pi_9' } });
    expect(() => provider.parseEvent(payload, header.replace(/v1=[a-f0-9]+/, 'v1=00'))).toThrow(/invalide/);
    expect(() => provider.parseEvent(payload, null)).toThrow(/absente/);
  });
});

describe('paiement annulé', () => {
  it('annulation, expiration ou refus : la page reste privée ; un paiement plus tard fonctionne', async () => {
    const { store, siteId, slug } = await newLanding();
    const d = deps();
    const first = await startPageCheckout(store, OWNER, siteId, d);
    expect(await cancelCheckout(store, OWNER, siteId, first.orderId, d)).toEqual({ status: 'canceled' });
    expect(d.fake.expired).toEqual(['cs_test_1']);
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
    expect((await billingStatus(store, OWNER, siteId, d)).lastPageOrder).toMatchObject({ status: 'canceled' });

    const second = await startPageCheckout(store, OWNER, siteId, d);
    const o2 = (await store.get<Order>('orders', second.orderId))!;
    expect((await applyPaymentEvent(store, paidEvent(o2, {}, 'checkout.session.expired'), d)).result).toBe('commande expired');
    // Un « payé » qui arriverait après une expiration ne débloque pas : la commande n'est plus ouverte.
    const third = await startPageCheckout(store, OWNER, siteId, d);
    const o3 = (await store.get<Order>('orders', third.orderId))!;
    expect((await applyPaymentEvent(store, paidEvent(o3, {}, 'checkout.session.async_payment_failed'), d)).result).toBe('commande failed');
    expect((await applyPaymentEvent(store, paidEvent(o3), d)).result).toBe('ignoré (commande failed)');
    expect((await applyPaymentEvent(store, paidEvent(o2), d)).result).toBe('ignoré (commande expired)');
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('not_found');
    expect((await store.get<Site>('sites', siteId))!.selfServe!.unlockedAt).toBeNull();

    const { result } = await pay(store, siteId, d);
    expect(result.result).toBe('page débloquée');
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('site');
  });

  it('deux paiements ouverts : le premier est fermé ; un double paiement est remboursé', async () => {
    const { store, siteId } = await newLanding();
    const d = deps();
    const a = await startPageCheckout(store, OWNER, siteId, d);
    const oa = (await store.get<Order>('orders', a.orderId))!;
    const b = await startPageCheckout(store, OWNER, siteId, d);
    expect((await store.get<Order>('orders', a.orderId))!.status).toBe('canceled');
    const ob = (await store.get<Order>('orders', b.orderId))!;
    await applyPaymentEvent(store, paidEvent(ob), d);
    // Le prestataire n'aurait pas dû accepter la session fermée ; si l'argent arrive quand même, il est rendu.
    await store.transaction(async (tx) => { tx.set('orders', oa.id, { ...oa, status: 'open' } as unknown as Record<string, unknown>); });
    expect((await applyPaymentEvent(store, paidEvent(oa, { paymentIntentId: 'pi_double' }), d)).result).toMatch(/double paiement : remboursée/);
    expect(d.fake.refunds).toEqual(['pi_double']);
  });
});

describe('modification après publication', () => {
  it('une page débloquée se modifie et se republie sans nouveau paiement', async () => {
    const { store, siteId, slug } = await newLanding();
    const d = deps();
    await pay(store, siteId, d);
    await editDraft(store, OWNER.workspaceId, siteId, (draft) => ({ ...draft, name: 'Atelier Lune — nouvelle version' }));
    const before = await resolveHost(store, `${slug}.${BASE}`);
    expect(before.kind === 'site' && before.site.content.name).toBe('Atelier Lune');
    expect(await publish(store, OWNER.workspaceId, siteId)).toMatchObject({ version: 2 });
    const after = await resolveHost(store, `${slug}.${BASE}`);
    expect(after.kind === 'site' && after.site.content.name).toBe('Atelier Lune — nouvelle version');
    expect(d.fake.sessions).toHaveLength(1);
  });
});

describe('propriétaire seul', () => {
  it('un autre membre du workspace ne paie pas, ne connecte pas de domaine et ne modifie pas (API et MCP)', async () => {
    const { store, siteId } = await newLanding();
    const d = deps();
    const site = (await store.get<Site>('sites', siteId))!;
    expect(ownerDenial(site, OWNER)).toBeNull();
    expect(ownerDenial(site, MEMBER)).toMatch(/propriétaire/);
    expect(ownerDenial({ ...site, selfServe: undefined }, MEMBER)).toBeNull(); // site de l'agence : règles des rôles
    await expect(startPageCheckout(store, MEMBER, siteId, d)).rejects.toThrow(/propriétaire/);
    await pay(store, siteId, d);
    await expect(quoteDomain(store, MEMBER, siteId, 'atelier-lune.fr', deps({ registrar: fakeRegistrar().registrar }))).rejects.toThrow(/propriétaire/);
    expect((await billingStatus(store, MEMBER, siteId, d)).owner).toBe(false);

    const member: Operator = { ...MEMBER, name: 'Membre', email: null, workspaceName: null, role: 'admin', capabilities: ['read', 'edit', 'publish'], via: 'oauth', label: 'Membre', tier: 'libre' };
    const server = buildMcpServer(member, { store, baseHost: BASE, appOrigin: 'https://app.piklo.test' });
    const [x, y] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await Promise.all([server.connect(x), client.connect(y)]);
    const res = await client.callTool({ name: 'update_site_info', arguments: { siteId, name: 'Piraté' } }) as { isError?: boolean; content: Array<{ text: string }> };
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toMatch(/propriétaire/);
    const read = await client.callTool({ name: 'get_site', arguments: { siteId } }) as { isError?: boolean };
    expect(read.isError).toBeFalsy();
    const prospects = await client.callTool({ name: 'create_prospect_landings', arguments: { prospects: [{ company: 'X' }] } }) as { isError?: boolean; content: Array<{ text: string }> };
    expect(prospects.content[0].text).toMatch(/réservée à l'agence/);
  });
});

describe('domaine', () => {
  it('« Connecter mon domaine » : refusé avant paiement ; en attente, l\'adresse Piklo marche ; vérifié avec HTTPS', async () => {
    const { store, siteId, slug } = await newLanding();
    const d = deps();
    await expect(addDomain(store, OWNER.workspaceId, siteId, 'atelier-lune.fr', d.domains)).rejects.toThrow(/Débloquez/);
    await pay(store, siteId, d);
    const domains = await addDomain(store, OWNER.workspaceId, siteId, 'atelier-lune.fr', d.domains);
    expect(domains.find((x) => x.hostname === 'www.atelier-lune.fr')).toMatchObject({ status: 'pending', canonical: false, records: [{ type: 'CNAME', name: 'www', value: 'cname.vercel-dns.com' }] });
    // DNS pas encore posés : le domaine reste en attente, l'adresse Piklo sert toujours la page.
    expect(await checkDomain(store, OWNER.workspaceId, siteId, 'www.atelier-lune.fr', d.domains)).toMatchObject({ verified: false, https: false });
    expect((await resolveHost(store, `${slug}.${BASE}`)).kind).toBe('site');
    expect((await resolveHost(store, 'www.atelier-lune.fr')).kind).toBe('not_found');
    expect((await billingStatus(store, OWNER, siteId, d)).publicUrl).toBe(`https://app.piklo.test/s/${slug}`);
    // DNS posés : vérifié, HTTPS constaté, le domaine devient l'adresse principale.
    const ok = { ...d.domains, dns: async () => true };
    expect(await checkDomain(store, OWNER.workspaceId, siteId, 'www.atelier-lune.fr', ok)).toMatchObject({ verified: true, https: true });
    expect((await resolveHost(store, 'www.atelier-lune.fr')).kind).toBe('site');
    expect(await resolveHost(store, `${slug}.${BASE}`)).toEqual({ kind: 'redirect', to: 'www.atelier-lune.fr' });
    expect((await billingStatus(store, OWNER, siteId, d)).publicUrl).toBe('https://www.atelier-lune.fr');
  });

  it('« Acheter un domaine » sans registrar : aucun devis, aucune commande, aucun débit', async () => {
    const { store, siteId } = await newLanding();
    const d = deps();
    await pay(store, siteId, d);
    const before = d.fake.sessions.length;
    await expect(quoteDomain(store, OWNER, siteId, 'atelier-lune.fr', d)).rejects.toThrow(/pas encore relié à un registrar/);
    await expect(startDomainCheckout(store, OWNER, siteId, { domain: 'atelier-lune.fr', contact: {} }, d)).rejects.toThrow();
    expect(d.fake.sessions.length).toBe(before);
    expect((await store.find<Order>('orders', 'kind', 'domain')).length).toBe(0);
    expect(registrarFromEnv({}).registrar).toBeNull();
    expect(registrarFromEnv({ PIKLO_VERCEL_TOKEN: 'x' }).missing.join()).toMatch(/PIKLO_REGISTRAR/);
  });

  it('achat avec registrar : prix + marge, paiement séparé, achat après webhook, domaine rattaché ; échec → remboursement', async () => {
    const { store, siteId } = await newLanding();
    const reg = fakeRegistrar();
    const d = deps({ registrar: reg.registrar, marginCents: 300 });
    await pay(store, siteId, d);
    const quote = await quoteDomain(store, OWNER, siteId, 'https://www.Atelier-Lune.fr/', d);
    expect(quote).toMatchObject({ name: 'atelier-lune.fr', available: true, price: 1500, renewal: 1800, currency: 'usd' });
    await expect(quoteDomain(store, OWNER, siteId, 'gustave-immo.com', d)).rejects.toThrow(/réservé/);
    const contact = { firstName: 'Léa', lastName: 'Lune', email: 'lea@example.test', phone: '+33 6 12 34 56 78', address1: '1 rue de test', city: 'Paris', state: 'IDF', zip: '75001', country: 'fr' };
    await expect(startDomainCheckout(store, OWNER, siteId, { domain: 'pris.fr', contact }, d)).rejects.toThrow(/pas disponible/);
    await expect(startDomainCheckout(store, OWNER, siteId, { domain: 'atelier-lune.fr', contact: { ...contact, phone: '06' } }, d)).rejects.toThrow(/international/);
    const { orderId } = await startDomainCheckout(store, OWNER, siteId, { domain: 'atelier-lune.fr', contact }, d);
    const order = (await store.get<Order>('orders', orderId))!;
    expect(order).toMatchObject({ kind: 'domain', amount: 1500, currency: 'usd', status: 'open', domain: { name: 'atelier-lune.fr', registrarPrice: 1200, contact: { phone: '+33612345678', country: 'FR' } } });
    expect(reg.bought).toHaveLength(0); // rien n'est acheté avant la confirmation du paiement
    expect((await applyPaymentEvent(store, paidEvent(order), d)).result).toMatch(/achat lancé : purchased/);
    expect(reg.bought).toEqual([{ domain: 'atelier-lune.fr', expectedPrice: 1200 }]);
    expect((await applyPaymentEvent(store, paidEvent(order), d)).result).toBe('déjà traitée');
    expect(reg.bought).toHaveLength(1);
    expect((await listDomains(store, OWNER.workspaceId, siteId, d.domains)).map((x) => x.hostname)).toEqual(expect.arrayContaining(['www.atelier-lune.fr', 'atelier-lune.fr']));

    // Registrar en échec après paiement : remboursement automatique.
    const failing = fakeRegistrar({ order: async () => ({ status: 'failed', error: 'registry' }) });
    const d2 = deps({ registrar: failing.registrar });
    const { orderId: id2 } = await startDomainCheckout(store, OWNER, siteId, { domain: 'lune-atelier.fr', contact }, d2);
    const o2 = (await store.get<Order>('orders', id2))!;
    await applyPaymentEvent(store, paidEvent(o2, { paymentIntentId: 'pi_dom' }), d2);
    expect((await store.get<Order>('orders', id2))!.status).toBe('refunded');
    expect(d2.fake.refunds).toEqual(['pi_dom']);
    expect(await syncDomainOrder(store, id2, d2)).toBe('refunded');
  });
});

describe('espace client et espace agence', () => {
  const AGENCIES = agencyDirectory({ PIKLO_AGENCIES: 'ws_ugm=UGM Communication' });
  const op = (o: { userId: string; workspaceId: string }, tier: 'libre' | 'agence' = 'libre', capabilities: Operator['capabilities'] = ['read', 'edit', 'publish']): Operator =>
    ({ ...o, name: o.userId, email: null, workspaceName: null, role: 'owner', capabilities, via: 'nexus', label: o.userId, tier });
  const CLIENT_A = op(OWNER);
  const CLIENT_B = op({ userId: 'u_b', workspaceId: 'ws_b' });
  const UGM = op({ userId: 'u_ugm', workspaceId: 'ws_ugm' }, 'agence');

  async function twoClients() {
    const { store, siteId } = await newLanding();
    const b = await createSite(store, createInputFrom({ preset: 'vitrine', name: 'Projet B' }, CLIENT_B, BASE));
    return { store, a: siteId, b: b.siteId };
  }

  it('un client ne peut ni lire ni modifier le projet d\'un autre (routes, noyau, paiement, MCP)', async () => {
    const { store, a, b } = await twoClients();
    for (const need of ['read', 'edit', 'publish'] as const) expect(await siteAccess(store, CLIENT_B, a, need, 'draft')).toMatchObject({ ok: false, status: 404 });
    expect(await siteAccess(store, CLIENT_B, b, 'edit', 'draft')).toMatchObject({ ok: true, shared: null });
    await expect(getSiteDetail(store, CLIENT_B.workspaceId, a)).rejects.toThrow(/autre workspace/);
    await expect(editDraft(store, CLIENT_B.workspaceId, a, (d) => ({ ...d, name: 'Piraté' }))).rejects.toThrow(/autre workspace/);
    await expect(billingStatus(store, CLIENT_B, a, deps())).rejects.toThrow(/autre workspace/);
    await expect(startPageCheckout(store, CLIENT_B, a, deps())).rejects.toThrow(/autre workspace/);
    await expect(grantShare(store, { ...CLIENT_B, label: 'B' }, a, { workspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES)).rejects.toThrow(/autre workspace/);
    expect((await listSites(store, CLIENT_B.workspaceId)).map((x) => x.siteId)).toEqual([b]);
    expect(await sharedWith(store, CLIENT_B.workspaceId)).toEqual([]);
    const mcp = buildMcpServer(CLIENT_B, { store, baseHost: BASE, appOrigin: 'https://app.piklo.test' });
    const [x, y] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await Promise.all([mcp.connect(x), client.connect(y)]);
    for (const [name, args] of [['get_site', { siteId: a }], ['update_site_info', { siteId: a, name: 'Piraté' }]] as const) {
      const res = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: Array<{ text: string }> };
      expect(res.isError).toBe(true);
    }
    expect((await store.get<Site>('sites', a))!.draft.name).toBe('Atelier Lune');
  });

  it('UGM ne voit que les projets partagés ; le client choisit et change les permissions, puis retire l\'accès', async () => {
    const { store, a, b } = await twoClients();
    expect(await siteAccess(store, UGM, a, 'read')).toMatchObject({ ok: false, status: 404 });
    expect(await sharedWith(store, 'ws_ugm')).toEqual([]);
    // Seul le propriétaire invite ; seulement une agence de l'annuaire.
    await expect(grantShare(store, { ...MEMBER, label: 'M' }, a, { workspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES)).rejects.toThrow(/propriétaire/);
    await expect(grantShare(store, { ...CLIENT_A }, a, { workspaceId: 'ws_b', permission: 'lecture' }, AGENCIES)).rejects.toThrow(/Agence inconnue/);
    await expect(grantShare(store, { ...CLIENT_A }, a, { workspaceId: 'ws_ugm', permission: 'tout' }, AGENCIES)).rejects.toThrow(/Permission/);

    expect(await grantShare(store, CLIENT_A, a, { workspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES)).toMatchObject([{ workspaceId: 'ws_ugm', workspaceName: 'UGM Communication', permission: 'lecture' }]);
    expect((await sharedWith(store, 'ws_ugm')).map((x) => x.site.siteId)).toEqual([a]); // pas le projet B
    expect(await siteAccess(store, UGM, b, 'read')).toMatchObject({ ok: false, status: 404 });
    const read = await siteAccess(store, UGM, a, 'read', 'draft');
    expect(read).toMatchObject({ ok: true, operator: { workspaceId: OWNER.workspaceId, capabilities: ['read'], userId: 'u_ugm' } });
    expect(await siteAccess(store, UGM, a, 'edit', 'draft')).toMatchObject({ ok: false, status: 403 });

    await grantShare(store, CLIENT_A, a, { workspaceId: 'ws_ugm', permission: 'modification' }, AGENCIES);
    const edit = await siteAccess(store, UGM, a, 'edit', 'draft');
    expect(edit.ok && edit.operator.capabilities).toEqual(['read', 'edit']);
    if (edit.ok) await editDraft(store, edit.operator.workspaceId, a, (d) => ({ ...d, name: 'Atelier Lune (par UGM)' }));
    expect((await store.get<Site>('sites', a))!.draft.name).toBe('Atelier Lune (par UGM)');
    expect(await siteAccess(store, UGM, a, 'publish', 'publish')).toMatchObject({ ok: false, status: 403 });
    // Un membre « lecteur » de l'agence reste lecteur, quel que soit le partage.
    expect(await siteAccess(store, op({ userId: 'u_lecteur', workspaceId: 'ws_ugm' }, 'agence', ['read']), a, 'edit', 'draft')).toMatchObject({ ok: false });

    await grantShare(store, CLIENT_A, a, { workspaceId: 'ws_ugm', permission: 'publication' }, AGENCIES);
    const pub = await siteAccess(store, UGM, a, 'publish', 'publish');
    expect(pub.ok).toBe(true);
    // Le client valide les paiements : l'agence ne peut pas débloquer la page à sa place…
    if (pub.ok) {
      await expect(publish(store, pub.operator.workspaceId, a)).rejects.toThrow(/brouillon privé/);
      await expect(startPageCheckout(store, pub.operator, a, deps())).rejects.toThrow(/propriétaire/);
    }
    // … ni payer, connecter ou acheter un domaine, voir le CRM, ni gérer les accès, même avec « publication ».
    for (const [need, area] of [['publish', 'billing'], ['publish', 'domains'], ['read', 'crm'], ['publish', 'pack'], ['publish', 'access'], ['publish', ''], ['edit', '']] as const) {
      expect(await siteAccess(store, UGM, a, need, area)).toMatchObject({ ok: false, status: 403 });
    }
    expect((await siteAccess(store, UGM, a, 'read', 'billing')).ok).toBe(true); // voir l'état, pas payer
    // Une fois la page payée par le client, l'agence publie ses modifications.
    await pay(store, a, deps());
    if (pub.ok) expect(await publish(store, pub.operator.workspaceId, a)).toMatchObject({ version: 2 });

    expect(await revokeShare(store, CLIENT_A, a, 'ws_ugm')).toEqual([]);
    expect(await siteAccess(store, UGM, a, 'read')).toMatchObject({ ok: false, status: 404 });
    expect(await sharedWith(store, 'ws_ugm')).toEqual([]);
    await expect(revokeShare(store, CLIENT_A, a, 'ws_ugm')).rejects.toThrow(/Aucun accès/);
  });

  it('un autre membre du workspace du client est en lecture seule ; supprimer le projet efface les partages', async () => {
    const { store, a } = await twoClients();
    const member = await siteAccess(store, op(MEMBER), a, 'read');
    expect(member.ok && member.operator.capabilities).toEqual(['read']);
    expect(await siteAccess(store, op(MEMBER), a, 'edit', 'draft')).toMatchObject({ ok: false, status: 403 });
    await grantShare(store, CLIENT_A, a, { workspaceId: 'ws_ugm', permission: 'lecture' }, AGENCIES);
    expect(await listShares(store, CLIENT_A, a)).toHaveLength(1);
    await deleteSite(store, OWNER.workspaceId, a, 'Atelier Lune');
    expect(await store.find('shares', 'siteId', a)).toEqual([]);
    expect(agencyDirectory({ PIKLO_ALLOWED_WORKSPACES: 'ws_ugm' })).toEqual([{ workspaceId: 'ws_ugm', name: 'UGM Communication' }]);
  });
});

vi.setConfig({ testTimeout: 15_000 });
