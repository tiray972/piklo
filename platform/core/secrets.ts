/**
 * État des secrets de la plateforme (restent dans les variables d'environnement Vercel, jamais en base) : affiché dans
 * les réglages de la plateforme, sans jamais renvoyer leur valeur.
 */
import { paymentsFromEnv } from './payments';
import { registrarFromEnv } from './registrar';

type Env = Record<string, string | undefined>;

export interface SecretStatus { key: string; label: string; ok: boolean; detail: string }

export function secretsStatus(env: Env = process.env): SecretStatus[] {
  const key = String(env.PIKLO_STRIPE_SECRET_KEY || '');
  const payments = paymentsFromEnv(env);
  const registrar = registrarFromEnv(env);
  return [
    {
      key: 'PIKLO_STRIPE_SECRET_KEY', label: 'Ancien paiement unique (remplacé par Nexus)',
      ok: /^(sk|rk)_(test|live)_/.test(key) && !payments.missing.some((m) => m.startsWith('PIKLO_STRIPE_SECRET_KEY') || m.includes('live')),
      detail: !key ? 'absente : paiement fermé' : /^(sk|rk)_live_/.test(key) ? (env.PIKLO_STRIPE_LIVE === '1' ? 'mode réel (vrais paiements)' : 'clé live refusée sans PIKLO_STRIPE_LIVE=1') : /^(sk|rk)_test_/.test(key) ? 'mode test' : 'format invalide',
    },
    { key: 'PIKLO_STRIPE_WEBHOOK_SECRET', label: 'Ancien paiement unique : webhook', ok: Boolean(env.PIKLO_STRIPE_WEBHOOK_SECRET), detail: env.PIKLO_STRIPE_WEBHOOK_SECRET ? 'posé' : 'absent : aucun paiement ne peut être confirmé' },
    { key: 'PIKLO_VERCEL_TOKEN', label: 'Jeton Vercel (domaines)', ok: Boolean(env.PIKLO_VERCEL_TOKEN), detail: env.PIKLO_VERCEL_TOKEN ? 'posé : domaines connectés automatiquement' : 'absent : domaines à ajouter à la main dans Vercel' },
    { key: 'PIKLO_REGISTRAR', label: 'Achat de domaines', ok: Boolean(registrar.registrar), detail: registrar.registrar ? 'ouvert (registrar Vercel)' : 'fermé : registrar à valider puis PIKLO_REGISTRAR=vercel' },
    { key: 'PIKLO_SUBDOMAINS', label: 'Sous-domaines des pages', ok: env.PIKLO_SUBDOMAINS === '1', detail: env.PIKLO_SUBDOMAINS === '1' ? '<slug>.<domaine> servi' : 'adresse /s/<slug> (domaine joker non posé)' },
  ];
}
