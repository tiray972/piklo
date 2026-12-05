// Biens d'un site (agences immobilières) : annonces en brouillon, en ligne ou archivées ; disponibilité.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { getSiteDetail } from '@/platform/core/sites';
import { listProperties } from '@/platform/core/properties';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { PropertiesPanel, type PropertyRow } from '@/platform/admin/PropertiesPanel';

export const dynamic = 'force-dynamic';

export default async function Biens(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/biens`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  let detail;
  try { detail = await getSiteDetail(getStore(), op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const rows = await listProperties(getStore(), op.workspaceId, siteId);
  const hasModule = detail.modules.some((m) => m.id === 'property' && m.enabled);
  return <><AdminBar /><main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← {detail.name}</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Biens</h1>
    {!hasModule && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Ce site n&apos;a pas le module « Biens » : les annonces s&apos;enregistrent mais ne s&apos;affichent que sur un site immobilier (section « Liste des biens »).</p>}
    {detail.status === 'demo' && <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">Démo : les biens mis en ligne ici s&apos;affichent aussi sur la démo (utile pour montrer au prospect ses propres annonces).</p>}
    <PropertiesPanel siteId={siteId} initial={rows as unknown as PropertyRow[]} canEdit={op.capabilities.includes('edit')} canPublish={op.capabilities.includes('publish')} publicBase={detail.url ?? `/s/${detail.slug}`} />
  </main></>;
}
