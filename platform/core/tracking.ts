/**
 * Suivi des landings de démarchage (lot 8, D3) : savoir quand un prospect ouvre sa maquette ou clique « Je veux ce
 * site », et le dire au CRM du workspace UGM pour relancer au bon moment.
 *
 *  - Les visites sont comptées sur la fiche de la démo (`demos/<siteId>` : views, firstViewedAt, lastViewedAt). Le
 *    navigateur envoie un signal au plus une fois par session ; les visites de l'opérateur connecté ne comptent pas.
 *  - Le CRM est prévenu à la première ouverture, puis au plus une fois toutes les 12 heures (retour du prospect), et à
 *    chaque « Je veux ce site ». L'envoi passe par l'entrée de Nexus (`/api/inbound/leads`) avec une clé propre au
 *    workspace (`workspaces/<ws>`), source « piklo-prospection », tags `landing:ouverte` ou `landing:je-veux`.
 *  - Deux automatisations (notification, push, tâche « Relancer ») réagissent à ces tags dans le CRM ; elles sont
 *    créées en un clic depuis la page Prospection.
 *  - Il faut un e-mail ou un téléphone du prospect (fiche de prospection) : sinon le suivi reste visible dans Piklo seul.
 */
import { randomUUID } from 'node:crypto';
import { createInboundKey, ensureAutomations, type AutomationDef, type NexusDeps } from './nexus-client';
import { PlatformError, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { Demo, DemoInterest, PlatformEvent, ProspectContact, Site } from './types';
export type { ProspectContact };

export const FOLLOW_UP_SOURCE = 'piklo-prospection';
const RENOTIFY_MS = 12 * 3_600_000;
const nowIso = (now: Date) => now.toISOString();
const emit = (tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) =>
  tx.set('events', `evt_${randomUUID().replace(/-/g, '').slice(0, 16)}`, { ...event, at: nowIso(now) });


export interface WorkspaceSettings {
  workspaceId: string;
  /** Clé d'entrée Nexus du suivi (portée inbound.leads) : jamais renvoyée, seulement son masque. */
  followUp?: { apiKey: string; keyMasked: string; connectedAt: string; connectedBy: string };
  followUpAutomations?: { ids: string[]; installedAt: string };
}

const mask = (key: string) => `${key.slice(0, 8)}••••${key.slice(-4)}`;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Enregistre une visite de démo. `notify` : le CRM doit être prévenu (première visite ou retour après 12 h). */
export async function recordDemoView(store: PlatformStore, siteId: string, now = new Date()) {
  return store.transaction(async (tx) => {
    const [site, demo] = await Promise.all([tx.get<Site>('sites', siteId), tx.get<Demo>('demos', siteId)]);
    if (!site || site.status !== 'demo' || !demo || demo.archivedAt) throw new PlatformError('NOT_FOUND', 'Démo introuvable');
    const views = (demo.views ?? 0) + 1;
    const notify = !demo.lastNotifiedAt || now.getTime() - Date.parse(demo.lastNotifiedAt) >= RENOTIFY_MS;
    const next: Demo = { ...demo, views, firstViewedAt: demo.firstViewedAt ?? nowIso(now), lastViewedAt: nowIso(now), ...(notify ? { lastNotifiedAt: nowIso(now) } : {}) };
    tx.set('demos', siteId, next as unknown as Record<string, unknown>);
    emit(tx, { type: 'demo.viewed', workspaceId: site.workspaceId, siteId, data: { views } }, now);
    return { views, notify, first: views === 1 };
  });
}

/** Corps envoyé à Nexus pour un événement de landing (exporté pour les tests). */
export function followUpPayload(input: { siteId: string; siteName: string; url: string; kind: 'ouverte' | 'je-veux'; prospect: ProspectContact | null; prospectRef: string | null; views?: number; interest?: Pick<DemoInterest, 'id' | 'name' | 'email' | 'message'> }) {
  const p = input.prospect;
  const email = (input.interest?.email || p?.email || (input.prospectRef && EMAIL.test(input.prospectRef) ? input.prospectRef : '') || '').toLowerCase() || undefined;
  const phone = p?.phone || undefined;
  if (!email && !phone) return null;
  const company = p?.company || input.siteName;
  const name = input.interest?.name || p?.contactName || company;
  const [firstName, ...rest] = name.split(/\s+/);
  const message = input.kind === 'ouverte'
    ? `${input.views && input.views > 1 ? `Est revenu sur sa maquette (visite n° ${input.views})` : 'A ouvert sa maquette'} : ${input.url}`
    : `« Je veux ce site » sur sa maquette ${input.url}${input.interest?.message ? `\n\n${input.interest.message}` : ''}`;
  const stamp = input.kind === 'ouverte' ? `v${input.views ?? 1}` : (input.interest?.id ?? 'x');
  return {
    name, firstName, lastName: rest.join(' ') || undefined, email, phone, company,
    message, pageUrl: input.url, form: `landing-${input.kind}`,
    tags: ['piklo', 'prospection', `landing:${input.kind}`, `piklo-site:${input.siteId}`],
    answers: { 'Maquette': input.url, 'Entreprise': company, ...(p?.city ? { 'Ville': p.city } : {}), ...(input.views ? { 'Visites': String(input.views) } : {}) },
    externalId: `piklo-landing:${input.siteId}:${input.kind}:${stamp}`,
  };
}

/** Prévient le CRM d'UGM (best-effort : n'échoue jamais pour le visiteur). */
export async function notifyFollowUp(store: PlatformStore, siteId: string, kind: 'ouverte' | 'je-veux', deps: { nexusBaseUrl: string; url: string; fetcher?: typeof fetch; views?: number; interestId?: string }) {
  const [site, demo] = await Promise.all([store.get<Site>('sites', siteId), store.get<Demo>('demos', siteId)]);
  if (!site || !demo) return { sent: false, reason: 'démo introuvable' };
  const settings = await store.get<WorkspaceSettings>('workspaces', site.workspaceId);
  if (!settings?.followUp) return { sent: false, reason: 'suivi non relié au CRM' };
  const interest = deps.interestId ? await store.get<DemoInterest>('interests', deps.interestId) : null;
  const payload = followUpPayload({
    siteId, siteName: site.draft.name, url: deps.url, kind,
    prospect: demo.prospect ?? null, prospectRef: demo.prospectRef, views: deps.views, interest: interest && interest.siteId === siteId ? interest : undefined,
  });
  if (!payload) return { sent: false, reason: 'ni e-mail ni téléphone du prospect' };
  const base = deps.nexusBaseUrl.replace(/\/$/, '');
  try {
    const res = await (deps.fetcher ?? fetch)(`${base}/api/inbound/leads?ws=${encodeURIComponent(site.workspaceId)}&source=${FOLLOW_UP_SOURCE}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-nexus-api-key': settings.followUp.apiKey },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
    });
    return res.ok ? { sent: true } : { sent: false, reason: `Nexus ${res.status}` };
  } catch (error) {
    return { sent: false, reason: (error as Error).message };
  }
}

// ─── Back-office ────────────────────────────────────────────────────────────

/** Les deux automatisations de relance (CRM du workspace UGM). */
export function followUpAutomations(): AutomationDef[] {
  const cond = (tag: string) => [{ field: 'lead.tags', operator: 'contains', value: tag }];
  return [
    {
      name: 'Piklo : maquette ouverte par le prospect → relancer', isActive: true,
      trigger: { type: 'lead.received', conditions: cond('landing:ouverte') },
      actions: [
        { type: 'notification.notify', params: { userId: 'admins', title: '👀 {{company}} regarde sa maquette', body: '{{message}}' } },
        { type: 'notification.push', params: { userId: 'admins', title: '👀 {{company}} regarde sa maquette', body: 'Bon moment pour appeler {{fullName}}.' } },
        { type: 'crm.create_task', params: { title: 'Relancer {{company}} : maquette ouverte', dueInDays: 0, priority: 'high', notes: '{{message}}' } },
      ],
    },
    {
      name: 'Piklo : « Je veux ce site » → rappeler', isActive: true,
      trigger: { type: 'lead.received', conditions: cond('landing:je-veux') },
      actions: [
        { type: 'notification.notify', params: { userId: 'admins', title: '🔥 {{company}} veut son site', body: '{{message}}' } },
        { type: 'notification.push', params: { userId: 'admins', title: '🔥 {{company}} veut son site', body: 'Rappelez {{fullName}} : {{phone}} {{email}}' } },
        { type: 'notification.send_email', params: { to: 'admins', subject: '🔥 {{company}} veut son site', body: '{{fullName}} ({{email}} {{phone}}) a cliqué « Je veux ce site ».\n\n{{message}}' } },
        { type: 'crm.create_task', params: { title: 'Rappeler {{company}} : veut son site', dueInDays: 0, priority: 'high', notes: '{{message}}' } },
      ],
    },
  ];
}

export async function followUpStatus(reader: StoreReader, workspaceId: string) {
  const s = await reader.get<WorkspaceSettings>('workspaces', workspaceId);
  return {
    connected: Boolean(s?.followUp), keyMasked: s?.followUp?.keyMasked ?? null, connectedAt: s?.followUp?.connectedAt ?? null,
    automations: s?.followUpAutomations ? { count: s.followUpAutomations.ids.length, installedAt: s.followUpAutomations.installedAt } : null,
  };
}

/** Relie le suivi au CRM (clé créée au nom de l'opérateur) et installe les automatisations de relance. */
export async function setupFollowUp(store: PlatformStore, workspaceId: string, deps: NexusDeps & { by: string }, now = new Date()) {
  const current = await store.get<WorkspaceSettings>('workspaces', workspaceId);
  let followUp = current?.followUp;
  if (!followUp) {
    const apiKey = await createInboundKey(deps, workspaceId, 'Piklo — suivi des landings');
    followUp = { apiKey, keyMasked: mask(apiKey), connectedAt: nowIso(now), connectedBy: deps.by };
  }
  const autos = await ensureAutomations(deps, workspaceId, followUpAutomations());
  await store.transaction(async (tx) => {
    const latest = await tx.get<WorkspaceSettings>('workspaces', workspaceId);
    tx.set('workspaces', workspaceId, { ...(latest ?? {}), workspaceId, followUp, followUpAutomations: { ids: autos.map((a) => a.id), installedAt: nowIso(now) } } as unknown as Record<string, unknown>);
  });
  return { ...(await followUpStatus(store, workspaceId)), created: autos.filter((a) => a.created).map((a) => a.name) };
}

export async function disconnectFollowUp(store: PlatformStore, workspaceId: string) {
  await store.transaction(async (tx) => {
    const latest = await tx.get<WorkspaceSettings>('workspaces', workspaceId);
    if (latest) tx.set('workspaces', workspaceId, { workspaceId, ...(latest.followUpAutomations ? { followUpAutomations: latest.followUpAutomations } : {}) } as unknown as Record<string, unknown>);
  });
  return followUpStatus(store, workspaceId);
}

export interface DemoTracking {
  siteId: string; name: string; slug: string; createdAt: string; expiresAt: string; expired: boolean;
  views: number; firstViewedAt: string | null; lastViewedAt: string | null; interests: number; reachable: boolean;
}

/** Démos du workspace avec leur suivi (plus récentes visites en premier). */
export async function listDemoTracking(reader: StoreReader, workspaceId: string, now = new Date()): Promise<DemoTracking[]> {
  const sites = (await reader.find<Site>('sites', 'workspaceId', workspaceId, 300)).filter((s) => s.status === 'demo');
  const rows = await Promise.all(sites.map(async (site) => {
    const [demo, interests] = await Promise.all([reader.get<Demo>('demos', site.siteId), reader.find<DemoInterest>('interests', 'siteId', site.siteId, 50)]);
    if (!demo) return null;
    const contact = demo.prospect;
    return {
      siteId: site.siteId, name: site.draft.name, slug: site.slug, createdAt: demo.createdAt, expiresAt: demo.expiresAt,
      expired: Boolean(demo.archivedAt) || Date.parse(demo.expiresAt) <= now.getTime(),
      views: demo.views ?? 0, firstViewedAt: demo.firstViewedAt ?? null, lastViewedAt: demo.lastViewedAt ?? null,
      interests: interests.filter((i) => i.siteId === site.siteId).length,
      reachable: Boolean(contact?.email || contact?.phone || (demo.prospectRef && EMAIL.test(demo.prospectRef))),
    } satisfies DemoTracking;
  }));
  return rows.filter((r): r is DemoTracking => r !== null)
    .sort((a, b) => (b.lastViewedAt ?? '').localeCompare(a.lastViewedAt ?? '') || b.createdAt.localeCompare(a.createdAt));
}

/** Coordonnées du prospect posées à la création de sa landing (serveur uniquement). */
export async function setDemoProspect(store: PlatformStore, siteId: string, prospect: ProspectContact) {
  const clean = JSON.parse(JSON.stringify({
    company: prospect.company.slice(0, 80), contactName: prospect.contactName?.slice(0, 80) || undefined,
    email: prospect.email && EMAIL.test(prospect.email) ? prospect.email.toLowerCase().slice(0, 200) : undefined,
    phone: prospect.phone && /^[+0-9 ().-]{4,40}$/.test(prospect.phone) ? prospect.phone : undefined,
    city: prospect.city?.slice(0, 80) || undefined,
  })) as ProspectContact;
  await store.transaction(async (tx) => {
    const demo = await tx.get<Demo>('demos', siteId);
    if (demo) tx.set('demos', siteId, { ...demo, prospect: clean } as unknown as Record<string, unknown>);
  });
}
