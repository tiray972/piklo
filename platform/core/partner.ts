/**
 * Piklo et ses agences : Piklo est l'application, UGM Communication est l'agence de la plateforme (workspaces
 * `PIKLO_ALLOWED_WORKSPACES`). Une personne qui utilise Piklo sans passer par UGM ne voit jamais UGM ; un client venu par
 * un lien d'UGM voit les deux et paie une offre UGM. Tout ce qui décide de cette frontière est ici.
 */
import { isUgmHost, ugmHost } from './hosts';
import { bootstrapAgencies, type AgencyEntry } from './settings';
import { isOffer, OFFER_IDS, PIKLO_PLANS, type Offer } from './offers';

type Env = Record<string, string | undefined>;
export { isUgmHost };

/** Workspace d'UGM (agence de la plateforme). */
export const isUgm = (workspaceId: string | null | undefined, env: Env = process.env) => Boolean(workspaceId) && bootstrapAgencies(env).includes(workspaceId as string);

/** Adresse des liens envoyés par une agence : celle d'UGM pour UGM (`PIKLO_UGM_HOST`), sinon l'adresse en cours. */
export function linkOrigin(workspaceId: string, current: string, env: Env = process.env): string {
  const host = ugmHost(env.PIKLO_UGM_HOST);
  if (!host || !isUgm(workspaceId, env)) return current.replace(/\/$/, '');
  return `${/(^|\.)localhost(:|$)/.test(host) ? 'http' : 'https'}://${host}`;
}

/** Agences proposées à un client : UGM n'apparaît que s'il lui est déjà relié. */
export const visibleAgencies = (agencies: AgencyEntry[], linked: string[] = [], env: Env = process.env) =>
  agencies.filter((a) => !isUgm(a.workspaceId, env) || linked.includes(a.workspaceId));

/** Offres qu'une agence peut fixer : les offres UGM sont réservées à UGM. */
export const offersOfAgency = (workspaceId: string, env: Env = process.env): Offer[] => (isUgm(workspaceId, env) ? OFFER_IDS : PIKLO_PLANS);

/** Offre UGM d'après la taille du site. La page du formulaire (contact, rendez-vous) ne compte pas : accueil + réservation = landing. */
const FORM_PAGES = new Set(['contact', 'rendez-vous']);
export const suggestedOffer = (content: { pages: unknown[] }): Offer =>
  (content.pages.filter((p) => !FORM_PAGES.has(String((p as { path?: string } | null)?.path ?? ''))).length > 1 ? 'ugm_vitrine' : 'ugm_landing');

/**
 * Offre d'une démo. `undefined` = jamais réglée : UGM vend ses offres, jamais la grille Piklo par oubli. `null` = laissé
 * au choix du client, décidé par l'agence.
 */
export function demoOffer(site: { offer?: Offer | null; draft: { pages: unknown[] } }, agencyWorkspaceId: string, env: Env = process.env): Offer | null {
  if (site.offer !== undefined) return isOffer(site.offer) ? site.offer : null;
  return isUgm(agencyWorkspaceId, env) ? suggestedOffer(site.draft) : null;
}

