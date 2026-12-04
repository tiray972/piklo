/**
 * Rendez-vous fermes SimplyMeet (lot 8, E1) : la section « Prise de rendez-vous » d'un site peut afficher les vrais
 * créneaux d'un service SimplyMeet (module Réservations de Nexus) et réserver directement.
 *
 *  - Le service doit appartenir au workspace du site et être choisi dans le contenu PUBLIÉ du site
 *    (`booking.simplymeetServiceId`) : un visiteur ne peut pas réserver sur un autre service en changeant l'id.
 *  - Créneaux fixes et gratuits : réservation depuis le site (Nexus confirme et envoie les e-mails client + prestataire).
 *    Service payant (acompte Stripe) ou à plage libre : bouton vers la page de réservation SimplyMeet du service.
 *  - Chaque réservation devient aussi une demande « rendez-vous » du site (visible dans Piklo, envoyée au CRM).
 *  - Les appels passent par le serveur de Piklo (pas de CORS à ouvrir côté Nexus pour chaque domaine de client).
 */
import { randomUUID } from 'node:crypto';
import { deliverLead, type Lead } from './leads';
import { PlatformError, siteCol, type PlatformStore, type StoreReader } from './store';
import type { PlatformEvent, Site, SiteContent } from './types';

export const SERVICE_ID = /^[A-Za-z0-9_-]{4,80}$/;
export const simplyMeetUrl = () => (process.env.PIKLO_SIMPLYMEET_URL || 'https://simply-meet.vercel.app').replace(/\/$/, '');

export interface BookingDeps { nexusBaseUrl: string; fetcher?: typeof fetch }
export interface ServiceView { id: string; name: string; description?: string; durationMinutes: number; price: number; currency: string; bookingMode: 'FIXED_SLOTS' | 'FLEXIBLE_RANGE' }
/** `time` : heure de début à Paris (HH:MM), affichée telle quelle (même heure que la confirmation). */
export interface SlotView { id: string; start: string; end: string; time: string; spots: number }
export type Availability =
  | { mode: 'slots'; service: ServiceView; days: { date: string; slots: SlotView[] }[] }
  | { mode: 'external'; service: ServiceView; url: string; reason: 'paid' | 'flexible' };

const TZ = 'Europe/Paris';
const MAX_DAYS = 21, MAX_SLOTS = 120;

