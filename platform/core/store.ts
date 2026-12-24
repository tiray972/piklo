/**
 * Stockage du noyau : documents par collection, lus un par un et écrits dans des transactions.
 *
 * Trois implémentations derrière la même interface :
 *  - mémoire (tests) ;
 *  - fichier JSON (développement local, données FICTIVES, `PLATFORM_DATA_DIR`) ;
 *  - Firestore (`firestore.ts`), collections préfixées `piklo_*` dans le projet dédié piklo-3edb2
 *    (jamais builder-next-97206).
 *
 * Aucune opération ne charge « tout l'état » : un rendu public lit un domaine, un site, éventuellement sa démo.
 * Dans une transaction, les écritures sont mises en attente et appliquées à la fin (Firestore exige que toutes les
 * lectures précèdent les écritures) ; une lecture voit les écritures déjà demandées dans la même transaction.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const COLLECTIONS = [
  'usage','editorial','sites', 'domains', 'demos', 'interests', 'events', 'workspaces', 'orders', 'shares', 'settings', 'links', 'invites', 'agency_requests',
  'oauth_clients', 'oauth_codes', 'oauth_grants', 'oauth_tokens',
] as const;
export type RootCollection = (typeof COLLECTIONS)[number];

/**
 * Collections d'UN site, rangées sous son document : `sites/<siteId>/<nom>` (Firestore : `piklo_sites/<siteId>/<nom>`).
 * Le cloisonnement vient du chemin : une requête sur un site ne peut pas renvoyer les données d'un autre, même avec le
 * SDK Admin et même si un filtre est oublié.
 */
export const SITE_COLLECTIONS = ['properties', 'articles', 'leads', 'private', 'media', 'sales', 'bookings'] as const;
export type SiteCollection = (typeof SITE_COLLECTIONS)[number];
export type ScopedCollection = `sites/${string}/${SiteCollection}`;
export type Collection = RootCollection | ScopedCollection;

/** Collection `name` du site `siteId` (identifiant contrôlé : aucun `/`). */
export function siteCol(siteId: string, name: SiteCollection): ScopedCollection {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(siteId)) throw new PlatformError('INVALID', 'Identifiant de site invalide');
  if (!(SITE_COLLECTIONS as readonly string[]).includes(name)) throw new PlatformError('INVALID', 'Collection de site inconnue');
  return `sites/${siteId}/${name}`;
}

/** Vrai pour un nom de collection connu (racine ou collection d'un site). */
export function isCollection(col: string): col is Collection {
  if ((COLLECTIONS as readonly string[]).includes(col)) return true;
  const m = /^sites\/([A-Za-z0-9_-]{3,64})\/([a-z]+)$/.exec(col);
  return Boolean(m && (SITE_COLLECTIONS as readonly string[]).includes(m[2]));
}

export type Doc = Record<string, unknown>;
export type FieldValue = string | number | boolean | null;

export interface StoreReader {
  dueJobs?<T>(today:string,limit:number):Promise<T[]>;
  latestPublished?<T>(col: Collection,limit:number):Promise<T[]>;

  get<T = Doc>(col: Collection, id: string): Promise<T | null>;
  /** Documents dont `field` vaut `value` (égalité simple : aucun index composite nécessaire). */
  find<T = Doc>(col: Collection, field: string, value: FieldValue, limit?: number): Promise<T[]>;
}

export interface StoreTx extends StoreReader {
  set(col: Collection, id: string, data: Doc): void;
  delete(col: Collection, id: string): void;
}

export interface PlatformStore extends StoreReader {
  readonly kind: 'memoire' | 'fichier' | 'firestore';
  /** Exécute `fn` de façon atomique ; peut être rejouée (Firestore) : pas d'effet de bord hors du magasin. */
  transaction<T>(fn: (tx: StoreTx) => Promise<T>): Promise<T>;
}

export class PlatformError extends Error {
  constructor(public code: 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID' | 'CONFLICT' | 'EXPIRED', message: string) {
    super(message);
  }
}

/** Copie profonde « données pures » : retire les `undefined` (refusés par Firestore) et coupe tout partage d'objet. */
export const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const isValidDocId = (id: string) => typeof id === 'string' && id.length > 0 && id.length <= 400
  && !id.includes('/') && id !== '.' && id !== '..' && !/^__.*__$/.test(id);

function checkId(id: string) {
  if (!isValidDocId(id)) throw new PlatformError('INVALID', 'Identifiant de document invalide');
}

function checkCol(col: string) {
  if (!isCollection(col)) throw new PlatformError('INVALID', `Collection inconnue : ${col}`);
}

const fieldOf = (data: Doc, field: string): unknown => field.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Doc)[k] : undefined), data);

// ─── Écritures en attente (communes aux implémentations) ────────────────────

type Pending = Map<string, { col: Collection; id: string; data: Doc | null }>;
const key = (col: Collection, id: string) => `${col}\u0000${id}`;

/**
 * Transaction générique : `base` lit l'état validé (ou l'état transactionnel de Firestore) ; les écritures restent en
 * attente dans `pending` jusqu'à la fin.
 */
