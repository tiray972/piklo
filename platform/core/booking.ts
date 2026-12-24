/**
 * Rendez-vous fermes SimplyMeet (lot 8, E1) : la section « Prise de rendez-vous » d'un site peut afficher les vrais
 * créneaux d'un service SimplyMeet (module Réservations de Nexus) et réserver directement.
 *
 *  - Le service doit appartenir au workspace du site et être choisi dans le contenu PUBLIÉ du site
 *    (`booking.simplymeetServiceId`) : un visiteur ne peut pas réserver sur un autre service en changeant l'id.
 *  - Créneaux fixes et gratuits : réservation depuis le site (Nexus confirme et envoie les e-mails client + prestataire).
 *  - Acompte ou paiement en ligne : le créneau est retenu 30 minutes, le visiteur paie sur la page Stripe du prestataire et
 *    revient sur le site, qui vérifie le paiement auprès de Nexus avant d'annoncer le rendez-vous confirmé.
 *    Sans la clé partagée avec Nexus (`PIKLO_BRIDGE_SECRET`), et pour une plage libre : bouton vers SimplyMeet.
 *  - Chaque réservation devient aussi une demande « rendez-vous » du site (visible dans Piklo, envoyée au CRM).
 *  - Les appels passent par le serveur de Piklo (pas de CORS à ouvrir côté Nexus pour chaque domaine de client).
 */
import { createHash, randomUUID } from 'node:crypto';
import { deliverLead, type Lead } from './leads';
import { PlatformError, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { PlatformEvent, Site, SiteContent } from './types';

export const SERVICE_ID = /^[A-Za-z0-9_-]{4,80}$/;
export const simplyMeetUrl = () => (process.env.PIKLO_SIMPLYMEET_URL || 'https://simply-meet.vercel.app').replace(/\/$/, '');

export interface BookingDeps {
  nexusBaseUrl: string; fetcher?: typeof fetch;
  /** Clé partagée avec Nexus : Piklo s'identifie, et la limite de débit s'applique par visiteur et non à tout Piklo. */
  bridgeSecret?: string; visitor?: string;
}
export interface PaymentView { mode: 'free' | 'full' | 'deposit' | 'on_site'; total: number; dueNow: number; balance: number }
export interface ServiceView { id: string; name: string; description?: string; durationMinutes: number; price: number; currency: string; bookingMode: 'FIXED_SLOTS' | 'FLEXIBLE_RANGE'; payment: PaymentView; timezone: string }
/** `time` : heure de début dans le fuseau du service (HH:MM), affichée telle quelle (même heure que la confirmation). */
export interface SlotView { id: string; start: string; end: string; time: string; spots: number }
export type Availability =
  | { mode: 'slots'; service: ServiceView; days: { date: string; slots: SlotView[] }[] }
  | { mode: 'external'; service: ServiceView; url: string; reason: 'paid' | 'flexible' };

const TZ = 'Europe/Paris';
const MAX_DAYS = 21, MAX_SLOTS = 120;

function bridgeHeaders(deps: BookingDeps): Record<string, string> {
  if (!deps.bridgeSecret || !deps.visitor) return {};
  return { 'x-piklo-bridge': `Bearer ${deps.bridgeSecret}`, 'x-piklo-visitor': createHash('sha256').update(`${deps.bridgeSecret}:${deps.visitor}`).digest('hex').slice(0, 32) };
}

async function nexusGet<T>(deps: BookingDeps, path: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await (deps.fetcher ?? fetch)(`${deps.nexusBaseUrl.replace(/\/$/, '')}${path}`, { headers: bridgeHeaders(deps), signal: AbortSignal.timeout(8000), cache: 'no-store' });
    return { status: res.status, data: await res.json().catch(() => null) as T | null };
  } catch {
    throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
  }
}

/** Paiement calculé par Nexus ; ancien Nexus sans ce champ : prix > 0 = paiement total. */
function paymentOf(s: Record<string, unknown>): PaymentView {
  const p = s.payment as Partial<PaymentView> | undefined, price = Number(s.price) || 0;
  if (p && ['free', 'full', 'deposit', 'on_site'].includes(String(p.mode))) return { mode: p.mode!, total: Number(p.total) || 0, dueNow: Number(p.dueNow) || 0, balance: Number(p.balance) || 0 };
  return price > 0 ? { mode: 'full', total: price, dueNow: price, balance: 0 } : { mode: 'free', total: 0, dueNow: 0, balance: 0 };
}
function zoneOf(v: unknown) { try { return new Intl.DateTimeFormat('fr-FR', { timeZone: String(v || TZ) }).resolvedOptions().timeZone; } catch { return TZ; } }
export const amount = (n: number, currency: string) => { try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(n).replace(/[\u00a0\u202f]/g, ' '); } catch { return `${n} ${currency}`; } };

