// POST /api/platform/sites/<siteId>/publish — publie le brouillon de CE site (les autres sites ne changent pas).
import { revalidateTag } from 'next/cache';
import { getStore, operatorFrom } from '@/platform/server';
import { publish } from '@/platform/core/sites';
import { json, fail, unauthorized } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const op = operatorFrom(request);
  if (!op) return unauthorized();
  try {
    const { siteId } = await ctx.params;
    const result = await publish(getStore(), op.workspaceId, siteId);
    revalidateTag(`site:${siteId}`);
    return json(result);
  } catch (error) { return fail(error); }
}
