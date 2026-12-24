import { describe, it, expect } from 'vitest';
import { memoryStore, type PlatformStore } from './store';
import { createSite, editDraft, publish, siteOf } from './sites';
import { agendaView, googleAgendaUrl, openAgendaUrl, prepareAgenda } from './agenda';
import { configuredServices } from './booking';
import { siteAccess } from './access';
import { PRESETS } from '../presets';
import type { Operator } from '../auth/nexus';
import type { Site, SiteContent } from './types';

const NEXUS = 'https://nexus.test';
type Svc = Record<string, any>;

/** Faux Nexus avec état : prestations par espace, module ouvert ou non. */
function nexus(opts: { open?: boolean; services?: Svc[]; reservations?: Svc[]; google?: Svc; handoff?: [number, unknown]; googleUrl?: string } = {}) {
  const services: Svc[] = [...(opts.services ?? [])];
  const calls: { method: string; path: string; body: any }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)), method = init?.method ?? 'GET', path = url.pathname;
    const ws = (init?.headers as Record<string, string>)['x-workspace-id'], body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, path, body });
    const send = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === '/api/booking/services') {
      if (opts.open === false) return send(423, { success: false });
      if (method === 'GET') return send(200, { success: true, data: services.filter((s) => s.workspaceId === ws) });
      const s = { id: `svc_new_${services.length}`, workspaceId: ws, isActive: true, ...body };
      services.push(s);
      return send(201, { success: true, data: { id: s.id } });
    }
    const m = /^\/api\/booking\/public\/services\/(.+)$/.exec(path);
    if (m) { const s = services.find((x) => x.id === m[1]); return s ? send(200, { success: true, data: s }) : send(404, {}); }
    if (path === '/api/booking/reservations') return send(200, { success: true, data: opts.reservations ?? [] });
    if (path === '/api/integrations/google/status') return send(200, opts.google ?? { connected: false });
    if (path === '/api/auth/handoff') return send(...(opts.handoff ?? [200, { success: true, data: { url: 'https://simply-meet.test/#entree=abc' } }] as [number, unknown]));
    if (path === '/api/integrations/google/auth') return send(200, { success: true, data: { url: opts.googleUrl ?? 'https://accounts.google.com/o/oauth2/v2/auth?x=1' } });
    return send(404, {});
  }) as typeof fetch;
  return { deps: { nexusBaseUrl: NEXUS, token: 'jwt', fetcher }, services, calls };
}

const balayage: Svc = { id: 'svc_agence', workspaceId: 'ws_ugm', isActive: true, name: 'Balayage', description: 'Patine comprise', durationMinutes: 120, price: 95, currency: 'EUR', bookingMode: 'FIXED_SLOTS', payment: { mode: 'deposit', depositPercent: 30 }, timezone: 'Europe/Paris', maxAdvanceDays: 45 };
const withAgenda = (id: string) => (d: SiteContent) => ({ ...d, pages: d.pages.map((p) => ({ ...p, sections: p.sections.map((s) => (s.type === 'booking' ? { ...s, settings: { ...s.settings, simplymeetServiceId: id } } : s)) })) });

/** Site du client, publié (version 2), dont les rendez-vous pointent encore vers l'agenda de l'agence (démo transférée puis payée). */
async function paidSite(store: PlatformStore, unlocked = true, agenda = 'svc_agence') {
  const { siteId } = await createSite(store, { workspaceId: 'ws_client', createdBy: 'u_client', preset: PRESETS.salon, name: 'Salon Élise', kind: 'site', baseHost: 'piklo.test' });
  await editDraft(store, 'ws_client', siteId, withAgenda(agenda));
  await publish(store, 'ws_client', siteId);
  await store.transaction(async (tx) => {
    const s = await siteOf(tx, 'ws_client', siteId);
    tx.set('sites', siteId, { ...s, selfServe: { ownerUserId: 'u_client', unlockedAt: unlocked ? '2026-12-20T10:00:00Z' : null } });
  });
  return siteId;
}
const idsOf = async (store: PlatformStore, siteId: string) => {
  const s = (await store.get<Site>('sites', siteId))!;
  return { draft: Array.from(configuredServices(s.draft)), live: Array.from(configuredServices(s.published!.content)), version: s.published!.version };
};

