// Accès de l'agence à un projet du client : GET agences invitables + accès accordés ; POST { workspaceId, permission }
// invite ou change les permissions (lecture, modification, publication) ; DELETE ?workspace=<id> retire l'accès.
// Écritures : propriétaire du projet seulement (operatorFor refuse l'agence sur « access », le noyau vérifie le
// propriétaire).
import { getStore, operatorFor, settingsNow } from '@/platform/server';
import { grantShare, listShares, revokeShare } from '@/platform/core/access';
import { agenciesOfClient } from '@/platform/core/spaces';
import { visibleAgencies } from '@/platform/core/partner';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
const agenciesFor = async (ws: string) => visibleAgencies((await settingsNow()).agencies, (await agenciesOfClient(getStore(), ws)).map((l) => l.agencyWorkspaceId));
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json({ agencies: await agenciesFor(auth.operator.workspaceId), shares: await listShares(getStore(), auth.operator, (await ctx.params).siteId) }); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { workspaceId?: string; permission?: string };
    return json(await grantShare(getStore(), auth.operator, (await ctx.params).siteId, { workspaceId: String(body.workspaceId ?? ''), permission: String(body.permission ?? '') }, await agenciesFor(auth.operator.workspaceId)));
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const ws = new URL(request.url).searchParams.get('workspace') || '';
    return json(await revokeShare(getStore(), auth.operator, (await ctx.params).siteId, ws));
  } catch (error) { return fail(error); }
}
