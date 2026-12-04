// GET /api/platform/sites/<siteId> — détail (brouillon, adresses, état) ; DELETE — archiver (le site n'est plus servi) ;
// POST { action: 'restore' } — restaurer un site archivé ; POST { action: 'delete', confirmName } — supprimer définitivement.
import { getStore, operatorFor } from '@/platform/server';
import { archiveSite, deleteSite, getSiteDetail, restoreSite } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';
import { PlatformError } from '@/platform/core/store';

export const dynamic = 'force-dynamic';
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
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const body = await request.json().catch(() => ({})) as { action?: string; confirmName?: string };
    if (body.action === 'restore') return json(await restoreSite(getStore(), auth.operator.workspaceId, siteId));
    if (body.action === 'delete') return json(await deleteSite(getStore(), auth.operator.workspaceId, siteId, String(body.confirmName ?? '')));
    throw new PlatformError('INVALID', 'Action inconnue (restore ou delete)');
  } catch (error) { return fail(error); }
}
