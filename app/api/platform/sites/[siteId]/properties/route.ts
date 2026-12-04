// Biens d'un site (module « property ») : GET liste (?statut=draft|published|archived, ?q=) ; POST crée un bien en
// brouillon (capacité « edit »). Publication à part : POST …/properties/<id> { status }.
import { getStore, operatorFor } from '@/platform/server';
import { listProperties, saveProperty, type PropertyStatus } from '@/platform/core/properties';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const sp = new URL(request.url).searchParams;
    const status = (['draft', 'published', 'archived'] as const).find((s) => s === sp.get('statut')) as PropertyStatus | undefined;
    return json(await listProperties(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, { status, q: sp.get('q') || undefined }));
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({}));
    return json(await saveProperty(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, body, { by: auth.operator.label }), 201);
  } catch (error) { return fail(error); }
}
