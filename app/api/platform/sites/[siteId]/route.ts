// GET /api/platform/sites/<siteId> — détail (brouillon, adresses, état) ; DELETE — archiver (le site n'est plus servi) ;
// POST { action: 'restore' } — restaurer un site archivé ; { action: 'delete', confirmName } — supprimer définitivement ;
// { action: 'duplicate', name, kind } — dupliquer (droit « edit ») ; { action: 'slug', slug } — changer l'adresse /s/<slug> ;
// { action: 'offer', offer: <offre de ./offers.ts> | null } — formule que le client paiera (agences seulement).
// { action: 'demo', code?: string | null, extendDays?, checkout?: boolean } — lien de la démo : changer ou retirer le
// code, prolonger, ouvrir le paiement en ligne (« Mettre ce site en ligne » : compte du prospect, transfert, paiement).
import { getStore, isSelfServeOperator, operatorFor, sitesBaseHost } from '@/platform/server';
import { archiveSite, changeSlug, deleteSite, duplicateSite, getSiteDetail, restoreSite, updateDemoLink } from '@/platform/core/sites';
import { openSale } from '@/platform/core/sale';
import { can } from '@/platform/auth/nexus';
import { listDomains, vercelFromEnv } from '@/platform/core/domains';
import { appHosts } from '@/platform/core/hosts';
import { json, fail, denied } from '@/platform/http';
import { PlatformError } from '@/platform/core/store';

export const dynamic = 'force-dynamic';
/** Agence de la plateforme (UGM ou agence validée) : seule à pouvoir ouvrir le paiement en ligne d'une démo. */
const agencyOk = (op: { tier?: string }) => op.tier === 'agence';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await getSiteDetail(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try { return json(await archiveSite(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const op = auth.operator;
    const body = await request.json().catch(() => ({})) as { action?: string; confirmName?: string; name?: string; kind?: string; slug?: string; code?: string | null; extendDays?: number; checkout?: boolean; offer?: string | null };
    if (body.action === 'duplicate') {
      // Client en libre-service : la copie est une nouvelle landing en brouillon privé (à débloquer à son tour).
      const kind = isSelfServeOperator(op) ? 'self' : body.kind === 'site' && can(op, 'publish') ? 'site' : 'demo';
      return json(await duplicateSite(getStore(), op.workspaceId, siteId, { name: String(body.name ?? ''), kind, by: op.userId, ownerUserId: op.userId, baseHost: sitesBaseHost() }));
    }
    if (!can(op, 'publish')) throw new PlatformError('FORBIDDEN', 'Action réservée aux administrateurs du workspace');
    if (body.action === 'restore') return json(await restoreSite(getStore(), op.workspaceId, siteId));
    if (body.action === 'delete') {
      const vercel = vercelFromEnv();
      const own = vercel ? (await listDomains(getStore(), op.workspaceId, siteId, { baseHost: sitesBaseHost(), appHosts: appHosts(), vercel })).filter((d) => d.kind === 'propre') : [];
      const out = await deleteSite(getStore(), op.workspaceId, siteId, String(body.confirmName ?? ''));
      for (const d of own) await vercel!.remove(d.hostname).catch((e) => console.error('[site] retrait du domaine', d.hostname, e));
      return json(out);
    }
    if (body.action === 'demo' && body.checkout === true && !agencyOk(op)) throw new PlatformError('FORBIDDEN', 'Paiement en ligne des démos : réservé aux agences.');
    if (body.action === 'demo') return json(await updateDemoLink(getStore(), op.workspaceId, siteId, {
      ...(body.code !== undefined ? { code: body.code === null ? null : String(body.code) } : {}),
      ...(body.extendDays !== undefined ? { extendDays: Number(body.extendDays) } : {}),
      // Paiement en ligne depuis la démo : réservé aux agences (le transfert crée un lien agence ↔ client).
      ...(body.checkout !== undefined ? { checkout: { enabled: body.checkout === true, by: op.userId, byName: op.workspaceName || op.name || '' } } : {}),
    }));
    if (body.action === 'offer') {
      if (!agencyOk(op)) throw new PlatformError('FORBIDDEN', 'Formule du client : réservée aux agences.');
      const { offer } = await openSale(getStore(), op, siteId, { offer: body.offer ?? null, onlinePayment: undefined, keepPayment: true });
      return json({ offer });
    }
    if (body.action === 'slug') return json(await changeSlug(getStore(), op.workspaceId, siteId, String(body.slug ?? ''), sitesBaseHost()));
    throw new PlatformError('INVALID', 'Action inconnue (duplicate, slug, demo, restore ou delete)');
  } catch (error) { return fail(error); }
}
