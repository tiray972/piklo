/**
 * Blog natif d'un site Piklo : articles rangés sous leur site (`sites/<siteId>/articles`, Firestore
 * `piklo_sites/<siteId>/articles`). Même cloisonnement que les biens : toute lecture part d'un siteId établi côté
 * serveur (nom d'hôte pour le public, `siteOf` — workspace vérifié — pour l'opérateur).
 *
 * Cycle : brouillon (`draft`) → publié (`published`, capacité « publish ») → archivé. Le texte est du texte simple
 * (paragraphes séparés par une ligne vide, **gras**, listes « - ») : aucun HTML n'est accepté ni rendu.
 * Le module « blog » doit être activé sur le site (les sites créés depuis un preset avec blog l'ont déjà).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { slugify } from './hosts';
import { siteOf } from './sites';
import { PlatformError, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { PlatformEvent } from './types';

export type ArticleStatus = 'draft' | 'published' | 'archived';

export interface SiteArticle {
  id: string;
  siteId: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  image?: string;
  imageAlt?: string;
  status: ArticleStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  createdBy: string;
}

const text = (max: number) => z.string().trim().max(max);
export const articleInputSchema = z.object({
  title: text(140).min(3, 'Titre : 3 caractères minimum'),
  slug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/, 'Adresse : minuscules, chiffres et tirets').optional(),
  excerpt: text(300).default(''),
  body: text(20_000).min(20, 'Texte : 20 caractères minimum'),
  image: z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Image : chemin local ou https').optional().or(z.literal('')).transform((v) => v || undefined),
  imageAlt: text(160).optional().transform((v) => v || undefined),
});
export type ArticleInput = z.input<typeof articleInputSchema>;

const COL = (siteId: string) => siteCol(siteId, 'articles');
const idOk = (id: string) => /^[A-Za-z0-9_-]{3,64}$/.test(id);
const nowIso = (now: Date) => now.toISOString();
const MAX_ARTICLES = 300;

function emit(tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) {
  tx.set('events', `evt_${randomUUID().replace(/-/g, '').slice(0, 16)}`, { ...event, at: nowIso(now) });
}

function validate(input: unknown) {
  const parsed = articleInputSchema.safeParse(input);
  if (!parsed.success) throw new PlatformError('INVALID', parsed.error.issues.map((i) => `${i.path.join('.') || 'article'} : ${i.message}`).join(' ; '));
  const v = parsed.data;
  // Résumé par défaut : début du texte, sans marques de mise en forme.
  return { ...v, excerpt: v.excerpt || v.body.replace(/\*\*/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\s+/g, ' ').slice(0, 220).trim() };
}

const byUpdated = (a: SiteArticle, b: SiteArticle) => b.updatedAt.localeCompare(a.updatedAt);

// ─── Opérateur (workspace vérifié) ──────────────────────────────────────────

export async function listArticles(reader: StoreReader, workspaceId: string, siteId: string, opts: { status?: ArticleStatus } = {}) {
  await siteOf(reader, workspaceId, siteId);
  const rows = opts.status
    ? await reader.find<SiteArticle>(COL(siteId), 'status', opts.status, MAX_ARTICLES)
    : await reader.find<SiteArticle>(COL(siteId), 'siteId', siteId, MAX_ARTICLES);
  return rows.filter((a) => a.siteId === siteId).sort(byUpdated);
}

