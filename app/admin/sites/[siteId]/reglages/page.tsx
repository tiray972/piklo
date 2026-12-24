// Réglages d'un site (effet immédiat, hors brouillon) : adresse /s/<slug>, nom de domaine, connexion au CRM, pack métier.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { billingDeps, getStore, sitesBaseHost, operatorForSite, settingsNow } from '@/platform/server';
import { billingStatus, syncSiteDomainOrders } from '@/platform/core/billing';
import { AddressChoice } from '@/platform/admin/AddressChoice';
import { SharingPanel } from '@/platform/admin/SharingPanel';
import { listShares, SHARE_PERMISSIONS } from '@/platform/core/access';
import { agenciesOfClient, pendingInvites } from '@/platform/core/spaces';
import { TransferPanel } from '@/platform/admin/SpacesPanels';
import { getSiteDetail } from '@/platform/core/sites';
import { crmStatus, pendingLeadIds } from '@/platform/core/leads';
import { listDomains, vercelFromEnv } from '@/platform/core/domains';
import { appHosts } from '@/platform/core/hosts';
import { PlatformError } from '@/platform/core/store';
import { visibleAgencies } from '@/platform/core/partner';
import { AdminBar } from '@/platform/brand/Ugm';
import { SettingsPanel } from '@/platform/admin/SettingsPanel';
import { PackPanel } from '@/platform/admin/PackPanel';
import { packStatus } from '@/platform/core/pack';
import { DirectoryPanel } from '@/platform/admin/DirectoryPanel';
import { directoryStatus } from '@/platform/core/directory';

export const dynamic = 'force-dynamic';

export default async function Reglages(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ paiement?: string; commande?: string }> }) {
  const { siteId } = await props.params;
  const { paiement, commande } = await props.searchParams;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/reglages`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  if (access.shared) return <><AdminBar /><main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← Retour au projet</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Réglages réservés au client</h1>
    <p className="text-sm text-neutral-700">Ce projet appartient à votre client ; il vous a donné l&apos;accès « {SHARE_PERMISSIONS[access.shared.permission].label} »{access.shared.via === 'espace' ? ' sur toutes ses pages' : ' sur cette page'}. L&apos;adresse, le nom de domaine, les paiements, le CRM et les accès restent gérés par lui.</p>
  </main></>;
  const store = getStore();
  let detail;
  try { detail = await getSiteDetail(store, op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const vercel = vercelFromEnv();
  const [crm, domains, pending, pack, directory] = await Promise.all([
    crmStatus(store, op.workspaceId, siteId),
    listDomains(store, op.workspaceId, siteId, { baseHost: sitesBaseHost(), appHosts: appHosts(), vercel }),
    pendingLeadIds(store, siteId),
    packStatus(store, op.workspaceId, siteId),
    directoryStatus(store, op.workspaceId, siteId),
  ]);
  const h = await headers();
  const appOrigin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  // Landing en libre-service : choix de l'adresse (Piklo, achat, domaine existant), propriétaire seul.
  let billing = null;
  if (detail.selfServe) {
    const deps = await billingDeps(appOrigin);
    await syncSiteDomainOrders(store, siteId, deps).catch(() => undefined);
    billing = JSON.parse(JSON.stringify(await billingStatus(store, op, siteId, deps)));
  }
  const links = detail.selfServe ? await agenciesOfClient(store, op.workspaceId) : [];
  const canWrite = op.capabilities.includes('publish') && (!billing || billing.owner);
  return <><AdminBar /><main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← {detail.name}</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Réglages du site</h1>
    {billing && !billing.owner && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Seul le propriétaire de cette page peut modifier ses réglages et lui connecter un domaine.</p>}
    {billing && billing.owner && <SharingPanel siteId={siteId} agencies={visibleAgencies((await settingsNow()).agencies, links.map((l) => l.agencyWorkspaceId))} initial={JSON.parse(JSON.stringify(await listShares(store, op, siteId)))} links={JSON.parse(JSON.stringify(links))} />}
    {!detail.selfServe && op.tier === 'agence' && detail.status !== 'archived' && canWrite && <TransferPanel siteId={siteId} siteName={detail.name} initialInvites={JSON.parse(JSON.stringify((await pendingInvites(store, op.workspaceId)).filter((i) => i.siteId === siteId)))} />}
    {billing && <AddressChoice siteId={siteId} view={billing} domains={domains} domainsAuto={Boolean(vercel)} canAct={canWrite} returned={paiement === 'retour'} canceledOrder={paiement === 'annule' && commande && /^ord_[a-f0-9]{16}$/.test(commande) ? commande : null} />}
    <SettingsPanel siteId={siteId} slug={detail.slug} appOrigin={appOrigin} canPublish={canWrite}
      crm={crm} domains={domains} domainsAuto={Boolean(vercel)} pending={pending.length} showDomains={!billing} privateDraft={Boolean(billing && !billing.unlocked)} />
    <PackPanel siteId={siteId} initial={pack} canPublish={canWrite} active={detail.status === 'active'} />
    <DirectoryPanel siteId={siteId} initial={directory} canPublish={canWrite} />
  </main></>;
}
