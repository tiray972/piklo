// Réglages de l'espace : abonnement et modules (SimplyMeet, CRM, Mailer, éditeur). L'abonnement d'un site reste sur sa page « Publier ».
import { redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { AdminBar } from '@/platform/brand/Ugm';
import { SubscriptionScreen } from '@/platform/admin/SubscriptionScreen';

export const dynamic = 'force-dynamic';

export default async function Abonnement() {
  const session = await adminSession();
  if (!session.operator) redirect('/admin/connexion?suite=/admin/abonnement');
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tableau de bord</a></nav>
    <h1 className="text-2xl font-bold text-ugm-nuit">Abonnement et modules</h1>
    <SubscriptionScreen workspaceId={session.operator.workspaceId} />
  </main></>;
}
