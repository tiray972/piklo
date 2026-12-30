/**
 * Contrôle du branchement « Piklo → Stripe de Nexus Core » (réglages de la plateforme). Chaque ligne dit ce qui est bon ou
 * ce qu'il reste à faire ; aucune valeur secrète n'est lue ni affichée.
 */
import type { SecretStatus } from './secrets';

type Env = Record<string, string | undefined>;
interface NexusState { mode: 'test' | 'live' | null; webhook: { found: boolean; missing: string[] } | null; rights?: string[]; portal?: boolean | null; prices: string[] }

export async function paymentStatus(env: Env = process.env, fetcher: typeof fetch = fetch): Promise<SecretStatus[]> {
  const on = env.PIKLO_NEXUS_PAYMENTS === '1' || env.PIKLO_NEXUS_TEST === '1';
  const size = env.PIKLO_BRIDGE_SECRET?.length || 0, shared = size >= 32;
  const base = String(env.NEXUS_API_URL || '').replace(/\/+$/, '');
  const rows: SecretStatus[] = [
    { key: 'PIKLO_NEXUS_PAYMENTS', label: 'Paiements allumés', ok: on, detail: on ? 'oui' : 'à poser dans Piklo : 1' },
    { key: 'PIKLO_BRIDGE_SECRET', label: 'Clé commune avec Nexus', ok: false, detail: size && !shared ? 'trop courte dans Piklo : 32 caractères au moins, la même valeur que dans Nexus' : 'à poser dans Piklo ET dans Nexus : la même valeur, 32 caractères au moins' },
  ];
  if (!shared || !base) return rows;

  let status = 0, s: NexusState | null = null;
  try {
    const res = await fetcher(`${base}/api/piklo/checkout`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.PIKLO_BRIDGE_SECRET}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'status' }), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    status = res.status;
    if (res.ok) s = await res.json() as NexusState;
  } catch { /* injoignable */ }
  if (!s) {
    rows[1].detail = status === 403 ? 'absente, trop courte ou différente dans Nexus : coller la même valeur des deux côtés' : 'posée ici, mais Nexus ne répond pas';
    return rows;
  }
  rows[1] = { ...rows[1], ok: true, detail: 'la même des deux côtés' };

  const here = env.PIKLO_LIVE === '1';
  rows.push({ key: 'STRIPE_SECRET_KEY', label: 'Stripe de Nexus', ok: s.mode !== null, detail: s.mode === 'live' ? 'clé réelle' : s.mode === 'test' ? 'clé de test : aucun vrai encaissement' : 'clé absente ou illisible dans Nexus' });
  if (s.rights) rows.push({ key: 'STRIPE_SECRET_KEY', label: 'Droits de la clé Stripe', ok: !s.rights.length, detail: s.rights.length ? `à ajouter à la clé dans Stripe : ${s.rights.join(', ')}` : 'lecture bonne ; la création d\'un paiement se vérifie en ouvrant une page de paiement' });
  rows.push({
    key: 'PIKLO_LIVE', label: 'Vrais paiements', ok: s.mode !== null && here === (s.mode === 'live'),
    detail: s.mode === 'live' ? (here ? 'ouverts' : 'fermés : poser 1 dans Piklo pour les ouvrir (rien à poser dans Nexus)')
      : here ? 'à retirer de Piklo : la clé Stripe n\'est pas une clé réelle' : 'fermés (mode test)',
  });
  rows.push({
    key: 'STRIPE_WEBHOOK_SECRET', label: 'Stripe prévient Nexus', ok: Boolean(s.webhook?.found && !s.webhook.missing.length),
    detail: !s.webhook ? 'impossible à lire chez Stripe' : !s.webhook.found ? 'aucun webhook actif vers /api/stripe/webhook' : s.webhook.missing.length ? `événements à ajouter : ${s.webhook.missing.join(', ')}` : 'les événements d\'abonnement sont envoyés (webhook sur « votre compte »)',
  });
  if (s.portal !== undefined) rows.push({ key: 'Portail client', label: 'Le client gère son abonnement', ok: s.portal === true, detail: s.portal ? 'portail Stripe enregistré' : s.portal === null ? 'impossible à lire chez Stripe' : 'à enregistrer une fois dans Stripe : Paramètres → Billing → Portail client' });
  rows.push({ key: 'PIKLO_PRICE_*', label: 'Formules Piklo en direct', ok: !s.prices.length, detail: s.prices.length ? `prix Stripe à poser dans Nexus : ${s.prices.join(', ')}. Pas nécessaire pour les offres UGM` : 'prix posés' });
  return rows;
}
