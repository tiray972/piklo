// Réglages de la plateforme en base (piklo_settings) : agence, libre-service, tarif, marge ; secrets restés dans
// l'environnement.
import { describe, it, expect, beforeEach } from 'vitest';
import { memoryStore, PlatformError } from './store';
import { platformSettings, readSettings, saveSettings, settingsFromEnv, tierOf, canEditSettings, DEFAULT_INCLUDES } from './settings';
import { pageOfferOf } from './billing';
import { secretsStatus } from './secrets';
import { clearNexusCache, nexusOperator, type NexusConfig, type Operator } from '../auth/nexus';

const ENV = { PIKLO_ALLOWED_WORKSPACES: 'ws_ugm' };
const admin = (over: Partial<Operator> = {}) => ({ userId: 'u_admin', workspaceId: 'ws_ugm', role: 'admin' as const, tier: 'agence' as const, via: 'nexus' as const, label: 'Admin UGM', ...over });
const BODY = {
  selfServe: true,
  agencies: [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }, { workspaceId: 'ws_ugm_bis', name: 'UGM Studio' }],
  page: { priceCents: 4900, currency: 'eur', productName: 'Landing Piklo', includes: ['Mise en ligne', ' ', 'Modifications illimitées'] },
  domainMarginCents: 500,
};

