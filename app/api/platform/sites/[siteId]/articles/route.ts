// GET  /api/platform/sites/<siteId>/articles — articles du blog natif du site (tous statuts).
// POST /api/platform/sites/<siteId>/articles — nouvel article en brouillon { title, excerpt?, body, image?, imageAlt?, slug? }.
// POST …?activer=1 — active le blog natif du site (capacité « publish »). Mêmes fonctions que le MCP.
import { getStore, operatorFor } from '@/platform/server';
import { listArticles, saveArticle } from '@/platform/core/articles';
import { enableModule } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listArticles(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const activate = new URL(request.url).searchParams.get('activer') === '1';
  const auth = await operatorFor(request, activate ? 'publish' : 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    if (activate) return json(await enableModule(getStore(), auth.operator.workspaceId, siteId, 'blog'));
    const body = await request.json().catch(() => ({}));
    return json(await saveArticle(getStore(), auth.operator.workspaceId, siteId, body, { by: auth.operator.userId }), 201);
  } catch (error) { return fail(error); }
}