const toView = (s: Record<string, unknown>): ServiceView => ({
  id: String(s.id), name: String(s.name || 'Rendez-vous'), ...(s.description ? { description: String(s.description).slice(0, 300) } : {}),
  durationMinutes: Number(s.durationMinutes) || 30, price: Number(s.price) || 0, currency: String(s.currency || 'EUR'),
  bookingMode: s.bookingMode === 'FLEXIBLE_RANGE' ? 'FLEXIBLE_RANGE' : 'FIXED_SLOTS',
  payment: paymentOf(s), timezone: zoneOf(s.timezone),
});

/** Services de réservation actifs du workspace (choix dans l'éditeur). */
export async function listBookingServices(workspaceId: string, deps: BookingDeps) {
  const r = await nexusGet<{ data?: Record<string, unknown>[] }>(deps, `/api/booking/public/services?workspaceId=${encodeURIComponent(workspaceId)}`);
  if (r.status !== 200) throw new PlatformError('CONFLICT', `Services SimplyMeet illisibles (${r.status})`);
  return (r.data?.data || []).filter((s) => s.workspaceId === workspaceId && s.isActive !== false).map(toView);
}

/** Services choisis dans le contenu publié du site. */
export function configuredServices(content: SiteContent | undefined) {
  const ids = new Set<string>();
  const add = (id: unknown) => { if (typeof id === 'string' && SERVICE_ID.test(id)) ids.add(id); };
  for (const page of content?.pages ?? []) for (const s of page.sections) {
    add(s.settings.simplymeetServiceId);
    // Carte des prestations, équipe : un agenda par ligne.
    if (Array.isArray(s.settings.items)) for (const it of s.settings.items as Record<string, unknown>[]) add(it?.simplymeetServiceId);
  }
  return ids;
}

async function checkedService(reader: StoreReader, siteId: string, serviceId: string, deps: BookingDeps) {
  const site = await reader.get<Site>('sites', siteId);
  if (!site || (site.status !== 'active' && site.status !== 'demo')) throw new PlatformError('NOT_FOUND', 'Site introuvable');
  if (!SERVICE_ID.test(serviceId) || !configuredServices(site.published?.content).has(serviceId)) throw new PlatformError('NOT_FOUND', 'Agenda introuvable sur ce site');
  const r = await nexusGet<{ data?: Record<string, unknown> }>(deps, `/api/booking/public/services/${encodeURIComponent(serviceId)}`);
  const s = r.data?.data;
  if (r.status !== 200 || !s || s.isActive === false) throw new PlatformError('NOT_FOUND', 'Agenda indisponible');
  if (s.workspaceId !== site.workspaceId) throw new PlatformError('FORBIDDEN', 'Agenda d\'un autre workspace');
  return { site, service: toView(s), workspaceId: site.workspaceId };
}

/** Jour (AAAA-MM-JJ) et heure (HH:MM) d'un instant, dans un fuseau (Paris par défaut). */
export function parisParts(iso: string, timeZone: string = TZ) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Créneaux libres d'un service (créneaux fixes et gratuits) ou lien vers SimplyMeet (payant, plage libre). */
export async function bookingAvailability(reader: StoreReader, siteId: string, serviceId: string, deps: BookingDeps, now = new Date()): Promise<Availability> {
  const { site, service } = await checkedService(reader, siteId, serviceId, deps);
  const paidElsewhere = service.payment.dueNow > 0 && !deps.bridgeSecret && site.status !== 'demo';
  if (paidElsewhere || service.bookingMode === 'FLEXIBLE_RANGE') {
    return { mode: 'external', service, url: `${simplyMeetUrl()}/service/${encodeURIComponent(service.id)}`, reason: paidElsewhere ? 'paid' : 'flexible' };
  }
  const r = await nexusGet<{ availability?: { slots?: { id: string; startTime: string; endTime: string; availableSpots?: number }[] }[] }>(deps, `/api/booking/public/services/${encodeURIComponent(serviceId)}/availability`);
  if (r.status !== 200) throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
  const byDay = new Map<string, SlotView[]>();
  let count = 0;
  const slots = (r.data?.availability || []).flatMap((d) => d.slots || [])
    .filter((s) => SERVICE_ID.test(String(s.id)) && Date.parse(s.startTime) > now.getTime() + 15 * 60_000 && (s.availableSpots ?? 1) > 0)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  for (const s of slots) {
    const { date, time } = parisParts(s.startTime, service.timezone);
    if (!byDay.has(date) && byDay.size >= MAX_DAYS) break;
    if (count++ >= MAX_SLOTS) break;
    byDay.set(date, [...(byDay.get(date) || []), { id: s.id, start: new Date(s.startTime).toISOString(), end: new Date(s.endTime).toISOString(), time, spots: s.availableSpots ?? 1 }]);
  }
  return { mode: 'slots', service, days: [...byDay].map(([date, list]) => ({ date, slots: list })) };
}

