/**
 * Demandes des visiteurs (formulaire de contact, demande sur un bien) et envoi au CRM Nexus.
 *
 *  - La demande est d'abord enregistrée sous son site (`sites/<siteId>/leads`) : le formulaire répond toujours, même si
 *    Nexus est indisponible ; l'envoi peut être relancé.
 *  - L'envoi passe par l'entrée de Nexus `POST /api/inbound/leads` (même contrat que les sites Gustave actuels,
 *    `plugins/property-engine/server/site-crm.ts`) avec la clé d'entrée du site (`nxk_…`, portée `inbound.leads`).
 *  - Le workspace de destination est TOUJOURS celui du site (vérifié à la connexion par Nexus) : un site du workspace
 *    Gustave ne peut pas envoyer dans le CRM d'UGM, quelle que soit la clé collée.
 *  - `externalId = piklo:<siteId>:<leadId>` : un renvoi ne crée pas de second contact (anti-doublon de Nexus).
 *  - Démo : la demande est enregistrée comme « simulée », jamais envoyée.
 */
import { randomUUID } from 'node:crypto';
import { siteOf } from './sites';
import { publishedPropertyOf } from './properties';
import { normalizeHost } from './hosts';
import { createInboundKey, revokeInboundKey } from './nexus-client';
import { PlatformError, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { Domain, PlatformEvent, Site } from './types';

export type LeadStatus = 'pending' | 'sent' | 'simulated';
export type LeadForm = 'contact' | 'annonce' | 'newsletter' | 'rendez-vous';

/** Créneau demandé (section « Prise de rendez-vous ») : une DEMANDE à confirmer par l'équipe, pas une réservation ferme. */
export interface Appointment {
  motif?: string; date: string; slot?: 'matin' | 'midi' | 'apres-midi' | 'soir';
  /** Réservation ferme SimplyMeet (heure de Paris HH:MM, id de réservation Nexus). */
  time?: string; confirmed?: boolean; reservationId?: string;
  /** Paiement en ligne reçu pour réserver (acompte ou total) et reste à régler sur place, en texte (« 13,50 € »). */
  paid?: string; balance?: string;
}
const SLOT_LABELS: Record<string, string> = { matin: 'Matin', midi: 'Midi', 'apres-midi': 'Après-midi', soir: 'Soir' };

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;

export interface Lead {
  id: string;
  siteId: string;
  form: LeadForm;
  createdAt: string;
  name: string;
  email?: string;
  phone?: string;
  message?: string;
  /** Bien concerné (copie au moment de la demande). */
  property?: { id: string; slug: string; title: string; reference?: string };
  /** Rendez-vous demandé (formulaire « rendez-vous »). */
  appointment?: Appointment;
  /** Chemin de la page d'origine sur le site (sans domaine ni paramètres). */
  page?: string;
  utm: Utm;
  status: LeadStatus;
  attempts: number;
  lastError?: string | null;
  contactId?: string | null;
  sentAt?: string | null;
}

/** Connexion du site au CRM : document privé, jamais servi au public ni renvoyé en clair à l'opérateur. */
export interface CrmConnection {
  /** Workspace Nexus de destination = workspace propriétaire du site (forcé). */
  workspaceId: string;
  /** Source posée sur les contacts (nom d'hôte du site, comme les sites Gustave). */
  source: string;
  apiKey: string;
  keyMasked: string;
  connectedAt: string;
  connectedBy: string;
  /** Clé créée par Piklo pour ce site (et non collée) : elle peut être révoquée avec lui. */
  auto?: true;
}

const LEADS = (siteId: string) => siteCol(siteId, 'leads');
const PRIVATE = (siteId: string) => siteCol(siteId, 'private');
const CRM_DOC = 'crm';
const nowIso = (now: Date) => now.toISOString();
const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, '').slice(0, 16)}`;
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || undefined;

function emit(tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) {
  tx.set('events', newId('evt_'), { ...event, at: nowIso(now) });
}

// ─── Connexion au CRM (opérateur) ───────────────────────────────────────────

const KEY_RE = /^[A-Za-z0-9_-]{16,200}$/;
const mask = (key: string) => `${key.slice(0, 8)}••••${key.slice(-4)}`;

async function canonicalHost(reader: StoreReader, siteId: string) {
  const domains = await reader.find<Domain>('domains', 'siteId', siteId, 20);
  return (domains.find((d) => d.canonical && d.status === 'verified') ?? domains.find((d) => d.status === 'verified'))?.hostname ?? null;
}

/**
 * Enregistre la clé d'entrée Nexus du site (créée dans le CRM : Réglages → API, portée « inbound.leads », de
 * préférence limitée à la source du site). La clé n'est jamais renvoyée : seulement son masque.
 */
export async function connectCrm(store: PlatformStore, workspaceId: string, siteId: string, input: { apiKey: string; source?: string; auto?: true }, by: string, now = new Date()) {
  const apiKey = String(input.apiKey || '').trim();
  if (!KEY_RE.test(apiKey)) throw new PlatformError('INVALID', 'Clé d\'entrée Nexus invalide (attendu : nxk_…)');
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    const host = await canonicalHost(tx, siteId);
    const source = (normalizeHost(String(input.source || '')) || host || '').replace(/:\d+$/, '');
    if (!source) throw new PlatformError('INVALID', 'Source introuvable : le site n\'a pas d\'adresse vérifiée');
    const connection: CrmConnection = { workspaceId: site.workspaceId, source, apiKey, keyMasked: mask(apiKey), connectedAt: nowIso(now), connectedBy: by, ...(input.auto && { auto: true as const }) };
    tx.set(PRIVATE(siteId), CRM_DOC, connection as unknown as Record<string, unknown>);
    emit(tx, { type: 'crm.connected', workspaceId, siteId, data: { source } }, now);
    return crmView(connection);
  });
}

/**
 * Connexion en un clic : Piklo crée, au nom de l'opérateur (son jeton Nexus), une clé d'entrée dédiée au site dans le
 * workspace Nexus du site (POST /api/workspace/api-keys, portée « inbound.leads », rôle admin requis côté Nexus), puis
 * l'enregistre comme pour une clé collée. La clé brute ne transite que de serveur à serveur.
 */
export async function autoConnectCrm(store: PlatformStore, workspaceId: string, siteId: string, deps: { nexusBaseUrl: string; token: string; by: string; fetcher?: typeof fetch }) {
  const site = await siteOf(store, workspaceId, siteId);
  const previous = await store.get<CrmConnection>(PRIVATE(siteId), CRM_DOC);
  const apiKey = await createInboundKey(deps, workspaceId, `Piklo — ${site.draft.name}`);
  const view = await connectCrm(store, workspaceId, siteId, { apiKey, auto: true }, deps.by);
  // La nouvelle clé est en place : l'ancienne ne sert plus à rien.
  if (previous?.auto) await revokeInboundKey(deps, previous);
  return view;
}

/** Demandes encore en attente d'envoi (à renvoyer après une connexion ou une panne). */
export async function pendingLeadIds(reader: StoreReader, siteId: string) {
  return (await reader.find<Lead>(LEADS(siteId), 'status', 'pending', 200)).filter((l) => l.siteId === siteId).map((l) => l.id);
}

export async function disconnectCrm(store: PlatformStore, workspaceId: string, siteId: string, deps?: { nexusBaseUrl: string; fetcher?: typeof fetch }) {
  const previous = await store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    const c = await tx.get<CrmConnection>(PRIVATE(siteId), CRM_DOC);
    tx.delete(PRIVATE(siteId), CRM_DOC);
    return c;
  });
  // Une clé collée à la main peut servir ailleurs : seule celle que Piklo a créée est révoquée.
  const revoked = previous?.auto && deps ? await revokeInboundKey(deps, previous) : null;
  return { connected: false, ...(revoked !== null && { keyRevoked: revoked }) };
}

const crmView = (c: CrmConnection | null) => (c
  ? { connected: true, workspaceId: c.workspaceId, source: c.source, keyMasked: c.keyMasked, connectedAt: c.connectedAt }
  : { connected: false as const });

export async function crmStatus(reader: StoreReader, workspaceId: string, siteId: string) {
  await siteOf(reader, workspaceId, siteId);
  return crmView(await reader.get<CrmConnection>(PRIVATE(siteId), CRM_DOC));
}

// ─── Demande d'un visiteur (siteId issu du nom d'hôte) ──────────────────────

export interface LeadInput {
  name?: unknown; email?: unknown; phone?: unknown; message?: unknown;
  propertyId?: unknown; page?: unknown; utm?: unknown;
  /** « newsletter » : inscription (e-mail seul) ; « rendez-vous » : demande de créneau ; sinon contact ou demande sur un bien. */
  kind?: unknown;
  appointment?: unknown;
}

/** Valide un créneau demandé : date AAAA-MM-JJ entre aujourd'hui et +180 jours, créneau et motif fermés/courts. */
export function parseAppointment(raw: unknown, now = new Date()): Appointment {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const date = String(a.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`))) throw new PlatformError('INVALID', 'Date du rendez-vous invalide');
  const today = now.toISOString().slice(0, 10);
  const max = new Date(now.getTime() + 180 * 86_400_000).toISOString().slice(0, 10);
  if (date < today || date > max) throw new PlatformError('INVALID', 'Date du rendez-vous hors période (aujourd\'hui à 6 mois)');
  const slot = a.slot == null || a.slot === '' ? undefined : String(a.slot);
  if (slot && !SLOT_LABELS[slot]) throw new PlatformError('INVALID', 'Créneau inconnu');
  const motif = clip(a.motif, 80);
  return JSON.parse(JSON.stringify({ motif, date, slot }));
}

