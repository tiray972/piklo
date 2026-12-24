/**
 * Domaines propres des sites (`www.salon-iris.fr`). Le routage par nom d'hôte existe déjà (middleware → resolveHost) :
 * ce module ajoute le cycle de vie d'un domaine :
 *  1. ajout : hôte validé, réservé pour CE site (statut `pending`), ajouté au projet Vercel si l'API est configurée
 *     (domaine nu → redirection 308 vers www) ;
 *  2. vérification : configuration Vercel (ou, sans API, DNS public) ; une fois bon, statut `verified` et le domaine
 *     devient l'adresse principale du site (le sous-domaine de la plateforme redirige vers lui) ;
 *  3. retrait : l'adresse de la plateforme redevient principale.
 * Interdits : hôtes de l'application, *.vercel.app, sous-domaines de la plateforme, domaines du groupe Gustave,
 * domaine déjà rattaché à un autre site.
 */
import { resolve4, resolveCname } from 'node:dns/promises';
import { normalizeHost } from './hosts';
import { siteOf } from './sites';
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import type { Domain, Site } from './types';

export const DEFAULT_A = '76.76.21.21';
export const DEFAULT_CNAME = 'cname.vercel-dns.com';
const MAX_CUSTOM = 6; // hôtes propres par site (www + nu comptent pour deux)
/** Domaines du groupe : jamais rattachables à un site Piklo. */
const RESERVED = ['gustave-immo.com', 'gustave.group', 'ugm-communication.com', 'vercel.app', 'vercel.com', 'piklo.test'];

export interface DnsRecord { type: 'A' | 'CNAME' | 'TXT'; name: string; value: string }
export interface DomainView {
  hostname: string; status: 'pending' | 'verified'; canonical: boolean; kind: 'plateforme' | 'propre';
  /** Domaine nu qui redirige vers www (affiché sous son www). */
  redirectTo?: string;
  records: DnsRecord[];
}

/** Accès à l'API Vercel (injecté : null = pas de jeton, étapes manuelles). */
export interface VercelDomains {
  add(name: string, redirectTo?: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** verified : Vercel a validé la propriété ; configured : le DNS pointe vers Vercel. */
  status(name: string): Promise<{ verified: boolean; configured: boolean; records: DnsRecord[] }>;
}

export interface DomainDeps {
  baseHost: string; appHosts: Set<string>; vercel: VercelDomains | null; dns?: (host: string) => Promise<boolean>;
  /** Certificat HTTPS servi pour cet hôte (défaut : connexion https réelle). */
  https?: (host: string) => Promise<boolean>;
}

export const apexOf = (host: string) => host.split('.').slice(-2).join('.');
export const isApex = (host: string) => host.split('.').length === 2;

/** Nettoie une saisie (« https://www.Salon-Iris.fr/contact » → « www.salon-iris.fr ») et la valide. */
export function cleanDomain(raw: string): string {
  const host = normalizeHost(String(raw || '').trim().replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0]);
  if (!host || host.includes(':')) throw new PlatformError('INVALID', 'Domaine invalide (ex. www.mon-salon.fr)');
  const labels = host.split('.');
  if (host.length > 253 || labels.length < 2 || !/^[a-z]{2,24}$/.test(labels[labels.length - 1])
    || labels.some((l) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) throw new PlatformError('INVALID', 'Domaine invalide (ex. www.mon-salon.fr)');
  return host;
}

export function forbidden(host: string, deps: Pick<DomainDeps, 'baseHost' | 'appHosts'>) {
  const base = normalizeHost(deps.baseHost).replace(/:\d+$/, '');
  if (deps.appHosts.has(host)) return 'C\'est l\'adresse de l\'application';
  if (base && (host === base || host.endsWith(`.${base}`))) return 'Adresse de la plateforme : déjà fournie';
  if (RESERVED.some((r) => host === r || host.endsWith(`.${r}`))) return 'Domaine réservé';
  return null;
}

const platformHost = (site: Site, deps: DomainDeps) => normalizeHost(`${site.slug}.${deps.baseHost}`);

function recordsFor(d: Domain, deps: DomainDeps, site: Site): DnsRecord[] {
  if (d.hostname === platformHost(site, deps)) return [];
  return isApex(d.hostname) ? [{ type: 'A', name: '@', value: DEFAULT_A }] : [{ type: 'CNAME', name: d.hostname.split('.').slice(0, -2).join('.') || '@', value: DEFAULT_CNAME }];
}

export async function listDomains(reader: StoreReader, workspaceId: string, siteId: string, deps: DomainDeps): Promise<DomainView[]> {
  const site = await siteOf(reader, workspaceId, siteId);
  const rows = (await reader.find<Domain>('domains', 'siteId', siteId, 20)).filter((d) => d.siteId === siteId);
  const own = platformHost(site, deps);
  const hosts = new Set(rows.map((d) => d.hostname));
  return rows.map((d) => ({
    hostname: d.hostname, status: d.status, canonical: d.canonical, kind: d.hostname === own ? 'plateforme' as const : 'propre' as const,
    ...(isApex(d.hostname) && hosts.has(`www.${d.hostname}`) ? { redirectTo: `www.${d.hostname}` } : {}),
    records: recordsFor(d, deps, site),
  })).sort((a, b) => Number(b.canonical) - Number(a.canonical) || a.kind.localeCompare(b.kind) || a.hostname.localeCompare(b.hostname));
}

/** Ajoute un domaine propre (et son pendant www / nu) au site, en attente de vérification. */
export async function addDomain(store: PlatformStore, workspaceId: string, siteId: string, raw: string, deps: DomainDeps) {
  const host = cleanDomain(raw);
  const why = forbidden(host, deps);
  if (why) throw new PlatformError('INVALID', why);
  const apex = apexOf(host);
  // Domaine nu ou www → les deux (www principal, nu redirigé). Autre sous-domaine (boutique.x.fr) → lui seul.
  const pair = host === apex || host === `www.${apex}` ? [`www.${apex}`, apex] : [host];
  const site = await siteOf(store, workspaceId, siteId);
  if (site.selfServe && !site.selfServe.unlockedAt) throw new PlatformError('CONFLICT', 'Débloquez et publiez d\'abord la page : le domaine se connecte à une page en ligne.');
  for (const h of pair) {
    const existing = await store.get<Domain>('domains', h);
    if (existing && existing.siteId !== siteId) throw new PlatformError('CONFLICT', `${h} est déjà rattaché à un autre site`);
  }
  const current = (await store.find<Domain>('domains', 'siteId', siteId, 20)).filter((d) => d.hostname !== platformHost(site, deps));
  if (current.filter((d) => !pair.includes(d.hostname)).length + pair.length > MAX_CUSTOM) throw new PlatformError('INVALID', `${MAX_CUSTOM} adresses propres au maximum par site`);
  if (deps.vercel) {
    try {
      await deps.vercel.add(pair[0]);
      if (pair[1]) await deps.vercel.add(pair[1], pair[0]);
    } catch (error) {
      throw new PlatformError('CONFLICT', `Vercel a refusé le domaine : ${(error as Error).message}`.slice(0, 300));
    }
  }
  await store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    for (const h of pair) {
      const existing = await tx.get<Domain>('domains', h);
      if (existing && existing.siteId !== siteId) throw new PlatformError('CONFLICT', `${h} est déjà rattaché à un autre site`);
      if (!existing) tx.set('domains', h, { hostname: h, siteId, status: 'pending', canonical: false } satisfies Domain);
    }
  });
  return listDomains(store, workspaceId, siteId, deps);
}

