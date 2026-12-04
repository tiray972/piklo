/**
 * Adaptateur du module blog (contrat v1). Le Builder lit, il n'écrit jamais dans les collections du Blog Engine.
 *  - « piklo » : articles du site (`sites/<siteId>/articles`), écrits dans le back-office ou par le MCP ;
 *  - « exemple » : les mêmes articles du site, puis les articles d'exemple des réglages du module (démos) ;
 *  - « blog-engine » : API publique de lecture du Blog Engine (GET /api/v1/articles, clé `articles:read` lue dans la
 *    variable d'environnement nommée par `keyEnv` ; la clé n'est jamais stockée dans le site).
 */
import { publicArticleBySlug, publicArticles } from '../core/articles';
import type { StoreReader } from '../core/store';

export interface ArticleSummary { slug: string; title: string; excerpt: string; date: string; image?: string; imageAlt?: string }
export interface Article extends ArticleSummary { body: string }

export interface BlogSource {
  list(limit: number): Promise<ArticleSummary[]>;
  get(slug: string): Promise<Article | null>;
}

type Settings = { source?: string; baseUrl?: string; keyEnv?: string; sample?: Article[] };

/** Site courant (lecture des articles natifs) : siteId établi côté serveur, jamais fourni par le visiteur. */
export interface BlogSite { reader: StoreReader; siteId: string }

export function blogSource(settings: Record<string, unknown>, fetcher: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env, site?: BlogSite): BlogSource {
  const s = settings as Settings;
  if (s.source === 'blog-engine') {
    const base = String(s.baseUrl || '').replace(/\/$/, '');
    const key = s.keyEnv ? env[s.keyEnv] : undefined;
    const call = async (path: string) => {
      if (!base || !key) return null; // non configuré : le module affiche une liste vide, pas d'erreur publique
      const res = await fetcher(`${base}${path}`, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' } as RequestInit).catch(() => null);
      if (!res || !res.ok) return null;
      return res.json().catch(() => null) as Promise<{ data?: unknown } | null>;
    };
    const summary = (a: Record<string, unknown>): ArticleSummary => ({
      slug: String(a.slug || ''), title: String(a.title || ''), excerpt: String(a.excerpt || a.seoDescription || ''),
      date: String(a.publishedAt || a.createdAt || '').slice(0, 10),
    });
    return {
      async list(limit) {
        const json = await call(`/api/v1/articles?status=published&limit=${Math.min(100, Math.max(1, limit))}`);
        return Array.isArray(json?.data) ? (json!.data as Record<string, unknown>[]).map(summary).filter((a) => a.slug) : [];
      },
      async get(slug) {
        const json = await call(`/api/v1/articles/${encodeURIComponent(slug)}`);
        const a = json?.data as Record<string, unknown> | undefined;
        return a && a.slug ? { ...summary(a), body: String(a.content || a.body || '') } : null;
      },
    };
  }
  const sample = s.source === 'exemple' && Array.isArray(s.sample) ? s.sample : [];
  return {
    async list(limit) {
      const own = site ? await publicArticles(site.reader, site.siteId, limit) : [];
      return [...own.map(({ body: _b, ...rest }) => rest), ...sample.map(({ body: _b, ...rest }) => rest)].slice(0, limit);
    },
    async get(slug) {
      const own = site ? await publicArticleBySlug(site.reader, site.siteId, slug) : null;
      return own ?? sample.find((a) => a.slug === slug) ?? null;
    },
  };
}
