// GET  /api/platform/sites/<siteId>/library — sections enregistrées du site.
// POST /api/platform/sites/<siteId>/library — enregistrer : { name, category?, from?: { path, sectionId },
// section?: { type, settings, style } } → { entry, rev }. Mêmes fonctions que le MCP (platform/core/library.ts).
import { getStore, operatorFor } from '@/platform/server';
import { listLibrary, saveToLibrary } from '@/platform/core/library';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listLibrary(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({}));
    return json(await saveToLibrary(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, body), 201);
  } catch (error) { return fail(error); }
}
