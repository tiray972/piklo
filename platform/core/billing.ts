/**
 * Libre-service : une landing créée par le client reste un BROUILLON PRIVÉ jusqu'au paiement.
 *  1. « Débloquer et publier » : le prix et ce qu'il comprend sont affichés AVANT le paiement (tarif configuré, jamais
 *     inventé : PIKLO_PAGE_PRICE_CENTS + PIKLO_PAGE_CURRENCY) ; une commande `open` est créée puis le client part
 *     sur la page de paiement du prestataire.
 *  2. Le webhook (signature vérifiée) confirme le paiement : la page est débloquée et publiée, une seule fois même si
 *     l'événement est rejoué. Le retour « succès » du navigateur ne débloque rien.
 *  3. Paiement annulé, expiré ou refusé : la commande est close, la page reste privée.
 *  4. Une page débloquée se modifie et se republie sans repayer.
 * Achat de domaine (facultatif, payé à part) : devis du registrar + marge configurée, paiement, puis achat chez le
 * registrar seulement après confirmation du paiement ; échec de l'achat → remboursement automatique.
 * Seul le propriétaire de la page (utilisateur Nexus qui l'a créée) paie, modifie et connecte un domaine.
 */
import { OFFERS, offerPrice } from './offers';
import { randomUUID } from 'node:crypto';
import { addDomain, apexOf, checkDomain, cleanDomain, forbidden, isApex, type DomainDeps } from './domains';
import { siteOf, siteUrl, validateContent } from './sites';
import { PlatformError, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { Domain, Order, OrderStatus, PlatformEvent, Site } from './types';
import type { PaymentEvent, PaymentProvider } from './payments';
import type { RegistrantContact, Registrar } from './registrar';
import { DEFAULT_INCLUDES, settingsFromEnv, type PlatformSettings } from './settings';

type Env = Record<string, string | undefined>;

// ─── Offre et réglages ──────────────────────────────────────────────────────

export interface PageOffer { amount: number; currency: string; name: string; includes: string[] }

/** Ce que comprend le déblocage d'une landing (affiché avant le paiement) ; modifiable dans les réglages de la plateforme. */
export const PAGE_INCLUDES = DEFAULT_INCLUDES;

/**
 * Tarif d'une landing, tiré des réglages de la plateforme (`/admin/plateforme`, collection piklo_settings ; à défaut
 * PIKLO_PAGE_PRICE_CENTS / PIKLO_PAGE_CURRENCY). null tant qu'aucun prix n'est fixé : le paiement reste fermé.
 */
export function pageOfferOf(settings: Pick<PlatformSettings, 'page'>): PageOffer | null {
  const { priceCents, currency, productName, includes } = settings.page;
  if (!Number.isInteger(priceCents) || (priceCents as number) < 50 || (priceCents as number) > 1_000_000 || !/^[a-z]{3}$/.test(currency)) return null;
  return { amount: priceCents as number, currency, name: productName, includes };
}

/** Tarif d'après l'environnement seul (tests, compatibilité). */
export const pageOfferFromEnv = (env: Env = process.env) => pageOfferOf(settingsFromEnv(env));

export const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100);

export interface BillingDeps {
  provider: PaymentProvider | null;
  /** Ce qui manque au paiement (affiché tel quel). */
  paymentsMissing?: string[];
  offer: PageOffer | null;
  registrar: Registrar | null;
  registrarMissing?: string[];
  marginCents?: number;
  autoRenew?: boolean;
  /** Origine du back-office (adresses de retour du paiement). */
  appOrigin: string;
  domains: DomainDeps;
  /** Sous-domaines `<slug>.<base>` réellement servis (domaine joker posé) : PIKLO_SUBDOMAINS=1. */
  subdomains?: boolean;
  now?: () => Date;
}

