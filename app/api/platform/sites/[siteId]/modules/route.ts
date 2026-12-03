// PATCH /api/platform/sites/<siteId>/modules { id, enabled } — un module désactivé n'expose plus ses sections ni ses
// routes ; ses données sont conservées.
import { getStore, operatorFrom } from '@/platform/server';
import { setModuleEnabled } from '@/platform/core/sites';
import { json, fail, unauthorized } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const op = operatorFrom(request);
  if (!op) return unauthorized();
  try {
    const { siteId } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    return json(await setModuleEnabled(getStore(), op.workspaceId, siteId, String(body.id || ''), Boolean(body.enabled)));
  } catch (error) { return fail(error); }
}
