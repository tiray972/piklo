/**
 * Stockage du noyau. Au lot 1 : implémentation fichier (données FICTIVES locales, `PLATFORM_DATA_DIR`) et mémoire (tests).
 * Firestore viendra derrière la même interface, dans un projet Firebase DÉDIÉ (jamais builder-next-97206).
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Demo, DemoInterest, Domain, PlatformEvent, Site } from './types';

export interface PlatformState {
  sites: Site[];
  domains: Domain[];
  demos: Demo[];
  interests: DemoInterest[];
  events: PlatformEvent[];
}

export interface PlatformStore {
  /** État complet : réservé aux opérations serveur (jamais transmis à un rendu public). */
  read(): Promise<PlatformState>;
  /** Modification atomique de l'état (une écriture à la fois). */
  update<T>(fn: (state: PlatformState) => T | Promise<T>): Promise<T>;
}

const empty = (): PlatformState => ({ sites: [], domains: [], demos: [], interests: [], events: [] });
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Mémoire (tests) : chaque lecture renvoie une copie, l'appelant ne peut pas modifier l'état par mégarde. */
export function memoryStore(initial: PlatformState = empty()): PlatformStore {
  let state = clone(initial);
  let chain: Promise<unknown> = Promise.resolve();
  return {
    async read() { return clone(state); },
    update(fn) {
      const run = chain.then(async () => {
        const draft = clone(state);
        const result = await fn(draft);
        state = draft;
        return result;
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

/** Fichier JSON (développement local) ; initialisé depuis les données fictives `fixtures` si absent. */
export function fileStore(dir: string, fixtures?: () => Promise<PlatformState>): PlatformStore {
  const file = path.join(dir, 'state.json');
  let chain: Promise<unknown> = Promise.resolve();
  async function load(): Promise<PlatformState> {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8')) as PlatformState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const seed = fixtures ? await fixtures() : empty();
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file, JSON.stringify(seed, null, 2));
      return seed;
    }
  }
  return {
    read: load,
    update(fn) {
      const run = chain.then(async () => {
        const state = await load();
        const result = await fn(state);
        const tmp = `${file}.${process.pid}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(state, null, 2));
        await fs.rename(tmp, file);
        return result;
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

export class PlatformError extends Error {
  constructor(public code: 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID' | 'CONFLICT' | 'EXPIRED', message: string) {
    super(message);
  }
}

/** Site d'un workspace : l'appartenance est vérifiée ici, jamais déduite de la requête du navigateur. */
export function siteOf(state: PlatformState, workspaceId: string, siteId: string): Site {
  const site = state.sites.find((s) => s.siteId === siteId);
  if (!site) throw new PlatformError('NOT_FOUND', 'Site introuvable');
  if (site.workspaceId !== workspaceId) throw new PlatformError('FORBIDDEN', 'Ce site appartient à un autre workspace');
  return site;
}