const nowOf = (deps: Pick<BillingDeps, 'now'>) => (deps.now ? deps.now() : new Date());
const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, '').slice(0, 16)}`;
const emit = (tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) => tx.set('events', newId('evt_'), { ...event, at: now.toISOString() });

// ─── Propriétaire ───────────────────────────────────────────────────────────

export const OWNER_ONLY = 'Seul le propriétaire de cette page peut la modifier, la payer ou lui connecter un domaine.';

/** Message de refus si `userId` n'est pas le propriétaire d'une landing en libre-service ; null sinon. */
export function ownerDenial(site: Pick<Site, 'selfServe' | 'workspaceId'> | null, op: { userId: string; workspaceId: string }): string | null {
  if (!site?.selfServe || site.workspaceId !== op.workspaceId) return null;
  return site.selfServe.ownerUserId === op.userId ? null : OWNER_ONLY;
}

async function ownedSelfServe(reader: StoreReader, op: { userId: string; workspaceId: string }, siteId: string) {
  const site = await siteOf(reader, op.workspaceId, siteId);
  if (!site.selfServe) throw new PlatformError('INVALID', 'Ce site est géré par l\'agence : il n\'a pas de paiement en libre-service.');
  const denial = ownerDenial(site, op);
  if (denial) throw new PlatformError('FORBIDDEN', denial);
  if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Page archivée : restaurez-la d\'abord.');
  return site as Site & { selfServe: NonNullable<Site['selfServe']> };
}

// ─── Adresse publique ───────────────────────────────────────────────────────

/** Adresse à partager : domaine propre vérifié, sinon sous-domaine Piklo (joker posé), sinon /s/<slug> de l'application. */
export async function publicUrlOf(reader: StoreReader, site: Site, deps: Pick<BillingDeps, 'appOrigin' | 'domains' | 'subdomains'>): Promise<string> {
  const platformHost = `${site.slug}.${deps.domains.baseHost}`.toLowerCase();
  const rows = (await reader.find<Domain>('domains', 'siteId', site.siteId, 20)).filter((d) => d.siteId === site.siteId && d.status === 'verified');
  const main = rows.find((d) => d.canonical);
  if (main && main.hostname !== platformHost) return siteUrl(main.hostname);
  if (deps.subdomains) return siteUrl(platformHost);
  return `${deps.appOrigin.replace(/\/$/, '')}/s/${site.slug}`;
}

// ─── État (écran « Débloquer et publier », réglages) ────────────────────────

export interface OrderView { id: string; kind: Order['kind']; status: OrderStatus; amount: number; currency: string; createdAt: string; updatedAt: string; domain?: string; error?: string }
const orderView = (o: Order): OrderView => ({
  id: o.id, kind: o.kind, status: o.status, amount: o.amount, currency: o.currency, createdAt: o.createdAt, updatedAt: o.updatedAt,
  ...(o.domain ? { domain: o.domain.name } : {}), ...(o.error ? { error: o.error } : {}),
});

export async function ordersOf(reader: StoreReader, siteId: string) {
  return (await reader.find<Order>('orders', 'siteId', siteId, 100)).filter((o) => o.siteId === siteId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function billingStatus(reader: StoreReader, op: { userId: string; workspaceId: string }, siteId: string, deps: BillingDeps) {
  const site = await siteOf(reader, op.workspaceId, siteId);
  const orders = site.selfServe ? await ordersOf(reader, siteId) : [];
  const page = orders.filter((o) => o.kind === 'page');
  return {
    selfServe: Boolean(site.selfServe),
    owner: !ownerDenial(site, op),
    unlocked: Boolean(site.selfServe?.unlockedAt),
    unlockedAt: site.selfServe?.unlockedAt ?? null,
    publishedVersion: site.published?.version ?? null,
    // Offre fixée par l'agence : seulement par abonnement Nexus, jamais l'ancien paiement unique.
    agencyOffer: site.offer ? { name: OFFERS[site.offer].label, price: offerPrice(site.offer) } : null,
    offer: deps.offer && !site.offer ? { ...deps.offer, price: formatMoney(deps.offer.amount, deps.offer.currency) } : null,
    payments: { ready: Boolean(deps.provider && deps.offer && !site.offer), test: deps.provider ? !deps.provider.live : null, missing: [...(deps.offer ? [] : ['le prix de la page (Réglages de la plateforme, /admin/plateforme)']), ...(deps.paymentsMissing ?? [])] },
    lastPageOrder: page[0] ? orderView(page[0]) : null,
    domainOrders: orders.filter((o) => o.kind === 'domain').slice(0, 10).map(orderView),
    registrar: { ready: Boolean(deps.registrar && deps.provider), missing: [...(deps.registrarMissing ?? []), ...(deps.provider ? [] : ['paiement Stripe (voir plus haut)'])] },
    publicUrl: site.selfServe?.unlockedAt || !site.selfServe ? await publicUrlOf(reader, site, deps) : null,
  };
}

// ─── Paiement de la page ────────────────────────────────────────────────────

function newOrder(site: Site, op: { userId: string }, kind: Order['kind'], amount: number, currency: string, now: Date, domain?: Order['domain']): Order {
  return {
    id: newId('ord_'), kind, siteId: site.siteId, workspaceId: site.workspaceId, userId: op.userId, status: 'open',
    amount, currency, provider: 'stripe', ...(domain ? { domain } : {}), createdAt: now.toISOString(), updatedAt: now.toISOString(),
  };
}

async function openCheckout(store: PlatformStore, order: Order, deps: BillingDeps, input: { name: string; description: string; back: string; email?: string | null }) {
  const now = nowOf(deps);
  await store.transaction(async (tx) => { tx.set('orders', order.id, order as unknown as Record<string, unknown>); });
  const origin = deps.appOrigin.replace(/\/$/, '');
  try {
    const checkout = await deps.provider!.createCheckout({
      orderId: order.id, amount: order.amount, currency: order.currency, name: input.name, description: input.description,
      successUrl: `${origin}${input.back}${input.back.includes('?') ? '&' : '?'}paiement=retour&commande=${order.id}`,
      cancelUrl: `${origin}${input.back}${input.back.includes('?') ? '&' : '?'}paiement=annule&commande=${order.id}`,
      email: input.email ?? null,
      metadata: { orderId: order.id, siteId: order.siteId, kind: order.kind },
    });
    await store.transaction(async (tx) => {
      const o = await tx.get<Order>('orders', order.id);
      if (o) tx.set('orders', order.id, { ...o, checkoutId: checkout.id, updatedAt: now.toISOString() } as unknown as Record<string, unknown>);
    });
    return { orderId: order.id, url: checkout.url };
  } catch (error) {
    await store.transaction(async (tx) => {
      const o = await tx.get<Order>('orders', order.id);
      if (o) tx.set('orders', order.id, { ...o, status: 'failed', error: 'Le prestataire de paiement n\'a pas ouvert le paiement.', updatedAt: now.toISOString() } as unknown as Record<string, unknown>);
    });
    console.error('[piklo:paiement]', (error as Error).message);
    throw new PlatformError('CONFLICT', 'Le paiement n\'a pas pu s\'ouvrir. Réessayez dans un instant ; rien n\'a été débité.');
  }
}

/** « Débloquer et publier » : commande + session de paiement. Ne débloque rien. */
export async function startPageCheckout(store: PlatformStore, op: { userId: string; workspaceId: string; email?: string | null }, siteId: string, deps: BillingDeps) {
  const site = await ownedSelfServe(store, op, siteId);
  if (site.membership) throw new PlatformError('CONFLICT','Ce site est géré par abonnement.');
  if (site.selfServe.unlockedAt) throw new PlatformError('CONFLICT', 'Cette page est déjà débloquée : publiez vos modifications sans repayer.');
  if (site.offer) throw new PlatformError('CONFLICT', 'La formule de cette page est fixée par votre agence : elle se paie par abonnement.');
  if (!deps.offer) throw new PlatformError('CONFLICT', 'Le tarif des pages n\'est pas encore configuré : le paiement est fermé.');
  if (!deps.provider) throw new PlatformError('CONFLICT', 'Le paiement n\'est pas encore configuré : rien ne peut être débité.');
  validateContent(site.draft); // une page invalide ne se paie pas
  // Un seul paiement ouvert à la fois : l'ancienne session (autre onglet) est fermée chez le prestataire.
  for (const o of (await ordersOf(store, siteId)).filter((x) => x.kind === 'page' && x.status === 'open')) {
    if (!o.checkoutId || await deps.provider.expireCheckout(o.checkoutId)) await closeOrder(store, o.id, 'canceled', 'Remplacé par un nouveau paiement.', nowOf(deps));
  }
  const order = newOrder(site, op, 'page', deps.offer.amount, deps.offer.currency, nowOf(deps));
  return openCheckout(store, order, deps, {
    name: deps.offer.name, description: `Déblocage et publication de « ${site.draft.name} » (paiement unique)`.slice(0, 300),
    back: `/admin/sites/${siteId}/publier`, email: op.email,
  });
}

/** Retour « annulé » du paiement : la session est fermée chez le prestataire, la page reste privée. */
export async function cancelCheckout(store: PlatformStore, op: { userId: string; workspaceId: string }, siteId: string, orderId: string, deps: BillingDeps) {
  await ownedSelfServe(store, op, siteId);
  const order = await store.get<Order>('orders', orderId);
  if (!order || order.siteId !== siteId || order.userId !== op.userId) throw new PlatformError('NOT_FOUND', 'Commande introuvable');
  if (order.status !== 'open') return { status: order.status };
  // Session fermée chez le prestataire : elle ne pourra plus être payée. Sinon (déjà payée), le webhook tranche.
  const closed = !order.checkoutId || !deps.provider ? true : await deps.provider.expireCheckout(order.checkoutId);
  if (!closed) return { status: order.status };
  return { status: await closeOrder(store, orderId, 'canceled', 'Paiement annulé par le client.', nowOf(deps)) };
}

async function closeOrder(store: PlatformStore, orderId: string, status: 'canceled' | 'expired' | 'failed', reason: string, now: Date): Promise<OrderStatus> {
  return store.transaction(async (tx) => {
    const o = await tx.get<Order>('orders', orderId);
    if (!o) return 'failed' as OrderStatus;
    if (o.status !== 'open') return o.status; // jamais de retour en arrière d'une commande payée
    tx.set('orders', orderId, { ...o, status, error: reason, updatedAt: now.toISOString() } as unknown as Record<string, unknown>);
    emit(tx, { type: status === 'failed' ? 'payment.failed' : 'payment.canceled', workspaceId: o.workspaceId, siteId: o.siteId, data: { orderId, status } }, now);
    return status;
  });
}

/** Paiement confirmé d'une page : déblocage + publication du brouillon, une seule fois. */
async function unlockPage(store: PlatformStore, order: Order, paymentIntentId: string | null, now: Date) {
  return store.transaction(async (tx) => {
    const o = await tx.get<Order>('orders', order.id);
    if (!o || o.status === 'paid' || o.status === 'refunded') return { already: true };
    // Commande close (annulée, expirée, refusée, montant inattendu) : un événement tardif ne débloque rien.
    if (o.status !== 'open') return { already: false, closed: o.status };
    const site = await tx.get<Site>('sites', o.siteId);
    if (site?.selfServe?.unlockedAt && site.selfServe.orderId && site.selfServe.orderId !== o.id) {
      // Page déjà payée par une autre commande (deux onglets) : ce second paiement sera remboursé.
      tx.set('orders', o.id, { ...o, status: 'paid', paidAt: now.toISOString(), updatedAt: now.toISOString(), ...(paymentIntentId ? { paymentIntentId } : {}) } as unknown as Record<string, unknown>);
      return { already: false, duplicate: true };
    }
    tx.set('orders', o.id, { ...o, status: 'paid', paidAt: now.toISOString(), updatedAt: now.toISOString(), ...(paymentIntentId ? { paymentIntentId } : {}) } as unknown as Record<string, unknown>);
    if (!site || !site.selfServe) return { already: false, published: false };
    site.selfServe = { ...site.selfServe, unlockedAt: site.selfServe.unlockedAt ?? now.toISOString(), orderId: o.id };
    let published = false;
    try {
      const content = validateContent(site.draft);
      const version = (site.published?.version ?? 0) + 1;
      site.published = { version, publishedAt: now.toISOString(), content };
      published = true;
      emit(tx, { type: 'content.published', workspaceId: site.workspaceId, siteId: site.siteId, data: { version } }, now);
    } catch { /* brouillon invalide : débloquée quand même, « Publier » après correction */ }
    site.updatedAt = now.toISOString();
    tx.set('sites', site.siteId, site as unknown as Record<string, unknown>);
    emit(tx, { type: 'page.unlocked', workspaceId: site.workspaceId, siteId: site.siteId, data: { orderId: o.id, amount: o.amount, currency: o.currency } }, now);
    return { already: false, published };
  });
}

/**
 * Événement signé du prestataire (webhook). Renvoie ce qui a été fait ; un événement inconnu ou étranger est ignoré
 * (réponse 200 au prestataire pour qu'il ne le rejoue pas).
 */
export async function applyPaymentEvent(store: PlatformStore, event: PaymentEvent, deps: BillingDeps): Promise<{ result: string }> {
  const s = event.session;
  if (!s || !s.orderId) return { result: 'ignoré (pas une commande Piklo)' };
  const order = await store.get<Order>('orders', s.orderId);
  if (!order) return { result: 'ignoré (commande inconnue)' };
  if (order.checkoutId && order.checkoutId !== s.id) return { result: 'ignoré (session inattendue)' };
  if (deps.provider && event.livemode !== deps.provider.live) return { result: 'ignoré (mode test / live différent)' };
  const now = nowOf(deps);
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (s.paymentStatus !== 'paid') return { result: 'en attente (paiement différé)' };
      if (s.amountTotal !== order.amount || s.currency !== order.currency) {
        await closeOrder(store, order.id, 'failed', 'Montant reçu différent de la commande : rien n\'est débloqué.', now);
        return { result: 'refusé (montant inattendu)' };
      }
      if (order.kind === 'page') {
        const r = await unlockPage(store, order, s.paymentIntentId, now);
        if ('duplicate' in r && r.duplicate) {
          const paid = await store.get<Order>('orders', order.id);
          return { result: `double paiement : ${await refundOrder(store, paid ?? order, 'Page déjà débloquée par un autre paiement.', deps)}` };
        }
        if ('closed' in r && r.closed) return { result: `ignoré (commande ${r.closed})` };
        return { result: r.already ? 'déjà débloquée' : 'page débloquée' };
      }
      return { result: await payDomainOrder(store, order, s.paymentIntentId, deps) };
    }
    case 'checkout.session.async_payment_failed':
      return { result: `commande ${await closeOrder(store, order.id, 'failed', 'Paiement refusé par la banque.', now)}` };
    case 'checkout.session.expired':
      return { result: `commande ${await closeOrder(store, order.id, 'expired', 'Paiement non terminé (session expirée).', now)}` };
    default:
      return { result: 'ignoré (type non traité)' };
  }
}

// ─── Domaine acheté chez Piklo ──────────────────────────────────────────────

const REGISTRAR_OFF = 'L\'achat de domaines n\'est pas encore relié à un registrar : aucun domaine ne peut être acheté ni débité ici pour le moment. Achetez votre domaine chez un registraire (OVH, Gandi, IONOS…) puis choisissez « Connecter mon domaine ».';

/** Domaine enregistrable (`mon-salon.fr`) : le www et les sous-domaines sont ramenés au domaine nu. */
function registrable(raw: string, deps: BillingDeps) {
  const host = cleanDomain(raw);
  const name = host.startsWith('www.') ? host.slice(4) : host;
  if (!isApex(name)) throw new PlatformError('INVALID', 'Saisissez un nom de domaine (ex. mon-salon.fr), sans sous-domaine.');
  const why = forbidden(name, deps.domains);
  if (why) throw new PlatformError('INVALID', why);
  return apexOf(name);
}

export interface DomainQuoteView { name: string; available: boolean; years: number; price: number; renewal: number; currency: string; priceText: string; renewalText: string }

/** Disponibilité + prix (achat et renouvellement) d'un domaine ; prix = registrar + marge configurée. */
export async function quoteDomain(reader: StoreReader, op: { userId: string; workspaceId: string }, siteId: string, raw: string, deps: BillingDeps): Promise<DomainQuoteView> {
  const site = await ownedSelfServe(reader, op, siteId);
  if (!site.selfServe.unlockedAt) throw new PlatformError('CONFLICT', 'Débloquez et publiez d\'abord la page.');
  if (!deps.registrar || !deps.provider) throw new PlatformError('CONFLICT', REGISTRAR_OFF);
  const name = registrable(raw, deps);
  let q;
  try { q = await deps.registrar.quote(name); } catch (error) {
    throw new PlatformError('CONFLICT', `Le registrar ne répond pas pour ${name} : ${(error as Error).message}`.slice(0, 300));
  }
  const margin = deps.marginCents ?? 0;
  const price = q.purchasePrice + margin, renewal = q.renewalPrice + margin;
  return { name, available: q.available, years: q.years, price, renewal, currency: q.currency, priceText: formatMoney(price, q.currency), renewalText: formatMoney(renewal, q.currency) };
}

const CONTACT_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'address1', 'city', 'state', 'zip', 'country'] as const;

export function cleanContact(raw: unknown): RegistrantContact {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const k of CONTACT_FIELDS) {
    const v = String(c[k] ?? '').trim().slice(0, 120);
    if (!v) throw new PlatformError('INVALID', 'Coordonnées du titulaire incomplètes (nom, e-mail, téléphone, adresse, ville, région, code postal, pays).');
    out[k] = v;
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) throw new PlatformError('INVALID', 'E-mail du titulaire invalide');
  if (!/^\+[1-9]\d{6,14}$/.test(out.phone.replace(/[\s.-]/g, ''))) throw new PlatformError('INVALID', 'Téléphone au format international (ex. +33612345678)');
  out.phone = out.phone.replace(/[\s.-]/g, '');
  out.country = out.country.toUpperCase();
  if (!/^[A-Z]{2}$/.test(out.country)) throw new PlatformError('INVALID', 'Pays : code à deux lettres (FR, BE, CH…)');
  const company = String(c.companyName ?? '').trim().slice(0, 120);
  return { ...(out as unknown as RegistrantContact), ...(company ? { companyName: company } : {}) };
}

/** Paiement du domaine (séparé de la page). Le prix est recalculé ici, jamais repris du navigateur. */
export async function startDomainCheckout(store: PlatformStore, op: { userId: string; workspaceId: string; email?: string | null }, siteId: string, input: { domain: string; contact: unknown }, deps: BillingDeps) {
  const contact = cleanContact(input.contact);
  const quote = await quoteDomain(store, op, siteId, input.domain, deps);
  if (!quote.available) throw new PlatformError('CONFLICT', `${quote.name} n'est pas disponible.`);
  const site = await siteOf(store, op.workspaceId, siteId);
  const taken = await store.get<Domain>('domains', `www.${quote.name}`) ?? await store.get<Domain>('domains', quote.name);
  if (taken) throw new PlatformError('CONFLICT', `${quote.name} est déjà rattaché à un site`);
  const order = newOrder(site, op, 'domain', quote.price, quote.currency, nowOf(deps), {
    name: quote.name, years: quote.years, registrarPrice: quote.price - (deps.marginCents ?? 0), renewalPrice: quote.renewal, contact: contact as unknown as Record<string, string>,
  });
  return openCheckout(store, order, deps, {
    name: `Domaine ${quote.name}`, description: `Achat de ${quote.name} pour ${quote.years} an(s) et connexion à « ${site.draft.name} ». Renouvellement : ${quote.renewalText} par an.`.slice(0, 300),
    back: `/admin/sites/${siteId}/reglages`, email: op.email,
  });
}

