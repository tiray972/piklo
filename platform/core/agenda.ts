/**
 * « Mon agenda » : le client d'un site payé ouvre SimplyMeet en un clic, sans se reconnecter, et relie son Google Agenda.
 *
 * Le module Réservations est ouvert par Nexus au paiement (modules de la formule : ./offers.ts). Au premier clic, Piklo
 * prépare le reste avec les droits de la personne connectée :
 *  - les prestations que l'agence avait reliées à la démo appartiennent à l'espace de l'agence : elles sont recréées à
 *    l'identique dans l'espace du client, puis le site (brouillon ET version en ligne) pointe vers les siennes ;
 *  - une section « Prise de rendez-vous » sans agenda reçoit un rendez-vous gratuit de 30 minutes.
 * Rejouable : une prestation déjà présente (même nom, durée et prix) est reprise, jamais créée deux fois.
 */
import { configuredServices } from './booking';
import { nexusRequest, type NexusDeps } from './nexus-client';
import { siteOf, validateContent } from './sites';
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import type { SiteContent } from './types';

/** Copies faites pour un client : une seule personne par défaut, deux prestations ne se chevauchent pas. */
const MAIN_AGENDA = 'Agenda principal';
/** Réglages de réservation repris tels quels. */
const COPIED = ['color', 'minAdvanceHours', 'maxAdvanceDays', 'minDuration', 'maxDuration', 'stepDuration', 'allowGaps', 'minCoveragePercent'];
const NOT_INCLUDED = 'La prise de rendez-vous n\'est pas ouverte sur votre abonnement.';

interface NexusService { id: string; name: string; description?: string; durationMinutes: number; price: number; currency?: string; bookingMode?: string; isActive?: boolean }
type Settings = Record<string, unknown>;

export interface AgendaView {
  /** Le module Réservations est ouvert dans l'espace (formule payée). */
  included: boolean;
  services: { id: string; name: string; durationMinutes: number; price: number; currency: string }[];
  google: { connected: boolean; needsReconnect: boolean; email: string | null };
  upcoming: { id: string; start: string; service: string; client: string }[];
}

/** Date d'une réponse Nexus : ISO, ou Timestamp Firestore sérialisé. */
export function instant(v: unknown): number {
  if (typeof v === 'string' || typeof v === 'number') return new Date(v).getTime();
  const t = v as { seconds?: number; _seconds?: number } | null;
  const s = t?.seconds ?? t?._seconds;
  return typeof s === 'number' ? s * 1000 : NaN;
}

async function ownServices(deps: NexusDeps, workspaceId: string): Promise<NexusService[] | null> {
  const r = await nexusRequest<{ data?: NexusService[] }>(deps, workspaceId, '/api/booking/services', { appId: 'booking' });
  if (r.status === 423 || r.status === 403) return null; // module fermé, ou personne sans accès à l'agenda
  if (!r.ok) throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
  return ((r.data?.data as NexusService[] | undefined) ?? []).filter((s) => s.isActive !== false);
}

/** État affiché dans Piklo : prestations, Google Agenda, prochains rendez-vous. */
export async function agendaView(reader: StoreReader, workspaceId: string, siteId: string, deps: NexusDeps, now = new Date()): Promise<AgendaView> {
  await siteOf(reader, workspaceId, siteId);
  const services = await ownServices(deps, workspaceId);
  const google = { connected: false, needsReconnect: false, email: null as string | null };
  if (!services) return { included: false, services: [], google, upcoming: [] };
  const [g, r] = await Promise.all([
    nexusRequest<{ connected?: boolean; needsReconnect?: boolean; email?: string }>(deps, workspaceId, `/api/integrations/google/status?workspaceId=${encodeURIComponent(workspaceId)}`, { appId: 'booking' }).catch(() => null),
    nexusRequest<{ data?: Record<string, unknown>[] }>(deps, workspaceId, '/api/booking/reservations', { appId: 'booking' }).catch(() => null),
  ]);
  if (g?.ok) Object.assign(google, { connected: g.data?.connected === true, needsReconnect: g.data?.needsReconnect === true, email: g.data?.email ?? null });
  const names = new Map(services.map((s) => [s.id, s.name]));
  const upcoming = ((r?.ok ? r.data?.data : []) as Record<string, unknown>[] ?? [])
    .map((x) => ({ id: String(x.id), at: instant(x.startTime), status: String(x.status), service: names.get(String(x.serviceId)) ?? 'Rendez-vous', client: String((x.customer as { name?: unknown } | undefined)?.name ?? '').slice(0, 80) }))
    .filter((x) => x.status === 'confirmed' && x.at > now.getTime())
    .sort((a, b) => a.at - b.at).slice(0, 5)
    .map(({ at, status: _status, ...x }) => ({ ...x, start: new Date(at).toISOString() }));
  return { included: true, services: services.map((s) => ({ id: s.id, name: s.name, durationMinutes: s.durationMinutes, price: s.price, currency: s.currency ?? 'EUR' })), google, upcoming };
}

