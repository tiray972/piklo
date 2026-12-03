// POST /api/platform/interest — « Je veux ce site » depuis une démo. La démo est retrouvée par le nom d'hôte
// (jamais par un identifiant envoyé par le navigateur).
import { getStore, resolvePublic } from '@/platform/server';
import { recordInterest } from '@/platform/core/sites';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
    const resolution = await resolvePublic(host, null);
    if (resolution.kind !== 'site' || resolution.site.status !== 'demo') return json({ error: 'Démo introuvable' }, 404);
    const body = await request.json().catch(() => ({}));
    const result = await recordInterest(getStore(), resolution.site.siteId, { name: String(body.name || ''), email: String(body.email || ''), message: body.message ? String(body.message) : undefined });
    return json(result, 201);
  } catch (error) { return fail(error); }
}
