// Tableau de bord : créer un site en un clic, liste des sites du workspace, assistants IA autorisés ; espace client
// (son agence, demande de statut agence) ou espace agence (ses clients, leurs pages, liens de paiement).
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { getStore, settingsNow } from '@/platform/server';
import { agenciesOfClient, agencyRequestOf, canManageSpace, clientsOfAgency, pendingInvites } from '@/platform/core/spaces';
import { AgencyClientsPanel, AgencyRequestPanel, ClientAgencyPanel } from '@/platform/admin/SpacesPanels';
import { listSites } from '@/platform/core/sites';
import { listGrants } from '@/platform/auth/oauth';
import { sharedWith, SHARE_PERMISSIONS } from '@/platform/core/access';
import { linkOrigin, visibleAgencies } from '@/platform/core/partner';
import { AdminBar } from '@/platform/brand/Ugm';
import { canEditSettings } from '@/platform/core/settings';
import { AgendaPanel } from '@/platform/admin/AgendaPanel';
import { AiConnect, AssistantsList, CopyButton, LogoutButton, SiteActions, WorkspacePicker, btnGhost, btnPrimary } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, string> = { demo: 'Démo', active: 'Site actif', paused: 'En pause', archived: 'Archivé' };

export default async function Admin() {
  const session = await adminSession();
  if (!session.token) redirect('/admin/connexion');
  if (!session.operator) {
    const workspaces = await workspacesOf(session.token);
    return <><AdminBar /><main className="mx-auto max-w-sm space-y-6 px-4 py-16"><h1 className="text-2xl font-bold text-ugm-nuit">Choisir un espace</h1>
      {workspaces.length ? <WorkspacePicker workspaces={workspaces} next="/admin" /> : <p className="text-sm">Session expirée ou aucun espace. <a className="underline" href="/admin/connexion">Se reconnecter</a></p>}
      <LogoutButton /></main></>;
  }
  const op = session.operator;
  const [sites, archived, grants, shared] = await Promise.all([listSites(getStore(), op.workspaceId), listSites(getStore(), op.workspaceId, new Date(), { archived: true }), listGrants(getStore(), op.workspaceId), sharedWith(getStore(), op.workspaceId)]);
  const canPublish = op.capabilities.includes('publish');
  const selfServe = op.tier === 'libre';
  const store = getStore();
  const h = await headers();
  const origin = linkOrigin(op.workspaceId, `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`);
  const [settings, myAgencies, request, clients, invites] = await Promise.all([
    settingsNow(), selfServe ? agenciesOfClient(store, op.workspaceId) : [], selfServe ? agencyRequestOf(store, op.workspaceId) : null,
    selfServe ? [] : clientsOfAgency(store, op.workspaceId), selfServe ? [] : pendingInvites(store, op.workspaceId),
  ]);
  const statusOf = (s: (typeof sites)[number]) => s.selfServe ? (s.selfServe.unlocked ? 'En ligne (payée)' : 'Brouillon privé') : STATUS[s.status];
  const locked = (s: (typeof sites)[number]) => Boolean(s.selfServe && !s.selfServe.unlocked);
  // Client : ses rendez-vous dès l'accueil, à partir de sa première page en ligne (l'agenda est commun à son espace).
  const agendaSite = selfServe ? sites.find((s) => s.selfServe?.unlocked && s.status === 'active') : undefined;
  return <><AdminBar><span className="hidden text-white/70 sm:inline">{op.workspaceName || op.workspaceId} · {op.name}</span>{canEditSettings(op) && <a className="rounded-md px-2 py-1 text-white/80 hover:bg-white/10 hover:text-white" href="/admin/plateforme">Réglages Piklo</a>}<a className="rounded-md px-2 py-1 text-white/80 hover:bg-white/10 hover:text-white" href="/admin/abonnement">Abonnement et modules</a><a className="rounded-md px-2 py-1 text-white/80 hover:bg-white/10 hover:text-white" href="/admin/connexion?suite=/admin">Changer d&apos;espace</a><LogoutButton /></AdminBar>
  <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
    <h1 className="text-2xl font-bold text-ugm-nuit">Tableau de bord</h1>

    <section className="relative overflow-hidden rounded-2xl bg-ugm-nuit p-6 text-white sm:p-8">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-ugm-violet/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 right-40 h-56 w-56 rounded-full bg-ugm-cyan/30 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        {selfServe
          ? <div><h2 className="text-xl font-bold">Nouvelle landing page</h2><p className="text-sm text-white/70">Créez-la et modifiez-la gratuitement en brouillon privé ; vous ne payez que pour la publier.</p></div>
          : <div><h2 className="text-xl font-bold">Nouveau site</h2><p className="text-sm text-white/70">8 métiers, 36 types de section, en ligne en moins d&apos;une minute.</p></div>}
        {op.capabilities.includes('edit') && <div className="flex flex-wrap gap-2">
          <a className={btnPrimary} href="/admin/nouveau">{selfServe ? '+ Créer ma landing' : '+ Créer un site'}</a>
          {!selfServe && <a className="inline-flex items-center justify-center rounded-md bg-ugm-vert px-3 py-2 text-sm font-semibold text-ugm-nuit transition hover:brightness-95" href="/admin/prospection">⚡ Prospection en lot</a>}
        </div>}
      </div>
    </section>

    {agendaSite && <AgendaPanel siteId={agendaSite.siteId} title="Mes rendez-vous" />}

    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{selfServe ? 'Mes pages' : 'Sites'} ({sites.length})</h2>
      {sites.length === 0 ? <p className="text-sm text-neutral-500">Aucun site pour le moment.</p> :
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
          {sites.map((s) => <li key={s.siteId} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <a className="font-semibold hover:underline" href={`/admin/sites/${s.siteId}`}>{s.name}</a>
              <p className="text-xs text-neutral-500">{statusOf(s)}{s.demo ? ` · ${s.demo.expired ? 'expirée' : `jusqu'au ${new Date(s.demo.expiresAt).toLocaleDateString('fr-FR')}`}` : ''} · {s.preset} · version {s.publishedVersion ?? '—'}{s.unpublishedChanges ? ' · brouillon non publié' : ''}</p>
              {s.status !== 'archived' && !locked(s) && <a className="block break-all text-sm text-ugm-violet hover:underline" href={`/s/${s.slug}${s.demo?.code ? `?code=${encodeURIComponent(s.demo.code)}` : ''}`} target="_blank" rel="noreferrer">/s/{s.slug}</a>}
              {s.url && !s.selfServe && <span className="block break-all text-xs text-neutral-500">{s.url}</span>}
            </div>
            <div className="flex flex-wrap gap-2">{s.url && !s.selfServe && <CopyButton text={s.url}>Copier le sous-domaine</CopyButton>}
              {locked(s) ? <a className={btnGhost} href={`/admin/sites/${s.siteId}/publier`}>🔓 Débloquer et publier</a>
                : s.selfServe ? <a className={btnGhost} href={`/admin/sites/${s.siteId}/publier`}>Lien public</a>
                : <a className={btnGhost} href={`/s/${s.slug}${s.demo?.code ? `?code=${encodeURIComponent(s.demo.code)}` : ''}`} target="_blank" rel="noreferrer">Voir</a>}<a className={btnGhost} href={`/admin/sites/${s.siteId}`}>Modifier</a>{op.capabilities.includes('edit') && <SiteActions siteId={s.siteId} name={s.name} archived={false} canPublish={canPublish} />}</div>
          </li>)}
        </ul>}
    </section>

    {shared.length > 0 && <section className="space-y-3">
      <h2 className="text-lg font-semibold">Pages de vos clients ({shared.length})</h2>
      <p className="text-sm text-neutral-600">Seules les pages auxquelles vos clients vous ont donné accès apparaissent ici, avec les droits qu&apos;ils ont choisis. Une page pas encore payée : envoyez au client son lien « Payer et publier ».</p>
      <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
        {shared.map(({ share, site }) => <li key={site.siteId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0"><a className="font-semibold hover:underline" href={`/admin/sites/${site.siteId}`}>{site.draft.name}</a>
            <p className="text-xs text-neutral-500">{share.clientName ? `${share.clientName} · ` : ''}{site.selfServe?.unlockedAt ? 'En ligne (payée par le client)' : 'Brouillon privé, à payer par le client'} · accès « {SHARE_PERMISSIONS[share.permission].label} »{share.via === 'page' ? ' (cette page)' : ''}</p></div>
          <div className="flex flex-wrap gap-2">{!site.selfServe?.unlockedAt && <CopyButton text={`${origin}/admin/payer/${site.siteId}`}>Copier le lien « Payer et publier »</CopyButton>}
            <a className={btnGhost} href={`/admin/sites/${site.siteId}`}>{share.permission === 'lecture' ? 'Consulter' : 'Modifier'}</a></div>
        </li>)}
      </ul>
    </section>}

    {selfServe ? <>
      <ClientAgencyPanel agencies={visibleAgencies(settings.agencies, myAgencies.map((l) => l.agencyWorkspaceId)).filter((a) => a.workspaceId !== op.workspaceId)} initial={JSON.parse(JSON.stringify(myAgencies))} canManage={canManageSpace(op)} />
      <AgencyRequestPanel initial={request ? JSON.parse(JSON.stringify(request)) : null} canManage={canManageSpace(op)} />
    </> : <AgencyClientsPanel initialClients={JSON.parse(JSON.stringify(clients))} initialInvites={JSON.parse(JSON.stringify(invites))} canManage={canManageSpace(op)} />}

    {archived.length > 0 && <details className="rounded-xl border border-neutral-200 bg-white">
      <summary className="cursor-pointer p-4 text-sm font-semibold text-neutral-700">Sites archivés ({archived.length}) — hors ligne, restaurables</summary>
      <ul className="divide-y divide-neutral-200 border-t border-neutral-200">
        {archived.map((s) => <li key={s.siteId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0"><p className="font-semibold text-neutral-700">{s.name}</p><p className="text-xs text-neutral-500">{s.preset} · /s/{s.slug} · archivé le {new Date(s.updatedAt).toLocaleDateString('fr-FR')}</p></div>
          {canPublish && <SiteActions siteId={s.siteId} name={s.name} archived />}
        </li>)}
      </ul>
    </details>}

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Connecter Claude ou ChatGPT</h2>
      <p className="text-sm text-neutral-600">Branchez votre IA sur Piklo : elle crée des sites et modifie les brouillons pour vous.</p>
      <AiConnect />
      <h3 className="pt-2 font-semibold">Assistants autorisés</h3>
      <AssistantsList grants={grants} canRevoke={canPublish} />
    </section>
  </main></>;
}
