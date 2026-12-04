// Édition d'un site : brouillon, aperçu, publication ; demandes « Je veux ce site » d'une démo.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore } from '@/platform/server';
import { getSiteDetail, listInterests } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { SiteEditor } from '@/platform/admin/SiteEditor';

export const dynamic = 'force-dynamic';

export default async function SitePage(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}`)}`);
  const op = session.operator;
  let detail;
  try { detail = await getSiteDetail(getStore(), op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const interests = detail.status === 'demo' ? await listInterests(getStore(), op.workspaceId, siteId) : [];
  return <><AdminBar /><main className="mx-auto max-w-[1400px] space-y-4 px-4 py-6">
    <nav className="flex flex-wrap items-center justify-between gap-2 text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tous les sites</a>
      <span className="flex flex-wrap gap-2">{[['demandes', '✉ Demandes reçues'], ...(detail.modules.some((m) => m.id === 'property' && m.enabled) ? [['biens', '🏠 Biens']] : []), ['articles', '✎ Blog (articles)'], ['reglages', '⚙ Réglages (adresse, domaine, CRM, pack)']].map(([p, t]) =>
        <a key={p} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 font-semibold hover:border-ugm-violet" href={`/admin/sites/${siteId}/${p}`}>{t}</a>)}</span></nav>
    <h1 className="text-2xl font-bold">{detail.name}</h1>
    {interests.length > 0 && <section className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      <h2 className="font-semibold">« Je veux ce site » ({interests.length})</h2>
      <ul>{interests.map((i) => <li key={i.id}>{new Date(i.at).toLocaleString('fr-FR')} — {i.name} &lt;{i.email}&gt;{i.message ? ` : ${i.message}` : ''}</li>)}</ul>
    </section>}
    <SiteEditor capabilities={op.capabilities} site={{
      siteId: detail.siteId, name: detail.name, url: detail.url, status: detail.status, publishedVersion: detail.publishedVersion,
      unpublishedChanges: detail.unpublishedChanges, draft: detail.draft, demo: detail.demo, draftRev: detail.draftRev, library: detail.library,
    }} />
  </main></>;
}
