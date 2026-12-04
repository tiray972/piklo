import { sitemapFor } from '@/platform/render/seoFiles';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ host: string }> }) {
  const host = decodeURIComponent((await ctx.params).host);
  return new Response(await sitemapFor(host), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
