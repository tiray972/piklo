// PUT  /api/platform/sites/<siteId>/articles/<articleId> — modifier (titre, résumé, texte, image).
// POST /api/platform/sites/<siteId>/articles/<articleId> — { status: published | draft | archived } (capacité « publish »).
import { getStore, operatorFor } from '@/platform/server';
import { saveArticle, setArticleStatus, type ArticleStatus } from '@/platform/core/articles';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string; articleId: string }> };

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, articleId } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    return json(await saveArticle(getStore(), auth.operator.workspaceId, siteId, body, { articleId, by: auth.operator.userId }));
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId, articleId } = await ctx.params;
    const body = await request.json().catch(() => ({})) as { status?: ArticleStatus };
    return json(await setArticleStatus(getStore(), auth.operator.workspaceId, siteId, articleId, body.status || 'published'));
  } catch (error) { return fail(error); }
}
