// Demandes reçues par un site : contact, rendez-vous, biens, newsletter ; état d'envoi au CRM et renvoi.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { getSiteDetail } from '@/platform/core/sites';
import { crmStatus, listLeads } from '@/platform/core/leads';
import { PlatformError } from '@/platform/core/store';
import { AdminBar } from '@/platform/brand/Ugm';
import { LeadsList } from '@/platform/admin/LeadsList';

export const dynamic = 'force-dynamic';

export default async function Demandes(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}/demandes`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  let detail;
  try { detail = await getSiteDetail(getStore(), op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const [leads, crm] = await Promise.all([listLeads(getStore(), op.workspaceId, siteId), crmStatus(getStore(), op.workspaceId, siteId)]);
  return <><AdminBar /><main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href={`/admin/sites/${siteId}`}>← {detail.name}</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Demandes reçues</h1>
    {!crm.connected && detail.status !== 'demo' && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Ce site n&apos;est pas relié au CRM : les demandes restent ici. <a className="font-semibold underline" href={`/admin/sites/${siteId}/reglages`}>Relier au CRM</a></p>}
    {detail.status === 'demo' && <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">Démo : les formulaires sont simulés, rien n&apos;est enregistré ici. Les « Je veux ce site » apparaissent sur la page du site.</p>}
    <LeadsList siteId={siteId} canEdit={op.capabilities.includes('edit')}
      leads={leads.map((l) => ({ id: l.id, form: l.form, createdAt: l.createdAt, name: l.name, email: l.email, phone: l.phone, message: l.message, page: l.page, property: l.property, appointment: l.appointment, status: l.status, attempts: l.attempts, lastError: l.lastError }))} />
  </main></>;
}
