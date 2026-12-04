// GET / PUT /api/platform/sites/<siteId>/draft — lire ou remplacer le brouillon (+ `rev` : révision, 409 si périmée) (validé : sections connues, réglages
// conformes, thème sûr). Le public ne voit le brouillon qu'après publication.
import { getStore, operatorFor } from '@/platform/server';
import { saveDraft, siteOf } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const site = await siteOf(getStore(), auth.operator.workspaceId, (await ctx.params).siteId);
    return json({ draft: site.draft, rev: site.draftRev ?? 0, publishedVersion: site.published?.version ?? null, modules: site.modules.map((m) => ({ id: m.id, enabled: m.enabled })) });
  } catch (error) { return fail(error); }
}

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.pages)) return json({ error: 'Contenu attendu : { name, theme, pages: [...] }' }, 400);
    // `rev` (facultatif) : révision lue par l'éditeur ; refusé (409) si le brouillon a changé entre-temps.
    const { rev, ...content } = body;
    const out = await saveDraft(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, content, new Date(), Number.isInteger(rev) ? rev : undefined);
    return json({ saved: true, draft: out.draft, rev: out.rev });
  } catch (error) { return fail(error); }
}
