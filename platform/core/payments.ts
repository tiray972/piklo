/**
 * Prestataire de paiement des landings en libre-service (Stripe Checkout, paiement unique).
 *
 * Le noyau ne parle qu'à l'interface `PaymentProvider` (injectée : les tests utilisent un faux prestataire). Le
 * déblocage d'une page ne vient JAMAIS du retour « succès » du navigateur : seulement d'un événement signé reçu par le
 * webhook (`parseEvent` vérifie la signature Stripe).
 *
 * Variables (serveur uniquement, jamais commitées) :
 *  - PIKLO_STRIPE_SECRET_KEY : clé secrète (sk_test_… ou rk_test_…). Une clé live est refusée sans PIKLO_STRIPE_LIVE=1 ;
 *  - PIKLO_STRIPE_WEBHOOK_SECRET : secret de signature du webhook (whsec_…), propre à l'endpoint
 *    /api/platform/billing/webhook (ou donné par `stripe listen` en local).
 * Ces noms sont distincts de STRIPE_SECRET_KEY, utilisé par l'ancienne application e-commerce archivée.
 */
import Stripe from 'stripe';
import { PlatformError } from './store';

type Env = Record<string, string | undefined>;

export interface CheckoutInput {
  orderId: string;
  /** Montant en centimes, devise ISO en minuscules. */
  amount: number;
  currency: string;
  name: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  email?: string | null;
  metadata: Record<string, string>;
}

/** Événement du prestataire, réduit à ce dont Piklo a besoin. */
export interface PaymentEvent {
  id: string;
  type: string;
  livemode: boolean;
  session: {
    id: string;
    orderId: string | null;
    /** paid | unpaid | no_payment_required (Stripe). */
    paymentStatus: string;
    amountTotal: number | null;
    currency: string | null;
    paymentIntentId: string | null;
  } | null;
}

export interface PaymentProvider {
  readonly name: 'stripe';
  /** Clé live (vrais paiements) ou de test. */
  readonly live: boolean;
  createCheckout(input: CheckoutInput): Promise<{ id: string; url: string }>;
  /** Ferme une session encore ouverte ; false si elle ne l'est plus (déjà payée ou expirée). */
  expireCheckout(id: string): Promise<boolean>;
  refund(paymentIntentId: string): Promise<void>;
  /** Vérifie la signature et décode l'événement ; PlatformError INVALID sinon. */
  parseEvent(rawBody: string, signature: string | null): PaymentEvent;
}

export interface PaymentsConfig { provider: PaymentProvider | null; missing: string[] }

/** Événements de session Checkout traités par Piklo (à cocher dans Stripe → Webhooks). */
export const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
] as const;

export function stripeProvider(secretKey: string, webhookSecret: string, client?: Stripe): PaymentProvider {
  const stripe = client ?? new Stripe(secretKey, { apiVersion: '2023-08-16', maxNetworkRetries: 1, timeout: 15_000 });
  const live = /^(sk|rk)_live_/.test(secretKey);
  return {
    name: 'stripe',
    live,
    async createCheckout(input) {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [{ quantity: 1, price_data: { currency: input.currency, unit_amount: input.amount, product_data: { name: input.name, description: input.description } } }],
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.orderId,
        metadata: input.metadata,
        payment_intent_data: { metadata: input.metadata },
        ...(input.email ? { customer_email: input.email } : {}),
        // Une session laissée ouverte expire au bout d'une heure (événement checkout.session.expired).
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        locale: 'fr',
      }, { idempotencyKey: `piklo-${input.orderId}` });
      if (!session.url) throw new Error('Stripe n\'a pas renvoyé d\'adresse de paiement');
      return { id: session.id, url: session.url };
    },
    async expireCheckout(id) {
      try { await stripe.checkout.sessions.expire(id); return true; } catch { return false; }
    },
    async refund(paymentIntentId) {
      await stripe.refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey: `piklo-refund-${paymentIntentId}` });
    },
    parseEvent(rawBody, signature) {
      if (!signature) throw new PlatformError('INVALID', 'Signature Stripe absente');
      let event: Stripe.Event;
      try { event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret); } catch {
        throw new PlatformError('INVALID', 'Signature Stripe invalide');
      }
      const obj = event.data.object as Partial<Stripe.Checkout.Session> & { object?: string };
      const session = obj && obj.object === 'checkout.session' ? {
        id: String(obj.id),
        orderId: (obj.metadata?.orderId || obj.client_reference_id || null) as string | null,
        paymentStatus: String(obj.payment_status || ''),
        amountTotal: typeof obj.amount_total === 'number' ? obj.amount_total : null,
        currency: obj.currency ? String(obj.currency).toLowerCase() : null,
        paymentIntentId: typeof obj.payment_intent === 'string' ? obj.payment_intent : (obj.payment_intent as { id?: string } | null)?.id ?? null,
      } : null;
      return { id: event.id, type: event.type, livemode: event.livemode, session };
    },
  };
}

/** Prestataire configuré, ou la liste de ce qui manque (affichée dans l'écran de paiement et la doc). */
export function paymentsFromEnv(env: Env = process.env): PaymentsConfig {
  const key = String(env.PIKLO_STRIPE_SECRET_KEY || '').trim();
  const secret = String(env.PIKLO_STRIPE_WEBHOOK_SECRET || '').trim();
  const missing: string[] = [];
  if (!key) missing.push('PIKLO_STRIPE_SECRET_KEY (clé secrète Stripe, mode test : sk_test_…)');
  else if (!/^(sk|rk)_(test|live)_/.test(key)) missing.push('PIKLO_STRIPE_SECRET_KEY invalide (sk_test_… attendu)');
  else if (/^(sk|rk)_live_/.test(key) && env.PIKLO_STRIPE_LIVE !== '1') missing.push('clé Stripe live refusée : poser PIKLO_STRIPE_LIVE=1 seulement pour encaisser de vrais paiements');
  if (!secret) missing.push('PIKLO_STRIPE_WEBHOOK_SECRET (secret du webhook /api/platform/billing/webhook, whsec_…)');
  if (missing.length) return { provider: null, missing };
  return { provider: stripeProvider(key, secret), missing };
}
