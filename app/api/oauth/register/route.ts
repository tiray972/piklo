// POST /api/oauth/register — inscription dynamique d'un client OAuth public (RFC 7591).
import { getStore } from '@/platform/server';
import { registerClient } from '@/platform/auth/oauth';
import { oauthFailure, oauthJson, preflight } from '@/platform/auth/oauth-http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'inconnue';
    return oauthJson(await registerClient(getStore(), body, ip), 201);
  } catch (error) { return oauthFailure(error, 'register'); }
}
export const OPTIONS = preflight;
