// PUT /api/platform/sites/<siteId>/directory { listed, category, city, text? } : présence dans l'annuaire public, effet immédiat.
import { getStore, operatorFor } from '@/platform/server';
import { setDirectory } from '@/platform/core/directory';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    return json(await setDirectory(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, body));
  } catch (error) { return fail(error); }
}
