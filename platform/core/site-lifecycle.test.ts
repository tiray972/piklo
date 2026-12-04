import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { archiveSite, createSite, deleteSite, getSiteDetail, listSites, publish, resolveHost, restoreSite } from './sites';
import { listArticles, saveArticle } from './articles';
import { connectCrm, crmStatus } from './leads';
import { listProperties, saveProperty } from './properties';
import { PRESETS } from '../presets';

const bien = { title: 'Appartement 2 chambres Marina', reference: 'GP-001', transaction: 'rent', rentPeriod: 'yearly', price: 95000, currency: 'AED', location: { area: 'Dubai Marina', city: 'Dubaï' } };

async function setup() {
  const store = memoryStore();
  const agence = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Agence Éole', kind: 'site', baseHost: 'piklo.test' });
  const autre = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Agence Voisine', kind: 'site', baseHost: 'piklo.test' });
  for (const s of [agence, autre]) {
    await publish(store, 'ws_ugm', s.siteId);
    await saveProperty(store, 'ws_ugm', s.siteId, bien, { by: 'u1' });
    await saveArticle(store, 'ws_ugm', s.siteId, { title: 'Vendre son bien', body: 'Un texte suffisamment long pour un article.' }, { by: 'u1' });
  }
  await connectCrm(store, 'ws_ugm', agence.siteId, { apiKey: 'nxk_' + 'a'.repeat(48) }, 'u1');
  return { store, agence, autre };
}

describe('cycle de vie d\'un site', () => {
  it('archiver le retire du tableau de bord et du public ; restaurer le remet dans son statut', async () => {
    const { store, agence } = await setup();
    const slug = (await getSiteDetail(store, 'ws_ugm', agence.siteId)).slug;
    await archiveSite(store, 'ws_ugm', agence.siteId);
    expect((await listSites(store, 'ws_ugm')).map((s) => s.siteId)).not.toContain(agence.siteId);
    expect((await listSites(store, 'ws_ugm', new Date(), { archived: true })).map((s) => s.siteId)).toEqual([agence.siteId]);
    expect((await resolveHost(store, `${slug}.piklo.test`)).kind).toBe('not_found');
    await expect(restoreSite(store, 'ws_autre', agence.siteId)).rejects.toThrow();
    expect(await restoreSite(store, 'ws_ugm', agence.siteId)).toMatchObject({ status: 'active' });
    expect((await resolveHost(store, `${slug}.piklo.test`)).kind).not.toBe('not_found');
    await expect(restoreSite(store, 'ws_ugm', agence.siteId)).rejects.toThrow(/pas archivé/);
  });

  it('supprimer exige le nom exact, efface tout le site et seulement lui, et libère l\'adresse', async () => {
    const { store, agence, autre } = await setup();
    const slug = (await getSiteDetail(store, 'ws_ugm', agence.siteId)).slug;
    await expect(deleteSite(store, 'ws_ugm', agence.siteId, 'Agence')).rejects.toThrow(/nom du site/);
    await expect(deleteSite(store, 'ws_autre', agence.siteId, 'Agence Éole')).rejects.toThrow();
    const out = await deleteSite(store, 'ws_ugm', agence.siteId, '  agence eole ');
    expect(out).toMatchObject({ deleted: true, counts: { properties: 1, articles: 1, domains: 1 } });
    await expect(getSiteDetail(store, 'ws_ugm', agence.siteId)).rejects.toThrow();
    expect(await crmStatus(store, 'ws_ugm', agence.siteId).catch(() => 'absent')).toBe('absent');
    expect((await resolveHost(store, `${slug}.piklo.test`)).kind).toBe('not_found');
    // L'autre site du même workspace est intact
    expect(await listProperties(store, 'ws_ugm', autre.siteId)).toHaveLength(1);
    expect(await listArticles(store, 'ws_ugm', autre.siteId)).toHaveLength(1);
    expect((await listSites(store, 'ws_ugm')).map((s) => s.siteId)).toEqual([autre.siteId]);
    // L'adresse redevient libre
    const again = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Agence Éole', kind: 'site', baseHost: 'piklo.test' });
    expect((await getSiteDetail(store, 'ws_ugm', again.siteId)).slug).toBe(slug);
  });
});
