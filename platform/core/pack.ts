/**
 * Pack métier en un clic (lot 8, F1) : à partir d'un site, prépare la suite autour de lui dans le CRM du workspace.
 *
 *  1. Connexion du site au CRM (clé d'entrée dédiée), si elle manque.
 *  2. Automatisations propres au site (repérées par le tag `piklo-site:<siteId>` que porte chaque demande) :
 *     tâche « Répondre » + push à l'agent, relance à J+3 si personne n'a contacté le client, e-mail de remerciement
 *     au client (activable : texte à relire). Les inscriptions newsletter et les réservations SimplyMeet (déjà
 *     confirmées par e-mail) en sont exclues.
 *  3. Agenda SimplyMeet (si le site a une section « Prise de rendez-vous » sans agenda) : service gratuit de 30 min à
 *     créneaux fixes, relié aux sections du BROUILLON (à publier). Les créneaux se règlent dans SimplyMeet.
 *
 * Rejouable : rien n'est créé deux fois (automatisations repérées par leur nom, service gardé dans `private/pack`).
 * Chaque étape rend compte séparément : un module Réservations inactif n'empêche pas le reste.
 */
import { autoConnectCrm, crmStatus } from './leads';
import { ensureAutomations, nexusRequest, type AutomationDef, type NexusDeps } from './nexus-client';
import { editDraft, siteOf } from './sites';
import { PlatformError, siteCol, type PlatformStore, type StoreReader } from './store';
import type { SiteContent } from './types';

export interface PackRecord {
  appliedAt: string; by: string;
  automations: { id: string; name: string; isActive: boolean }[];
  serviceId?: string;
}
export interface PackStep { step: string; status: 'fait' | 'déjà en place' | 'ignoré' | 'à faire'; detail: string }

const PACK_DOC = 'pack';

export function packAutomations(siteId: string, siteName: string, opts: { welcomeEmail: boolean }): AutomationDef[] {
  const name = siteName.slice(0, 60);
  const fromSite = [
    { field: 'lead.tags', operator: 'contains', value: `piklo-site:${siteId}` },
    { field: 'lead.tags', operator: 'not_contains', value: 'form:newsletter' },
  ];
  return [
    {
      name: `Piklo · ${name} : répondre à la demande`, isActive: true,
      trigger: { type: 'lead.received', conditions: fromSite },
      actions: [
        { type: 'crm.create_task', params: { title: 'Répondre à {{fullName}} (demande du site)', dueInDays: 0, priority: 'high', notes: '{{message}}\n\n{{formAnswers}}' } },
        { type: 'notification.push', params: { userId: 'assigned', title: `Nouvelle demande · ${name}`, body: '{{fullName}} : {{message}}' } },
      ],
    },
    {
      name: `Piklo · ${name} : relance à J+3`, isActive: true,
      trigger: { type: 'lead.received', conditions: fromSite },
      actions: [
        { type: 'flow.wait', params: { value: 3, unit: 'days' } },
        { type: 'flow.if', params: {
          conditions: [{ field: 'contact.contacted', operator: 'equals', value: 'false' }],
          then: [{ type: 'crm.create_task', params: { title: 'Relancer {{fullName}} : sans réponse depuis 3 jours', dueInDays: 0, priority: 'normal' } }],
          else: [],
        } },
      ],
    },
    {
      name: `Piklo · ${name} : remercier le client`, isActive: opts.welcomeEmail,
      trigger: { type: 'lead.received', conditions: [...fromSite, { field: 'lead.tags', operator: 'not_contains', value: 'rdv:confirme' }] },
      actions: [
        { type: 'notification.send_email', params: {
          subject: `Merci pour votre demande — ${name}`,
          body: `Bonjour {{firstName}},\n\nMerci pour votre message : nous l'avons bien reçu et nous revenons vers vous très vite.\n\nÀ bientôt,\n${name}`,
        } },
      ],
    },
  ];
}

const hasBooking = (content: SiteContent) => content.pages.some((p) => p.sections.some((s) => s.type === 'booking'));
const bookingWithoutAgenda = (content: SiteContent) => content.pages.some((p) => p.sections.some((s) => s.type === 'booking' && !s.settings.simplymeetServiceId));

export async function packStatus(reader: StoreReader, workspaceId: string, siteId: string) {
  const site = await siteOf(reader, workspaceId, siteId);
  const [record, crm] = await Promise.all([reader.get<PackRecord>(siteCol(siteId, 'private'), PACK_DOC), crmStatus(reader, workspaceId, siteId)]);
  return { record, crmConnected: crm.connected, hasBooking: hasBooking(site.draft), needsAgenda: bookingWithoutAgenda(site.draft) };
}

