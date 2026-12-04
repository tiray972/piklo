import { robotsFor } from '@/platform/render/seoFiles';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ host: string }> }) {
  const host = decodeURIComponent((await ctx.params).host);
  return new Response(await robotsFor(host), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