/** Enregistre la demande (transaction). L'envoi au CRM se fait ensuite, hors transaction (`deliverLead`). */
export async function recordLead(store: PlatformStore, siteId: string, input: LeadInput, now = new Date()): Promise<Lead> {
  const name = clip(input.name, 120);
  const email = clip(input.email, 200)?.toLowerCase();
  const phone = clip(input.phone, 40);
  const message = clip(input.message, 3000);
  if (!name) throw new PlatformError('INVALID', 'Nom obligatoire');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'E-mail invalide');
  if (phone && !/^[+0-9 ().-]{4,40}$/.test(phone)) throw new PlatformError('INVALID', 'Téléphone invalide');
  if (!email && !phone) throw new PlatformError('INVALID', 'Un e-mail ou un téléphone est nécessaire pour vous répondre');
  const page = clip(input.page, 300);
  const utmIn = (input.utm && typeof input.utm === 'object' ? input.utm : {}) as Record<string, unknown>;
  const utm: Utm = {};
  for (const k of UTM_KEYS) { const v = clip(utmIn[k], 120); if (v && /^[\w .:/@+-]+$/.test(v)) utm[k] = v; }
  const appointment = input.kind === 'rendez-vous' ? parseAppointment(input.appointment, now) : undefined;

  return store.transaction(async (tx) => {
    const site = await tx.get<Site>('sites', siteId);
    if (!site || (site.status !== 'active' && site.status !== 'demo')) throw new PlatformError('NOT_FOUND', 'Site introuvable');
    let property: Lead['property'];
    if (input.propertyId != null && input.propertyId !== '') {
      // Le bien doit appartenir à CE site et être publié : un id d'un autre site est refusé
      const p = await publishedPropertyOf(tx, siteId, String(input.propertyId));
      if (!p) throw new PlatformError('NOT_FOUND', 'Bien introuvable');
      property = JSON.parse(JSON.stringify({ id: p.id, slug: p.slug, title: p.title, reference: p.reference }));
    }
    const lead: Lead = JSON.parse(JSON.stringify({
      id: newId('dem_'), siteId, form: property ? 'annonce' : input.kind === 'newsletter' ? 'newsletter' : appointment ? 'rendez-vous' : 'contact', createdAt: nowIso(now),
      name, email, phone, message, property, appointment, page: page && page.startsWith('/') ? page.split('?')[0] : undefined, utm,
      status: site.status === 'demo' ? 'simulated' : 'pending', attempts: 0, lastError: null, contactId: null, sentAt: null,
    }));
    tx.set(LEADS(siteId), lead.id, lead as unknown as Record<string, unknown>);
    emit(tx, { type: 'lead.received', workspaceId: site.workspaceId, siteId, data: { leadId: lead.id, form: lead.form } }, now);
    return lead;
  });
}

