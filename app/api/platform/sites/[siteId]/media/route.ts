// Images d'un site : GET liste ; POST { data (base64), name, width, height } téléverse ; DELETE ?id=<mediaId> supprime.
import { getStore, operatorFor } from '@/platform/server';
import { listMedia, removeMedia, saveMedia } from '@/platform/core/media';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listMedia(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { data?: string; name?: string; width?: number; height?: number };
    return json(await saveMedia(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, { data: String(body.data ?? ''), name: body.name, width: body.width, height: body.height }, auth.operator.label), 201);
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try { return json(await removeMedia(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, new URL(request.url).searchParams.get('id') || '')); } catch (error) { return fail(error); }
}
