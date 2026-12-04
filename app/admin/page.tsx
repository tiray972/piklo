// Tableau de bord : créer un site en un clic, liste des sites du workspace, assistants IA autorisés.
import { redirect } from 'next/navigation';
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { getStore } from '@/platform/server';
import { listSites } from '@/platform/core/sites';
import { listGrants } from '@/platform/auth/oauth';
import { AssistantsList, CopyButton, LogoutButton, WorkspacePicker, btnGhost, btnPrimary } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, string> = { demo: 'Démo', active: 'Site actif', paused: 'En pause', archived: 'Archivé' };

export default async function Admin() {
  const session = await adminSession();
  if (!session.token) redirect('/admin/connexion');
  if (!session.operator) {
    const workspaces = await workspacesOf(session.token);
    return <main className="mx-auto max-w-sm space-y-6 px-4 py-16"><h1 className="text-2xl font-bold">Piklo</h1>
      {workspaces.length ? <WorkspacePicker workspaces={workspaces} next="/admin" /> : <p className="text-sm">Session expirée ou aucun workspace. <a className="underline" href="/admin/connexion">Se reconnecter</a></p>}
      <LogoutButton /></main>;
  }
  const op = session.operator;
  const [sites, grants] = await Promise.all([listSites(getStore(), op.workspaceId), listGrants(getStore(), op.workspaceId)]);
  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Piklo</h1><p className="text-sm text-neutral-600">{op.workspaceName || op.workspaceId} · {op.name} ({op.role})</p></div>
      <div className="flex gap-2"><a className={btnGhost} href="/admin/connexion?suite=/admin">Changer de workspace</a><LogoutButton /></div>
    </header>

    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-neutral-900 p-6 text-white">
      <div><h2 className="text-xl font-bold">Nouveau site</h2><p className="text-sm text-neutral-300">8 métiers, 33 types de section, en ligne en moins d&apos;une minute.</p></div>
      {op.capabilities.includes('edit') && <div className="flex flex-wrap gap-2">
        <a className={`${btnPrimary} bg-white !text-neutral-900 hover:bg-neutral-200`} href="/admin/nouveau">+ Créer un site</a>
        <a className={`${btnPrimary} border border-white/40 bg-transparent hover:bg-white/10`} href="/admin/prospection">⚡ Prospection en lot</a>
      </div>}
    </section>

    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Sites ({sites.length})</h2>
      {sites.length === 0 ? <p className="text-sm text-neutral-500">Aucun site pour le moment.</p> :
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
          {sites.map((s) => <li key={s.siteId} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <a className="font-semibold hover:underline" href={`/admin/sites/${s.siteId}`}>{s.name}</a>
              <p className="text-xs text-neutral-500">{STATUS[s.status]}{s.demo ? ` · ${s.demo.expired ? 'expirée' : `jusqu'au ${new Date(s.demo.expiresAt).toLocaleDateString('fr-FR')}`}` : ''} · {s.preset} · version {s.publishedVersion ?? '—'}{s.unpublishedChanges ? ' · brouillon non publié' : ''}</p>
              {s.status !== 'archived' && <a className="block break-all text-sm text-blue-700 hover:underline" href={`/s/${s.slug}`} target="_blank" rel="noreferrer">/s/{s.slug}</a>}
              {s.url && <span className="block break-all text-xs text-neutral-500">{s.url}</span>}
            </div>
            <div className="flex gap-2">{s.url && <CopyButton text={s.url}>Copier le sous-domaine</CopyButton>}<a className={btnGhost} href={`/s/${s.slug}`} target="_blank" rel="noreferrer">Voir</a><a className={btnGhost} href={`/admin/sites/${s.siteId}`}>Modifier</a></div>
          </li>)}
        </ul>}
    </section>

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Assistants IA (MCP)</h2>
      <p className="text-sm text-neutral-600">Dans ChatGPT ou Claude, ajoutez un connecteur MCP avec l&apos;adresse <code>/api/mcp</code> de cette application : vous autoriserez ici les accès (lecture, brouillons, publication).</p>
      <AssistantsList grants={grants} canRevoke={op.capabilities.includes('publish')} />
    </section>
  </main>;
}