/** DNS public pointé vers Vercel (repli sans API) : A 76.76.21.21 pour le nu, CNAME *.vercel-dns.com sinon. */
export async function dnsPointsToVercel(host: string): Promise<boolean> {
  const timeout = <T,>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('délai')), 4000))]);
  try {
    if (isApex(host)) return (await timeout(resolve4(host))).includes(DEFAULT_A);
    return (await timeout(resolveCname(host))).some((c) => /(^|\.)vercel-dns(-\d+)?\.com\.?$/.test(c));
  } catch { return false; }
}

/** HTTPS actif : une connexion TLS aboutit sur l'hôte (certificat émis par Vercel). */
export async function httpsReady(host: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${host}/robots.txt`, { method: 'HEAD', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return res.status > 0;
  } catch { return false; }
}

/**
 * Vérifie un domaine en attente ; vérifié, il devient l'adresse principale (le www si la paire existe). Renvoie la liste
 * à jour et, s'il reste à faire, les enregistrements DNS attendus.
 */
export async function checkDomain(store: PlatformStore, workspaceId: string, siteId: string, raw: string, deps: DomainDeps) {
  const host = cleanDomain(raw);
  const site = await siteOf(store, workspaceId, siteId);
  const domain = await store.get<Domain>('domains', host);
  if (!domain || domain.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Domaine introuvable sur ce site');
  let ok: boolean, missing: DnsRecord[] = [];
  if (deps.vercel) {
    const s = await deps.vercel.status(host).catch((e) => { throw new PlatformError('CONFLICT', `Vercel : ${(e as Error).message}`.slice(0, 300)); });
    ok = s.verified && s.configured;
    if (!ok) missing = s.records.length ? s.records : recordsFor(domain, deps, site);
  } else {
    ok = await (deps.dns ?? dnsPointsToVercel)(host);
    if (!ok) missing = recordsFor(domain, deps, site);
  }
  if (ok) {
    await store.transaction(async (tx) => {
      const rows = (await tx.find<Domain>('domains', 'siteId', siteId, 20)).filter((d) => d.siteId === siteId);
      const verifiedNow = new Set([...rows.filter((d) => d.status === 'verified').map((d) => d.hostname), host]);
      // Adresse principale : le www propre vérifié, sinon tout autre domaine propre vérifié (hors nu), sinon la plateforme.
      const own = platformHost(site, deps);
      const custom = [...verifiedNow].filter((h) => h !== own && !isApex(h));
      const main = custom.find((h) => h.startsWith('www.')) ?? custom[0] ?? own;
      for (const d of rows) tx.set('domains', d.hostname, { ...d, status: verifiedNow.has(d.hostname) ? 'verified' : d.status, canonical: d.hostname === main } as unknown as Record<string, unknown>);
    });
  }
  // HTTPS : Vercel émet le certificat tout seul une fois le domaine vérifié ; on constate qu'il est servi.
  const https = ok ? await (deps.https ?? httpsReady)(host).catch(() => false) : false;
  return { verified: ok, https, missing, domains: await listDomains(store, workspaceId, siteId, deps) };
}

/** Retire un domaine propre (et son pendant nu / www) ; l'adresse de la plateforme redevient principale si besoin. */
export async function removeDomain(store: PlatformStore, workspaceId: string, siteId: string, raw: string, deps: DomainDeps) {
  const host = cleanDomain(raw);
  const site = await siteOf(store, workspaceId, siteId);
  const own = platformHost(site, deps);
  if (host === own) throw new PlatformError('INVALID', 'L\'adresse de la plateforme ne se retire pas');
  const apex = apexOf(host);
  const targets = host === apex || host === `www.${apex}` ? [`www.${apex}`, apex] : [host];
  if (deps.vercel) for (const h of targets) await deps.vercel.remove(h).catch(() => undefined);
  await store.transaction(async (tx) => {
    const rows = (await tx.find<Domain>('domains', 'siteId', siteId, 20)).filter((d) => d.siteId === siteId);
    const left = rows.filter((d) => !targets.includes(d.hostname));
    for (const d of rows) if (targets.includes(d.hostname)) tx.delete('domains', d.hostname);
    if (!left.some((d) => d.canonical)) for (const d of left) tx.set('domains', d.hostname, { ...d, canonical: d.hostname === own } as unknown as Record<string, unknown>);
  });
  return listDomains(store, workspaceId, siteId, deps);
}

/** Client de l'API Vercel (domaines du projet). null si le jeton n'est pas configuré. */
export function vercelFromEnv(env: NodeJS.ProcessEnv = process.env, fetcher: typeof fetch = fetch): VercelDomains | null {
  const token = env.PIKLO_VERCEL_TOKEN;
  const project = env.PIKLO_VERCEL_PROJECT || env.VERCEL_PROJECT_ID || 'e-com-maker';
  if (!token) return null;
  const team = env.PIKLO_VERCEL_TEAM_ID ? `?teamId=${encodeURIComponent(env.PIKLO_VERCEL_TEAM_ID)}` : '';
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetcher(`https://api.vercel.com${path}${team}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, any>;
    if (!res.ok) {
      if (method === 'POST' && data?.error?.code === 'domain_already_in_use') throw new Error('domaine déjà utilisé par un autre projet Vercel');
      if (!(method === 'POST' && ['domain_already_exists', 'domain_exists'].includes(data?.error?.code))) throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }
    return data;
  };
  const p = encodeURIComponent(project);
  return {
    async add(name, redirectTo) { await call('POST', `/v10/projects/${p}/domains`, { name, ...(redirectTo ? { redirect: redirectTo, redirectStatusCode: 308 } : {}) }); },
    async remove(name) { await call('DELETE', `/v9/projects/${p}/domains/${encodeURIComponent(name)}`); },
    async status(name) {
      const d = await call('GET', `/v9/projects/${p}/domains/${encodeURIComponent(name)}`);
      if (d.verified === false) await call('POST', `/v9/projects/${p}/domains/${encodeURIComponent(name)}/verify`).catch(() => undefined);
      const conf = await call('GET', `/v6/domains/${encodeURIComponent(name)}/config`);
      const records: DnsRecord[] = [];
      for (const v of (d.verification || []) as Array<{ type: string; domain: string; value: string }>) if (v.type === 'TXT') records.push({ type: 'TXT', name: v.domain, value: v.value });
      if (conf.misconfigured) {
        const cname = conf.recommendedCNAME?.[0]?.value?.replace(/\.$/, '');
        const ip = conf.recommendedIPv4?.[0]?.value?.[0];
        records.push(isApex(name) ? { type: 'A', name: '@', value: ip || DEFAULT_A } : { type: 'CNAME', name: name.split('.').slice(0, -2).join('.'), value: cname || DEFAULT_CNAME });
      }
      return { verified: d.verified !== false, configured: !conf.misconfigured, records };
    },
  };
}
