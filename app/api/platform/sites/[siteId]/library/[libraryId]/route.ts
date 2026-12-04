// POST /api/platform/sites/<siteId>/library/<libraryId> — { action: 'insert', path, position? }
//   | { action: 'update', mode: 'version'|'copie', from?: { path, sectionId }, name? } | { action: 'apply' }
//   (recopie la dernière version dans les instances du brouillon). DELETE : retirer le modèle (les pages gardent leur copie).
import { getStore, operatorFor } from '@/platform/server';
import { applyLibraryEntry, insertFromLibrary, removeLibraryEntry, updateLibraryEntry } from '@/platform/core/library';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string; libraryId: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, libraryId } = await ctx.params;
    const ws = auth.operator.workspaceId;
    const body = await request.json().catch(() => ({}));
    if (body.action === 'insert') return json(await insertFromLibrary(getStore(), ws, siteId, { libraryId, path: String(body.path ?? ''), position: Number.isInteger(body.position) ? body.position : undefined }));
    if (body.action === 'update') return json(await updateLibraryEntry(getStore(), ws, siteId, { libraryId, mode: body.mode === 'copie' ? 'copie' : 'version', from: body.from, name: body.name }));
    if (body.action === 'apply') return json(await applyLibraryEntry(getStore(), ws, siteId, libraryId));
    return json({ error: 'action : insert | update | apply' }, 400);
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, libraryId } = await ctx.params;
    return json(await removeLibraryEntry(getStore(), auth.operator.workspaceId, siteId, libraryId));
  } catch (error) { return fail(error); }
}
