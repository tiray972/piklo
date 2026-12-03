/**
 * Module « biens » (annonces immobilières) d'un site Piklo.
 *
 * Les biens sont rangés sous leur site : `sites/<siteId>/properties` (Firestore : `piklo_sites/<siteId>/properties`).
 * Toute lecture part d'un siteId établi côté serveur : par le nom d'hôte pour le public, par `siteOf` (workspace vérifié
 * par Nexus) pour l'opérateur. Aucune liste ni recherche ne peut donc renvoyer le bien d'un autre site.
 *
 * Champs alignés sur Property Engine (`plugins/property-engine/types/property.ts`) pour une extraction en paquet
 * commun plus tard : mêmes noms, mêmes valeurs (transaction, rentPeriod, currency, sizeUnit, availability…).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { slugify } from './hosts';
import { siteOf } from './sites';
import { PlatformError, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { PlatformEvent } from './types';

export type PropertyStatus = 'draft' | 'published' | 'archived';

export interface Property {
  id: string;
  siteId: string;
  slug: string;
  reference?: string;
  status: PropertyStatus;
  transaction: 'rent' | 'sale';
  rentPeriod?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  price: number;
  currency: 'AED' | 'EUR' | 'USD' | 'GBP';
  priceOnRequest?: boolean;
  title: string;
  summary?: string;
  description?: string;
  propertyType: 'apartment' | 'studio' | 'villa' | 'townhouse' | 'penthouse' | 'duplex' | 'room' | 'office' | 'retail' | 'land' | 'other';
  bedrooms?: number;
  bathrooms?: number;
  size?: number;
  sizeUnit: 'sqft' | 'm2';
  location: { area?: string; city?: string; country?: string };
  images: { url: string; alt?: string }[];
  availability: 'available' | 'reserved' | 'rented' | 'sold';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  createdBy: string;
}

const text = (max: number) => z.string().trim().max(max);
const opt = (max: number) => text(max).optional().transform((v) => v || undefined);

export const propertyInputSchema = z.object({
  title: text(140).min(3, 'Titre : 3 caractères minimum'),
  slug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/, 'Adresse : minuscules, chiffres et tirets').optional(),
  reference: z.string().trim().max(40).regex(/^[A-Za-z0-9._-]*$/, 'Référence : lettres, chiffres, . _ -').optional().transform((v) => v || undefined),
  transaction: z.enum(['rent', 'sale']),
  rentPeriod: z.enum(['daily', 'weekly', 'monthly', 'yearly']).optional(),
  price: z.number().int().min(0).max(10_000_000_000),
  currency: z.enum(['AED', 'EUR', 'USD', 'GBP']).default('EUR'),
  priceOnRequest: z.boolean().optional(),
  summary: opt(300),
  description: opt(6000),
  propertyType: z.enum(['apartment', 'studio', 'villa', 'townhouse', 'penthouse', 'duplex', 'room', 'office', 'retail', 'land', 'other']).default('apartment'),
  bedrooms: z.number().int().min(0).max(50).optional(),
  bathrooms: z.number().int().min(0).max(50).optional(),
  size: z.number().min(0).max(1_000_000).optional(),
  sizeUnit: z.enum(['sqft', 'm2']).default('m2'),
  location: z.object({ area: opt(80), city: opt(80), country: opt(80) }).default({}),
  images: z.array(z.object({
    url: z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Image : chemin local ou https'),
    alt: opt(160),
  })).max(20).default([]),
  availability: z.enum(['available', 'reserved', 'rented', 'sold']).default('available'),
}).superRefine((v, ctx) => {
  if (v.transaction === 'sale' && v.rentPeriod) ctx.addIssue({ code: 'custom', path: ['rentPeriod'], message: 'Pas de période de loyer pour une vente' });
});
export type PropertyInput = z.input<typeof propertyInputSchema>;

/** Valide une saisie (back-office, MCP) ; message lisible en cas d'erreur. */
export function validatePropertyInput(input: unknown) {
  const parsed = propertyInputSchema.safeParse(input);
  if (!parsed.success) throw new PlatformError('INVALID', parsed.error.issues.map((i) => `${i.path.join('.') || 'bien'} : ${i.message}`).join(' ; '));
  const v = parsed.data;
  return { ...v, rentPeriod: v.transaction === 'rent' ? v.rentPeriod ?? 'monthly' : undefined };
}