/** Remplace les agendas d'un contenu ; `null` = agenda disparu, la section redevient une demande à confirmer. */
export function relink(content: SiteContent, map: Map<string, string | null>, fallback: string | null): SiteContent {
  const swap = (s: Settings): Settings => {
    const id = s.simplymeetServiceId;
    if (typeof id !== 'string' || !map.has(id)) return s;
    return { ...s, simplymeetServiceId: map.get(id) ?? '' };
  };
  return { ...content, pages: content.pages.map((p) => ({ ...p, sections: p.sections.map((sec) => {
    let settings = swap(sec.settings as Settings);
    if (Array.isArray(settings.items)) settings = { ...settings, items: (settings.items as Settings[]).map((it) => (it && typeof it === 'object' ? swap(it) : it)) };
    if (sec.type === 'booking' && fallback && !settings.simplymeetServiceId) settings = { ...settings, simplymeetServiceId: fallback };
    return { ...sec, settings };
  }) })) };
}

/** Prépare l'agenda du site dans l'espace du client. Renvoie le nombre de prestations créées. */
export async function prepareAgenda(store: PlatformStore, workspaceId: string, siteId: string, deps: NexusDeps, now = new Date()) {
  const site = await siteOf(store, workspaceId, siteId);
  if (site.status !== 'active' || (site.selfServe && !site.selfServe.unlockedAt)) throw new PlatformError('CONFLICT', 'L\'agenda s\'ouvre une fois la page payée et en ligne.');
  const own = await ownServices(deps, workspaceId);
  if (!own) throw new PlatformError('FORBIDDEN', NOT_INCLUDED);
  const contents = [site.draft, site.published?.content].filter((c): c is SiteContent => Boolean(c));
  const used = new Set(contents.flatMap((c) => Array.from(configuredServices(c))));
  const map = new Map<string, string | null>();
  let created = 0;

  const ensure = async (body: Record<string, unknown> & { name: string; durationMinutes: number; price: number }) => {
    const same = own.find((s) => s.name === body.name && s.durationMinutes === body.durationMinutes && s.price === body.price);
    if (same) return same.id;
    const r = await nexusRequest<{ data?: { id?: string } }>(deps, workspaceId, '/api/booking/services', { method: 'POST', appId: 'booking', body });
    const id = (r.data?.data as { id?: string } | undefined)?.id;
    if (!r.ok || !id) throw new PlatformError('CONFLICT', 'Une prestation n\'a pas pu être créée dans votre agenda. Réessayez.');
    own.push({ id, name: body.name, durationMinutes: body.durationMinutes, price: body.price });
    created++;
    return id;
  };

  for (const id of Array.from(used)) {
    if (own.some((s) => s.id === id)) continue;
    const r = await nexusRequest<{ data?: Record<string, any> }>(deps, workspaceId, `/api/booking/public/services/${encodeURIComponent(id)}`);
    if (r.status === 404) { map.set(id, null); continue; }
    const s = r.data?.data as Record<string, any> | undefined;
    if (!r.ok || !s) throw new PlatformError('CONFLICT', 'Agenda momentanément indisponible');
    if (s.workspaceId === workspaceId) continue; // prestation du client désactivée : c'est son choix
    const mode = s.payment?.mode as string | undefined;
    map.set(id, await ensure({
      name: String(s.name), description: String(s.description ?? ''), durationMinutes: Number(s.durationMinutes) || 30, price: Number(s.price) || 0,
      currency: String(s.currency || 'EUR'), bookingMode: s.bookingMode === 'FLEXIBLE_RANGE' ? 'FLEXIBLE_RANGE' : 'FIXED_SLOTS',
      ...(mode === 'deposit' || mode === 'on_site' || mode === 'full' ? { paymentMode: mode } : {}),
      ...(mode === 'deposit' ? { depositPercent: s.payment.depositPercent } : {}),
      ...(typeof s.timezone === 'string' ? { timezone: s.timezone } : {}),
      ...Object.fromEntries(COPIED.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])),
      agenda: MAIN_AGENDA, reminderHours: 24,
    }));
  }

  const needsDefault = contents.some((c) => c.pages.some((p) => p.sections.some((s) => {
    const id = (s.settings as Settings).simplymeetServiceId;
    return s.type === 'booking' && (!id || map.get(String(id)) === null);
  })));
  const fallback = needsDefault ? await ensure({
    name: `Rendez-vous — ${site.draft.name}`.slice(0, 100), description: '', durationMinutes: 30, price: 0, currency: 'EUR', bookingMode: 'FIXED_SLOTS',
    minAdvanceHours: 2, maxAdvanceDays: 60, agenda: MAIN_AGENDA, reminderHours: 24,
  }) : null;

  if (map.size || fallback) await store.transaction(async (tx) => {
    const s = await siteOf(tx, workspaceId, siteId);
    s.draft = validateContent(relink(s.draft, map, fallback));
    s.draftRev = (s.draftRev ?? 0) + 1; // un éditeur resté ouvert rechargera avant d'écraser
    // En ligne aussi : seuls les agendas changent, le reste du brouillon n'est pas publié.
    if (s.published) s.published = { ...s.published, content: validateContent(relink(s.published.content, map, fallback)) };
    s.updatedAt = now.toISOString();
    tx.set('sites', siteId, s as unknown as Record<string, unknown>);
  });
  return { created, linked: own.length };
}

