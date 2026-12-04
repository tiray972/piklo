// sitemap.xml et robots.txt de chaque site (servis sur son domaine par la réécriture de middleware.ts).
// Démo, site non indexable ou hôte inconnu : robots.txt interdit tout, sitemap vide.
import { getStore, resolvePublic } from '@/platform/server';
import { publicArticles } from '@/platform/core/articles';
import { publicProperties } from '@/platform/core/properties';
import { LEGAL_PATHS } from './SitePage';

const xml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function sitemapFor(host: string): Promise<string> {
  const resolution = await resolvePublic(host, null);
  const urls: string[] = [];
  if (resolution.kind === 'site' && !resolution.site.noindex) {
    const site = resolution.site;
    const base = `https://${host}`;
    for (const p of site.content.pages) urls.push(`${base}/${p.path}`);
    for (const k of Object.keys(LEGAL_PATHS)) if (!site.content.pages.some((p) => p.path === k)) urls.push(`${base}/${k}`);
    if (site.modules.some((m) => m.id === 'blog')) for (const a of await publicArticles(getStore(), site.siteId, 100)) urls.push(`${base}/blog/${a.slug}`);
    if (site.modules.some((m) => m.id === 'property')) for (const b of await publicProperties(getStore(), site.siteId, { limit: 200 })) urls.push(`${base}/biens/${b.slug}`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${xml(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export async function robotsFor(host: string): Promise<string> {
  const resolution = await resolvePublic(host, null);
  if (resolution.kind !== 'site' || resolution.site.noindex) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap.xml\n`;
}
