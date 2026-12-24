import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { createSite, editDraft, publish } from './sites';
import { listDemoTracking, notifyFollowUp, recordDemoView, setDemoProspect, setupFollowUp, followUpPayload } from './tracking';
import { bookingAvailability, configuredServices, paidBookingStatus, parisParts, reserveSlot } from './booking';
import { applyPack, packStatus } from './pack';
import { inboundPayload, listLeads, type Lead } from './leads';
import { PRESETS } from '../presets';
import type { SiteContent } from './types';

const BASE = 'piklo.test';
const NEXUS = 'https://nexus.test';
type Call = { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> | null };

/** Faux Nexus : chaque route renvoie (status, json) ; les appels sont gardés pour les vérifications. */
function fakeNexus(routes: Record<string, (c: Call) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const call: Call = { url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(call);
    const path = url.replace(NEXUS, '').split('?')[0];
    const key = Object.keys(routes).find((k) => k === `${call.method} ${path}`);
    const [status, data] = key ? routes[key](call) : [404, { error: 'inconnu' }];
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, calls };
}

const withService = (id: string) => (d: SiteContent) => ({ ...d, pages: d.pages.map((p) => ({ ...p, sections: p.sections.map((s) => (s.type === 'booking' ? { ...s, settings: { ...s.settings, simplymeetServiceId: id } } : s)) })) });

describe('suivi des landings', () => {
  it('compte les visites, prévient le CRM à la 1re puis au plus toutes les 12 h ; refuse un site actif', async () => {
    const store = memoryStore();
    const demo = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Élise', kind: 'demo', baseHost: BASE, prospectRef: 'elise@example.test' });
    const site = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Actif', kind: 'site', baseHost: BASE });
    const t0 = new Date('2026-12-04T10:00:00Z');
    expect(await recordDemoView(store, demo.siteId, t0)).toMatchObject({ views: 1, notify: true, first: true });
    expect(await recordDemoView(store, demo.siteId, new Date(t0.getTime() + 3_600_000))).toMatchObject({ views: 2, notify: false });
    expect(await recordDemoView(store, demo.siteId, new Date(t0.getTime() + 13 * 3_600_000))).toMatchObject({ views: 3, notify: true });
    await expect(recordDemoView(store, site.siteId)).rejects.toThrow(/Démo introuvable/);
    const [row] = await listDemoTracking(store, 'ws_ugm', t0);
    expect(row).toMatchObject({ siteId: demo.siteId, views: 3, reachable: true, interests: 0 });
    expect(await listDemoTracking(store, 'ws_autre')).toEqual([]);
  });

  it('corps envoyé : tags landing:*, externalId stable, contact du prospect ; sans e-mail ni téléphone : rien', () => {
    const base = { siteId: 'site_1', siteName: 'Salon Élise', url: 'https://app.test/s/salon-elise', prospectRef: null };
    expect(followUpPayload({ ...base, kind: 'ouverte', prospect: { company: 'Salon Élise' } })).toBeNull();
    const p = followUpPayload({ ...base, kind: 'ouverte', views: 2, prospect: { company: 'Salon Élise', contactName: 'Élise Martin', phone: '06 00 00 00 00', email: 'elise@example.test' } })!;
    expect(p).toMatchObject({ email: 'elise@example.test', company: 'Salon Élise', firstName: 'Élise', lastName: 'Martin', externalId: 'piklo-landing:site_1:ouverte:v2' });
    expect(p.tags).toEqual(expect.arrayContaining(['landing:ouverte', 'piklo-site:site_1', 'prospection']));
    expect(p.message).toMatch(/visite n° 2/);
    const w = followUpPayload({ ...base, kind: 'je-veux', prospect: null, interest: { id: 'int_1', name: 'Élise', email: 'Elise@Example.test', message: 'Rappelez-moi' } })!;
    expect(w).toMatchObject({ email: 'elise@example.test', externalId: 'piklo-landing:site_1:je-veux:int_1' });
    expect(w.message).toMatch(/Rappelez-moi/);
  });

  it('relier le suivi : clé + 2 automatisations, sans doublon ; puis l\'ouverture part au CRM avec la clé', async () => {
    const store = memoryStore();
    const demo = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Plomberie Durand', kind: 'demo', baseHost: BASE });
    await setDemoProspect(store, demo.siteId, { company: 'Plomberie Durand', email: 'marc@example.test', phone: 'pas un numéro' });
    expect((await notifyFollowUp(store, demo.siteId, 'ouverte', { nexusBaseUrl: NEXUS, url: 'u' })).reason).toMatch(/non relié/);
    const existing: { id: string; name: string }[] = [];
    const { fetcher, calls } = fakeNexus({
      'POST /api/workspace/api-keys': () => [201, { apiKey: 'nxk_suivi_0123456789abcdef' }],
      'GET /api/automations': () => [200, { success: true, data: existing }],
      'POST /api/automations': (c) => { existing.push({ id: `a${existing.length}`, name: String(c.body!.name) }); return [201, { success: true, data: { id: `a${existing.length - 1}` } }]; },
      'POST /api/inbound/leads': () => [201, { success: true, data: { contactId: 'c1' } }],
    });
    const first = await setupFollowUp(store, 'ws_ugm', { nexusBaseUrl: NEXUS, token: 'jwt', by: 'Op', fetcher });
    expect(first).toMatchObject({ connected: true, automations: { count: 2 } });
    expect(first.created).toHaveLength(2);
    const autos = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/api/automations')).map((c) => c.body!);
    expect(autos.every((a) => (a.trigger as { type: string }).type === 'lead.received')).toBe(true);
    expect(JSON.stringify(autos)).toContain('landing:je-veux');
    expect((await setupFollowUp(store, 'ws_ugm', { nexusBaseUrl: NEXUS, token: 'jwt', by: 'Op', fetcher })).created).toEqual([]);
    expect(calls.filter((c) => c.url.endsWith('/api/workspace/api-keys'))).toHaveLength(1);

    expect(await notifyFollowUp(store, demo.siteId, 'ouverte', { nexusBaseUrl: NEXUS, url: 'https://app.test/s/x', views: 1, fetcher })).toEqual({ sent: true });
    const sent = calls.find((c) => c.url.includes('/api/inbound/leads'))!;
    expect(sent.url).toContain('ws=ws_ugm');
    expect(sent.url).toContain('source=piklo-prospection');
    expect(sent.headers['x-nexus-api-key']).toBe('nxk_suivi_0123456789abcdef');
    expect(sent.body).toMatchObject({ email: 'marc@example.test', company: 'Plomberie Durand' });
    expect(sent.body!.phone).toBeUndefined();
  });
});

