// Réglages de la plateforme Piklo : agence, libre-service, tarif des landings, marge sur les domaines (piklo_settings),
// demandes de statut agence, et état des secrets restés dans Vercel. Admins et propriétaires d'un workspace de la
// plateforme (PIKLO_ALLOWED_WORKSPACES) seulement.
import { notFound, redirect } from 'next/navigation';
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { getStore, settingsNow } from '@/platform/server';
import { canEditSettings, CURRENCIES, bootstrapAgencies } from '@/platform/core/settings';
import { secretsStatus } from '@/platform/core/secrets';
import { paymentStatus } from '@/platform/core/payment-status';
import { AdminBar } from '@/platform/brand/Ugm';
import { PlatformSettingsPanel } from '@/platform/admin/PlatformSettingsPanel';
import { AgencyRequestsPanel } from '@/platform/admin/SpacesPanels';
import { listAgencyRequests } from '@/platform/core/spaces';

export const dynamic = 'force-dynamic';

export default async function Plateforme() {
  const session = await adminSession();
  if (!session.token || !session.operator) redirect('/admin/connexion?suite=/admin/plateforme');
  if (!canEditSettings(session.operator)) notFound();
  const [settings, mine, requests, payments] = await Promise.all([settingsNow(), workspacesOf(session.token, { all: true }), listAgencyRequests(getStore()), paymentStatus()]);
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tableau de bord</a></nav>
    <div className="space-y-1">
      <h1 className="text-2xl font-bold text-ugm-nuit">Réglages de la plateforme</h1>
      <p className="text-sm text-neutral-600">Les comptes, workspaces, membres et rôles sont gérés par Nexus Core. Ici, seulement ce que Piklo doit savoir en plus : quels workspaces sont l&apos;agence, si les clients peuvent s&apos;inscrire seuls, et le prix d&apos;une landing. Enregistré en base, effet immédiat, sans redéployer.</p>
    </div>
    <AgencyRequestsPanel initial={JSON.parse(JSON.stringify(requests))} />
    <PlatformSettingsPanel initial={JSON.parse(JSON.stringify(settings))} secrets={secretsStatus()} payments={payments} myWorkspaces={mine}
      locked={bootstrapAgencies()} currencies={[...CURRENCIES]} currentWorkspace={session.operator.workspaceId} />
  </main></>;
}
