// Réglages d'un site (effet immédiat, hors brouillon) : adresse /s/<slug>, nom de domaine, connexion au CRM, pack métier.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, sitesBaseHost } from '@/platform/server';
import { getSiteDetail } from '@/platform/core/sites';
import { crmStatus, pendingLeadIds } from '@/platform/core/leads';
import { listDomains, vercelFromEnv } from '@/platform/core/domains';
import { appHosts } from '@/platform/core/hosts';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { SettingsPanel } from '@/platform/admin/SettingsPanel';
import { PackPanel } from '@/platform/admin/PackPanel';
import { packStatus } from '@/platform/core/pack';

export const dynamic = 'force-dynamic';

export default async function Reglages(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/reglages`)}`);
  const op = session.operator;
  const store = getStore();
  let detail;
  try { detail = await getSiteDetail(store, op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const vercel = vercelFromEnv();
  const [crm, domains, pending, pack] = await Promise.all([
    crmStatus(store, op.workspaceId, siteId),
    listDomains(store, op.workspaceId, siteId, { baseHost: sitesBaseHost(), appHosts: appHosts(), vercel }),
    pendingLeadIds(store, siteId),
    packStatus(store, op.workspaceId, siteId),
  ]);
  const h = await headers();
  const appOrigin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  return <><AdminBar /><main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← {detail.name}</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Réglages du site</h1>
    <SettingsPanel siteId={siteId} slug={detail.slug} appOrigin={appOrigin} canPublish={op.capabilities.includes('publish')}
      crm={crm} domains={domains} domainsAuto={Boolean(vercel)} pending={pending.length} />
    <PackPanel siteId={siteId} initial={pack} canPublish={op.capabilities.includes('publish')} active={detail.status === 'active'} />
  </main></>;
}
