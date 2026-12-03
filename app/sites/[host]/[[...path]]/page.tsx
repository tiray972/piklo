// Rendu public d'un site (atteint par réécriture depuis middleware.ts). Toujours dynamique : une publication est
// visible immédiatement, sur ce site seulement, sans redéploiement.
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { resolvePublic } from '@/platform/server';
import { pageFor } from '@/platform/core/sites';
import { blogSource } from '@/platform/modules/blog';
import { SitePage, ArticlePage } from '@/platform/render/SitePage';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ host: string; path?: string[] }>; searchParams: Promise<{ code?: string }> };

async function load(props: Props) {
  const { host, path = [] } = await props.params;
  const { code } = await props.searchParams;
  return { resolution: await resolvePublic(decodeURIComponent(host), code ?? null), path: path.join('/') };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { resolution, path } = await load(props);
  if (resolution.kind !== 'site') return { robots: { index: false, follow: false } };
  const page = pageFor(resolution.site, path);
  return {
    title: page ? (page.path ? `${page.title} — ${resolution.site.content.name}` : page.title) : resolution.site.content.name,
    description: page?.description,
    robots: resolution.site.noindex ? { index: false, follow: false } : undefined,
  };
}

export default async function Page(props: Props) {
  const { resolution, path } = await load(props);
  if (resolution.kind === 'not_found') notFound();
  if (resolution.kind === 'redirect') redirect(`https://${resolution.to}/${path}`);
  if (resolution.kind === 'expired') {
    return <main style={{ fontFamily: 'sans-serif', padding: 40, textAlign: 'center' }}><h1>Cette démonstration a expiré</h1><p>{resolution.siteName}</p></main>;
  }
  if (resolution.kind === 'locked') {
    return <main style={{ fontFamily: 'sans-serif', padding: 40, textAlign: 'center' }}><h1>Aperçu confidentiel</h1>
      <form method="get"><input name="code" placeholder="Code d'accès" style={{ padding: 8 }} /> <button type="submit">Voir</button></form></main>;
  }
  const site = resolution.site;
  const blog = site.modules.find((m) => m.id === 'blog');
  // Article : /blog/<slug> (module blog activé seulement)
  const parts = path.split('/');
  if (parts[0] === 'blog' && parts.length === 2) {
    if (!blog) notFound();
    const article = await blogSource(blog.settings).get(parts[1]);
    if (!article) notFound();
    return <ArticlePage site={site} article={article} />;
  }
  const page = pageFor(site, path);
  if (!page) notFound();
  const articles = blog && page.sections.some((s) => s.type === 'blog-list') ? await blogSource(blog.settings).list(12) : [];
  return <SitePage site={site} page={page} articles={articles} />;
}
