// Offres payables depuis Piklo (grille commerciale du 24/12/2026, docs/TARIFS.md). Montants en centimes, sans TVA
// ajoutée. L'encaissement est fait par Nexus Core (cœur des paiements) : ce catalogue doit rester identique à
// PIKLO_OFFERS de nexus-core (src/lib/piklo.ts), qui fixe seul les montants facturés.
// - Formules Piklo (client en autonomie) : abonnement mensuel, sans frais de création, au choix du client par défaut.
// - Offres UGM (prestation gérée) : mise en place payée une fois sur la première facture + mensualité ; choisies par
//   l'agence pour un site donné. Les offres « dès » (SEO, Ads, CRM, agent IA) restent sur devis, pas en paiement direct.
// - `modules` : applications Nexus ouvertes par l'abonnement (Nexus les active au paiement et les referme à la fin) ;
//   une formule plus chère en ouvre davantage.
export type NexusModule = 'booking' | 'crm' | 'newsletter';
export const MODULE_LABELS: Record<NexusModule, string> = { booking: 'Agenda et rendez-vous en ligne', crm: 'CRM', newsletter: 'Newsletters' };
export const OFFERS = {
  site: { label: 'Piklo Site', setup: 0, monthly: 1900, articles: 0, modules: ['booking'], detail: 'Site hébergé, éditeur, formulaire, domaine, blog manuel' },
  ia: { label: 'Piklo Site + IA', setup: 0, monthly: 3900, articles: 2, modules: ['booking', 'crm'], detail: 'Site + jusqu’à 2 articles IA par mois' },
  studio: { label: 'Piklo Studio', setup: 0, monthly: 6900, articles: 6, modules: ['booking', 'crm', 'newsletter'], detail: 'Site + jusqu’à 6 articles IA par mois' },
  ugm_landing: { label: 'Landing page UGM Communication', setup: 5900, monthly: 2900, articles: 0, modules: ['booking'], detail: 'Landing sur modèle, mise en ligne et hébergement par UGM' },
  ugm_vitrine: { label: 'Site vitrine UGM Communication', setup: 59000, monthly: 2900, articles: 0, modules: ['booking'], detail: 'Jusqu’à 5 pages, mise en ligne et hébergement par UGM' },
} as const;
export type Offer = keyof typeof OFFERS;
export const OFFER_IDS = Object.keys(OFFERS) as Offer[];
/** « Agenda et rendez-vous en ligne, CRM » */
export const offerModules = (id: Offer) => OFFERS[id].modules.map((m) => MODULE_LABELS[m]).join(', ');
export const PIKLO_PLANS: Offer[] = ['site', 'ia', 'studio'];
export const isOffer = (v: unknown): v is Offer => typeof v === 'string' && Object.hasOwn(OFFERS, v);
/** Offres que le propriétaire peut payer : celle fixée par l'agence, sinon les trois formules Piklo. */
export const offersFor = (site: { offer?: Offer | null }): Offer[] => (site.offer ? [site.offer] : PIKLO_PLANS);
export const euros = (cents: number) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0 }) + ' €';
/** « 59 € de mise en place puis 29 €/mois » ou « 19 €/mois ». */
export const offerPrice = (id: Offer) => {
  const o = OFFERS[id];
  return (o.setup ? `${euros(o.setup)} de mise en place puis ` : '') + `${euros(o.monthly)}/mois`;
};
/** Total du premier paiement (mise en place et premier mois), le montant que Stripe affiche : « 88 € ». */
export const offerToday = (id: Offer) => euros(OFFERS[id].setup + OFFERS[id].monthly);