const PROPS = (siteId: string) => siteCol(siteId, 'properties');
const nowIso = (now: Date) => now.toISOString();
const idOk = (id: string) => /^[A-Za-z0-9_-]{3,64}$/.test(id);

function emit(tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) {
  tx.set('events', `evt_${randomUUID().replace(/-/g, '').slice(0, 16)}`, { ...event, at: nowIso(now) });
}

/** Recherche insensible aux accents et à la casse, sur les champs visibles d'une annonce. */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function matchesQuery(p: Pick<Property, 'title' | 'reference' | 'summary' | 'location'>, q: string | undefined) {
  const words = fold(String(q || '')).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([p.title, p.reference, p.summary, p.location?.area, p.location?.city, p.location?.country].filter(Boolean).join(' '));
  return words.every((w) => hay.includes(w));
}

const byUpdated = (a: Property, b: Property) => b.updatedAt.localeCompare(a.updatedAt);

// ─── Opérateur (workspace vérifié) ──────────────────────────────────────────

export async function listProperties(reader: StoreReader, workspaceId: string, siteId: string, opts: { status?: PropertyStatus; q?: string } = {}) {
  await siteOf(reader, workspaceId, siteId);
  const rows = opts.status
    ? await reader.find<Property>(PROPS(siteId), 'status', opts.status, 500)
    : await reader.find<Property>(PROPS(siteId), 'siteId', siteId, 500);
  return rows.filter((p) => p.siteId === siteId && matchesQuery(p, opts.q)).sort(byUpdated);
}

