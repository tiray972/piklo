// GET /api/platform/sites/<siteId>/interests — demandes « Je veux ce site » reçues sur une démo.
import { getStore, operatorFor } from '@/platform/server';
import { listInterests } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listInterests(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}
