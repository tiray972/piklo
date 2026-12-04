// Prospection : landing pages de démo personnalisées en lot (une par prospect), prêtes à envoyer par e-mail.
import { redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { AdminBar } from '@/platform/brand/Ugm';
import { ProspectBulk } from '@/platform/admin/ProspectBulk';
import { FollowUpPanel } from '@/platform/admin/FollowUpPanel';
import { getStore } from '@/platform/server';
import { followUpStatus, listDemoTracking } from '@/platform/core/tracking';

export const dynamic = 'force-dynamic';

export default async function Prospection() {
  const session = await adminSession();
  if (!session.token || !session.operator) redirect('/admin/connexion?suite=/admin/prospection');
  const ws = session.operator.workspaceId;
  const [status, demos] = await Promise.all([followUpStatus(getStore(), ws), listDemoTracking(getStore(), ws)]);
  return <><AdminBar /><main className="mx-auto max-w-4xl px-4 py-10">
    <a href="/admin" className="text-sm text-neutral-500 hover:underline">← Tableau de bord</a>
    <h1 className="mb-2 mt-2 text-3xl font-bold">Prospection</h1>
    <p className="mb-6 text-neutral-600">Une landing page de démonstration par prospect, à son nom, en ligne tout de suite : non indexée, formulaires désactivés, bouton « Je veux ce site ». Collez la liste, envoyez les liens.</p>
    <ProspectBulk canCreate={session.operator.capabilities.includes('edit')} />
    <FollowUpPanel initialStatus={status} demos={demos} canPublish={session.operator.capabilities.includes('publish')} />
  </main></>;
}
