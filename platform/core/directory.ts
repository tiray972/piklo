/**
 * Annuaire public des commerces (`/annuaire`) : chercher un métier et une ville, ouvrir le site, réserver.
 *
 * Inscription volontaire, site par site, et seulement pour un site réel : une démo de prospection porte le nom d'une
 * entreprise qui n'a rien demandé, elle n'y entre jamais. La fiche se lit dans la version publiée du site : un site mis
 * en pause, archivé ou jamais publié disparaît tout seul. Aucun classement payant, aucune note.
 */
import type { Domain, Site, SiteContent } from './types';
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import { siteOf, siteUrl } from './sites';
import { configuredServices } from './booking';
import { DAYS } from './hours';
import { DIRECTORY_CATEGORIES, type DirectoryCategory, type DirectoryListing } from './directory-types';

export { DIRECTORY_CATEGORIES };

export interface DirectoryCard {
  siteId: string; name: string; category: DirectoryCategory; city: string; text: string; image: string | null; address: string | null;
  /** Prestations affichées sur le site (nom, durée, prix), au plus trois. */ services: { title: string; duration?: string; price?: string }[];
  /** Un agenda est branché : le visiteur réserve tout de suite. */ bookable: boolean; hours: boolean; url: string;
}

const MAX = 300;
export const cityKey = (city: string) => city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isCategory = (v: unknown): v is DirectoryCategory => typeof v === 'string' && Object.hasOwn(DIRECTORY_CATEGORIES, v);

/** Pourquoi ce site ne peut pas être dans l'annuaire ; null s'il peut. */
export function directoryBlock(site: Site): string | null {
  if (site.status === 'demo') return 'Une démo ne peut pas être dans l\'annuaire : activez d\'abord le site.';
  if (site.status !== 'active') return 'Le site n\'est pas en ligne.';
  if (!site.published) return 'Publiez d\'abord le site.';
  if (site.selfServe && !site.selfServe.unlockedAt) return 'Débloquez d\'abord la page.';
  return null;
}

export async function directoryStatus(reader: StoreReader, workspaceId: string, siteId: string) {
  const site = await siteOf(reader, workspaceId, siteId);
  return { listing: site.directory ?? null, block: directoryBlock(site) };
}

export async function setDirectory(store: PlatformStore, workspaceId: string, siteId: string, input: Record<string, unknown>, now = new Date()): Promise<DirectoryListing> {
  const listed = input.listed === true;
  const city = String(input.city ?? '').trim().replace(/\s+/g, ' ').slice(0, 60), text = String(input.text ?? '').trim().slice(0, 200);
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (listed) {
      const block = directoryBlock(site);
      if (block) throw new PlatformError('CONFLICT', block);
      if (!isCategory(input.category)) throw new PlatformError('INVALID', 'Choisissez un métier');
      if (!cityKey(city)) throw new PlatformError('INVALID', 'Indiquez la ville');
    }
    const listing: DirectoryListing = { listed, category: isCategory(input.category) ? input.category : site.directory?.category ?? 'autre', city: city || site.directory?.city || '', ...(text ? { text } : {}), at: now.toISOString() };
    site.directory = listing;
    site.updatedAt = now.toISOString();
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    return listing;
  });
}

type S = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

function describe(content: SiteContent) {
  const sections = content.pages.flatMap((p) => p.sections);
  const menu = sections.find((s) => s.type === 'service-menu' || s.type === 'next-slots');
  const services = ((menu?.settings.items as S[] | undefined) ?? []).slice(0, 3).flatMap((it) => (str(it.title) ? [{ title: str(it.title)!, ...(str(it.duration) ? { duration: str(it.duration) } : {}), ...(str(it.price) ? { price: str(it.price) } : {}) }] : []));
  const hero = sections.find((s) => s.type.startsWith('hero'));
  const hours = sections.some((s) => s.type === 'opening-hours' && DAYS.some((d) => str(s.settings[d])));
  return { services, image: str(hero?.settings.image) ?? str(content.brand?.shareImage) ?? null, text: str(hero?.settings.subtitle) ?? str(content.seo?.description) ?? '', hours };
}

export async function directoryCards(reader: StoreReader, baseHost: string): Promise<DirectoryCard[]> {
  const sites = (await reader.find<Site>('sites', 'directory.listed', true, MAX)).filter((s) => directoryBlock(s) === null);
  const cards = await Promise.all(sites.map(async (site): Promise<DirectoryCard> => {
    const content = site.published!.content, d = describe(content), listing = site.directory!;
    // Le domaine du client d'abord ; le sous-domaine technique n'est pas joignable partout, l'adresse /s/ l'est toujours.
    const own = (await reader.find<Domain>('domains', 'siteId', site.siteId, 20)).filter((x) => x.status === 'verified' && !x.hostname.endsWith(`.${baseHost}`));
    const domain = own.find((x) => x.canonical) ?? own[0];
    return {
      siteId: site.siteId, name: content.name, category: listing.category, city: listing.city, text: listing.text || d.text, image: d.image, address: content.business?.address || null,
      services: d.services, bookable: configuredServices(content).size > 0, hours: d.hours, url: domain ? siteUrl(domain.hostname) : `/s/${site.slug}`,
    };
  }));
  return cards.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export function filterCards(cards: DirectoryCard[], q: { category?: string; city?: string; text?: string }) {
  const words = cityKey(q.text || '').split('-').filter(Boolean);
  return cards.filter((c) => (!q.category || c.category === q.category) && (!q.city || cityKey(c.city) === cityKey(q.city))
    && words.every((w) => cityKey([c.name, c.city, DIRECTORY_CATEGORIES[c.category], ...c.services.map((s) => s.title)].join(' ')).includes(w)));
}
