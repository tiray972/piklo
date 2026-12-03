import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { createSite } from './sites';
import { PRESETS } from '../presets';
import { listProperties, publicProperties, publicPropertyBySlug, saveProperty, setPropertyStatus } from './properties';
import { connectCrm, crmStatus, deliverLead, listLeads, recordLead } from './leads';

async function twoSites() {
  const store = memoryStore();
  const gustave = await createSite(store, { workspaceId: 'ws_gustave', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Gustave Pilote', kind: 'site', baseHost: 'piklo.test' });
  const salon = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u2', preset: PRESETS.immobilier, name: 'Salon ABC', kind: 'site', baseHost: 'piklo.test' });
  return { store, gustave, salon };
}

const bien = { title: 'Appartement 2 chambres Marina', reference: 'GP-001', transaction: 'rent', rentPeriod: 'yearly', price: 95000, currency: 'AED', location: { area: 'Dubai Marina', city: 'Dubaï' } };

describe('biens et demandes cloisonnés par site', () => {
  it('un bien publié sur Gustave n\'apparaît ni dans les listes ni dans la recherche de Salon ABC', async () => {
    const { store, gustave, salon } = await twoSites();
    const p = await saveProperty(store, 'ws_gustave', gustave.siteId, bien, { by: 'u1' });
    expect(await publicProperties(store, gustave.siteId)).toHaveLength(0); // brouillon invisible
    await setPropertyStatus(store, 'ws_gustave', gustave.siteId, p.id, 'published');
    expect((await publicProperties(store, gustave.siteId, { q: 'marina dubai' })).map((x) => x.id)).toEqual([p.id]);
    expect(await publicProperties(store, salon.siteId)).toHaveLength(0);
    expect(await publicProperties(store, salon.siteId, { q: 'marina' })).toHaveLength(0);
    expect(await publicPropertyBySlug(store, salon.siteId, p.slug)).toBeNull();
    expect(await listProperties(store, 'ws_ugm', salon.siteId, { q: 'GP-001' })).toHaveLength(0);
    await expect(listProperties(store, 'ws_ugm', gustave.siteId)).rejects.toThrow(/autre workspace/);
    await expect(setPropertyStatus(store, 'ws_ugm', salon.siteId, p.id, 'archived')).rejects.toThrow(/introuvable/);
  });

  it('demande → Nexus inbound du workspace du site, avec siteId, bien et source ; rien côté Salon ABC', async () => {
    const { store, gustave, salon } = await twoSites();
    const p = await saveProperty(store, 'ws_gustave', gustave.siteId, bien, { by: 'u1' });
    await setPropertyStatus(store, 'ws_gustave', gustave.siteId, p.id, 'published');
    await connectCrm(store, 'ws_gustave', gustave.siteId, { apiKey: 'nxk_' + 'a'.repeat(48) }, 'u1');
    expect(await crmStatus(store, 'ws_gustave', gustave.siteId)).toMatchObject({ connected: true, workspaceId: 'ws_gustave', keyMasked: 'nxk_aaaa••••aaaa' });
    // Un bien d'un autre site est refusé dans le formulaire de Salon ABC
    await expect(recordLead(store, salon.siteId, { name: 'Test', email: 'test@exemple.invalid', propertyId: p.id })).rejects.toThrow(/introuvable/);
    const lead = await recordLead(store, gustave.siteId, { name: 'Test Pilote', email: 'test@exemple.invalid', propertyId: p.id, page: '/biens/x?y=1', utm: { utm_source: 'test' } });
    const calls: { url: string; body: any; key: string | null }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), key: new Headers(init.headers).get('x-nexus-api-key') });
      return new Response(JSON.stringify({ success: true, data: { contactId: 'c1' } }), { status: 201 });
    }) as unknown as typeof fetch;
    expect(await deliverLead(store, gustave.siteId, lead.id, { nexusBaseUrl: 'https://nexus.test', fetcher })).toMatchObject({ status: 'sent', contactId: 'c1' });
    expect(calls[0].url).toBe('https://nexus.test/api/inbound/leads?ws=ws_gustave&source=gustave-pilote.piklo.test');
    expect(calls[0].body).toMatchObject({ externalId: `piklo:${gustave.siteId}:${lead.id}`, form: 'annonce', answers: { 'Site Piklo (siteId)': gustave.siteId, Bien: bien.title, 'Référence du bien': 'GP-001' } });
    expect(calls[0].body.tags).toEqual(expect.arrayContaining(['site:gustave-pilote.piklo.test', `piklo-site:${gustave.siteId}`, 'bien:gp-001', 'utm:test']));
    // Renvoi : aucun second appel
    await deliverLead(store, gustave.siteId, lead.id, { nexusBaseUrl: 'https://nexus.test', fetcher });
    expect(calls).toHaveLength(1);
    expect(await listLeads(store, 'ws_ugm', salon.siteId)).toHaveLength(0);
    await expect(listLeads(store, 'ws_ugm', gustave.siteId)).rejects.toThrow(/autre workspace/);
  });

  it('sans CRM connecté, la demande reste en attente (jamais perdue)', async () => {
    const { store, gustave } = await twoSites();
    const lead = await recordLead(store, gustave.siteId, { name: 'Test', phone: '+33 6 00 00 00 00' });
    expect(await deliverLead(store, gustave.siteId, lead.id, { nexusBaseUrl: 'https://nexus.test' })).toMatchObject({ status: 'pending', error: 'CRM non connecté' });
  });
});