/** Installe le pack (rôle admin du workspace dans Nexus ; capacité « publish » dans Piklo, vérifiée par la route). */
export async function applyPack(store: PlatformStore, workspaceId: string, siteId: string, deps: NexusDeps & { by: string }, opts: { welcomeEmail: boolean; booking: boolean }, now = new Date()) {
  const site = await siteOf(store, workspaceId, siteId);
  if (site.status !== 'active') throw new PlatformError('CONFLICT', 'Le pack s\'installe sur un site actif (activez la démo d\'abord)');
  const steps: PackStep[] = [];
  const previous = await store.get<PackRecord>(siteCol(siteId, 'private'), PACK_DOC);

  // 1. CRM
  if ((await crmStatus(store, workspaceId, siteId)).connected) steps.push({ step: 'Connexion au CRM', status: 'déjà en place', detail: 'Les demandes du site arrivent dans le CRM.' });
  else {
    await autoConnectCrm(store, workspaceId, siteId, { nexusBaseUrl: deps.nexusBaseUrl, token: deps.token, by: deps.by, fetcher: deps.fetcher });
    steps.push({ step: 'Connexion au CRM', status: 'fait', detail: 'Clé dédiée créée ; les demandes du site arrivent dans le CRM.' });
  }

  // 2. Automatisations
  const autos = await ensureAutomations(deps, workspaceId, packAutomations(siteId, site.draft.name, opts));
  const created = autos.filter((a) => a.created);
  steps.push({
    step: 'Automatisations', status: created.length ? 'fait' : 'déjà en place',
    detail: `${autos.map((a) => a.name.replace(/^Piklo · [^:]+: /, '')).join(', ')}.${opts.welcomeEmail ? '' : ' E-mail de remerciement créé en pause : relisez-le puis activez-le dans le CRM.'}`,
  });

  // 3. Agenda SimplyMeet
  let serviceId = previous?.serviceId;
  if (!hasBooking(site.draft)) steps.push({ step: 'Agenda SimplyMeet', status: 'ignoré', detail: 'Le site n\'a pas de section « Prise de rendez-vous ».' });
  else if (!opts.booking) steps.push({ step: 'Agenda SimplyMeet', status: 'ignoré', detail: 'Non demandé.' });
  else if (!bookingWithoutAgenda(site.draft)) steps.push({ step: 'Agenda SimplyMeet', status: 'déjà en place', detail: 'Les sections rendez-vous ont déjà un agenda.' });
  else {
    if (!serviceId) {
      const r = await nexusRequest<{ data?: { id?: string } }>(deps, workspaceId, '/api/booking/services', {
        method: 'POST', appId: 'booking',
        body: { name: `Rendez-vous — ${site.draft.name}`.slice(0, 100), description: `Prise de rendez-vous du site ${site.draft.name}`, durationMinutes: 30, price: 0, currency: 'EUR', bookingMode: 'FIXED_SLOTS', minAdvanceHours: 2, maxAdvanceDays: 60 },
      });
      serviceId = (r.data?.data as { id?: string } | undefined)?.id;
      if (!r.ok || !serviceId) {
        serviceId = undefined;
        steps.push({ step: 'Agenda SimplyMeet', status: 'à faire', detail: r.status === 403 ? 'Activez le module Réservations dans le CRM, puis relancez le pack.' : `Service non créé (${r.status}).` });
      }
    }
    if (serviceId) {
      const id = serviceId;
      await editDraft(store, workspaceId, siteId, (d) => ({ ...d, pages: d.pages.map((p) => ({ ...p, sections: p.sections.map((s) => (s.type === 'booking' && !s.settings.simplymeetServiceId ? { ...s, settings: { ...s.settings, simplymeetServiceId: id } } : s)) })) }), now);
      steps.push({ step: 'Agenda SimplyMeet', status: 'fait', detail: 'Service « Rendez-vous » de 30 min relié à la section rendez-vous (brouillon : publiez). Ouvrez SimplyMeet pour poser vos créneaux ; sans créneau, le site garde la demande à confirmer.' });
    }
  }

  const record: PackRecord = JSON.parse(JSON.stringify({ appliedAt: now.toISOString(), by: deps.by, automations: autos.map((a) => ({ id: a.id, name: a.name, isActive: a.isActive })), serviceId }));
  await store.transaction(async (tx) => { tx.set(siteCol(siteId, 'private'), PACK_DOC, record as unknown as Record<string, unknown>); });
  return { steps, record };
}
