/**
 * Adaptateur Firestore du magasin : collections `piklo_<collection>` du projet dédié (piklo-3edb2).
 *  - Application firebase-admin nommée « piklo » : indépendante de l'ancien code (lib/firebase/admin.ts).
 *  - Émulateur : si FIRESTORE_EMULATOR_HOST est défini, firebase-admin s'y connecte sans compte de service.
 *  - Garde-fou : builder-next-97206 (application sans rapport, en production) est refusé.
 */
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore, type Query } from 'firebase-admin/firestore';
import { bufferedTx, isCollection, plain, PlatformError, type Collection, type Doc, type FieldValue, type PlatformStore } from './store';

export const FORBIDDEN_FIREBASE = 'builder-next-97206';
export const COLLECTION_PREFIX = 'piklo_';

export interface FirestoreConfig {
  projectId: string;
  clientEmail?: string;
  privateKey?: string;
  /** Hôte de l'émulateur (tests) : aucun compte de service. */
  emulatorHost?: string;
}

export function firestoreConfigFromEnv(env: NodeJS.ProcessEnv = process.env): FirestoreConfig {
  const projectId = env.PIKLO_FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT_ID || '';
  if (!projectId) throw new Error('Piklo : FIREBASE_PROJECT_ID manquant pour le magasin Firestore.');
  if (projectId === FORBIDDEN_FIREBASE) throw new Error(`Piklo : le projet Firebase ${FORBIDDEN_FIREBASE} est interdit.`);
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST || undefined;
  if (emulatorHost) return { projectId, emulatorHost };
  const clientEmail = env.FIREBASE_CLIENT_EMAIL, privateKey = env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!clientEmail || !privateKey) throw new Error('Piklo : FIREBASE_CLIENT_EMAIL et FIREBASE_PRIVATE_KEY sont requis hors émulateur.');
  return { projectId, clientEmail, privateKey };
}

function appFor(config: FirestoreConfig): App {
  const name = `piklo:${config.projectId}`;
  if (getApps().some((a) => a.name === name)) return getApp(name);
  return initializeApp(config.emulatorHost
    ? { projectId: config.projectId }
    : { projectId: config.projectId, credential: cert({ projectId: config.projectId, clientEmail: config.clientEmail!, privateKey: config.privateKey! }) }, name);
}

export function firestoreStore(config: FirestoreConfig, db: Firestore = getFirestore(appFor(config))): PlatformStore {
  if (config.projectId === FORBIDDEN_FIREBASE) throw new Error(`Piklo : le projet Firebase ${FORBIDDEN_FIREBASE} est interdit.`);
  // Collections d'un site : `piklo_sites/<siteId>/<nom>` (sous-collection du document du site).
  const col = (c: Collection) => {
    if (!isCollection(c)) throw new PlatformError('INVALID', `Collection inconnue : ${c}`);
    return db.collection(`${COLLECTION_PREFIX}${c}`);
  };
  const query = (c: Collection, field: string, value: FieldValue, limit: number): Query => col(c).where(field, '==', value).limit(limit);

  return {
    kind: 'firestore',
    async dueJobs<T>(today:string,limit:number) {
      const snap=await col('editorial').where('due','<=',today).orderBy('due').limit(limit).get();
      return snap.docs.map(d=>d.data() as T);
    },
    async latestPublished<T>(c: Collection,limit:number) {
      try {
        const snap=await col(c).where('status','==','published').orderBy('publishedAt','desc').limit(limit).get();
        return snap.docs.map(d=>d.data() as T);
      } catch(error) {
        if((error as {code?:number}).code!==9)throw error;
        const snap=await query(c,'status','published',300).get();
        return snap.docs.map(d=>d.data() as T);
      }
    },
    async get<T>(c: Collection, id: string) {
      const snap = await col(c).doc(id).get();
      return (snap.exists ? (snap.data() as T) : null);
    },
    async find<T>(c: Collection, field: string, value: FieldValue, limit = 500) {
      const snap = await query(c, field, value, limit).get();
      return snap.docs.map((d) => d.data() as T);
    },
    transaction(fn) {
      return db.runTransaction(async (t) => {
        const { tx, pending } = bufferedTx({
          async get<T>(c: Collection, id: string) {
            const snap = await t.get(col(c).doc(id));
            return (snap.exists ? (snap.data() as T) : null);
          },
          async find<T>(c: Collection, field: string, value: FieldValue, limit = 500) {
            const snap = await t.get(query(c, field, value, limit));
            return snap.docs.map((d) => d.data() as T);
          },
          async findWithIds(c: Collection, field: string, value: FieldValue, limit = 500) {
            const snap = await t.get(query(c, field, value, limit));
            return snap.docs.map((d) => ({ id: d.id, data: d.data() as Doc }));
          },
        });
        const result = await fn(tx);
        for (const p of pending.values()) {
          const ref = col(p.col).doc(p.id);
          if (p.data) t.set(ref, plain(p.data)); else t.delete(ref);
        }
        return result;
      });
    },
  };
}
