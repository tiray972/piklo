// Blog natif d'un site : liste des articles, écriture, publication. Mêmes fonctions que le MCP (platform/core/articles.ts).
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { getSiteDetail } from '@/platform/core/sites';
import { listArticles } from '@/platform/core/articles';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { ArticlesManager } from '@/platform/admin/ArticlesManager';

export const dynamic = 'force-dynamic';

export default async function Articles(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/articles`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  let detail;
  try { detail = await getSiteDetail(getStore(), op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const enabled = detail.modules.some((m: { id: string; enabled: boolean }) => m.id === 'blog' && m.enabled !== false);
  const articles = enabled ? await listArticles(getStore(), op.workspaceId, siteId) : [];
  return <><AdminBar /><main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← {detail.name}</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Blog</h1>
    <ArticlesManager siteId={siteId} slug={detail.slug} enabled={enabled} canPublish={op.capabilities.includes('publish')} canEdit={op.capabilities.includes('edit')}
      articles={articles.map(({ createdBy: _c, ...a }) => a)} />
  </main></>;
}