export async function getProperty(reader: StoreReader, workspaceId: string, siteId: string, propertyId: string) {
  await siteOf(reader, workspaceId, siteId);
  const p = idOk(propertyId) ? await reader.get<Property>(PROPS(siteId), propertyId) : null;
  if (!p || p.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Bien introuvable');
  return p;
}

async function uniqueSlug(tx: StoreTx, siteId: string, wanted: string, selfId: string | null) {
  const root = slugify(wanted).slice(0, 70) || 'bien';
  for (let i = 1; i < 60; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    const taken = await tx.find<Property>(PROPS(siteId), 'slug', slug, 2);
    if (!taken.some((p) => p.id !== selfId)) return slug;
  }
  throw new PlatformError('CONFLICT', 'Aucune adresse libre pour ce bien');
}

/** Crée (sans `propertyId`) ou modifie un bien du site. Le statut ne change pas ici (voir `setPropertyStatus`). */
export async function saveProperty(store: PlatformStore, workspaceId: string, siteId: string, input: unknown, opts: { propertyId?: string; by: string; now?: Date }) {
  const v = validatePropertyInput(input);
  const now = opts.now ?? new Date();
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    let current: Property | null = null;
    if (opts.propertyId) {
      current = idOk(opts.propertyId) ? await tx.get<Property>(PROPS(siteId), opts.propertyId) : null;
      if (!current || current.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Bien introuvable');
    }
    const id = current?.id ?? `bien_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const slug = await uniqueSlug(tx, siteId, v.slug || current?.slug || v.title, current ? id : null);
    const property: Property = JSON.parse(JSON.stringify({
      ...v, slug, id, siteId,
      status: current?.status ?? 'draft',
      createdAt: current?.createdAt ?? nowIso(now), updatedAt: nowIso(now),
      ...(current?.publishedAt ? { publishedAt: current.publishedAt } : {}),
      createdBy: current?.createdBy ?? opts.by,
    }));
    tx.set(PROPS(siteId), id, property as unknown as Record<string, unknown>);
    return property;
  });
}

/** Publie, repasse en brouillon ou archive un bien (publication : capacité « publish » vérifiée par la route). */
export async function setPropertyStatus(store: PlatformStore, workspaceId: string, siteId: string, propertyId: string, status: PropertyStatus, now = new Date()) {
  if (!['draft', 'published', 'archived'].includes(status)) throw new PlatformError('INVALID', 'Statut inconnu');
  return store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    const p = idOk(propertyId) ? await tx.get<Property>(PROPS(siteId), propertyId) : null;
    if (!p || p.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Bien introuvable');
    p.status = status;
    p.updatedAt = nowIso(now);
    if (status === 'published') p.publishedAt = nowIso(now);
    tx.set(PROPS(siteId), propertyId, p as unknown as Record<string, unknown>);
    if (status === 'published') emit(tx, { type: 'property.published', workspaceId, siteId, data: { propertyId } }, now);
    return { id: p.id, slug: p.slug, status: p.status };
  });
}

// ─── Public (siteId issu du nom d'hôte) ─────────────────────────────────────

/** Ce que voit le visiteur : jamais l'auteur, le siteId ni les dates internes. */
export interface PublicProperty {
  id: string;
  slug: string;
  reference?: string;
  title: string;
  summary?: string;
  description?: string;
  transaction: Property['transaction'];
  rentPeriod?: Property['rentPeriod'];
  price: number;
  currency: Property['currency'];
  priceOnRequest?: boolean;
  propertyType: Property['propertyType'];
  bedrooms?: number;
  bathrooms?: number;
  size?: number;
  sizeUnit: Property['sizeUnit'];
  location: Property['location'];
  images: Property['images'];
  availability: Property['availability'];
}

export function toPublicProperty(p: Property): PublicProperty {
  return JSON.parse(JSON.stringify({
    id: p.id, slug: p.slug, reference: p.reference, title: p.title, summary: p.summary, description: p.description,
    transaction: p.transaction, rentPeriod: p.rentPeriod, price: p.price, currency: p.currency, priceOnRequest: p.priceOnRequest,
    propertyType: p.propertyType, bedrooms: p.bedrooms, bathrooms: p.bathrooms, size: p.size, sizeUnit: p.sizeUnit,
    location: p.location ?? {}, images: p.images ?? [], availability: p.availability,
  }));
}

export async function publicProperties(reader: StoreReader, siteId: string, opts: { q?: string; transaction?: 'rent' | 'sale'; limit?: number } = {}) {
  const rows = await reader.find<Property>(PROPS(siteId), 'status', 'published', 500);
  return rows
    .filter((p) => p.siteId === siteId && (!opts.transaction || p.transaction === opts.transaction) && matchesQuery(p, opts.q))
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, Math.min(Math.max(opts.limit ?? 50, 1), 100))
    .map(toPublicProperty);
}

export async function publicPropertyBySlug(reader: StoreReader, siteId: string, slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [p] = await reader.find<Property>(PROPS(siteId), 'slug', slug, 1);
  return p && p.siteId === siteId && p.status === 'published' ? toPublicProperty(p) : null;
}

/** Bien publié du site (formulaire de demande) : refuse l'id d'un bien d'un autre site ou non publié. */
export async function publishedPropertyOf(reader: StoreReader, siteId: string, propertyId: string) {
  const p = idOk(propertyId) ? await reader.get<Property>(PROPS(siteId), propertyId) : null;
  return p && p.siteId === siteId && p.status === 'published' ? p : null;
}

/** Prix lisible : « 95 000 AED / an », « Prix sur demande ». */
export function formatPrice(p: Pick<PublicProperty, 'price' | 'currency' | 'priceOnRequest' | 'transaction' | 'rentPeriod'>) {
  if (p.priceOnRequest) return 'Prix sur demande';
  const amount = new Intl.NumberFormat('fr-FR').format(p.price).replace(/ | /g, ' ');
  const period = p.transaction === 'rent' ? { daily: ' / nuit', weekly: ' / semaine', monthly: ' / mois', yearly: ' / an' }[p.rentPeriod || 'monthly'] : '';
  return `${amount} ${p.currency}${period}`;
}
