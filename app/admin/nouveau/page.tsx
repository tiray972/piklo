// Création d'un site en trois étapes (métier → identité → mise en ligne).
import { redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { sitesBaseHost } from '@/platform/server';
import { PRESETS } from '@/platform/presets';
import { linkOrigin } from '@/platform/core/partner';
import { AdminBar } from '@/platform/brand/Ugm';
import { Onboarding } from '@/platform/admin/Onboarding';

export const dynamic = 'force-dynamic';

export default async function Nouveau() {
  const session = await adminSession();
  if (!session.token || !session.operator) redirect('/admin/connexion?suite=/admin/nouveau');
  const domainReady = !/^localhost|\.test$|\.local$/.test(sitesBaseHost());
  const selfServe = session.operator.tier === 'libre';
  return <><AdminBar /><main className="mx-auto max-w-3xl px-4 py-10">
    <a href="/admin" className="text-sm text-neutral-500 hover:underline">← Tableau de bord</a>
    <h1 className="mb-6 mt-2 text-3xl font-bold">{selfServe ? 'Créer mon site' : 'Créer un site'}</h1>
    <Onboarding presets={Object.values(PRESETS).map((p) => ({ id: p.id, label: p.label }))} canCreate={session.operator.capabilities.includes('edit')} domainReady={domainReady} linkOrigin={linkOrigin(session.operator.workspaceId, '')} selfServe={selfServe} />
  </main></>;
}
