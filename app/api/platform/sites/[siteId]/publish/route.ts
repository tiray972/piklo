// POST /api/platform/sites/<siteId>/publish — publie le brouillon de CE site (les autres sites ne changent pas).
import { getStore, operatorFor } from '@/platform/server';
import { publish } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try { return json(await publish(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}
