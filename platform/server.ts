/**
 * Accès serveur au noyau (routes Next) : magasin unique par processus, authentification des opérateurs par Nexus.
 *  - PLATFORM_STORE=firestore : collections piklo_* du projet Firebase dédié (piklo-3edb2) — production ;
 *  - PLATFORM_STORE=fichier (défaut local) : données FICTIVES dans PLATFORM_DATA_DIR ; memoire : tests.
 */
import path from 'node:path';
import { fileStore, memoryStore, type PlatformStore } from './core/store';
import { FORBIDDEN_FIREBASE, firestoreConfigFromEnv, firestoreStore } from './core/firestore';
import { nexusConfigFromEnv } from './auth/nexus';
import { authenticate, type AuthDeps } from './auth/request';
import type { Capability } from './auth/nexus';
import { buildFixtures } from './fixtures';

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

export const authDeps = (): AuthDeps => ({ store: getStore(), nexus: nexusConfigFromEnv() });

/** Opérateur de la requête (Nexus ou OAuth selon la route), avec la capacité demandée. */
export const operatorFor = (request: Request, need: Capability, opts?: { allowOAuth?: boolean }) => authenticate(request, need, authDeps(), opts);

/**
 * Lecture publique : ne sort du magasin que le résultat de la résolution (site publié, sans brouillon, référence prospect
 * ni workspace). Le rendu ne manipule jamais les documents complets (en développement, Next joint les valeurs lues au HTML).
 */
export async function resolvePublic(host: string, accessCode: string | null) {
  const { resolveHost } = await import('./core/sites');
  return JSON.parse(JSON.stringify(await resolveHost(getStore(), host, { accessCode }))) as Awaited<ReturnType<typeof resolveHost>>;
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