async function setOrder(store: PlatformStore, orderId: string, patch: Partial<Order>, now: Date, event?: PlatformEvent['type']) {
  return store.transaction(async (tx) => {
    const o = await tx.get<Order>('orders', orderId);
    if (!o) return null;
    const next = { ...o, ...patch, updatedAt: now.toISOString() } as Order;
    tx.set('orders', orderId, next as unknown as Record<string, unknown>);
    if (event) emit(tx, { type: event, workspaceId: o.workspaceId, siteId: o.siteId, data: { orderId, status: next.status, domain: o.domain?.name ?? null } }, now);
    return next;
  });
}

/** Achat raté après paiement : remboursement automatique (sinon signalé pour un remboursement à la main). */
async function refundOrder(store: PlatformStore, order: Order, reason: string, deps: BillingDeps) {
  const now = nowOf(deps);
  if (order.paymentIntentId && deps.provider) {
    try {
      await deps.provider.refund(order.paymentIntentId);
      await setOrder(store, order.id, { status: 'refunded', error: `${reason} Le paiement a été remboursé.` }, now, 'payment.refunded');
      return 'remboursée';
    } catch (error) { console.error('[piklo:remboursement]', order.id, (error as Error).message); }
  }
  await setOrder(store, order.id, { status: 'failed', error: `${reason} Remboursement à faire à la main (commande ${order.id}).` }, now, 'payment.failed');
  return 'échec (remboursement manuel)';
}

