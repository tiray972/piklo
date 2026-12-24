// POST /api/platform/demo-activate — « Mettre ce site en ligne » depuis une démo (paiement en ligne ouvert par
// l'agence). La démo est retrouvée par le nom d'hôte ou par /s/<slug>, avec son code d'accès gardé en cookie : une démo
// protégée reste fermée sans lui. Renvoie l'adresse de la page d'acceptation (création de compte, puis paiement).
import { getStore, settingsNow } from '@/platform/server';
import { startDemoActivation } from '@/platform/core/spaces';
import { clientIp, limiter, publicSiteOf } from '@/platform/public-request';
import { json, fail } from '@/platform/http';
import { linkOrigin } from '@/platform/core/partner';
import { appHosts, normalizeHost } from '@/platform/core/hosts';

export const dynamic = 'force-dynamic';
const tooMany = limiter(5);

export async function POST(request: Request) {
  try {
    if (tooMany(clientIp(request))) return json({ error: 'Trop de demandes, réessayez dans une minute.' }, 429);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const site = await publicSiteOf(request, body.siteSlug);
    if (!site || site.status !== 'demo' || !site.activation) return json({ error: 'Démo introuvable ou paiement en ligne fermé' }, 404);
    const { path, agencyWorkspaceId } = await startDemoActivation(getStore(), site.siteId, (await settingsNow()).agencies);
    // Adresse absolue de l'application : sur l'hôte propre d'une démo, le back-office n'existe pas.
    return json({ url: `${linkOrigin(agencyWorkspaceId, appOriginFor(request))}${path}` }, 201);
  } catch (error) { return fail(error); }
}

/** Origine du back-office : celle de la requête sur l'application, sinon sa première adresse (PLATFORM_APP_HOSTS). */
function appOriginFor(request: Request): string {
  const hosts = appHosts();
  const host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  const proto = request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '');
  if (hosts.has(host)) return `${proto}://${host}`;
  const first = [...hosts][0] || host;
  return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(first) ? 'http' : 'https'}://${first}`;
}

