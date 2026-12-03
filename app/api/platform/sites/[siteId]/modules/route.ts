// PATCH /api/platform/sites/<siteId>/modules { id, enabled } — un module désactivé n'expose plus ses sections ni ses
// routes ; ses données sont conservées.
import { getStore, operatorFor } from '@/platform/server';
import { setModuleEnabled } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({}));
    return json(await setModuleEnabled(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, String(body.id || ''), Boolean(body.enabled)));
  } catch (error) { return fail(error); }
}
