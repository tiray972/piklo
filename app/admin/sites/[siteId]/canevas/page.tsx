// Canevas de l'éditeur visuel (lot 9) : chargé UNE fois dans l'iframe de l'éditeur, puis piloté par messages.
// Le brouillon est rendu dans le navigateur à chaque modification ; seuls les articles et les biens (données lues une
// fois) viennent du serveur. Opérateur du workspace uniquement, non indexé.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { siteOf, toPublicSite } from '@/platform/core/sites';
import { publicProperties } from '@/platform/core/properties';
import { PlatformError } from '@/platform/core/store';
import { blogSource } from '@/platform/modules/blog';
import { EditCanvas } from '@/platform/render/EditCanvas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Canevas(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ p?: string }> }) {
  const [{ siteId }, { p = '' }] = await Promise.all([props.params, props.searchParams]);
  const session = await adminSession();
  if (!session.operator) notFound();
  let site;
  try { site = await siteOf(getStore(), (await operatorForSite(session.operator, siteId))?.operator.workspaceId ?? '', siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const view = JSON.parse(JSON.stringify(toPublicSite(site, site.draft, site.published?.version ?? 0)));
  const has = (id: string) => view.modules.some((m: { id: string }) => m.id === id);
  const blog = view.modules.find((m: { id: string }) => m.id === 'blog');
  // Lus en parallèle et une seule fois ; une source injoignable n'empêche pas d'éditer.
  const [articles, properties] = await Promise.all([
    blog ? blogSource(blog.settings, fetch, process.env, { reader: getStore(), siteId: site.siteId }).list(12).catch(() => []) : [],
    has('property') ? publicProperties(getStore(), site.siteId, { limit: 24 }).catch(() => []) : [],
  ]);
  return <EditCanvas base={view} initial={{ content: view.content, path: p.replace(/[^a-z0-9/-]/g, '') }} articles={JSON.parse(JSON.stringify(articles))} properties={JSON.parse(JSON.stringify(properties))} />;
}