/** Paiement du domaine confirmé : achat chez le registrar (une seule fois), puis rattachement à la page. */
async function payDomainOrder(store: PlatformStore, order: Order, paymentIntentId: string | null, deps: BillingDeps): Promise<string> {
  const now = nowOf(deps);
  // Réservation de l'achat : une seule exécution même si le webhook est rejoué.
  const claimed = await store.transaction(async (tx) => {
    const o = await tx.get<Order>('orders', order.id);
    if (!o || o.status !== 'open') return null;
    const next: Order = { ...o, status: 'purchasing', paidAt: now.toISOString(), updatedAt: now.toISOString(), ...(paymentIntentId ? { paymentIntentId } : {}) };
    tx.set('orders', o.id, next as unknown as Record<string, unknown>);
    emit(tx, { type: 'domain.ordered', workspaceId: o.workspaceId, siteId: o.siteId, data: { orderId: o.id, domain: o.domain?.name ?? null } }, now);
    return next;
  });
  if (!claimed || !claimed.domain) return 'déjà traitée';
  if (!deps.registrar) return refundOrder(store, claimed, 'Registrar indisponible.', deps);
  try {
    const out = await deps.registrar.buy(claimed.domain.name, {
      years: claimed.domain.years, expectedPrice: claimed.domain.registrarPrice,
      contact: claimed.domain.contact as unknown as RegistrantContact, autoRenew: Boolean(deps.autoRenew),
    });
    await setOrder(store, claimed.id, { domain: { ...claimed.domain, registrarOrderId: out.orderId } }, now);
  } catch (error) {
    return refundOrder(store, claimed, `Le registrar a refusé l'achat (${(error as Error).message}).`.slice(0, 200), deps);
  }
  return `achat lancé : ${await syncDomainOrder(store, claimed.id, deps)}`;
}