export async function getArticle(reader: StoreReader, workspaceId: string, siteId: string, articleId: string) {
  await siteOf(reader, workspaceId, siteId);
  const a = idOk(articleId) ? await reader.get<SiteArticle>(COL(siteId), articleId) : null;
  if (!a || a.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Article introuvable');
  return a;
}

async function uniqueSlug(tx: StoreTx, siteId: string, wanted: string, selfId: string | null) {
  const root = slugify(wanted).slice(0, 70) || 'article';
  for (let i = 1; i < 60; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    const taken = await tx.find<SiteArticle>(COL(siteId), 'slug', slug, 2);
    if (!taken.some((a) => a.id !== selfId)) return slug;
  }
  throw new PlatformError('CONFLICT', 'Aucune adresse libre pour cet article');
}

/** Crée (sans `articleId`) ou modifie un article. Un nouvel article est un brouillon ; le statut change via `setArticleStatus`. */
export async function saveArticle(store: PlatformStore, workspaceId: string, siteId: string, input: unknown, opts: { articleId?: string; by: string; now?: Date; guard?:(tx:StoreTx,site:import("./types").Site)=>Promise<void>;publishGenerated?:boolean }) {
  const v = validate(input);
  const now = opts.now ?? new Date();
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    if (!site.modules.some((m) => m.id === 'blog' && m.enabled !== false)) throw new PlatformError('CONFLICT', 'Le module Blog n\'est pas activé sur ce site');
    await opts.guard?.(tx,site);
    let current: SiteArticle | null = null;
    if (opts.articleId) {
      current = idOk(opts.articleId) ? await tx.get<SiteArticle>(COL(siteId), opts.articleId) : null;
      if (!current || current.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Article introuvable');
    } else {
      const count = (await tx.find<SiteArticle>(COL(siteId), 'siteId', siteId, MAX_ARTICLES + 1)).length;
      if (count >= MAX_ARTICLES) throw new PlatformError('INVALID', `${MAX_ARTICLES} articles au maximum par site`);
    }
    const id = current?.id ?? `art_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const slug = await uniqueSlug(tx, siteId, v.slug || current?.slug || v.title, current ? id : null);
    const article: SiteArticle = JSON.parse(JSON.stringify({
      ...v, id, siteId, slug,
      status: current?.status ?? 'draft',
      createdAt: current?.createdAt ?? nowIso(now), updatedAt: nowIso(now),
      ...(current?.publishedAt ? { publishedAt: current.publishedAt } : {}),
      createdBy: current?.createdBy ?? opts.by,
    }));
    if(opts.guard&&opts.publishGenerated&&!current){
      article.status='published';
      article.publishedAt=nowIso(now);
      emit(tx,{type:'article.published',workspaceId,siteId,data:{articleId:id}},now);
    }
    tx.set(COL(siteId), id, article as unknown as Record<string, unknown>);
    return article;
  });
}

/** Publie, repasse en brouillon ou archive (publication : capacité « publish » vérifiée par l'appelant). */
export async function setArticleStatus(store: PlatformStore, workspaceId: string, siteId: string, articleId: string, status: ArticleStatus, now = new Date()) {
  if (!['draft', 'published', 'archived'].includes(status)) throw new PlatformError('INVALID', 'Statut inconnu');
  return store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    const a = idOk(articleId) ? await tx.get<SiteArticle>(COL(siteId), articleId) : null;
    if (!a || a.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Article introuvable');
    a.status = status;
    a.updatedAt = nowIso(now);
    if (status === 'published' && !a.publishedAt) a.publishedAt = nowIso(now);
    tx.set(COL(siteId), articleId, a as unknown as Record<string, unknown>);
    if (status === 'published') emit(tx, { type: 'article.published', workspaceId, siteId, data: { articleId } }, now);
    return { id: a.id, slug: a.slug, status: a.status, publishedAt: a.publishedAt };
  });
}

// ─── Public (siteId issu du nom d'hôte) ─────────────────────────────────────

export interface PublicArticle { slug: string; title: string; excerpt: string; date: string; body: string; image?: string; imageAlt?: string }

const toPublic = (a: SiteArticle): PublicArticle => JSON.parse(JSON.stringify({
  slug: a.slug, title: a.title, excerpt: a.excerpt, date: String(a.publishedAt || a.createdAt).slice(0, 10), body: a.body, image: a.image, imageAlt: a.imageAlt,
}));

export async function publicArticles(reader: StoreReader, siteId: string, limit = 12): Promise<PublicArticle[]> {
  const rows = reader.latestPublished ? await reader.latestPublished<SiteArticle>(COL(siteId), Math.min(Math.max(limit,1),100)) : await reader.find<SiteArticle>(COL(siteId), 'status', 'published', MAX_ARTICLES);
  return rows.filter((a) => a.siteId === siteId)
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, Math.min(Math.max(limit, 1), 100)).map(toPublic);
}

export async function publicArticleBySlug(reader: StoreReader, siteId: string, slug: string): Promise<PublicArticle | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [a] = await reader.find<SiteArticle>(COL(siteId), 'slug', slug, 1);
  return a && a.siteId === siteId && a.status === 'published' ? toPublic(a) : null;
}
