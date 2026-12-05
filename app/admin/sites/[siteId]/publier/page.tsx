// « Débloquer et publier » d'une landing en libre-service : prix et contenu de l'offre AVANT le paiement, retour du
// prestataire (le déblocage attend la confirmation du webhook), lien public et « Copier le lien » une fois en ligne.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { billingDeps, getStore, operatorForSite } from '@/platform/server';
import { billingStatus } from '@/platform/core/billing';
import { getSiteDetail } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { UnlockPanel } from '@/platform/admin/UnlockPanel';

export const dynamic = 'force-dynamic';

export default async function Publier(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ paiement?: string; commande?: string }> }) {
  const { siteId } = await props.params;
  const q = await props.searchParams;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/publier`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  let detail, status;
  try {
    detail = await getSiteDetail(getStore(), op.workspaceId, siteId);
    status = await billingStatus(getStore(), op, siteId, await billingDeps(origin));
  } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  if (!status.selfServe) redirect(`/admin/sites/${siteId}`);
  const back = q.paiement === 'retour' || q.paiement === 'annule' ? q.paiement : null;
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← Retour à l&apos;éditeur</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">{status.unlocked ? `« ${detail.name} » est en ligne` : `Débloquer et publier « ${detail.name} »`}</h1>
    <UnlockPanel siteId={siteId} initial={JSON.parse(JSON.stringify(status))} back={back} orderId={q.commande && /^ord_[a-f0-9]{16}$/.test(q.commande) ? q.commande : null} />
  </main></>;
}
