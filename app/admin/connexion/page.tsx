import { redirect } from 'next/navigation';
import { adminSession, safeNext } from '@/platform/auth/session';
import { AdminBar } from '@/platform/brand/Ugm';
import { LoginForm, WorkspacePicker } from '@/platform/admin/client';
import { getStore, nexusConfig, selfServeOpen } from '@/platform/server';
import { nexusWorkspaces } from '@/platform/auth/nexus';
import { agenciesOfClient } from '@/platform/core/spaces';
import { isUgm } from '@/platform/core/partner';

export const dynamic = 'force-dynamic';

export default async function Connexion(props: { searchParams: Promise<{ suite?: string; changer?: string }> }) {
  const q = await props.searchParams;
  const next = safeNext(q.suite);
  const session = await adminSession();
  // « Changer d'espace » : la personne est déjà connectée, elle vient choisir un autre espace.
  const switching = q.changer === '1' && Boolean(session.operator);
  if (session.operator && !switching) redirect(next);
  // null = session expirée ou refusée par Nexus ; [] = compte valide, sans espace sur Piklo.
  const nexus = nexusConfig();
  const workspaces = session.token && nexus ? await nexusWorkspaces(session.token, nexus) : null;
  // Client d'UGM arrivé par « Payer et publier » : il voit la marque de son agence dès la connexion.
  const siteId = /^\/admin\/(?:payer|sites)\/([A-Za-z0-9_-]{3,64})/.exec(next)?.[1];
  const site = siteId ? await getStore().get<{ workspaceId: string }>('sites', siteId) : null;
  const agency = site ? (await agenciesOfClient(getStore(), site.workspaceId)).find((l) => isUgm(l.agencyWorkspaceId))?.agencyWorkspaceId : null;
  const open = await selfServeOpen();
  return <><AdminBar agency={agency} /><main className="mx-auto max-w-sm space-y-6 px-4 py-16">
    <div><h1 className="text-2xl font-bold text-ugm-nuit">{switching ? 'Changer d\'espace' : 'Connexion'}</h1>{switching ? <a className="text-sm text-neutral-600 underline" href={next}>Rester dans {session.operator?.workspaceName || 'l\'espace en cours'}</a> : <p className="text-sm text-neutral-600">Le même compte que pour le CRM et SimplyMeet.</p>}</div>
    {!session.configured ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Authentification non configurée : définir NEXUS_API_URL.</p>
      : workspaces && workspaces.length ? <WorkspacePicker workspaces={workspaces} next={next} />
      : session.token ? <><p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{workspaces ? 'Ce compte n\'a pas encore d\'espace sur Piklo. Utilisez le lien envoyé par votre agence, ou connectez-vous avec un autre compte.' : 'Votre session a expiré : reconnectez-vous.'}</p><LoginForm next={next} /></>
      : <LoginForm next={next} />}
    {session.configured && !workspaces?.length && open && <p className="text-sm text-neutral-600">Pas encore de compte ? <a className="font-semibold text-ugm-violet underline" href="/admin/inscription">Créer mon compte</a></p>}
  </main></>;
}