describe('rendez-vous SimplyMeet', () => {
  const service = (over: Record<string, unknown> = {}) => ({ id: 'svc_coupe', name: 'Coupe', durationMinutes: 30, price: 0, currency: 'EUR', bookingMode: 'FIXED_SLOTS', workspaceId: 'ws_ugm', isActive: true, ...over });
  const now = new Date('2026-12-04T08:00:00Z');
  const availability = { success: true, bookingMode: 'FIXED_SLOTS', availability: [
    { date: '2026-12-03', slots: [{ id: 'old_slot', startTime: '2026-12-03T09:00:00Z', endTime: '2026-12-03T09:30:00Z', availableSpots: 1 }] },
    { date: '2026-12-05', slots: [{ id: 'slot_a', startTime: '2026-12-05T09:00:00Z', endTime: '2026-12-05T09:30:00Z', availableSpots: 1 }, { id: 'slot_full', startTime: '2026-12-05T10:00:00Z', endTime: '2026-12-05T10:30:00Z', availableSpots: 0 }] },
  ] };
  async function setup(kind: 'site' | 'demo' = 'site', svc = service()) {
    const store = memoryStore();
    const s = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Iris', kind, baseHost: BASE });
    await editDraft(store, 'ws_ugm', s.siteId, withService('svc_coupe'));
    const nexus = fakeNexus({
      'GET /api/booking/public/services/svc_coupe': () => [200, { success: true, data: svc }],
      'GET /api/booking/public/services/svc_coupe/availability': () => [200, availability],
      'POST /api/booking/public/reserve': () => [201, { success: true, reservationId: 'res_42' }],
    });
    return { store, s, ...nexus };
  }

  it('l\'agenda doit être PUBLIÉ sur le site et appartenir à son workspace', async () => {
    const { store, s, fetcher } = await setup();
    await expect(bookingAvailability(store, s.siteId, 'svc_coupe', { nexusBaseUrl: NEXUS, fetcher }, now)).rejects.toThrow(/introuvable/);
    await publish(store, 'ws_ugm', s.siteId);
    await expect(bookingAvailability(store, s.siteId, 'svc_autre', { nexusBaseUrl: NEXUS, fetcher }, now)).rejects.toThrow(/introuvable/);
    const other = await setup('site', service({ workspaceId: 'ws_autre' }));
    await publish(other.store, 'ws_ugm', other.s.siteId);
    await expect(bookingAvailability(other.store, other.s.siteId, 'svc_coupe', { nexusBaseUrl: NEXUS, fetcher: other.fetcher }, now)).rejects.toThrow(/autre workspace/);
  });

  it('créneaux libres et futurs groupés par jour ; payant → lien SimplyMeet', async () => {
    const { store, s, fetcher } = await setup();
    await publish(store, 'ws_ugm', s.siteId);
    const a = await bookingAvailability(store, s.siteId, 'svc_coupe', { nexusBaseUrl: NEXUS, fetcher }, now);
    expect(a).toMatchObject({ mode: 'slots', days: [{ date: '2026-12-05', slots: [{ id: 'slot_a' }] }] });
    const paid = await setup('site', service({ price: 20 }));
    await publish(paid.store, 'ws_ugm', paid.s.siteId);
    expect(await bookingAvailability(paid.store, paid.s.siteId, 'svc_coupe', { nexusBaseUrl: NEXUS, fetcher: paid.fetcher }, now)).toMatchObject({ mode: 'external', reason: 'paid', url: expect.stringMatching(/\/service\/svc_coupe$/) });
    expect(configuredServices((await store.get<{ published: { content: SiteContent } }>('sites', s.siteId))!.published.content)).toEqual(new Set(['svc_coupe']));
  });

  it('réserve ferme : workspace du site envoyé à Nexus, demande « rendez-vous » confirmée enregistrée ; créneau pris → refus', async () => {
    const { store, s, fetcher, calls } = await setup();
    await publish(store, 'ws_ugm', s.siteId);
    await expect(reserveSlot(store, s.siteId, { serviceId: 'svc_coupe', slotId: 'slot_full', name: 'Léa', email: 'lea@example.test' }, { nexusBaseUrl: NEXUS, fetcher }, now)).rejects.toThrow(/plus disponible/);
    await expect(reserveSlot(store, s.siteId, { serviceId: 'svc_coupe', slotId: 'slot_a', name: 'Léa' }, { nexusBaseUrl: NEXUS, fetcher }, now)).rejects.toThrow(/E-mail/);
    const r = await reserveSlot(store, s.siteId, { serviceId: 'svc_coupe', slotId: 'slot_a', name: 'Léa', email: 'lea@example.test', page: '/rendez-vous' }, { nexusBaseUrl: NEXUS, fetcher }, now);
    expect(r).toMatchObject({ simulated: false, date: '2026-12-05', time: '10:00', service: 'Coupe' });
    expect(calls.find((c) => c.url.endsWith('/reserve'))!.body).toMatchObject({ serviceId: 'svc_coupe', workspaceId: 'ws_ugm', slotId: 'slot_a', clientEmail: 'lea@example.test' });
    const [lead] = await listLeads(store, 'ws_ugm', s.siteId);
    expect(lead).toMatchObject({ form: 'rendez-vous', status: 'pending', appointment: { date: '2026-12-05', time: '10:00', confirmed: true, reservationId: 'res_42', motif: 'Coupe' } });
    const body = inboundPayload(lead as Lead, { workspaceId: 'ws_ugm', source: 'salon-iris.piklo.test', apiKey: 'k', keyMasked: 'k', connectedAt: '', connectedBy: '' });
    expect(body.tags).toContain('rdv:confirme');
    expect(body.answers['Rendez-vous confirmé le']).toBe('2026-12-05 à 10:00');
  });

  describe('acompte et paiement en ligne', () => {
    const SESSION = 'cs_test_abcdefgh12345678', KEY = 'k'.repeat(32);
    const deposit = { mode: 'deposit', total: 45, dueNow: 13.5, balance: 31.5 };
    async function paidSetup(kind: 'site' | 'demo' = 'site', over: Record<string, unknown> = {}) {
      const state = { confirmed: false, reservationStatus: 'pending_payment' };
      const store = memoryStore();
      const s = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Iris', kind, baseHost: BASE });
      await editDraft(store, 'ws_ugm', s.siteId, withService('svc_coupe'));
      await publish(store, 'ws_ugm', s.siteId);
      const nexus = fakeNexus({
        'GET /api/booking/public/services/svc_coupe': () => [200, { success: true, data: service({ price: 45, payment: deposit, ...over }) }],
        'GET /api/booking/public/services/svc_coupe/availability': () => [200, availability],
        'POST /api/booking/public/reserve': () => [201, { success: true, reservationId: 'res_place' }],
        'POST /api/booking/public/checkout': () => [201, { success: true, data: { url: 'https://checkout.stripe.test/pay', checkoutSessionId: SESSION, reservationId: 'res_paye' } }],
        'GET /api/booking/public/checkout/status': () => [200, { success: true, data: { ...state } }],
      });
      return { store, s, state, ...nexus, deps: { nexusBaseUrl: NEXUS, fetcher: nexus.fetcher, bridgeSecret: KEY, visitor: '203.0.113.7' } };
    }
    const input = { serviceId: 'svc_coupe', slotId: 'slot_a', name: 'Léa', email: 'lea@example.test', page: '/contact?x=1', returnBase: 'https://salon.piklo.test' };

    it('acompte : départ vers la page de paiement, aucune demande tant que rien n\'est payé', async () => {
      const { store, s, deps, calls } = await paidSetup();
      expect(await reserveSlot(store, s.siteId, input, deps, now)).toMatchObject({ checkoutUrl: 'https://checkout.stripe.test/pay', time: '10:00' });
      const sent = calls.find((c) => c.url.endsWith('/checkout'))!;
      expect(sent.body).toMatchObject({ workspaceId: 'ws_ugm', slotId: 'slot_a', successUrl: 'https://salon.piklo.test/contact', cancelUrl: 'https://salon.piklo.test/contact' });
      // L'adresse IP du visiteur n'est jamais transmise en clair.
      expect(sent.headers['x-piklo-visitor']).toMatch(/^[a-f0-9]{32}$/);
      expect(JSON.stringify(sent)).not.toContain('203.0.113.7');
      expect(await listLeads(store, 'ws_ugm', s.siteId)).toHaveLength(0);
    });

    it('retour : confirmé seulement si Nexus le dit ; une seule demande même en rechargeant la page', async () => {
      const { store, s, deps, state } = await paidSetup();
      await reserveSlot(store, s.siteId, input, deps, now);
      expect(await paidBookingStatus(store, s.siteId, SESSION, deps, now)).toMatchObject({ state: 'pending' });
      expect(await listLeads(store, 'ws_ugm', s.siteId)).toHaveLength(0);
      state.confirmed = true;
      expect(await paidBookingStatus(store, s.siteId, SESSION, deps, now)).toMatchObject({ state: 'confirmed', service: 'Coupe', paid: '13,50 €', balance: '31,50 €' });
      await paidBookingStatus(store, s.siteId, SESSION, deps, now);
      const leads = await listLeads(store, 'ws_ugm', s.siteId);
      expect(leads).toHaveLength(1);
      expect(leads[0].appointment).toMatchObject({ confirmed: true, reservationId: 'res_paye', paid: '13,50 €', balance: '31,50 €' });
      // Session inventée, ou d'un autre site : inconnue.
      await expect(paidBookingStatus(store, s.siteId, 'cs_test_inconnue1234', deps, now)).rejects.toThrow(/inconnu/);
      const other = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Autre', kind: 'site', baseHost: BASE });
      await expect(paidBookingStatus(store, other.siteId, SESSION, deps, now)).rejects.toThrow(/inconnu/);
    });

    it('à régler sur place : réservation ferme sans paiement ; démo : rien n\'est envoyé', async () => {
      const place = await paidSetup('site', { payment: { mode: 'on_site', total: 45, dueNow: 0, balance: 45 } });
      expect(await reserveSlot(place.store, place.s.siteId, input, place.deps, now)).toMatchObject({ simulated: false, leadId: expect.any(String) });
      expect(place.calls.some((c) => c.url.endsWith('/checkout'))).toBe(false);
      const demo = await paidSetup('demo');
      expect(await reserveSlot(demo.store, demo.s.siteId, input, demo.deps, now)).toMatchObject({ simulated: true });
      expect(demo.calls.some((c) => /checkout|reserve/.test(c.url))).toBe(false);
    });

    it('les agendas des lignes d\'une carte et d\'une équipe sont reconnus', () => {
      const content = { pages: [{ path: '', title: 'x', sections: [
        { id: 'a', type: 'service-menu', settings: { items: [{ title: 'A', simplymeetServiceId: 'svc_a' }, { title: 'B' }] } },
        { id: 'b', type: 'hero-booking', settings: { simplymeetServiceId: 'svc_b' } }] }] } as unknown as SiteContent;
      expect(configuredServices(content)).toEqual(new Set(['svc_a', 'svc_b']));
    });
  });

  it('démo : réservation simulée, rien n\'est envoyé à SimplyMeet', async () => {
    const { store, s, fetcher, calls } = await setup('demo');
    await publish(store, 'ws_ugm', s.siteId);
    expect(await reserveSlot(store, s.siteId, { serviceId: 'svc_coupe', slotId: 'slot_a', name: 'Léa', email: 'lea@example.test' }, { nexusBaseUrl: NEXUS, fetcher }, now)).toMatchObject({ simulated: true });
    expect(calls.some((c) => c.url.endsWith('/reserve'))).toBe(false);
    expect(parisParts('2026-07-01T08:00:00Z')).toEqual({ date: '2026-07-01', time: '10:00' });
  });
});

