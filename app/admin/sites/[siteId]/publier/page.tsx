import {StudioPanel} from '@/platform/admin/StudioPanel';
import {enabled} from '@/platform/core/studio';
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
import { OfferSelect } from '@/platform/admin/OfferSelect';
import { linkOrigin, offersOfAgency } from '@/platform/core/partner';
import { AgendaPanel } from '@/platform/admin/AgendaPanel';
import { UnlockPanel } from '@/platform/admin/UnlockPanel';
import { CopyButton, btnGhost } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

export default async function Publier(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ paiement?: string; commande?: string; transfert?: string }> }) {
  const { siteId } = await props.params;
  const q = await props.searchParams;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/publier`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  const agencyWs = session.operator.workspaceId, sendOrigin = linkOrigin(agencyWs, origin);
  let detail, status;
  try {
    detail = await getSiteDetail(getStore(), op.workspaceId, siteId);
    status = await billingStatus(getStore(), op, siteId, await billingDeps(origin));
  } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  if (!status.selfServe) redirect(`/admin/sites/${siteId}`);
  const back = q.paiement === 'retour' || q.paiement === 'annule' ? q.paiement : null;
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← Retour à l&apos;éditeur</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">{status.unlocked ? (status.publishedVersion ? `« ${detail.name} » est en ligne` : 'Abonnement confirmé. Publiez le brouillon depuis l’éditeur.') : `Débloquer et publier « ${detail.name} »`}</h1>
    {q.transfert === '1' && status.owner && !status.unlocked && <p className="rounded-md bg-ugm-vert/30 px-3 py-2 text-sm text-ugm-nuit">✓ La page est dans votre espace, à votre nom. Vérifiez-la dans l&apos;éditeur si vous le souhaitez, puis publiez-la ci-dessous.</p>}
    {access.shared && !status.unlocked && <section className="space-y-2 rounded-xl border border-ugm-violet/30 bg-white p-5 text-sm">
      <h2 className="font-semibold text-ugm-nuit">Le client valide et paie</h2>
      <p className="text-neutral-600">Seul votre client peut publier cette page en payant. Envoyez-lui ce lien : il voit le prix, paie et la page est en ligne.</p>
      <p className="break-all font-mono text-xs">{`${sendOrigin}/admin/payer/${siteId}`}</p>
      <div className="flex flex-wrap gap-2"><CopyButton text={`${sendOrigin}/admin/payer/${siteId}`}>Copier le lien « Payer et publier »</CopyButton>
        <a className={btnGhost} href={`mailto:?subject=${encodeURIComponent(`Votre page « ${detail.name} » est prête`)}&body=${encodeURIComponent(`Bonjour, votre page « ${detail.name} » est prête. Ce lien affiche le prix et vous permet de la publier :\n\n${sendOrigin}/admin/payer/${siteId}`)}`}>Envoyer par e-mail</a></div>
      {access.shared.permission === 'publication' && <OfferSelect client siteId={siteId} offers={offersOfAgency(agencyWs)} initial={detail.offer} />}
    </section>}
    {status.unlocked && status.owner && <AgendaPanel siteId={siteId} title="Votre agenda est prêt" />}
    {enabled()&&status.owner&&(!status.lastPageOrder||['canceled','failed','expired'].includes(status.lastPageOrder.status))&&<StudioPanel billing id={siteId}/>}
    {(!enabled()||status.lastPageOrder?.status==='open'||status.unlocked)&&<UnlockPanel siteId={siteId} initial={JSON.parse(JSON.stringify(status))} back={back} orderId={q.commande && /^ord_[a-f0-9]{16}$/.test(q.commande) ? q.commande : null} />}
  </main></>;
}