/** Corps envoyé à Nexus (exporté pour les tests de contrat). */
export function inboundPayload(lead: Lead, connection: CrmConnection) {
  const [firstName, ...rest] = lead.name.split(/\s+/);
  const tags = [...new Set([
    `site:${connection.source}`, `form:${lead.form}`, 'piklo', `piklo-site:${lead.siteId}`,
    ...(lead.property ? [`bien:${(lead.property.reference || lead.property.slug).toLowerCase()}`] : []),
    ...(lead.utm.utm_source ? [`utm:${lead.utm.utm_source.toLowerCase()}`] : []),
    ...(lead.appointment?.confirmed ? ['rdv:confirme'] : []),
  ])];
  const answers: Record<string, string> = { 'Site Piklo (siteId)': lead.siteId };
  if (lead.property) {
    answers['Bien'] = lead.property.title;
    answers['Identifiant du bien'] = lead.property.id;
    if (lead.property.reference) answers['Référence du bien'] = lead.property.reference;
  }
  if (lead.appointment?.confirmed) {
    answers['Rendez-vous confirmé le'] = `${lead.appointment.date}${lead.appointment.time ? ` à ${lead.appointment.time}` : ''}`;
    if (lead.appointment.motif) answers['Prestation'] = lead.appointment.motif;
    if (lead.appointment.paid) answers['Payé en ligne'] = lead.appointment.paid;
    if (lead.appointment.balance) answers['Reste à régler sur place'] = lead.appointment.balance;
    if (lead.appointment.reservationId) answers['Réservation SimplyMeet'] = lead.appointment.reservationId;
  } else if (lead.appointment) {
    answers['Rendez-vous demandé le'] = lead.appointment.date;
    if (lead.appointment.slot) answers['Créneau'] = SLOT_LABELS[lead.appointment.slot] || lead.appointment.slot;
    if (lead.appointment.motif) answers['Motif'] = lead.appointment.motif;
  }
  for (const [k, v] of Object.entries(lead.utm)) if (v) answers[k] = v;
  return {
    name: lead.name, firstName, lastName: rest.join(' ') || undefined,
    email: lead.email, phone: lead.phone, message: lead.message,
    pageUrl: `https://${connection.source}${lead.page || '/'}`,
    site: connection.source, form: lead.form, tags, answers,
    externalId: `piklo:${lead.siteId}:${lead.id}`,
  };
}

