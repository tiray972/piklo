import { describe, expect, it, vi } from 'vitest';
import { paymentStatus } from './payment-status';

const secret = 'k'.repeat(40);
const env = { PIKLO_NEXUS_PAYMENTS: '1', PIKLO_BRIDGE_SECRET: secret, NEXUS_API_URL: 'https://nexus.example.test' };
const nexus = (body: object, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const ready = { mode: 'live', webhook: { found: true, missing: [] }, rights: [], portal: true, prices: [] };
const row = async (key: string, e: Record<string, string>, f?: typeof fetch) => (await paymentStatus(e, f)).find((r) => r.key === key);

describe('contrôle du branchement des paiements', () => {
  it('sans clé commune : rien n\'est appelé et la clé n\'est jamais affichée', async () => {
    const f = nexus({});
    expect((await paymentStatus({ NEXUS_API_URL: env.NEXUS_API_URL }, f)).every((r) => !r.ok)).toBe(true);
    expect(f).not.toHaveBeenCalled();
    expect(JSON.stringify(await paymentStatus(env, nexus(ready)))).not.toContain(secret);
  });
  it('clé différente des deux côtés, ou Nexus injoignable', async () => {
    expect((await row('PIKLO_BRIDGE_SECRET', env, nexus({}, 403)))?.detail).toMatch(/différente/);
    expect((await row('PIKLO_BRIDGE_SECRET', env, vi.fn(async () => { throw Error('x'); }) as unknown as typeof fetch))?.detail).toMatch(/ne répond pas/);
  });
  it('clé commune trop courte dans Piklo : le dit, sans appeler Nexus', async () => {
    const f = nexus(ready);
    expect((await row('PIKLO_BRIDGE_SECRET', { ...env, PIKLO_BRIDGE_SECRET: 'court' }, f))?.detail).toMatch(/trop courte dans Piklo/);
    expect(f).not.toHaveBeenCalled();
  });
  it('clé réelle : tout est bon avec PIKLO_LIVE dans Piklo, fermé sans', async () => {
    expect((await paymentStatus({ ...env, PIKLO_LIVE: '1' }, nexus(ready))).every((r) => r.ok)).toBe(true);
    expect(await row('PIKLO_LIVE', env, nexus(ready))).toMatchObject({ ok: false, detail: expect.stringMatching(/^fermés/) });
  });
  it('clé de test, événements oubliés, droits manquants, portail à enregistrer', async () => {
    const test = { ...ready, mode: 'test' };
    expect(await row('PIKLO_LIVE', env, nexus(test))).toMatchObject({ ok: true });
    expect(await row('PIKLO_LIVE', { ...env, PIKLO_LIVE: '1' }, nexus(test))).toMatchObject({ ok: false });
    expect(await row('STRIPE_WEBHOOK_SECRET', env, nexus({ ...ready, webhook: { found: true, missing: ['customer.subscription.updated'] } }))).toMatchObject({ ok: false, detail: 'événements à ajouter : customer.subscription.updated' });
    const rows = await paymentStatus(env, nexus({ ...ready, rights: ['Invoices'], portal: false }));
    expect(rows.find((r) => r.label === 'Droits de la clé Stripe')).toMatchObject({ ok: false, detail: 'à ajouter à la clé dans Stripe : Invoices' });
    expect(rows.find((r) => r.key === 'Portail client')).toMatchObject({ ok: false });
  });
});
