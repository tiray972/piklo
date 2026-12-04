// Un bien : GET ; PUT modifie (« edit ») ; POST { status: published | draft | archived } (« publish »).
import { getStore, operatorFor } from '@/platform/server';
import { getProperty, saveProperty, setPropertyStatus, type PropertyStatus } from '@/platform/core/properties';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string; propertyId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { const { siteId, propertyId } = await ctx.params; return json(await getProperty(getStore(), auth.operator.workspaceId, siteId, propertyId)); } catch (error) { return fail(error); }
}

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, propertyId } = await ctx.params;
    return json(await saveProperty(getStore(), auth.operator.workspaceId, siteId, await request.json().catch(() => ({})), { propertyId, by: auth.operator.label }));
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, propertyId } = await ctx.params;
    const body = await request.json().catch(() => ({})) as { status?: PropertyStatus };
    return json(await setPropertyStatus(getStore(), auth.operator.workspaceId, siteId, propertyId, body.status as PropertyStatus));
  } catch (error) { return fail(error); }
}