describe('pack métier', () => {
  it('CRM + 3 automatisations du site + agenda relié au brouillon ; rejoué sans doublon ; démo refusée', async () => {
    const store = memoryStore();
    const s = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Iris', kind: 'site', baseHost: BASE });
    const demo = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Démo', kind: 'demo', baseHost: BASE });
    const existing: { id: string; name: string }[] = [];
    const { fetcher, calls } = fakeNexus({
      'POST /api/workspace/api-keys': () => [201, { apiKey: 'nxk_site_0123456789abcdef' }],
      'GET /api/automations': () => [200, { success: true, data: existing }],
      'POST /api/automations': (c) => { existing.push({ id: `a${existing.length}`, name: String(c.body!.name) }); return [201, { success: true, data: { id: `a${existing.length - 1}` } }]; },
      'POST /api/booking/services': () => [201, { success: true, data: { id: 'svc_new' } }],
    });
    const deps = { nexusBaseUrl: NEXUS, token: 'jwt', by: 'Op', fetcher };
    await expect(applyPack(store, 'ws_ugm', demo.siteId, deps, { welcomeEmail: true, booking: true })).rejects.toThrow(/site actif/);
    const r = await applyPack(store, 'ws_ugm', s.siteId, deps, { welcomeEmail: false, booking: true });
    expect(r.steps.map((x) => [x.step, x.status])).toEqual([['Connexion au CRM', 'fait'], ['Automatisations', 'fait'], ['Agenda SimplyMeet', 'fait']]);
    const autos = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/api/automations')).map((c) => c.body!);
    expect(autos).toHaveLength(3);
    expect(JSON.stringify(autos)).toContain(`piklo-site:${s.siteId}`);
    expect(autos.find((a) => String(a.name).includes('remercier'))!.isActive).toBe(false);
    expect(calls.find((c) => c.url.endsWith('/api/booking/services'))!.headers['x-app-id']).toBe('booking');
    const status = await packStatus(store, 'ws_ugm', s.siteId);
    expect(status).toMatchObject({ crmConnected: true, needsAgenda: false, record: { serviceId: 'svc_new' } });
    const again = await applyPack(store, 'ws_ugm', s.siteId, deps, { welcomeEmail: true, booking: true });
    expect(again.steps.map((x) => x.status)).toEqual(['déjà en place', 'déjà en place', 'déjà en place']);
    expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/api/automations'))).toHaveLength(3);
    await expect(applyPack(store, 'ws_autre', s.siteId, deps, { welcomeEmail: true, booking: true })).rejects.toThrow(/autre workspace|introuvable/);
  });

  it('module Réservations inactif (403) : le reste est installé, l\'agenda reste « à faire »', async () => {
    const store = memoryStore();
    const s = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Rose', kind: 'site', baseHost: BASE });
    const { fetcher } = fakeNexus({
      'POST /api/workspace/api-keys': () => [201, { apiKey: 'nxk_site_0123456789abcdef' }],
      'GET /api/automations': () => [200, { success: true, data: [] }],
      'POST /api/automations': () => [201, { success: true, data: { id: 'a' } }],
      'POST /api/booking/services': () => [403, { success: false, error: 'module disabled' }],
    });
    const r = await applyPack(store, 'ws_ugm', s.siteId, { nexusBaseUrl: NEXUS, token: 'jwt', by: 'Op', fetcher }, { welcomeEmail: true, booking: true });
    expect(r.steps[2]).toMatchObject({ status: 'à faire', detail: expect.stringMatching(/module Réservations/) });
  });
});
