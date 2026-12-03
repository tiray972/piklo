// GET / PUT /api/platform/sites/<siteId>/draft — lire ou remplacer le brouillon (validé : sections connues, réglages
// conformes). Le public ne voit le brouillon qu'après publication.
import { getStore, operatorFrom } from '@/platform/server';
import { saveDraft } from '@/platform/core/sites';
import { siteOf } from '@/platform/core/store';
import { json, fail, unauthorized } from '@/platform/http';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const op = operatorFrom(request);
  if (!op) return unauthorized();
  try {
    const { siteId } = await ctx.params;
    const site = siteOf(await getStore().read(), op.workspaceId, siteId);
    return json({ draft: site.draft, publishedVersion: site.published?.version ?? null, modules: site.modules.map((m) => ({ id: m.id, enabled: m.enabled })) });
  } catch (error) { return fail(error); }
}

export async function PUT(request: Request, ctx: Ctx) {
  const op = operatorFrom(request);
  if (!op) return unauthorized();
  try {
    const { siteId } = await ctx.params;
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.pages)) return json({ error: 'Contenu attendu : { name, theme, pages: [...] }' }, 400);
    await saveDraft(getStore(), op.workspaceId, siteId, body);
    return json({ saved: true });
  } catch (error) { return fail(error); }
}