describe('agenda du client après paiement', () => {
  it('le premier clic recrée la prestation de la démo dans son espace et relie le site en ligne ; le second ne crée rien', async () => {
    const store = memoryStore(), siteId = await paidSite(store), n = nexus({ services: [balayage] });
    expect((await prepareAgenda(store, 'ws_client', siteId, n.deps)).created).toBe(1);
    const mine = n.services.filter((s) => s.workspaceId === 'ws_client');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ name: 'Balayage', durationMinutes: 120, price: 95, paymentMode: 'deposit', depositPercent: 30, agenda: 'Agenda principal', maxAdvanceDays: 45 });
    expect(await idsOf(store, siteId)).toEqual({ draft: [mine[0].id], live: [mine[0].id], version: 2 });
    expect((await prepareAgenda(store, 'ws_client', siteId, n.deps)).created).toBe(0);
    expect(n.services).toHaveLength(2);
  });

  it('ne publie pas le brouillon en cours, seulement le lien vers l\'agenda', async () => {
    const store = memoryStore(), siteId = await paidSite(store), n = nexus({ services: [balayage] });
    await editDraft(store, 'ws_client', siteId, (d) => ({ ...d, name: 'Nom pas encore publié' }));
    await prepareAgenda(store, 'ws_client', siteId, n.deps);
    const s = (await store.get<Site>('sites', siteId))!;
    expect(s.draft.name).toBe('Nom pas encore publié');
    expect(s.published!.content.name).toBe('Salon Élise');
  });

  it('agenda de la démo supprimé : un rendez-vous de 30 minutes prend sa place', async () => {
    const store = memoryStore(), siteId = await paidSite(store), n = nexus();
    await prepareAgenda(store, 'ws_client', siteId, n.deps);
    expect(n.services).toHaveLength(1);
    expect(n.services[0]).toMatchObject({ name: 'Rendez-vous — Salon Élise', durationMinutes: 30, price: 0, workspaceId: 'ws_client' });
    expect((await idsOf(store, siteId)).live).toEqual([n.services[0].id]);
  });

  it('page non payée ou module fermé : rien n\'est créé', async () => {
    const store = memoryStore(), locked = await paidSite(store, false), n = nexus({ services: [balayage] });
    await expect(prepareAgenda(store, 'ws_client', locked, n.deps)).rejects.toThrow(/payée/);
    const paid = await paidSite(store), closed = nexus({ open: false });
    await expect(prepareAgenda(store, 'ws_client', paid, closed.deps)).rejects.toThrow(/abonnement/);
    expect(closed.calls.filter((c) => c.method === 'POST')).toEqual([]);
    expect(await agendaView(store, 'ws_client', paid, closed.deps)).toMatchObject({ included: false, services: [] });
  });

  it('tableau de bord : prochains rendez-vous confirmés, dans l\'ordre, et état de Google', async () => {
    const store = memoryStore(), siteId = await paidSite(store);
    const n = nexus({ services: [{ ...balayage, id: 'svc_moi', workspaceId: 'ws_client' }], google: { connected: false, needsReconnect: true, email: 'a@example.test' }, reservations: [
      { id: 'r2', serviceId: 'svc_moi', status: 'confirmed', startTime: { _seconds: Date.parse('2027-01-06T09:00:00Z') / 1000 }, customer: { name: 'Nour' } },
      { id: 'r1', serviceId: 'svc_moi', status: 'confirmed', startTime: '2027-01-05T09:00:00Z', customer: { name: 'Alex' } },
      { id: 'r0', serviceId: 'svc_moi', status: 'confirmed', startTime: '2026-12-01T09:00:00Z', customer: { name: 'Passé' } },
      { id: 'rx', serviceId: 'svc_moi', status: 'cancelled', startTime: '2027-01-05T10:00:00Z', customer: { name: 'Annulé' } },
    ] });
    const v = await agendaView(store, 'ws_client', siteId, n.deps, new Date('2026-12-24T10:00:00Z'));
    expect(v.upcoming.map((r) => [r.id, r.service, r.client])).toEqual([['r1', 'Balayage', 'Alex'], ['r2', 'Balayage', 'Nour']]);
    expect(v.google).toEqual({ connected: false, needsReconnect: true, email: 'a@example.test' });
  });

  it('adresses renvoyées : https, et Google seulement', async () => {
    expect(await openAgendaUrl(nexus().deps, 'ws_client')).toBe('https://simply-meet.test/#entree=abc');
    await expect(openAgendaUrl(nexus({ handoff: [402, {}] }).deps, 'ws_client')).rejects.toThrow(/abonnement/);
    await expect(openAgendaUrl(nexus({ handoff: [200, { data: { url: 'javascript:alert(1)' } }] }).deps, 'ws_client')).rejects.toThrow();
    await expect(googleAgendaUrl(nexus({ googleUrl: 'https://accounts.google.com.example.test/' }).deps, 'ws_client', 'x')).rejects.toThrow();
  });

  it('l\'agence invitée n\'entre pas dans l\'agenda de son client', async () => {
    const store = memoryStore(), siteId = await paidSite(store);
    await store.transaction(async (tx) => { tx.set('shares', `${siteId}__ws_ugm`, { siteId, workspaceId: 'ws_ugm', workspaceName: 'UGM', ownerWorkspaceId: 'ws_client', permission: 'publication', grantedBy: 'u_client', grantedAt: '', updatedAt: '' }); });
    const op = { userId: 'u_ugm', name: 'UGM', email: null, workspaceId: 'ws_ugm', workspaceName: 'UGM', role: 'owner', capabilities: ['read', 'edit', 'publish'], via: 'nexus', label: 'UGM', tier: 'agence' } as Operator;
    expect(await siteAccess(store, op, siteId, 'read', 'agenda')).toMatchObject({ ok: false, status: 403 });
    expect(await siteAccess(store, op, siteId, 'publish', 'agenda')).toMatchObject({ ok: false, status: 403 });
    expect(await siteAccess(store, op, siteId, 'edit', 'draft')).toMatchObject({ ok: true });
  });
});
