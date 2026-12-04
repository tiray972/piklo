/**
 * Fonctions de présentation PURES (aucun import serveur) : utilisées par le rendu public côté serveur ET par le
 * canevas de l'éditeur, qui rend la page dans le navigateur à chaque frappe (lot 9).
 */
import { MODULES, SECTION_MODULE, type SectionType } from './registry';
import type { PageDef } from './types';
import type { PublicSite } from './sites';
import type { PublicProperty } from './properties';

/** Page publique d'un site : sections d'un module désactivé retirées ; route d'un module désactivé → null (404). */
export function pageFor(site: PublicSite, rawPath: string): PageDef | null {
  const p = rawPath.replace(/^\/+|\/+$/g, '');
  const enabled = new Set(site.modules.map((m) => m.id));
  const page = site.content.pages.find((pg) => pg.path === p);
  if (!page) return null;
  for (const [id, mod] of Object.entries(MODULES)) {
    if (!enabled.has(id) && mod.routes.some((r) => r.split('/')[0] === p.split('/')[0] && p !== '')) return null;
  }
  return { ...page, sections: page.sections.filter((s) => { const m = SECTION_MODULE[s.type as SectionType]; return !m || enabled.has(m); }) };
}

/** Prix lisible : « 95 000 AED / an », « Prix sur demande ». */
export function formatPrice(p: Pick<PublicProperty, 'price' | 'currency' | 'priceOnRequest' | 'transaction' | 'rentPeriod'>) {
  if (p.priceOnRequest) return 'Prix sur demande';
  const amount = new Intl.NumberFormat('fr-FR').format(p.price).replace(/ | /g, ' ');
  const period = p.transaction === 'rent' ? { daily: ' / nuit', weekly: ' / semaine', monthly: ' / mois', yearly: ' / an' }[p.rentPeriod || 'monthly'] : '';
  return `${amount} ${p.currency}${period}`;
}
