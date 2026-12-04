// POST /api/platform/track — « maquette ouverte » : visite d'une démo (signal du navigateur, une fois par session).
// Compte la visite sur la fiche de la démo et, à la première ouverture ou au retour après 12 h, prévient le CRM d'UGM
// (après la réponse). Les visites de l'opérateur connecté ne comptent pas.
import { after } from 'next/server';
import { getStore } from '@/platform/server';
import { recordDemoView, notifyFollowUp } from '@/platform/core/tracking';
import { clientIp, isOperatorVisit, landingUrl, limiter, publicSiteOf } from '@/platform/public-request';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';
const tooMany = limiter(20);

export async function POST(request: Request) {
  try {
    if (tooMany(clientIp(request))) return json({ counted: false }, 429);
    const body = await request.json().catch(() => ({})) as { siteSlug?: string };
    const site = await publicSiteOf(request, body.siteSlug);
    if (!site || site.status !== 'demo') return json({ counted: false }, 404);
    if (isOperatorVisit(request)) return json({ counted: false, operator: true });
    const store = getStore();
    const view = await recordDemoView(store, site.siteId);
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    const url = await landingUrl(request, site.siteId);
    if (view.notify && nexusBaseUrl) after(() => notifyFollowUp(store, site.siteId, 'ouverte', { nexusBaseUrl, url, views: view.views }).then((r) => { if (!r.sent) console.info('[suivi] non envoyé :', r.reason); }).catch((e) => console.error('[suivi]', e)));
    return json({ counted: true });
  } catch (error) { return fail(error); }
}
