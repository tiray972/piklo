// Lien « Payer et publier » envoyé par l'agence au client : ouvre la page de paiement de SA landing, dans son espace
// (changement d'espace proposé si besoin). Rien n'est révélé à un autre compte.
import { notFound, redirect } from 'next/navigation';
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { getStore } from '@/platform/server';
import type { Site } from '@/platform/core/types';
import { agenciesOfClient } from '@/platform/core/spaces';
import { isUgm } from '@/platform/core/partner';
import { AdminBar } from '@/platform/brand/Ugm';
import { LogoutButton, WorkspacePicker } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

export default async function Payer(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(siteId)) notFound();
  const here = `/admin/payer/${siteId}`, target = `/admin/sites/${siteId}/publier`;
  const session = await adminSession();
  if (!session.token) redirect(`/admin/connexion?suite=${encodeURIComponent(here)}`);
  const site = await getStore().get<Site>('sites', siteId);
  if (site && session.operator?.workspaceId === site.workspaceId) redirect(target);
  const mine = site?.selfServe ? (await workspacesOf(session.token, { all: true })).filter((w) => w.id === site.workspaceId) : [];
  // Marque du lien : UGM seulement si la page vient d'elle.
  const agency = site ? (await agenciesOfClient(getStore(), site.workspaceId)).find((l) => isUgm(l.agencyWorkspaceId))?.agencyWorkspaceId : null;
  return <><AdminBar agency={agency} /><main className="mx-auto max-w-sm space-y-6 px-4 py-16">
    <h1 className="text-2xl font-bold text-ugm-nuit">Payer et publier</h1>
    {mine.length ? <><p className="text-sm text-neutral-600">Cette page est dans un autre de vos espaces : ouvrez-le pour voir le prix et la publier.</p><WorkspacePicker workspaces={mine} next={target} /></>
      : <p className="text-sm text-neutral-700">Ce lien est destiné au propriétaire de la page. Connectez-vous avec son compte.</p>}
    <LogoutButton />
  </main></>;
}
