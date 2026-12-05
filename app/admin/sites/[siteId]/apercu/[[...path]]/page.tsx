// Aperçu du BROUILLON d'un site (opérateur de son workspace uniquement, non indexé). Les articles du module blog sont
// ceux de la source configurée, comme sur le site publié.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { pageFor, siteOf, toPublicSite } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { blogSource } from '@/platform/modules/blog';
import { SitePage } from '@/platform/render/SitePage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Apercu(props: { params: Promise<{ siteId: string; path?: string[] }> }) {
  const { siteId, path = [] } = await props.params;
  const session = await adminSession();
  if (!session.operator) notFound();
  let site;
  try { site = await siteOf(getStore(), (await operatorForSite(session.operator, siteId))?.operator.workspaceId ?? '', siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const view = JSON.parse(JSON.stringify(toPublicSite(site, site.draft, site.published?.version ?? 0)));
  const page = pageFor(view, path.join('/'));
  if (!page) notFound();
  const blog = view.modules.find((m: { id: string }) => m.id === 'blog');
  const articles = blog && page.sections.some((s) => s.type === 'blog-list') ? await blogSource(blog.settings, fetch, process.env, { reader: getStore(), siteId: site.siteId }).list(12) : [];
  return <SitePage site={view} page={page} articles={articles} ctx={{ preview: true }} />;
}
