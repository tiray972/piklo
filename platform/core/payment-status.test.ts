import { describe, expect, it, vi } from 'vitest';
import { paymentStatus } from './payment-status';

const secret = 'k'.repeat(40);
const env = { PIKLO_NEXUS_PAYMENTS: '1', PIKLO_BRIDGE_SECRET: secret, NEXUS_API_URL: 'https://nexus.example.test' };
const nexus = (body: object, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const ready = { mode: 'live', live: true, open: true, webhook: { found: true, missing: [] }, prices: [] };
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
  it('tout est bon en réel, et dit quel côté oublie PIKLO_LIVE', async () => {
    expect((await paymentStatus({ ...env, PIKLO_LIVE: '1' }, nexus(ready))).every((r) => r.ok)).toBe(true);
    expect(await row('PIKLO_LIVE', env, nexus(ready))).toMatchObject({ ok: false, detail: 'à poser à 1 dans Piklo' });
    expect(await row('PIKLO_LIVE', env, nexus({ ...ready, live: false }))).toMatchObject({ detail: 'à poser à 1 dans Nexus et Piklo' });
  });
  it('mode test, et événements Stripe oubliés', async () => {
    const f = nexus({ ...ready, mode: 'test', live: false, webhook: { found: true, missing: ['invoice.paid'] } });
    expect(await row('PIKLO_LIVE', env, f)).toMatchObject({ ok: true });
    expect(await row('PIKLO_LIVE', { ...env, PIKLO_LIVE: '1' }, nexus({ ...ready, mode: 'test', live: false }))).toMatchObject({ ok: false });
    expect(await row('STRIPE_WEBHOOK_SECRET', env, nexus({ ...ready, webhook: { found: true, missing: ['invoice.paid'] } }))).toMatchObject({ ok: false, detail: 'événements à ajouter : invoice.paid' });
  });
});
