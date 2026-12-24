/** Noms d'hôte : normalisation et distinction application (back-office) / sites publics. */

/** Minuscules, sans point final, sans port 80/443 ; garde les autres ports (développement local). */
export function normalizeHost(raw: string | null | undefined): string {
  let host = String(raw || '').trim().toLowerCase();
  host = host.split(',')[0].trim(); // x-forwarded-host peut contenir une liste
  host = host.replace(/\.$/, '').replace(/\.(?=:)/, '');
  host = host.replace(/:(80|443)$/, '');
  if (!/^[a-z0-9.-]+(:\d{2,5})?$/.test(host)) return '';
  return host;
}

/** Adresse d'UGM sur Piklo (`PIKLO_UGM_HOST`, ex. sites.ugm-communication.com) : la même application, aux couleurs d'UGM. */
export const ugmHost = (raw: string | undefined = process.env.PIKLO_UGM_HOST) => normalizeHost(String(raw || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, ''));
export const isUgmHost = (host: string, raw: string | undefined = process.env.PIKLO_UGM_HOST) => Boolean(ugmHost(raw)) && normalizeHost(host) === ugmHost(raw);

/** Hôtes de l'application elle-même (back-office, API) : jamais résolus vers un site client. */
export function appHosts(env: string | undefined = process.env.PLATFORM_APP_HOSTS, vercel: Array<string | undefined> = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL], ugm: string | undefined = process.env.PIKLO_UGM_HOST): Set<string> {
  // Adresses *.vercel.app du déploiement (aperçus compris) : toujours l'application, jamais un site client.
  const list = [...(env || 'localhost:3000').split(','), ...vercel.filter((h): h is string => Boolean(h) && /\.vercel\.app$/.test(String(h))), ugmHost(ugm)].map(normalizeHost).filter(Boolean);
  return new Set(list);
}

export function isAppHost(host: string, hosts: Set<string> = appHosts()): boolean {
  return hosts.has(normalizeHost(host));
}

/** Slug sûr pour un sous-domaine de démo. */
export function slugify(input: string): string {
  return input.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'site';
}