/** Https obligatoire ; en développement, 127.0.0.1 aussi (faux Nexus). */
const httpsUrl = (v: unknown) => { try { const u = new URL(String(v)); return u.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && u.hostname === '127.0.0.1') ? u.toString() : null; } catch { return null; } };

/** Adresse d'entrée dans SimplyMeet, déjà connecté (code à usage unique, une minute). */
export async function openAgendaUrl(deps: NexusDeps, workspaceId: string) {
  const r = await nexusRequest<{ data?: { url?: string } }>(deps, workspaceId, '/api/auth/handoff', { method: 'POST', body: { workspaceId, app: 'booking' } });
  if (r.status === 402) throw new PlatformError('FORBIDDEN', NOT_INCLUDED);
  const url = httpsUrl((r.data?.data as { url?: string } | undefined)?.url);
  if (!r.ok || !url) throw new PlatformError('CONFLICT', 'Votre agenda ne s\'ouvre pas pour le moment. Réessayez.');
  return url;
}

/** Écran d'autorisation de Google ; retour sur la page « Mon agenda » de Piklo. */
export async function googleAgendaUrl(deps: NexusDeps, workspaceId: string, returnTo: string) {
  const r = await nexusRequest<{ data?: { url?: string } }>(deps, workspaceId, '/api/integrations/google/auth', { method: 'POST', appId: 'booking', body: { workspaceId, returnTo } });
  const url = httpsUrl((r.data?.data as { url?: string } | undefined)?.url);
  if (!r.ok || !url || new URL(url).hostname !== 'accounts.google.com') throw new PlatformError('CONFLICT', 'Google Agenda ne répond pas pour le moment. Réessayez.');
  return url;
}
