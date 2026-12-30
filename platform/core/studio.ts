import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PlatformError, siteCol, type PlatformStore } from './store';
import { siteOf, validateContent } from './sites';
import type { Site } from './types';

import { OFFERS, OFFER_IDS, type Offer } from './offers';
/** Articles IA par mois selon l'offre payée (catalogue commun avec nexus-core : ./offers.ts). */
export const plans = Object.fromEntries(OFFER_IDS.map((id) => [id, OFFERS[id].articles])) as Record<Offer, number>;
export const plan = z.enum(OFFER_IDS as [Offer, ...Offer[]]);
export type Plan = Offer;
export type Membership = {
  /** Adresse de Piklo d'où le client est parti payer (retour de Stripe). */
  origin?: string;
  reference: string;
  plan: Plan;
  expires: number;
  status: string;
  subscription?: string;
  until?: number;
  rev: number;
};
export const product = z.object({
  name: z.string().trim().min(2).max(100),
  amount: z.number().int().min(50).max(99999999),
  description: z.string().trim().max(350),
  id: z.string().uuid(),
});
export type Product = z.infer<typeof product>;
export type Sale = {
  reference: string;
  workspace: string;
  siteId: string;
  name: string;
  amount: number;
  state: 'open' | 'paid';
  created: string;
  session?: string;
  account?: string;
  email?: string;
};
/**
 * Paiements des pages encaissés par Nexus Core. PIKLO_NEXUS_PAYMENTS=1 (ancien nom : PIKLO_NEXUS_TEST=1) et le secret
 * partagé. Le mode est celui de la clé Stripe de Nexus ; les vrais paiements ne s'ouvrent qu'ici, avec PIKLO_LIVE=1.
 */
export const enabled = () =>
  (process.env.PIKLO_NEXUS_PAYMENTS === '1' || process.env.PIKLO_NEXUS_TEST === '1') &&
  (process.env.PIKLO_BRIDGE_SECRET?.length || 0) >= 32;
export const live = () => process.env.PIKLO_LIVE === '1';
export const entitlement = (site: Site, now = Date.now()) =>
  site.membership?.status === 'active' &&
  (site.membership.until || 0) * 1000 > now &&
  !!site.selfServe?.unlockedAt;
export async function bridge(body: object) {
  const base = process.env.NEXUS_API_URL?.replace(/\/+$/, '');
  if (!enabled() || !base || !/^https:\/\//.test(base))
    throw new PlatformError('CONFLICT', 'Paiements Nexus non configurés');
  const result = await fetch(base + '/api/piklo/checkout', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.PIKLO_BRIDGE_SECRET,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(18000),
  });
  const data = await result.json();
  if (!result.ok || !data.url) throw new PlatformError('CONFLICT', data.error || 'Nexus indisponible');
  return data as { url: string; account: string; session: string };
}
/**
 * `origin` : adresse de Piklo d'où part le client, où Stripe le ramène. Elle reste celle du premier clic : une même
 * commande reprise depuis une autre adresse rouvre le même paiement, jamais un second.
 */
export function reserve(site: Site, chosen: Plan, now: number, origin?: string): Membership {
  if (
    !site.selfServe ||
    (!site.membership && site.selfServe.unlockedAt) ||
    site.status !== 'active' ||
    site.selfServe.orderId
  )
    throw new PlatformError('CONFLICT', 'Projet non éligible');
  const old = site.membership;
  if (old?.subscription && !['canceled', 'incomplete_expired'].includes(old.status))
    throw new PlatformError('CONFLICT', 'Gérez cet abonnement dans le portail.');
  if (old?.status === 'pending' && old.expires > now) {
    if (old.plan !== chosen || old.rev !== (site.draftRev || 0))
      throw new PlatformError('CONFLICT', 'Un paiement est déjà en cours. Attendez son expiration.');
    return old;
  }
  validateContent(site.draft);
  return {
    reference: randomUUID(),
    plan: chosen,
    expires: now + 3600,
    status: 'pending',
    rev: site.draftRev || 0,
    ...(origin ? { origin } : {}),
  };
}
const base = z.object({
  workspace: z.string().min(1),
  siteId: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/),
  reference: z.string().uuid(),
});
const message = z.discriminatedUnion('kind', [
  base.extend({
    kind: z.literal('site'),
    subscription: z.string().min(1),
    status: z.string(),
    plan,
    until: z.number().int(),
    paid: z.boolean(),
  }),
  base.extend({
    kind: z.literal('shop'),
    account: z.string().min(1),
    amount: z.number().int(),
    session: z.string().min(1),
    email: z.string().max(320),
  }),
]);
export async function applyPayment(store: PlatformStore, input: unknown, now = new Date()) {
  const m = message.parse(input);
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, m.workspace, m.siteId);
    if (m.kind === 'shop') {
      const col = siteCol(m.siteId, 'sales'),
        sale = await tx.get<Sale>(col, m.reference);
      if (
        !sale ||
        sale.workspace !== m.workspace ||
        sale.siteId !== m.siteId ||
        sale.amount !== m.amount ||
        sale.account !== m.account ||
        sale.session !== m.session
      )
        throw new PlatformError('CONFLICT', 'Commande non reconnue');
      if (sale.state !== 'paid')
        tx.set(col, m.reference, { ...sale, state: 'paid', email: m.email, paidAt: now.toISOString() });
      return;
    }
    const current = site.membership;
    if (
      !current ||
      current.reference !== m.reference ||
      !site.selfServe ||
      site.selfServe.orderId ||
      (current.subscription && current.subscription !== m.subscription)
    )
      return;
    if (
      current.status === 'canceled' ||
      current.status === 'incomplete_expired' ||
      ((current.until || 0) > m.until && m.status !== 'canceled')
    )
      return;
    // Un abonnement déjà payé ne redevient jamais « incomplete » : message de Stripe arrivé en retard, à ignorer.
    if (m.status === 'incomplete' && current.subscription && current.status !== 'incomplete') return;
    const active = m.paid && m.status === 'active' && m.until * 1000 > now.getTime();
    const first = !site.published;
    site.membership = {
      ...current,
      plan: m.plan,
      status: m.status === 'active' && !active ? 'unpaid' : m.status,
      subscription: m.subscription,
      until: m.until,
    };
    site.selfServe.unlockedAt = active ? site.selfServe.unlockedAt || now.toISOString() : null;
    if (active && first && site.status === 'active' && current.rev === (site.draftRev || 0)) {
      site.published = { version: 1, publishedAt: now.toISOString(), content: validateContent(site.draft) };
    }
    site.updatedAt = now.toISOString();
    tx.set('sites', site.siteId, { ...site });
  });
}
