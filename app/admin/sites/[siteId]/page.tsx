import {StudioPanel} from '@/platform/admin/StudioPanel';
// Édition d'un site : brouillon, aperçu, publication ; demandes « Je veux ce site » d'une démo.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, billingDeps, operatorForSite } from '@/platform/server';
import { publicUrlOf } from '@/platform/core/billing';
import { headers } from 'next/headers';
import type { Site } from '@/platform/core/types';
import { SHARE_PERMISSIONS } from '@/platform/core/access';
import { getSiteDetail, listInterests } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { shareUrl } from '@/platform/core/demo-link';
import { linkOrigin, offersOfAgency } from '@/platform/core/partner';
import { AdminBar } from '@/platform/brand/Ugm';
import { SiteEditor } from '@/platform/admin/SiteEditor';
import { DemoShare } from '@/platform/admin/DemoShare';
import { can } from '@/platform/auth/nexus';

export const dynamic = 'force-dynamic';

async function appOrigin() {
  const h = await headers();
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
}

export default async function SitePage(props: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await props.params;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(`/admin/sites/${siteId}`)}`);
  const access = await operatorForSite(session.operator, siteId);
  if (!access) notFound();
  const op = access.operator;
  let detail;
  try { detail = await getSiteDetail(getStore(), op.workspaceId, siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const interests = detail.status === 'demo' ? await listInterests(getStore(), op.workspaceId, siteId) : [];
  // Landing en libre-service : adresse publique seulement une fois débloquée (lien /s/ ou sous-domaine, ou domaine propre).
  let url: string | null = detail.status === 'archived' ? null : shareUrl(detail, linkOrigin(op.workspaceId, await appOrigin()));
  if (detail.selfServe) {
    const h = await headers();
    const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
    const site = await getStore().get<Site>('sites', siteId);
    url = detail.selfServe.unlocked && site ? await publicUrlOf(getStore(), site, await billingDeps(origin)) : null;
  }
  return <><AdminBar /><main className="mx-auto max-w-[1920px] space-y-3 px-4 py-4">
    <nav className="flex flex-wrap items-center justify-between gap-2 text-sm"><a className="text-neutral-600 hover:underline" href="/admin">← Tous les sites</a>
      <span className="flex flex-wrap gap-2">{[...(detail.selfServe ? [['publier', detail.selfServe.unlocked ? '✓ Page en ligne (lien)' : '🔓 Débloquer et publier']] : []), ...(detail.status === 'active' && !access.shared && (!detail.selfServe || detail.selfServe.unlocked) ? [['agenda', '📅 Mon agenda']] : []), ['demandes', '✉ Demandes reçues'], ...(detail.modules.some((m) => m.id === 'property' && m.enabled) ? [['biens', '🏠 Biens']] : []), ['articles', '✎ Blog (articles)'], ...(access.shared ? [] : [['reglages', detail.selfServe ? '⚙ Réglages (adresse, domaine, accès)' : '⚙ Réglages (adresse, domaine, CRM, pack)']])].map(([p, t]) =>
        <a key={p} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 font-semibold hover:border-ugm-violet" href={`/admin/sites/${siteId}/${p}`}>{t}</a>)}</span></nav>
    <h1 className="text-2xl font-bold">{detail.name}</h1>
    {access.shared && <p className="rounded-md bg-ugm-cyan/20 px-3 py-2 text-sm text-ugm-nuit">Page {access.shared.clientName ? `de ${access.shared.clientName}` : 'd\'un client'}, partagée avec votre agence : accès « {SHARE_PERMISSIONS[access.shared.permission].label} ». Les paiements, les domaines et les accès restent entre ses mains.{detail.selfServe && !detail.selfServe.unlocked ? <> Pour la mettre en ligne : <a className="font-semibold underline" href={`/admin/sites/${siteId}/publier`}>envoyer le lien « Payer et publier »</a>.</> : null}</p>}
    {detail.selfServe && !detail.selfServe.unlocked && <p className="rounded-md bg-ugm-violet/20 px-3 py-2 text-sm text-ugm-nuit">🔒 Brouillon privé : personne d&apos;autre que vous ne voit cette page. Modifiez-la librement ; « Débloquer et publier » affiche le prix et la met en ligne après le paiement.</p>}
    {detail.status === 'demo' && detail.demo && !access.shared && <DemoShare siteId={siteId} name={detail.name} demo={detail.demo} canEdit={can(op, 'publish')} isAgency={op.tier === 'agence'} offer={detail.offer}
      offers={offersOfAgency(op.workspaceId)}
      publicUrl={`${linkOrigin(op.workspaceId, await appOrigin())}/s/${detail.slug}`} />}
    {interests.length > 0 && <section className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      <h2 className="font-semibold">« Je veux ce site » ({interests.length})</h2>
      <ul>{interests.map((i) => <li key={i.id}>{new Date(i.at).toLocaleString('fr-FR')} — {i.name} &lt;{i.email}&gt;{i.message ? ` : ${i.message}` : ''}</li>)}</ul>
    </section>}
    {detail.selfServe?.ownerUserId===op.userId&&!access.shared&&<StudioPanel id={siteId}/>}
    <SiteEditor capabilities={op.capabilities} site={{
      siteId: detail.siteId, name: detail.name, url, status: detail.status, selfServe: detail.selfServe ? { unlocked: detail.selfServe.unlocked } : null, publishedVersion: detail.publishedVersion,
      unpublishedChanges: detail.unpublishedChanges, draft: detail.draft, demo: detail.demo, draftRev: detail.draftRev, library: detail.library,
    }} />
  </main></>;
}
