/**
 * Contrat du magasin, joué sur la mémoire et, si FIRESTORE_EMULATOR_HOST est défini, sur l'émulateur Firestore
 * (jamais sur un vrai projet : le test refuse de tourner sans émulateur).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { memoryStore, type PlatformStore } from './store';
import { createSite, editDraft, getSiteDetail, listSites, publish, recordInterest, resolveHost } from './sites';
import { PRESETS } from '../presets';
import type { Site } from './types';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;

async function stores(): Promise<Array<[string, () => Promise<PlatformStore>]>> {
  const list: Array<[string, () => Promise<PlatformStore>]> = [['mémoire', async () => memoryStore()]];
  if (emulator) {
    const { firestoreStore } = await import('./firestore');
    // Projet « demo-* » : l'émulateur n'accepte aucun accès à un vrai projet.
    list.push(['émulateur Firestore', async () => firestoreStore({ projectId: 'demo-piklo', emulatorHost: emulator })]);
  }
  return list;
}

const all = await stores();

describe.each(all)('magasin %s', (_name, make) => {
  let store: PlatformStore;
  // Chaque passage a ses propres workspaces/domaines : l'émulateur peut garder les données d'un passage précédent.
  const run = randomUUID().slice(0, 8);
  const ws = `ws_${run}`, base = `${run}.piklo.test`;
  beforeAll(async () => { store = await make(); });

  it('écrit en transaction, lit par document et par champ', async () => {
    await store.transaction(async (tx) => {
      tx.set('events', `e1_${run}`, { type: 'x', run, n: 1, nested: { a: undefined, b: [{ c: 1 }] } });
      // lecture de sa propre écriture dans la transaction
      expect(await tx.get('events', `e1_${run}`)).toMatchObject({ n: 1 });
      expect(await tx.find('events', 'run', run)).toHaveLength(1);
    });
    expect(await store.get('events', `e1_${run}`)).toEqual({ type: 'x', run, n: 1, nested: { b: [{ c: 1 }] } });
    await store.transaction(async (tx) => { tx.delete('events', `e1_${run}`); });
    expect(await store.get('events', `e1_${run}`)).toBeNull();
  });

  it('une transaction qui échoue n\'écrit rien', async () => {
    await expect(store.transaction(async (tx) => { tx.set('events', `e2_${run}`, { run }); throw new Error('stop'); })).rejects.toThrow('stop');
    expect(await store.get('events', `e2_${run}`)).toBeNull();
  });

  it('parcours complet : création, édition, publication, résolution, intérêt', async () => {
    const a = await createSite(store, { workspaceId: ws, createdBy: 'u', preset: PRESETS.vitrine, name: 'Café Test', kind: 'demo', baseHost: base, accessCode: null });
    const b = await createSite(store, { workspaceId: ws, createdBy: 'u', preset: PRESETS.vitrine, name: 'Café Test', kind: 'site', baseHost: base });
    expect(a.url).toBe(`https://cafe-test.${base}`);
    expect(b.url).not.toBe(a.url);
    await editDraft(store, ws, a.siteId, (d) => ({ ...d, name: 'Café Test (v2)' }));
    expect((await resolveHost(store, new URL(a.url).host)).kind === 'site').toBe(true);
    const r1 = await resolveHost(store, new URL(a.url).host);
    expect(r1.kind === 'site' && r1.site.content.name).toBe('Café Test');
    await publish(store, ws, a.siteId);
    const r2 = await resolveHost(store, new URL(a.url).host);
    expect(r2.kind === 'site' && r2.site.content.name).toBe('Café Test (v2)');
    await recordInterest(store, a.siteId, { name: 'Léa', email: 'lea@exemple.fr' });
    const sites = await listSites(store, ws);
    expect(sites.map((s) => s.siteId).sort()).toEqual([a.siteId, b.siteId].sort());
    expect((await getSiteDetail(store, ws, a.siteId)).publishedVersion).toBe(2);
    expect((await store.get<Site>('sites', b.siteId))!.status).toBe('active');
  });

  it('créations simultanées du même nom : adresses distinctes', async () => {
    const results = await Promise.all([1, 2, 3].map(() => createSite(store, { workspaceId: ws, createdBy: 'u', preset: PRESETS.salon, name: 'Salon Simultané', kind: 'site', baseHost: base })));
    expect(new Set(results.map((r) => r.url)).size).toBe(3);
  });
});
