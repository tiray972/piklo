import { describe, it, expect } from 'vitest';
import { memoryStore, siteCol } from './store';
import { createSite, siteOf, enableModule, resolveHost } from './sites';
import { applyPayment, reserve } from './studio';
import { PRESETS } from '../presets';
import { allowance, generate } from './editorial';
import { listArticles } from './articles';
import { randomUUID } from 'node:crypto';
const ws = 'ws_piklo',
  now = new Date('2027-01-03T10:00:00Z'),
  time = now.getTime() / 1000;
async function setup() {
  const store = memoryStore();
  const { siteId: id, slug } = await createSite(
    store,
    {
      name: 'Atelier',
      workspaceId: ws,
      createdBy: 'client',
      preset: PRESETS.artisan,
      kind: 'self',
      shop: true,
      baseHost: 'demo.test',
    },
    now,
  );
  await enableModule(store, ws, id, 'blog');
  const site = await siteOf(store, ws, id),
    membership = reserve(site, 'ia', time);
  await store.transaction(async (tx) => tx.set('sites', id, { ...site, membership }));
  const msg = {
    workspace: ws,
    siteId: id,
    kind: 'site',
    reference: membership.reference,
    plan: 'ia',
    status: 'active',
    paid: true,
    subscription: 'sub_1',
    until: time + 86400 * 28,
  };
  return { store, id, msg, host: slug + '.demo.test' };
}
describe('Piklo abonnement et boutique', () => {
  it('attend une confirmation payée, ignore les doublons et suspend à expiration', async () => {
    const { store, id, msg, host } = await setup();
    await applyPayment(store, { ...msg, paid: false, status: 'incomplete' }, now);
    expect((await resolveHost(store, host, { now })).kind).toBe('not_found');
    await applyPayment(store, msg, now);
    await applyPayment(store, msg, now);
    // Message en retard : ne referme pas un site déjà payé.
    await applyPayment(store, { ...msg, paid: false, status: 'incomplete' }, now);
    expect((await siteOf(store, ws, id)).published?.version).toBe(1);
    expect((await resolveHost(store, host, { now })).kind).toBe('site');
    expect((await resolveHost(store, host, { now: new Date('2027-02-20') })).kind).toBe('not_found');
    await applyPayment(store, { ...msg, status: 'canceled', paid: false }, now);
    await applyPayment(store, msg, now);
    expect(allowance(await siteOf(store, ws, id), now)).toBe(0);
    expect((await resolveHost(store, host, { now })).kind).toBe('not_found');
  });
  it('ne publie pas une version modifiée après commande', async () => {
    const { store, id, msg } = await setup();
    const site = await siteOf(store, ws, id);
    await store.transaction(async (tx) => tx.set('sites', id, { ...site, draftRev: 99 }));
    await applyPayment(store, msg, now);
    expect((await siteOf(store, ws, id)).published).toBeNull();
  });
  it('refuse une autre entreprise, une autre référence ou un deuxième abonnement', async () => {
    const { store, id, msg } = await setup();
    await expect(applyPayment(store, { ...msg, workspace: 'other' }, now)).rejects.toThrow();
    await applyPayment(store, { ...msg, reference: randomUUID() }, now);
    expect((await siteOf(store, ws, id)).selfServe?.unlockedAt).toBeNull();
    await applyPayment(store, msg, now);
    const active = await siteOf(store, ws, id);
    expect(() => reserve(active, 'site', time)).toThrow();
  });
  it('vérifie commande, montant et compte avant paiement direct', async () => {
    const { store, id } = await setup(),
      col = siteCol(id, 'sales'),
      reference = randomUUID();
    const m = {
      kind: 'shop',
      siteId: id,
      reference,
      workspace: ws,
      amount: 2400,
      session: 'cs_test',
      account: 'acct_one',
      email: 'client@example.test',
    };
    await store.transaction(async (tx) => tx.set(col, reference, { ...m, state: 'open' }));
    for (const patch of [{ amount: 50 }, { account: 'acct_two' }, { session: 'wrong' }])
      await expect(applyPayment(store, { ...m, ...patch }, now)).rejects.toThrow();
    await applyPayment(store, m, now);
    await applyPayment(store, m, now);
    expect((await store.get(col, reference))?.state).toBe('paid');
  });
  it('protège les quotas, conserve les brouillons et ne facture pas un échec IA', async () => {
    const { store, id, msg } = await setup();
    const write = async () => ({
      title: 'Entretenir sa porte',
      excerpt: 'Guide',
      body: 'Vérifiez les charnières avant chaque intervention.',
      ads: ['A', 'B'],
    });
    const run = () => generate(store, id, ws, 'porte', now, undefined, write);
    await expect(run()).rejects.toThrow();
    await applyPayment(store, msg, now);
    await expect(
      generate(store, id, ws, 'porte', now, undefined, async () => {
        throw Error('offline');
      }),
    ).rejects.toThrow();
    await run();
    await run();
    await expect(run()).rejects.toThrow();
    expect((await listArticles(store, ws, id)).map((x) => x.status)).toEqual(['draft', 'draft']);
  });
  it('publie seulement après activation explicite de la file', async () => {
    const { store, id, msg } = await setup();
    await applyPayment(store, msg, now);
    const job = {
      siteId: id,
      workspace: ws,
      mode: 'publish' as const,
      topics: ['sujet'],
      next: 0,
      due: '2027-01-03',
    };
    await store.transaction(async (tx) => tx.set('editorial', id, job));
    await generate(store, id, ws, 'sujet', now, job, async () => ({
      title: 'Nos services',
      excerpt: 'Test',
      body: 'Contenu rédigé pour le test de publication.',
      ads: ['a', 'b'],
    }));
    expect((await listArticles(store, ws, id))[0].status).toBe('published');
    expect(await store.get('editorial', id)).toBeNull();
  });
});
