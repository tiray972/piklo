import { timingSafeEqual } from 'node:crypto';
import { applyPayment, enabled } from '@/platform/core/studio';
import { getStore } from '@/platform/server';
export async function POST(req: Request) {
  const header = Buffer.from(req.headers.get('authorization') || ''),
    expected = Buffer.from('Bearer ' + process.env.PIKLO_BRIDGE_SECRET);
  if (!enabled() || header.length !== expected.length || !timingSafeEqual(header, expected))
    return new Response(null, { status: 403 });
  await applyPayment(getStore(), await req.json());
  return Response.json({ ok: true });
}