/**
 * Suit une commande de domaine en cours chez le registrar : terminée → domaine rattaché à la page (et vérifié) ;
 * échouée → remboursement. Appelé par le webhook et à l'ouverture des réglages.
 */
export async function syncDomainOrder(store: PlatformStore, orderId: string, deps: BillingDeps): Promise<OrderStatus> {
  const order = await store.get<Order>('orders', orderId);
  if (!order || order.kind !== 'domain' || order.status !== 'purchasing' || !order.domain?.registrarOrderId || !deps.registrar) return order?.status ?? 'failed';
  let state;
  try { state = await deps.registrar.order(order.domain.registrarOrderId); } catch { return order.status; }
  if (state.status === 'failed') { await refundOrder(store, order, `Achat du domaine échoué (${state.error ?? 'registrar'}).`, deps); return (await store.get<Order>('orders', orderId))?.status ?? 'failed'; }
  if (state.status !== 'completed') return order.status;
  await setOrder(store, order.id, { status: 'purchased' }, nowOf(deps), 'domain.purchased');
  try {
    await addDomain(store, order.workspaceId, order.siteId, order.domain.name, deps.domains);
    await checkDomain(store, order.workspaceId, order.siteId, `www.${order.domain.name}`, deps.domains).catch(() => undefined);
  } catch (error) {
    await setOrder(store, order.id, { error: `Domaine acheté ; rattachement à refaire dans « Connecter mon domaine » (${(error as Error).message}).`.slice(0, 300) }, nowOf(deps));
  }
  return 'purchased';
}

/** Commandes de domaine en cours d'une page (à l'ouverture des réglages). */
export async function syncSiteDomainOrders(store: PlatformStore, siteId: string, deps: BillingDeps) {
  for (const o of (await ordersOf(store, siteId)).filter((x) => x.kind === 'domain' && x.status === 'purchasing')) await syncDomainOrder(store, o.id, deps);
}