describe('réglages de la plateforme', () => {
  let store = memoryStore();
  beforeEach(() => { store = memoryStore(); });

  it('jamais enregistrés : repris des variables d\'environnement (compatibilité)', async () => {
    const s = await readSettings(store, { PIKLO_ALLOWED_WORKSPACES: 'ws_ugm', PIKLO_SELF_SERVE: '1', PIKLO_AGENCIES: 'ws_ugm=UGM Communication', PIKLO_PAGE_PRICE_CENTS: '4900' });
    expect(s).toMatchObject({ selfServe: true, agencies: [{ workspaceId: 'ws_ugm', name: 'UGM Communication' }], page: { priceCents: 4900, currency: 'eur' }, updatedAt: null });
    expect(settingsFromEnv({}).page.priceCents).toBeNull();
    expect(pageOfferOf(settingsFromEnv({}))).toBeNull();
  });

  it('niveau d\'un workspace : agence, client (libre-service ouvert) ou refusé', () => {
    const agencies = [{ workspaceId: 'ws_ugm', name: 'UGM' }];
    expect(tierOf({ selfServe: true, agencies }, 'ws_ugm')).toBe('agence');
    expect(tierOf({ selfServe: true, agencies }, 'ws_client')).toBe('libre');
    expect(tierOf({ selfServe: false, agencies }, 'ws_client')).toBeNull();
    expect(tierOf({ selfServe: false, agencies: [] }, 'ws_client')).toBe('agence');
  });

  it('enregistrés par un admin de l\'agence : effet immédiat (cache vidé), tarif et marge pris en compte', async () => {
    expect((await platformSettings(store)).selfServe).toBe(false);
    const s = await saveSettings(store, admin(), BODY, ENV, new Date('2026-12-05T10:00:00Z'));
    expect(s).toMatchObject({ selfServe: true, domainMarginCents: 500, updatedBy: 'Admin UGM', page: { priceCents: 4900, includes: ['Mise en ligne', 'Modifications illimitées'] } });
    expect((await platformSettings(store)).selfServe).toBe(true);
    expect(tierOf(s, 'ws_ugm_bis')).toBe('agence');
    expect(pageOfferOf(s)).toMatchObject({ amount: 4900, currency: 'eur', name: 'Landing Piklo' });
    // Retirer le prix ferme le paiement ; liste « inclus » vide → texte par défaut.
    const sans = await saveSettings(store, admin(), { ...BODY, page: { ...BODY.page, priceCents: null, includes: [] } }, ENV);
    expect(pageOfferOf(sans)).toBeNull();
    expect(sans.page.includes).toEqual(DEFAULT_INCLUDES);
  });

  it('réservés aux admins et propriétaires d\'un workspace de la plateforme, jamais à un assistant IA', async () => {
    expect(canEditSettings(admin())).toBe(true);
    expect(canEditSettings(admin({ role: 'owner' }))).toBe(true);
    for (const op of [admin({ role: 'member' }), admin({ role: 'viewer' }), admin({ tier: 'libre', workspaceId: 'ws_client' }), admin({ via: 'oauth' })]) {
      await expect(saveSettings(store, op, BODY, ENV)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(await store.get('settings', 'platform')).toBeNull();
  });

  it('valide les valeurs et empêche de s\'enfermer dehors', async () => {
    const bad = (over: Record<string, unknown>) => saveSettings(store, admin(), { ...BODY, ...over }, ENV);
    await expect(bad({ page: { ...BODY.page, priceCents: 10 } })).rejects.toBeInstanceOf(PlatformError);
    await expect(bad({ page: { ...BODY.page, priceCents: 49.5 } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(bad({ page: { ...BODY.page, currency: 'btc' } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(bad({ agencies: [{ workspaceId: 'ws ugm', name: 'x' }] })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(bad({ domainMarginCents: -1 })).rejects.toMatchObject({ code: 'INVALID' });
    // Une agence qui n'est pas la plateforme (PIKLO_ALLOWED_WORKSPACES) ne touche pas aux réglages (lot 13).
    const op = admin({ workspaceId: 'ws_ugm_bis' });
    await expect(saveSettings(store, op, BODY, ENV)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Sans workspace de départ : son propre workspace ne peut pas être retiré ; celui de l'environnement est toujours remis.
    await expect(saveSettings(store, op, { ...BODY, agencies: [{ workspaceId: 'ws_autre', name: 'Autre' }] }, {})).rejects.toMatchObject({ code: 'INVALID' });
    const s = await saveSettings(store, admin(), { ...BODY, agencies: [] }, ENV);
    expect(s.agencies).toEqual([{ workspaceId: 'ws_ugm', name: 'UGM Communication' }]);
    // Sans aucune agence, le libre-service ne peut pas être ouvert.
    await expect(saveSettings(store, admin({ workspaceId: 'ws_x' }), { ...BODY, agencies: [] }, {})).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('les secrets restent dans l\'environnement : seul leur état est exposé, jamais leur valeur', () => {
    const env = { PIKLO_STRIPE_SECRET_KEY: 'sk_test_valeur_secrete', PIKLO_STRIPE_WEBHOOK_SECRET: 'whsec_valeur_secrete' };
    const out = secretsStatus(env);
    expect(out.find((s) => s.key === 'PIKLO_STRIPE_SECRET_KEY')).toMatchObject({ ok: true, detail: 'mode test' });
    expect(JSON.stringify(out)).not.toMatch(/valeur_secrete/);
    expect(secretsStatus({ PIKLO_STRIPE_SECRET_KEY: 'sk_live_x' }).find((s) => s.key === 'PIKLO_STRIPE_SECRET_KEY')!.ok).toBe(false);
    expect(JSON.stringify(settingsFromEnv(env))).not.toMatch(/valeur_secrete/);
  });

  it('connexion Nexus : le niveau vient des réglages, relu même quand l\'opérateur est en cache', async () => {
    clearNexusCache();
    let tier: 'agence' | 'libre' | null = 'agence';
    const nexus: NexusConfig = {
      baseUrl: 'https://nexus.test', tierOf: async () => tier,
      fetcher: (async () => new Response(JSON.stringify({ success: true, data: { user: { id: 'u1', name: 'Alice' }, workspace: { id: 'ws_a', name: 'A' }, currentUser: { role: 'admin' } } }))) as unknown as typeof fetch,
    };
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiJ1MSJ9.c2lnbmF0dXJl';
    expect((await nexusOperator(jwt, 'ws_a', nexus))?.tier).toBe('agence');
    tier = 'libre';
    expect((await nexusOperator(jwt, 'ws_a', nexus))?.tier).toBe('libre');
    tier = null;
    expect(await nexusOperator(jwt, 'ws_a', nexus)).toBeNull();
  });
});
