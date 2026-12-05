// Réglages de la plateforme Piklo : agence, libre-service, tarif des landings, marge sur les domaines (piklo_settings),
// et état des secrets restés dans Vercel. Admins et propriétaires d'un workspace de l'agence seulement.
import { notFound, redirect } from 'next/navigation';
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { settingsNow } from '@/platform/server';
import { canEditSettings, CURRENCIES, bootstrapAgencies } from '@/platform/core/settings';
import { secretsStatus } from '@/platform/core/secrets';
import { AdminBar } from '@/platform/brand/Ugm';
import { PlatformSettingsPanel } from '@/platform/admin/PlatformSettingsPanel';

export const dynamic = 'force-dynamic';

export default async function Plateforme() {
  const session = await adminSession();
  if (!session.token || !session.operator) redirect('/admin/connexion?suite=/admin/plateforme');
  if (!canEditSettings(session.operator)) notFound();
  const [settings, mine] = await Promise.all([settingsNow(), workspacesOf(session.token, { all: true })]);
  return <><AdminBar /><main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <nav className="text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tableau de bord</a></nav>
    <div className="space-y-1">
      <h1 className="text-2xl font-bold text-ugm-nuit">Réglages de la plateforme</h1>
      <p className="text-sm text-neutral-600">Les comptes, workspaces, membres et rôles sont gérés par Nexus Core. Ici, seulement ce que Piklo doit savoir en plus : quels workspaces sont l&apos;agence, si les clients peuvent s&apos;inscrire seuls, et le prix d&apos;une landing. Enregistré en base, effet immédiat, sans redéployer.</p>
    </div>
    <PlatformSettingsPanel initial={JSON.parse(JSON.stringify(settings))} secrets={secretsStatus()} myWorkspaces={mine}
      locked={bootstrapAgencies()} currencies={[...CURRENCIES]} currentWorkspace={session.operator.workspaceId} />
  </main></>;
}
