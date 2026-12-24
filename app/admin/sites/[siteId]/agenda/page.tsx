// « Mon agenda » d'un site : rendez-vous à venir, accès direct à SimplyMeet, liaison avec Google Agenda.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { getSiteDetail } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { AgendaPanel } from '@/platform/admin/AgendaPanel';

export const dynamic = 'force-dynamic';

export default async function Agenda(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ google?: string; reason?: string }> }) {
  const { siteId } = await props.params;
  const q = await props.searchParams;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/agenda`)}`);
  const access = await operatorForSite(session.operator, siteId, 'read', 'agenda');
  if (!access) notFound();
  let detail;
  try { detail = await getSiteDetail(getStore(), access.operator.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const locked = detail.status !== 'active' || Boolean(detail.selfServe && !detail.selfServe.unlocked);
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tableau de bord</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Mon agenda · {detail.name}</h1>
    {locked ? <p className="rounded-xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">L&apos;agenda s&apos;ouvre dès que la page est payée et en ligne. {detail.selfServe && <a className="font-semibold text-ugm-violet underline" href={`/admin/sites/${siteId}/publier`}>Débloquer et publier</a>}</p>
      : <AgendaPanel siteId={siteId} google={q.google === 'connected' ? 'ok' : q.google === 'error' ? (q.reason === 'missing_scope' ? 'droits' : q.reason === 'access_denied' ? 'annule' : 'erreur') : null} />}
  </main></>;
}