export interface ReserveInput { serviceId?: unknown; slotId?: unknown; name?: unknown; email?: unknown; phone?: unknown; notes?: unknown; page?: unknown; /** Adresse du site telle que le visiteur l'a ouverte (posée par le serveur). */ returnBase?: string }

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || undefined;
const sitePath = (v: unknown) => { const p = clip(v, 300)?.split(/[?#]/)[0]; return p && /^\/(?![/\\])/.test(p) ? p : undefined; };

interface Booked { serviceId: string; service: string; date: string; time: string; name: string; email: string; phone?: string; notes?: string; page?: string; reservationId: string; paid?: string; balance?: string }
/** Réservation en attente de paiement : gardée sous le site, retrouvée par la session Stripe au retour du visiteur. */
export interface PendingBooking extends Booked { createdAt: string; leadId?: string }
const BOOKINGS = (siteId: string) => siteCol(siteId, 'bookings');
export const SESSION_ID = /^cs_(test_|live_)?[A-Za-z0-9_]{8,200}$/;

async function nexusPost<T>(deps: BookingDeps, path: string, body: unknown): Promise<{ status: number; ok: boolean; data: T | null }> {
  let res: Response;
  try {
    res = await (deps.fetcher ?? fetch)(`${deps.nexusBaseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...bridgeHeaders(deps) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new PlatformError('CONFLICT', 'Réservation momentanément impossible, réessayez');
  }
  if (res.status === 409) {
    const code = (await res.json().catch(() => null) as { code?: string } | null)?.code;
    if (code === 'STRIPE_CONNECT_NOT_READY') throw new PlatformError('CONFLICT', 'Le paiement en ligne n\'est pas encore activé : contactez-nous pour réserver');
    throw new PlatformError('CONFLICT', 'Ce créneau vient d\'être pris, choisissez-en un autre');
  }
  if (res.status === 429) throw new PlatformError('CONFLICT', 'Beaucoup de réservations en ce moment : réessayez dans quelques minutes');
  if (res.status === 422 || res.status === 400) throw new PlatformError('INVALID', 'Créneau refusé par l\'agenda (délai de réservation)');
  return { status: res.status, ok: res.ok, data: await res.json().catch(() => null) as T | null };
}

/** Enregistre la demande « rendez-vous » confirmée du site (visible dans Piklo, envoyée ensuite au CRM). */
function writeLead(tx: StoreTx, siteId: string, workspaceId: string, b: Booked, now: Date): Lead {
  const lead: Lead = JSON.parse(JSON.stringify({
    id: `dem_${randomUUID().replace(/-/g, '').slice(0, 16)}`, siteId, form: 'rendez-vous', createdAt: now.toISOString(),
    name: b.name, email: b.email, phone: b.phone, message: b.notes, page: b.page, utm: {},
    appointment: { date: b.date, time: b.time, motif: b.service.slice(0, 80), confirmed: true, reservationId: b.reservationId.slice(0, 80), paid: b.paid, balance: b.balance },
    status: 'pending', attempts: 0, lastError: null, contactId: null, sentAt: null,
  }));
  tx.set(siteCol(siteId, 'leads'), lead.id, lead as unknown as Record<string, unknown>);
  tx.set('events', `evt_${randomUUID().replace(/-/g, '').slice(0, 16)}`, { type: 'booking.reserved', workspaceId, siteId, data: { leadId: lead.id, serviceId: b.serviceId }, at: now.toISOString() } satisfies PlatformEvent as unknown as Record<string, unknown>);
  return lead;
}

/**
 * Réserve un créneau fixe dans SimplyMeet. Rien à payer en ligne : réservation ferme et demande « rendez-vous » envoyée au
 * CRM. Acompte ou paiement : créneau retenu et adresse de la page de paiement (`checkoutUrl`). Démo : réponse simulée.
 */
export async function reserveSlot(store: PlatformStore, siteId: string, input: ReserveInput, deps: BookingDeps, now = new Date()) {
  const name = clip(input.name, 120), email = clip(input.email, 200)?.toLowerCase(), phone = clip(input.phone, 40), notes = clip(input.notes, 1000);
  if (!name) throw new PlatformError('INVALID', 'Nom obligatoire');
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'E-mail valide obligatoire (la confirmation y est envoyée)');
  if (phone && !/^[+0-9 ().-]{4,40}$/.test(phone)) throw new PlatformError('INVALID', 'Téléphone invalide');
  const serviceId = String(input.serviceId || ''), slotId = String(input.slotId || '');
  const avail = await bookingAvailability(store, siteId, serviceId, deps, now);
  if (avail.mode !== 'slots') throw new PlatformError('INVALID', 'Ce service se réserve sur la page SimplyMeet');
  const slot = avail.days.flatMap((d) => d.slots).find((s) => s.id === slotId);
  if (!slot) throw new PlatformError('CONFLICT', 'Ce créneau n\'est plus disponible, choisissez-en un autre');
  const { site, workspaceId } = await checkedService(store, siteId, serviceId, deps);
  const { service } = avail, when = parisParts(slot.start, service.timezone);
  if (site.status === 'demo') return { simulated: true as const, date: when.date, time: when.time, service: service.name };

  const page = sitePath(input.page);
  const body = { serviceId, workspaceId, slotId, clientName: name, clientEmail: email, clientPhone: phone, notes, quantity: 1 };
  const booked = { serviceId, service: service.name, date: when.date, time: when.time, name, email, phone, notes, page };

  if (service.payment.dueNow > 0) {
    if (!input.returnBase) throw new PlatformError('CONFLICT', 'Paiement indisponible pour le moment');
    const back = `${input.returnBase.replace(/\/$/, '')}${page && page !== '/' ? page : ''}`;
    const r = await nexusPost<{ data?: { url?: string; checkoutSessionId?: string; reservationId?: string } }>(deps, '/api/booking/public/checkout', { ...body, successUrl: back, cancelUrl: back });
    const out = r.data?.data;
    if (!r.ok || !out?.url || !/^https:\/\//.test(out.url) || !SESSION_ID.test(String(out.checkoutSessionId))) throw new PlatformError('CONFLICT', 'Paiement impossible pour le moment');
    const pending: PendingBooking = JSON.parse(JSON.stringify({
      ...booked, reservationId: String(out.reservationId || ''), createdAt: now.toISOString(),
      paid: amount(service.payment.dueNow, service.currency), balance: service.payment.balance > 0 ? amount(service.payment.balance, service.currency) : undefined,
    }));
    await store.transaction(async (tx) => { tx.set(BOOKINGS(siteId), String(out.checkoutSessionId), pending as unknown as Record<string, unknown>); });
    return { simulated: false as const, checkoutUrl: out.url, date: when.date, time: when.time, service: service.name };
  }

  const r = await nexusPost<{ reservationId?: string }>(deps, '/api/booking/public/reserve', body);
  const reservationId = r.data?.reservationId;
  if (!r.ok || !reservationId) throw new PlatformError('CONFLICT', 'Réservation impossible pour le moment');
  const balance = service.payment.balance > 0 ? amount(service.payment.balance, service.currency) : undefined;
  const lead = await store.transaction(async (tx) => writeLead(tx, siteId, workspaceId, { ...booked, reservationId: String(reservationId), balance }, now));
  return { simulated: false as const, date: when.date, time: when.time, service: service.name, leadId: lead.id, deliver: () => deliverLead(store, siteId, lead.id, deps) };
}

/**
 * Retour de la page de paiement : Nexus vérifie la session auprès de Stripe. Le rendez-vous n'est annoncé confirmé que si
 * Nexus le dit ; la demande du site n'est créée qu'une fois, même si le visiteur recharge la page.
 */
export async function paidBookingStatus(store: PlatformStore, siteId: string, sessionId: string, deps: BookingDeps, now = new Date()) {
  if (!SESSION_ID.test(sessionId)) throw new PlatformError('INVALID', 'Paiement inconnu');
  const [site, pending] = await Promise.all([store.get<Site>('sites', siteId), store.get<PendingBooking>(BOOKINGS(siteId), sessionId)]);
  if (!site || !pending) throw new PlatformError('NOT_FOUND', 'Paiement inconnu sur ce site');
  const view = { service: pending.service, date: pending.date, time: pending.time, paid: pending.paid, balance: pending.balance };
  if (pending.leadId) return { state: 'confirmed' as const, ...view };
  const r = await nexusGet<{ data?: { confirmed?: boolean; paymentStatus?: string; reservationStatus?: string } }>(deps, `/api/booking/public/checkout/status?sessionId=${encodeURIComponent(sessionId)}&serviceId=${encodeURIComponent(pending.serviceId)}`);
  if (r.status !== 200 || !r.data?.data?.confirmed) {
    return { state: r.data?.data?.reservationStatus === 'cancelled' ? 'cancelled' as const : 'pending' as const, ...view };
  }
  const lead = await store.transaction(async (tx) => {
    const fresh = await tx.get<PendingBooking>(BOOKINGS(siteId), sessionId);
    if (!fresh || fresh.leadId) return null;
    const created = writeLead(tx, siteId, site.workspaceId, fresh, now);
    tx.set(BOOKINGS(siteId), sessionId, { ...fresh, leadId: created.id } as unknown as Record<string, unknown>);
    return created;
  });
  return { state: 'confirmed' as const, ...view, ...(lead ? { deliver: () => deliverLead(store, siteId, lead.id, deps) } : {}) };
}
