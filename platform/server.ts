/**
 * Accès serveur au noyau (routes Next) : magasin unique par processus, contrôle de l'opérateur.
 * Lot 1 : magasin fichier + jeton opérateur TEMPORAIRE (`PLATFORM_OPERATOR_TOKEN`, local). L'authentification Nexus
 * (JWT + appartenance au workspace + rôle) remplace ce jeton au lot suivant.
 */
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { fileStore, memoryStore, type PlatformStore } from './core/store';
import { buildFixtures } from './fixtures';

/** Garde-fou : ce projet Firebase est une application sans rapport, en production. */
const FORBIDDEN_FIREBASE = 'builder-next-97206';
export function assertSafeEnvironment() {
  const ids = [process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, process.env.FIREBASE_PROJECT_ID];
  if (ids.includes(FORBIDDEN_FIREBASE)) throw new Error(`Configuration refusée : ${FORBIDDEN_FIREBASE} ne doit pas être utilisé par site-platform.`);
}

let store: PlatformStore | null = null;
export function getStore(): PlatformStore {
  assertSafeEnvironment();
  if (store) return store;
  const kind = process.env.PLATFORM_STORE || 'fichier';
  if (kind === 'memoire') store = memoryStore();
  else store = fileStore(path.resolve(process.env.PLATFORM_DATA_DIR || './data/platform'), () => buildFixtures(new Date(), process.env.PLATFORM_DEMO_BASE_HOST || 'localhost:3000'));
  return store;
}

/**
 * Opérateur (agence) : jeton temporaire comparé en temps constant, LIÉ à un seul workspace côté serveur
 * (`PLATFORM_OPERATOR_WORKSPACE`) : la requête ne choisit pas le workspace.
 */
export function operatorFrom(request: Request): { workspaceId: string; operator: string } | null {
  const expected = process.env.PLATFORM_OPERATOR_TOKEN || '';
  const header = request.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!expected || expected.length < 16 || given.length !== expected.length) return null;
  if (!timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
  const workspaceId = process.env.PLATFORM_OPERATOR_WORKSPACE || '';
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(workspaceId)) return null;
  return { workspaceId, operator: 'operateur_local' };
}

/**
 * Lecture publique : ne sort du magasin que le résultat de la résolution (site publié, sans brouillon, référence prospect
 * ni workspace). Le rendu ne manipule jamais l'état complet (en développement, Next joint les valeurs lues au HTML).
 */
export async function resolvePublic(host: string, accessCode: string | null) {
  const { resolveHost } = await import('./core/sites');
  const state = await getStore().read();
  return JSON.parse(JSON.stringify(resolveHost(state, host, { accessCode }))) as ReturnType<typeof resolveHost>;
}