export function bufferedTx(base: StoreReader & { findWithIds(col: Collection, field: string, value: FieldValue, limit?: number): Promise<Array<{ id: string; data: Doc }>> }) {
  const pending: Pending = new Map();
  const tx: StoreTx = {
    async get<T>(col: Collection, id: string) {
      checkCol(col); checkId(id);
      const p = pending.get(key(col, id));
      if (p) return (p.data ? plain(p.data) : null) as T | null;
      return base.get<T>(col, id);
    },
    async find<T>(col: Collection, field: string, value: FieldValue, limit = 500) {
      checkCol(col);
      const rows = await base.findWithIds(col, field, value, limit + pending.size);
      const byId = new Map(rows.map((r) => [r.id, r.data] as const));
      for (const p of pending.values()) {
        if (p.col !== col) continue;
        if (!p.data) byId.delete(p.id);
        else if (fieldOf(p.data, field) === value) byId.set(p.id, p.data);
        else byId.delete(p.id);
      }
      return [...byId.values()].slice(0, limit).map((d) => plain(d) as T);
    },
    set(col, id, data) { checkCol(col); checkId(id); pending.set(key(col, id), { col, id, data: plain(data) }); },
    delete(col, id) { checkCol(col); checkId(id); pending.set(key(col, id), { col, id, data: null }); },
  };
  return { tx, pending };
}

// ─── Mémoire et fichier ─────────────────────────────────────────────────────

export type Snapshot = Partial<Record<Collection, Record<string, Doc>>>;

function stateReader(state: Map<Collection, Map<string, Doc>>) {
  const colMap = (col: Collection) => state.get(col) ?? new Map<string, Doc>();
  const findWithIds = async (col: Collection, field: string, value: FieldValue, limit = 500) => (checkCol(col),
    [...colMap(col).entries()].filter(([, d]) => fieldOf(d, field) === value).slice(0, limit).map(([id, data]) => ({ id, data: plain(data) })));
  return {
    async get<T>(col: Collection, id: string) {
      checkCol(col); checkId(id);
      const d = colMap(col).get(id);
      return (d ? plain(d) : null) as T | null;
    },
    async find<T>(col: Collection, field: string, value: FieldValue, limit?: number) {
      return (await findWithIds(col, field, value, limit)).map((r) => r.data as T);
    },
    findWithIds,
  };
}

function toState(snapshot: Snapshot = {}) {
  const state = new Map<Collection, Map<string, Doc>>();
  for (const col of COLLECTIONS) state.set(col, new Map(Object.entries(plain(snapshot[col] ?? {}))));
  for (const [col, docs] of Object.entries(snapshot)) {
    if (!state.has(col as Collection) && isCollection(col)) state.set(col, new Map(Object.entries(plain(docs ?? {}))));
  }
  return state;
}

function toSnapshot(state: Map<Collection, Map<string, Doc>>): Snapshot {
  const out: Snapshot = {};
  for (const [col, docs] of state) if (docs.size) out[col] = Object.fromEntries([...docs].map(([id, d]) => [id, plain(d)]));
  return out;
}

interface StateStore extends PlatformStore { snapshot(): Promise<Snapshot> }

function stateStore(kind: 'memoire' | 'fichier', load: () => Promise<Map<Collection, Map<string, Doc>>>, save?: (s: Snapshot) => Promise<void>): StateStore {
  let chain: Promise<unknown> = Promise.resolve();
  const reader = async () => stateReader(await load());
  return {
    kind,
    async get(col, id) { return (await reader()).get(col, id); },
    async find(col, field, value, limit) { return (await reader()).find(col, field, value, limit); },
    async snapshot() { return toSnapshot(await load()); },
    transaction(fn) {
      const run = chain.then(async () => {
        const state = await load();
        const { tx, pending } = bufferedTx(stateReader(state));
        const result = await fn(tx);
        for (const p of pending.values()) {
          let docs = state.get(p.col);
          if (!docs) state.set(p.col, (docs = new Map()));
          if (p.data) docs.set(p.id, p.data); else docs.delete(p.id);
        }
        if (save) await save(toSnapshot(state));
        return result;
      });
      chain = run.catch(() => undefined);
      return run as Promise<never>;
    },
  };
}

/** Mémoire (tests). */
export function memoryStore(initial?: Snapshot): StateStore {
  const state = toState(initial);
  return stateStore('memoire', async () => state);
}

/** Fichier JSON (développement local) ; initialisé par `seed` (données fictives) s'il n'existe pas. */
export function fileStore(dir: string, seed?: () => Promise<Snapshot>): StateStore {
  const file = path.join(dir, 'state.json');
  let state: Map<Collection, Map<string, Doc>> | null = null;
  let loading: Promise<Map<Collection, Map<string, Doc>>> | null = null;
  const save = async (snapshot: Snapshot) => {
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(snapshot, null, 2));
    await fs.rename(tmp, file);
  };
  const load = () => {
    if (state) return Promise.resolve(state);
    loading ??= (async () => {
      let snapshot: Snapshot;
      try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8')) as Doc;
        // Ancien format (lot 1 : tableaux sites/domains/…) : on repart des données fictives.
        if (Array.isArray(raw.sites)) throw Object.assign(new Error('ancien format'), { code: 'ENOENT' });
        snapshot = raw as Snapshot;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        snapshot = seed ? await seed() : {};
        await fs.mkdir(dir, { recursive: true });
        await save(snapshot);
      }
      state = toState(snapshot);
      return state;
    })();
    return loading;
  };
  return stateStore('fichier', load, save);
}
