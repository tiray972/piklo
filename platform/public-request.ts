// Routes publiques d'un site : retrouver le site par le nom d'hôte (sous-domaine, domaine propre) ou, sur l'application,
// par l'adresse /s/<slug> envoyée dans le corps. Jamais par un identifiant de site envoyé par le navigateur.
import { getStore, hostForSlug, resolvePublic } from './server';
import { appHosts, normalizeHost } from './core/hosts';
import { SESSION_COOKIE } from './auth/request';
import { requestOrigin } from './auth/oauth';

export async function publicSiteOf(request: Request, siteSlug: unknown) {
  let host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  if (appHosts().has(host)) {
    const resolved = await hostForSlug(String(siteSlug || ''));
    if (!resolved) return null;
    host = resolved;
  }
  const resolution = await resolvePublic(host, null);
  return resolution.kind === 'site' ? resolution.site : null;
}

/** Adresse IP du visiteur (limites de débit). */
export const clientIp = (request: Request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';

/** Visite de l'opérateur connecté au back-office (même navigateur) : à ne pas compter comme une visite du prospect. */
export const isOperatorVisit = (request: Request) => (request.headers.get('cookie') || '').split(/;\s*/).some((c) => c.startsWith(`${SESSION_COOKIE}=`));

/** Limite simple par instance : `max` appels par minute et par clé. */
export function limiter(max: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()) => {
    const list = (hits.get(key) || []).filter((t) => now - t < 60_000);
    list.push(now); hits.set(key, list);
    if (hits.size > 5000) hits.clear();
    return list.length > max;
  };
}

/** Adresse de la landing telle que le prospect l'a ouverte : /s/<slug> sur l'application, sinon le domaine du site. */
export async function landingUrl(request: Request, siteId: string) {
  const origin = requestOrigin(request);
  const host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  if (!appHosts().has(host)) return origin;
  const site = await getStore().get<{ slug: string }>('sites', siteId);
  return `${origin}/s/${site?.slug ?? ''}`;
}
