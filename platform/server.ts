/**
 * Accès serveur au noyau (routes Next) : magasin unique par processus, authentification des opérateurs par Nexus.
 *  - PLATFORM_STORE=firestore : collections piklo_* du projet Firebase dédié (piklo-3edb2) — production ;
 *  - PLATFORM_STORE=fichier (défaut local) : données FICTIVES dans PLATFORM_DATA_DIR ; memoire : tests.
 */
import path from 'node:path';
import { fileStore, memoryStore, type PlatformStore } from './core/store';
import { FORBIDDEN_FIREBASE, firestoreConfigFromEnv, firestoreStore } from './core/firestore';
import { nexusConfigFromEnv, type NexusConfig } from './auth/nexus';
import { authenticate, type AuthDeps } from './auth/request';
import type { Capability, Operator } from './auth/nexus';
import { buildFixtures } from './fixtures';
import type { AuthResult } from './auth/request';
import { pageOfferOf, type BillingDeps } from './core/billing';
import { platformSettings } from './core/settings';
import { workspaceTierOf } from './core/spaces';
import { siteAccess } from './core/access';
import { appHosts } from './core/hosts';
import { vercelFromEnv, type DomainDeps } from './core/domains';
import { paymentsFromEnv } from './core/payments';
import { registrarFromEnv } from './core/registrar';

/** Garde-fou : ce projet Firebase est une application sans rapport, en production. */
export function assertSafeEnvironment() {
  const ids = [process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, process.env.FIREBASE_PROJECT_ID, process.env.PIKLO_FIREBASE_PROJECT_ID];
  if (ids.includes(FORBIDDEN_FIREBASE)) throw new Error(`Configuration refusée : ${FORBIDDEN_FIREBASE} ne doit pas être utilisé par Piklo.`);
}

/** Domaine de base des sites : chaque site reçoit `<slug>.<base>`. */
export const sitesBaseHost = () => process.env.PLATFORM_SITES_BASE_HOST || process.env.PLATFORM_DEMO_BASE_HOST || 'localhost:3000';

let store: PlatformStore | null = null;
export function getStore(): PlatformStore {
  assertSafeEnvironment();
  if (store) return store;
  const kind = process.env.PLATFORM_STORE || 'fichier';
  if (process.env.VERCEL && kind !== 'firestore') throw new Error('Piklo : PLATFORM_STORE=firestore obligatoire sur Vercel (le disque n\'y est pas persistant).');
  if (kind === 'firestore') store = firestoreStore(firestoreConfigFromEnv());
  else if (kind === 'memoire') store = memoryStore();
  else store = fileStore(path.resolve(process.env.PLATFORM_DATA_DIR || './data/platform'), () => buildFixtures(new Date(), sitesBaseHost()));
  return store;
}

/**
 * Connexion à Nexus, avec le niveau des workspaces lu dans les réglages de la plateforme (piklo_settings) ; un client
 * relié à une agence entre aussi quand le libre-service public est fermé.
 */
export function nexusConfig(): NexusConfig | null {
  const config = nexusConfigFromEnv();
  return config ? { ...config, tierOf: async (workspaceId) => workspaceTierOf(getStore(), await platformSettings(getStore()), workspaceId) } : null;
}

/** Réglages de la plateforme en vigueur (cache de 15 s). */
export const settingsNow = () => platformSettings(getStore());

/** Libre-service ouvert (création de compte et de landings par les clients). */
export const selfServeOpen = async () => (await settingsNow()).selfServe;

export const authDeps = (): AuthDeps => ({ store: getStore(), nexus: nexusConfig() });

/**
 * Opérateur de la requête (Nexus ou OAuth selon la route), avec la capacité demandée. Sur une route d'un projet
 * (`/api/platform/sites/<siteId>/<partie>…`), l'accès est décidé par `siteAccess` : projet de son workspace (landing
 * en libre-service : écritures réservées au propriétaire), projet partagé par un client (opérateur délégué, droits du
 * partage, jamais paiements ni domaines), sinon introuvable.
 */
export async function operatorFor(request: Request, need: Capability, opts?: { allowOAuth?: boolean }): Promise<AuthResult> {
  const auth = await authenticate(request, need, authDeps(), opts);
  if (!auth.ok) return auth;
  const m = /^\/api\/platform\/sites\/([A-Za-z0-9_-]{3,64})(?:\/([a-z-]+))?/.exec(new URL(request.url).pathname);
  if (!m) return auth;
  const access = await siteAccess(getStore(), auth.operator, m[1], need, m[2] ?? '');
  if (!access.ok) return { ok: false, status: access.status, error: access.error };
  // Projet partagé : pas de jeton Nexus transmis (les appels à Nexus restent ceux du workspace de l'opérateur).
  return access.shared ? { ok: true, operator: access.operator } : auth;
}

/** Opérateur effectif d'une page du back-office sur un projet (null : ni le sien, ni partagé avec lui). */
export async function operatorForSite(operator: Operator, siteId: string, need: Capability = 'read', area = '') {
  const access = await siteAccess(getStore(), operator, siteId, need, area);
  return access.ok ? { operator: access.operator, shared: access.shared } : null;
}

/** Client en libre-service : ni démo, ni prospection, ni activation. */
export const isSelfServeOperator = (operator: Pick<Operator, 'tier'>) => operator.tier === 'libre';

export const domainDeps = (): DomainDeps => ({ baseHost: sitesBaseHost(), appHosts: appHosts(), vercel: vercelFromEnv() });

/** Paiement et registrar (secrets : environnement), tarif et marge (réglages de la plateforme), domaines. */
export async function billingDeps(appOrigin: string): Promise<BillingDeps> {
  const payments = paymentsFromEnv();
  const reg = registrarFromEnv();
  const settings = await settingsNow();
  return {
    provider: payments.provider, paymentsMissing: payments.missing, offer: pageOfferOf(settings),
    registrar: reg.registrar, registrarMissing: reg.missing, marginCents: settings.domainMarginCents, autoRenew: reg.autoRenew,
    appOrigin, domains: domainDeps(), subdomains: process.env.PIKLO_SUBDOMAINS === '1',
  };
}

/**
 * Lecture publique : ne sort du magasin que le résultat de la résolution (site publié, sans brouillon, référence prospect
 * ni workspace). Le rendu ne manipule jamais les documents complets (en développement, Next joint les valeurs lues au HTML).
 */
export async function resolvePublic(host: string, accessCode: string | null) {
  const { resolveHost } = await import('./core/sites');
  const out = await resolveHost(getStore(), host, { accessCode });
  if (out.kind === 'site' && out.site.status === 'demo') {
    const owner = await getStore().get<{ workspaceId: string }>('sites', out.site.siteId);
    const agency = (await settingsNow()).agencies.find((a) => a.workspaceId === owner?.workspaceId);
    if (agency) out.site.agencyName = agency.name;
  }
  return JSON.parse(JSON.stringify(out)) as Awaited<ReturnType<typeof resolveHost>>;
}

/** Adresse /s/<slug> de l'application : nom d'hôte principal (vérifié) du site qui porte ce slug, sinon null. */
export async function hostForSlug(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  const reader = getStore();
  const [site] = await reader.find<{ siteId: string; slug: string }>('sites', 'slug', slug, 1);
  if (!site || site.slug !== slug) return null;
  const domains = await reader.find<{ hostname: string; siteId: string; status: string; canonical?: boolean }>('domains', 'siteId', site.siteId, 20);
  const ok = domains.filter((d) => d.siteId === site.siteId && d.status === 'verified');
  return (ok.find((d) => d.canonical) ?? ok[0])?.hostname ?? null;
}
