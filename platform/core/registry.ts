/**
 * Registres : types de sections (schéma de réglages validé côté serveur) et modules (contrat versionné).
 * Un métier = un preset (pages + sections + modules), jamais du code dédié. Aucun code n'est chargé depuis l'admin :
 * seuls les types déclarés ici existent.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const href = z.string().trim().max(300).regex(/^(\/[^\s]*|https?:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+)$/, 'Lien invalide');
const image = z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Image : chemin local ou https');

export const SECTION_SCHEMAS = {
  hero: z.object({
    title: text(120).min(1), subtitle: text(300).optional(),
    ctaLabel: text(40).optional(), ctaHref: href.optional(), image: image.optional(),
  }),
  'text-image': z.object({
    title: text(120).min(1), text: text(2000).min(1), image: image.optional(),
    imageSide: z.enum(['left', 'right']).default('right'),
  }),
  features: z.object({
    title: text(120).optional(),
    items: z.array(z.object({ title: text(80).min(1), text: text(400).min(1) })).min(1).max(6),
  }),
  faq: z.object({
    title: text(120).optional(),
    items: z.array(z.object({ q: text(200).min(1), a: text(1200).min(1) })).min(1).max(12),
  }),
  cta: z.object({ title: text(120).min(1), text: text(400).optional(), label: text(40).min(1), href }),
  contact: z.object({ title: text(120).min(1), text: text(400).optional() }),
  /** Fournie par le module « blog ». */
  'blog-list': z.object({ title: text(120).optional(), limit: z.number().int().min(1).max(12).default(3) }),
  /** Fournie par le module « biens » : annonces publiées du site, avec recherche facultative. */
  'property-list': z.object({
    title: text(120).optional(), limit: z.number().int().min(1).max(24).default(6),
    transaction: z.enum(['rent', 'sale']).optional(), search: z.boolean().default(false),
  }),
} as const;

export type SectionType = keyof typeof SECTION_SCHEMAS;
export const isSectionType = (t: string): t is SectionType => t in SECTION_SCHEMAS;

/** Réglages d'une section ajoutée vide (back-office, MCP) : valides tels quels, à personnaliser ensuite. */
export const SECTION_DEFAULTS: Record<SectionType, Record<string, unknown>> = {
  hero: { title: 'Titre principal', subtitle: 'Une phrase qui dit ce que vous faites et pour qui.', ctaLabel: 'Nous contacter', ctaHref: '/contact' },
  'text-image': { title: 'Titre', text: 'Votre texte.', imageSide: 'right' },
  features: { title: 'Nos atouts', items: [{ title: 'Atout', text: 'Description courte.' }] },
  faq: { title: 'Questions fréquentes', items: [{ q: 'Question ?', a: 'Réponse.' }] },
  cta: { title: 'Un projet ?', text: 'Parlons-en.', label: 'Écrire', href: '/contact' },
  contact: { title: 'Nous écrire' },
  'blog-list': { title: 'Actualités', limit: 3 },
  'property-list': { title: 'Nos biens', limit: 6, search: false },
};

/** Description des sections pour les humains et les IA (libellé + champs). */
export const SECTION_DOCS: Record<SectionType, { label: string; fields: string }> = {
  hero: { label: 'Bandeau d\'accueil', fields: 'title (≤120, obligatoire), subtitle (≤300), ctaLabel (≤40), ctaHref (lien /chemin, https://, mailto:, tel:), image (/chemin ou https://)' },
  'text-image': { label: 'Texte et image', fields: 'title (≤120, obligatoire), text (≤2000, obligatoire), image, imageSide (left | right)' },
  features: { label: 'Atouts / prestations', fields: 'title (≤120), items : 1 à 6 × { title (≤80), text (≤400) }' },
  faq: { label: 'Questions fréquentes', fields: 'title (≤120), items : 1 à 12 × { q (≤200), a (≤1200) }' },
  cta: { label: 'Appel à l\'action', fields: 'title (≤120, obligatoire), text (≤400), label (≤40, obligatoire), href (lien, obligatoire)' },
  contact: { label: 'Contact', fields: 'title (≤120, obligatoire), text (≤400). Formulaire simulé sur une démo.' },
  'blog-list': { label: 'Derniers articles (module blog)', fields: 'title (≤120), limit (1 à 12)' },
  'property-list': { label: 'Biens publiés (module biens)', fields: 'title (≤120), limit (1 à 24), transaction (rent | sale, facultatif), search (booléen : champ de recherche)' },
};

