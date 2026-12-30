// Formule payée par le client (grille du 17/12/2026) : fixée par l'agence avant l'envoi de la démo, elle suit la page au
// transfert ; sans choix de l'agence, le client choisit une formule Piklo. Montants alignés sur nexus-core (PIKLO_OFFERS).
import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { createSite, getSiteDetail, setSiteOffer, updateDemoLink } from './sites';
import { acceptInvite, startDemoActivation } from './spaces';
import { OFFERS, offerPrice, offersFor, offerToday } from './offers';
import { plans, plan } from './studio';
import { createInputFrom } from '../input';
import type { Operator } from '../auth/nexus';
import type { Site } from './types';

const NOW = new Date('2026-12-17T10:00:00Z');
const op = (over: Partial<Operator>): Operator => ({
  userId: 'u', name: 'Personne', email: null, workspaceId: 'ws', workspaceName: null, role: 'owner', capabilities: ['read', 'edit', 'publish'],
  via: 'nexus', label: 'Personne', tier: 'libre', ...over,
});
const UGM = op({ userId: 'u_ugm', workspaceId: 'ws_ugm', workspaceName: 'UGM', tier: 'agence' });

describe('offres payables', () => {
  it('montants de la grille, identiques à nexus-core', () => {
    expect(Object.fromEntries(Object.entries(OFFERS).map(([k, o]) => [k, [o.setup, o.monthly]]))).toEqual({
      site: [0, 1900], ia: [0, 3900], studio: [0, 6900], ugm_landing: [5900, 2900], ugm_vitrine: [59000, 2900],
    });
    // Modules ouverts par formule, identiques à PIKLO_OFFERS de nexus-core (src/lib/piklo-offers.ts).
    expect(Object.fromEntries(Object.entries(OFFERS).map(([k, o]) => [k, [...o.modules]]))).toEqual({
      site: ['booking'], ia: ['booking', 'crm'], studio: ['booking', 'crm', 'newsletter'], ugm_landing: ['booking'], ugm_vitrine: ['booking'],
    });
    expect(offerPrice('ugm_landing')).toBe('59 € de mise en place puis 29 €/mois');
    expect(offerPrice('ugm_vitrine')).toBe('590 € de mise en place puis 29 €/mois');
    expect(offerPrice('ia')).toBe('39 €/mois');
    expect([offerToday('ugm_landing'), offerToday('ugm_vitrine'), offerToday('ia')]).toEqual(['88 €', '619 €', '39 €']);
    expect(plans).toMatchObject({ site: 0, ia: 2, studio: 6, ugm_landing: 0 });
    expect(() => plan.parse('ugm_seo')).toThrow();
  });

  it('fixée par l\'agence, elle suit la page au transfert ; non modifiable une fois payée', async () => {
    const store = memoryStore();
    const { siteId } = await createSite(store, createInputFrom({ preset: 'vitrine', name: 'Plomberie Paul', kind: 'demo', accessCode: 'Paul-26' }, UGM, 'piklo.test'), NOW);
    expect(offersFor((await store.get<Site>('sites', siteId))!)).toEqual(['site', 'ia', 'studio']);
    await expect(setSiteOffer(store, 'ws_ugm', siteId, 'ugm_seo', NOW)).rejects.toThrow(/inconnue/);
    await setSiteOffer(store, 'ws_ugm', siteId, 'ugm_landing', NOW);
    expect((await getSiteDetail(store, 'ws_ugm', siteId, NOW)).offer).toBe('ugm_landing');

    await updateDemoLink(store, 'ws_ugm', siteId, { checkout: { enabled: true, by: 'u_ugm', byName: 'UGM' } }, NOW);
    const { token } = await startDemoActivation(store, siteId, [{ workspaceId: 'ws_ugm', name: 'UGM' }], NOW);
    await acceptInvite(store, op({ userId: 'u_p', workspaceId: 'ws_paul' }), token, NOW);
    const moved = (await store.get<Site>('sites', siteId))!;
    expect(moved.workspaceId).toBe('ws_paul');
    expect(offersFor(moved)).toEqual(['ugm_landing']);

    await store.transaction(async (tx) => tx.set('sites', siteId, { ...moved, membership: { reference: 'r', plan: 'ugm_landing', expires: 0, status: 'active', subscription: 'sub', rev: 0 } } as unknown as Record<string, unknown>));
    await expect(setSiteOffer(store, 'ws_paul', siteId, null, NOW)).rejects.toThrow(/déjà payé/);
  });
});
