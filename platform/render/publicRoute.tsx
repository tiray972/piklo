/**
 * Page publique d'un site, partagée par les deux adresses :
 *  - le nom d'hôte du site (sous-domaine `<slug>.<domaine>` ou domaine propre), via la réécriture de middleware.ts ;
 *  - l'adresse de l'application `/s/<slug>/…` : site en ligne tout de suite, sans domaine (non indexée).
 */
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getStore, resolvePublic } from '@/platform/server';
import { pageFor } from '@/platform/core/sites';
import { publicProperties, publicPropertyBySlug } from '@/platform/core/properties';
import { blogSource } from '@/platform/modules/blog';
import { SitePage, ArticlePage, PropertyPage, LegalPage, LEGAL_PATHS, type RenderCtx } from './SitePage';

export interface PublicRequest { host: string; path: string; code?: string | null; q?: string; ctx?: RenderCtx }

const legalKind = (site: { content: { pages: { path: string }[] } }, path: string) =>
  (Object.keys(LEGAL_PATHS) as Array<keyof typeof LEGAL_PATHS>).find((k) => k === path && !site.content.pages.some((p) => p.path === k));

export async function publicMetadata(req: PublicRequest): Promise<Metadata> {
  const resolution = await resolvePublic(req.host, req.code ?? null);
  if (resolution.kind !== 'site') return { robots: { index: false, follow: false } };
  const site = resolution.site, c = site.content;
  const legal = legalKind(site, req.path);
  const page = legal ? null : pageFor(site, req.path);
  const title = legal ? `${LEGAL_PATHS[legal]} — ${c.name}` : page ? (page.path ? `${page.title} — ${c.name}` : page.title) : c.name;
  const description = page?.description || c.seo?.description;
  // Adresse /s/<slug> : copie de travail, jamais indexée ; sur le domaine du site : adresse canonique et images absolues.
  const onHost = !req.ctx?.base;
  const share = c.brand?.shareImage && (onHost || c.brand.shareImage.startsWith('https://')) ? c.brand.shareImage : undefined;
  return {
    title, description,
    ...(onHost ? { metadataBase: new URL(`https://${req.host}`), alternates: { canonical: `/${req.path}` } } : {}),
    ...(c.brand?.favicon ? { icons: { icon: c.brand.favicon } } : {}),
    openGraph: { title, ...(description ? { description } : {}), siteName: c.name, locale: 'fr_FR', type: 'website', ...(share ? { images: [share] } : {}) },
    robots: site.noindex || !onHost ? { index: false, follow: false } : undefined,
  };
}

export async function PublicRoute(req: PublicRequest) {
  const { path, ctx = {} } = req;
  const resolution = await resolvePublic(req.host, req.code ?? null);
  if (resolution.kind === 'not_found') notFound();
  if (resolution.kind === 'redirect') redirect(ctx.base ? `${ctx.base}/${path}` : `https://${resolution.to}/${path}`);
  if (resolution.kind === 'expired') {
    return <main style={{ fontFamily: 'sans-serif', padding: 40, textAlign: 'center' }}><h1>Cette démonstration a expiré</h1><p>{resolution.siteName}</p></main>;
  }
  if (resolution.kind === 'locked') {
    return <main style={{ fontFamily: 'system-ui, sans-serif', padding: '64px 24px', maxWidth: 480, margin: '0 auto', textAlign: 'center', color: '#111' }}>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Maquette confidentielle</h1>
      <p style={{ color: '#555', lineHeight: 1.5 }}>Cette maquette a été préparée pour vous. Saisissez le code d&apos;accès indiqué dans le message qui vous a transmis ce lien.</p>
      {resolution.wrongCode && <p role="alert" style={{ color: '#b42318', fontWeight: 600 }}>Ce code ne correspond pas. Vérifiez-le (majuscules comprises) et réessayez.</p>}
      <form method="get" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 20 }}>
        <label htmlFor="piklo-code" style={{ position: 'absolute', left: -9999 }}>Code d&apos;accès</label>
        <input id="piklo-code" name="code" autoComplete="off" autoFocus placeholder="Code d'accès" style={{ padding: '10px 12px', border: '1px solid #ccc', borderRadius: 8, fontSize: 16 }} />
        <button type="submit" style={{ padding: '10px 18px', borderRadius: 8, border: 0, background: '#111', color: '#fff', fontWeight: 600, fontSize: 16 }}>Voir la maquette</button>
      </form></main>;
  }
  const site = resolution.site;
  const blog = site.modules.find((m) => m.id === 'blog');
  const hasProperties = site.modules.some((m) => m.id === 'property');
  const parts = path.split('/').filter(Boolean);
  // Article : /blog/<slug> (module blog activé seulement)
  if (parts[0] === 'blog' && parts.length === 2) {
    if (!blog) notFound();
    const article = await blogSource(blog.settings, fetch, process.env, { reader: getStore(), siteId: site.siteId }).get(parts[1]);
    if (!article) notFound();
    return <ArticlePage site={site} article={article} ctx={ctx} />;
  }
  // Fiche d'un bien : /biens/<slug> (module biens activé seulement ; bien publié de CE site)
  if (parts[0] === 'biens' && parts.length === 2) {
    if (!hasProperties) notFound();
    const property = await publicPropertyBySlug(getStore(), site.siteId, parts[1]);
    if (!property) notFound();
    return <PropertyPage site={site} property={property} ctx={ctx} />;
  }
  const legal = legalKind(site, path);
  if (legal) return <LegalPage site={site} kind={legal} ctx={ctx} />;
  const page = pageFor(site, path);
  if (!page) notFound();
  const articles = blog && page.sections.some((s) => s.type === 'blog-list') ? await blogSource(blog.settings, fetch, process.env, { reader: getStore(), siteId: site.siteId }).list(12) : [];
  const q = req.q ? String(req.q).slice(0, 80) : undefined;
  const properties = hasProperties && page.sections.some((s) => s.type === 'property-list') ? await publicProperties(getStore(), site.siteId, { q, limit: 48 }) : undefined;
  return <SitePage site={site} page={page} articles={articles} properties={properties} query={q} ctx={ctx} />;
}