async function nexusGet<T>(deps: BookingDeps, path: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await (deps.fetcher ?? fetch)(`${deps.nexusBaseUrl.replace(/\/$/, '')}${path}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    return { status: res.status, data: await res.json().catch(() => null) as T | null };
  } catch {
    throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
  }
}

const toView = (s: Record<string, unknown>): ServiceView => ({
  id: String(s.id), name: String(s.name || 'Rendez-vous'), ...(s.description ? { description: String(s.description).slice(0, 300) } : {}),
  durationMinutes: Number(s.durationMinutes) || 30, price: Number(s.price) || 0, currency: String(s.currency || 'EUR'),
  bookingMode: s.bookingMode === 'FLEXIBLE_RANGE' ? 'FLEXIBLE_RANGE' : 'FIXED_SLOTS',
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
  for (const page of content?.pages ?? []) for (const s of page.sections) {
    const id = s.type === 'booking' ? String(s.settings.simplymeetServiceId || '') : '';
    if (SERVICE_ID.test(id)) ids.add(id);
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

/** Jour (AAAA-MM-JJ) et heure (HH:MM) d'un instant, à Paris. */
export function parisParts(iso: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Créneaux libres d'un service (créneaux fixes et gratuits) ou lien vers SimplyMeet (payant, plage libre). */
export async function bookingAvailability(reader: StoreReader, siteId: string, serviceId: string, deps: BookingDeps, now = new Date()): Promise<Availability> {
  const { service } = await checkedService(reader, siteId, serviceId, deps);
  if (service.price > 0 || service.bookingMode === 'FLEXIBLE_RANGE') {
    return { mode: 'external', service, url: `${simplyMeetUrl()}/service/${encodeURIComponent(service.id)}`, reason: service.price > 0 ? 'paid' : 'flexible' };
  }
  const r = await nexusGet<{ availability?: { slots?: { id: string; startTime: string; endTime: string; availableSpots?: number }[] }[] }>(deps, `/api/booking/public/services/${encodeURIComponent(serviceId)}/availability`);
  if (r.status !== 200) throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
  const byDay = new Map<string, SlotView[]>();
  let count = 0;
  const slots = (r.data?.availability || []).flatMap((d) => d.slots || [])
    .filter((s) => SERVICE_ID.test(String(s.id)) && Date.parse(s.startTime) > now.getTime() + 15 * 60_000 && (s.availableSpots ?? 1) > 0)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  for (const s of slots) {
    const { date, time } = parisParts(s.startTime);
    if (!byDay.has(date) && byDay.size >= MAX_DAYS) break;
    if (count++ >= MAX_SLOTS) break;
    byDay.set(date, [...(byDay.get(date) || []), { id: s.id, start: new Date(s.startTime).toISOString(), end: new Date(s.endTime).toISOString(), time, spots: s.availableSpots ?? 1 }]);
  }
  return { mode: 'slots', service, days: [...byDay].map(([date, list]) => ({ date, slots: list })) };
}

export interface ReserveInput { serviceId?: unknown; slotId?: unknown; name?: unknown; email?: unknown; phone?: unknown; notes?: unknown; page?: unknown }

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || undefined;

/**
 * Réserve un créneau fixe et gratuit dans SimplyMeet, puis enregistre la demande « rendez-vous » du site (confirmée)
 * et l'envoie au CRM. Démo : rien n'est réservé (réponse simulée).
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
  const when = parisParts(slot.start);
  if (site.status === 'demo') return { simulated: true, date: when.date, time: when.time, service: avail.service.name };

  let res: Response;
  try {
    res = await (deps.fetcher ?? fetch)(`${deps.nexusBaseUrl.replace(/\/$/, '')}/api/booking/public/reserve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId, workspaceId, slotId, clientName: name, clientEmail: email, clientPhone: phone, notes, quantity: 1 }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PlatformError('CONFLICT', 'Réservation momentanément impossible, réessayez');
  }
  const data = await res.json().catch(() => null) as { reservationId?: string; error?: string } | null;
  if (res.status === 409) throw new PlatformError('CONFLICT', 'Ce créneau vient d\'être pris, choisissez-en un autre');
  if (res.status === 429) throw new PlatformError('CONFLICT', 'Beaucoup de réservations en ce moment : réessayez dans quelques minutes');
  if (res.status === 422 || res.status === 400) throw new PlatformError('INVALID', 'Créneau refusé par l\'agenda (délai de réservation)');
  if (!res.ok || !data?.reservationId) throw new PlatformError('CONFLICT', 'Réservation impossible pour le moment');

  const lead = await store.transaction(async (tx) => {
    const page = clip(input.page, 300);
    const lead: Lead = JSON.parse(JSON.stringify({
      id: `dem_${randomUUID().replace(/-/g, '').slice(0, 16)}`, siteId, form: 'rendez-vous', createdAt: now.toISOString(),
      name, email, phone, message: notes, page: page && page.startsWith('/') ? page.split('?')[0] : undefined, utm: {},
      appointment: { date: when.date, time: when.time, motif: avail.service.name.slice(0, 80), confirmed: true, reservationId: String(data.reservationId).slice(0, 80) },
      status: 'pending', attempts: 0, lastError: null, contactId: null, sentAt: null,
    }));
    tx.set(siteCol(siteId, 'leads'), lead.id, lead as unknown as Record<string, unknown>);
    tx.set('events', `evt_${randomUUID().replace(/-/g, '').slice(0, 16)}`, { type: 'booking.reserved', workspaceId, siteId, data: { leadId: lead.id, serviceId }, at: now.toISOString() } satisfies PlatformEvent as unknown as Record<string, unknown>);
    return lead;
  });
  return { simulated: false, date: when.date, time: when.time, service: avail.service.name, leadId: lead.id, deliver: () => deliverLead(store, siteId, lead.id, deps) };
}
