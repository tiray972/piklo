// Image téléversée d'un site : /m/<siteId>/<mediaId>.<ext> (application et domaines des sites, voir middleware.ts).
import { getStore } from '@/platform/server';
import { publicMedia } from '@/platform/core/media';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ siteId: string; file: string }> }) {
  const { siteId, file } = await ctx.params;
  const media = await publicMedia(getStore(), siteId, file);
  if (!media) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(media.bytes), { headers: {
    'Content-Type': media.type, 'Content-Length': String(media.bytes.length),
    'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox",
  } });
}