export interface DeliverDeps { nexusBaseUrl: string; fetcher?: typeof fetch }

/**
 * Envoie une demande en attente au CRM du workspace du site. Ne lève jamais d'erreur pour le visiteur : renvoie l'état.
 * Sans connexion CRM, la demande reste « en attente » (visible dans le back-office, renvoyable).
 */
export async function deliverLead(store: PlatformStore, siteId: string, leadId: string, deps: DeliverDeps, now = new Date()) {
  const [lead, connection, site] = await Promise.all([
    store.get<Lead>(LEADS(siteId), leadId),
    store.get<CrmConnection>(PRIVATE(siteId), CRM_DOC),
    store.get<Site>('sites', siteId),
  ]);
  if (!lead || !site) throw new PlatformError('NOT_FOUND', 'Demande introuvable');
  if (lead.status !== 'pending') return { status: lead.status, contactId: lead.contactId ?? null };
  let result: { ok: true; contactId: string | null } | { ok: false; error: string };
  if (!connection) result = { ok: false, error: 'CRM non connecté' };
  else if (connection.workspaceId !== site.workspaceId) result = { ok: false, error: 'Connexion CRM d\'un autre workspace : refusée' };
  else {
    const base = deps.nexusBaseUrl.replace(/\/$/, '');
    const url = `${base}/api/inbound/leads?ws=${encodeURIComponent(connection.workspaceId)}&source=${encodeURIComponent(connection.source)}`;
    try {
      const res = await (deps.fetcher ?? fetch)(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nexus-api-key': connection.apiKey },
        body: JSON.stringify(inboundPayload(lead, connection)),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json().catch(() => null) as { data?: { contactId?: string }; message?: string } | null;
      result = res.ok ? { ok: true, contactId: data?.data?.contactId ?? null } : { ok: false, error: `Nexus ${res.status}${data?.message ? ` : ${data.message}` : ''}` };
    } catch (error) {
      result = { ok: false, error: `Nexus injoignable : ${(error as Error).message}`.slice(0, 200) };
    }
  }
  return store.transaction(async (tx) => {
    const current = await tx.get<Lead>(LEADS(siteId), leadId);
    if (!current || current.status !== 'pending') return { status: current?.status ?? 'pending', contactId: current?.contactId ?? null };
    current.attempts += 1;
    if (result.ok) {
      current.status = 'sent'; current.contactId = result.contactId; current.sentAt = nowIso(now); current.lastError = null;
      emit(tx, { type: 'lead.sent', workspaceId: site.workspaceId, siteId, data: { leadId, contactId: result.contactId } }, now);
    } else current.lastError = result.error.slice(0, 300);
    tx.set(LEADS(siteId), leadId, current as unknown as Record<string, unknown>);
    return { status: current.status, contactId: current.contactId ?? null, error: result.ok ? undefined : result.error };
  });
}

// ─── Back-office ────────────────────────────────────────────────────────────

export async function listLeads(reader: StoreReader, workspaceId: string, siteId: string) {
  await siteOf(reader, workspaceId, siteId);
  const rows = await reader.find<Lead>(LEADS(siteId), 'siteId', siteId, 500);
  return rows.filter((l) => l.siteId === siteId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Relance l'envoi d'une demande en attente (après connexion du CRM ou panne de Nexus). */
export async function retryLead(store: PlatformStore, workspaceId: string, siteId: string, leadId: string, deps: DeliverDeps) {
  await siteOf(store, workspaceId, siteId);
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(leadId)) throw new PlatformError('NOT_FOUND', 'Demande introuvable');
  return deliverLead(store, siteId, leadId, deps);
}
