import { redirect } from 'next/navigation';
import { adminSession, safeNext, workspacesOf } from '@/platform/auth/session';
import { AdminBar } from '@/platform/brand/Ugm';
import { LoginForm, WorkspacePicker } from '@/platform/admin/client';
import { selfServeEnabled } from '@/platform/auth/nexus';

export const dynamic = 'force-dynamic';

export default async function Connexion(props: { searchParams: Promise<{ suite?: string }> }) {
  const next = safeNext((await props.searchParams).suite);
  const session = await adminSession();
  if (session.operator) redirect(next);
  const workspaces = session.token ? await workspacesOf(session.token) : null;
  return <><AdminBar /><main className="mx-auto max-w-sm space-y-6 px-4 py-16">
    <div><h1 className="text-2xl font-bold text-ugm-nuit">Connexion</h1><p className="text-sm text-neutral-600">Avec votre compte Nexus (le même que le CRM).</p></div>
    {!session.configured ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Authentification non configurée : définir NEXUS_API_URL.</p>
      : workspaces && workspaces.length ? <WorkspacePicker workspaces={workspaces} next={next} />
      : <LoginForm next={next} />}
    {session.configured && !workspaces?.length && selfServeEnabled() && <p className="text-sm text-neutral-600">Pas encore de compte ? <a className="font-semibold text-ugm-violet underline" href="/admin/inscription">Créer ma landing page</a></p>}
  </main></>;
}