/** Section → module requis (une section d'un module désactivé n'est pas rendue). */
export const SECTION_MODULE: Partial<Record<SectionType, string>> = { 'blog-list': 'blog', 'property-list': 'property' };

export function validateSection(type: string, settings: unknown): { ok: true; settings: Record<string, unknown> } | { ok: false; error: string } {
  if (!isSectionType(type)) return { ok: false, error: `Type de section inconnu : ${type}` };
  const parsed = SECTION_SCHEMAS[type].safeParse(settings);
  if (!parsed.success) return { ok: false, error: `${type} : ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}` };
  return { ok: true, settings: parsed.data as Record<string, unknown> };
}

// ─── Modules ────────────────────────────────────────────────────────────────

export interface ModuleDescriptor {
  id: string;
  version: number;
  label: string;
  settingsSchema: z.ZodTypeAny;
  /** Sections fournies. */
  sections: SectionType[];
  /** Routes publiques fournies (motifs de chemin). Désactivé → 404, données conservées. */
  routes: string[];
  capabilities: string[];
  events: string[];
  dependencies: string[];
}

export const MODULES: Record<string, ModuleDescriptor> = {
  blog: {
    id: 'blog', version: 1, label: 'Blog',
    settingsSchema: z.object({
      /** « exemple » : articles d'exemple stockés avec le site (démos) ; « blog-engine » : API du Blog Engine. */
      source: z.enum(['exemple', 'blog-engine']),
      baseUrl: z.string().url().optional(),
      /** Nom de la variable d'environnement qui contient la clé de lecture (la clé n'est jamais stockée ici). */
      keyEnv: z.string().regex(/^[A-Z0-9_]+$/).optional(),
      sample: z.array(z.object({ slug: z.string(), title: z.string(), excerpt: z.string(), body: z.string(), date: z.string() })).max(20).optional(),
    }).superRefine((v, ctx) => {
      if (v.source === 'blog-engine' && (!v.baseUrl || !v.keyEnv)) ctx.addIssue({ code: 'custom', message: 'blog-engine : baseUrl et keyEnv obligatoires' });
    }),
    sections: ['blog-list'], routes: ['blog', 'blog/:slug'],
    capabilities: ['articles:read'], events: [], dependencies: [],
  },
  /**
   * Biens immobiliers (contrat aligné sur Property Engine). Données sous le site : `sites/<siteId>/properties` ;
   * demandes sur un bien → `sites/<siteId>/leads` → CRM Nexus du workspace du site.
   */
  property: {
    id: 'property', version: 1, label: 'Biens (annonces)',
    settingsSchema: z.object({}),
    sections: ['property-list'], routes: ['biens', 'biens/:slug'],
    capabilities: ['properties:read', 'properties:write', 'leads:write'], events: ['property.published', 'lead.received', 'lead.sent'], dependencies: [],
  },
};

export function validateModuleSettings(id: string, settings: unknown) {
  const mod = MODULES[id];
  if (!mod) return { ok: false as const, error: `Module inconnu : ${id}` };
  const parsed = mod.settingsSchema.safeParse(settings);
  return parsed.success ? { ok: true as const, settings: parsed.data as Record<string, unknown> } : { ok: false as const, error: parsed.error.issues.map((i) => i.message).join(' ; ') };
}
