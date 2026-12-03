// POST /api/platform/sites/<siteId>/activate — la démo devient un site actif (même adresse, plus d'expiration).
import { getStore, operatorFor } from '@/platform/server';
import { activateSite } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try { return json(await activateSite(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}
