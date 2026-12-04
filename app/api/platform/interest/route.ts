// POST /api/platform/interest — « Je veux ce site » depuis une démo. La démo est retrouvée par le nom d'hôte ou, sur
// l'application, par l'adresse /s/<slug> (jamais par un identifiant envoyé par le navigateur). Le CRM d'UGM est prévenu
// après la réponse (suivi des landings).
import { after } from 'next/server';
import { getStore } from '@/platform/server';
import { recordInterest } from '@/platform/core/sites';
import { notifyFollowUp } from '@/platform/core/tracking';
import { clientIp, landingUrl, limiter, publicSiteOf } from '@/platform/public-request';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';
const tooMany = limiter(6);

export async function POST(request: Request) {
  try {
    if (tooMany(clientIp(request))) return json({ error: 'Trop d\'envois, réessayez dans une minute.' }, 429);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const site = await publicSiteOf(request, body.siteSlug);
    if (!site || site.status !== 'demo') return json({ error: 'Démo introuvable' }, 404);
    const store = getStore();
    const result = await recordInterest(store, site.siteId, { name: String(body.name || ''), email: String(body.email || ''), message: body.message ? String(body.message) : undefined });
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    const url = await landingUrl(request, site.siteId);
    if (nexusBaseUrl) after(() => notifyFollowUp(store, site.siteId, 'je-veux', { nexusBaseUrl, url, interestId: result.id }).then((r) => { if (!r.sent) console.info('[suivi] non envoyé :', r.reason); }).catch((e) => console.error('[suivi]', e)));
    return json(result, 201);
  } catch (error) { return fail(error); }
}
