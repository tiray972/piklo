#!/usr/bin/env node
// Vérification EN LECTURE SEULE du Firestore de Piklo : projet, collections piklo_* et nombre de documents.
// Lit le compte de service dans .env.local (jamais affiché). Aucune écriture. Refuse builder-next-97206.
// Usage : node scripts/verifier-firestore.mjs
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const env = {};
for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"|"$/g, '');
}
const projectId = env.PIKLO_FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT_ID;
if (!projectId || projectId === 'builder-next-97206') { console.error('Projet refusé ou absent.'); process.exit(1); }
if (process.env.FIRESTORE_EMULATOR_HOST) { console.error('FIRESTORE_EMULATOR_HOST est défini : ce script vise le vrai projet.'); process.exit(1); }
const app = initializeApp({ projectId, credential: cert({ projectId, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') }) }, 'verification');
const db = getFirestore(app);
const cols = await db.listCollections();
console.log(`Projet : ${projectId}`);
console.log(`Collections à la racine : ${cols.length} (${cols.map((c) => c.id).join(', ') || 'aucune'})`);
for (const name of ['sites', 'domains', 'demos', 'interests', 'events', 'orders', 'shares', 'settings', 'links', 'invites', 'agency_requests', 'oauth_clients', 'oauth_codes', 'oauth_grants', 'oauth_tokens']) {
  const n = (await db.collection(`piklo_${name}`).count().get()).data().count;
  console.log(`  piklo_${name} : ${n} document(s)`);
}
