/**
 * Contrôle du branchement « Piklo → Stripe de Nexus Core » (réglages de la plateforme). Chaque ligne dit ce qui est bon ou
 * ce qu'il reste à faire ; aucune valeur secrète n'est lue ni affichée.
 */
import type { SecretStatus } from './secrets';

type Env = Record<string, string | undefined>;
interface NexusState { mode: 'test' | 'live' | null; live: boolean; open: boolean; webhook: { found: boolean; missing: string[] } | null; prices: string[] }

export async function paymentStatus(env: Env = process.env, fetcher: typeof fetch = fetch): Promise<SecretStatus[]> {
  const on = env.PIKLO_NEXUS_PAYMENTS === '1' || env.PIKLO_NEXUS_TEST === '1';
  const shared = (env.PIKLO_BRIDGE_SECRET?.length || 0) >= 32;
  const base = String(env.NEXUS_API_URL || '').replace(/\/+$/, '');
  const rows: SecretStatus[] = [
    { key: 'PIKLO_NEXUS_PAYMENTS', label: 'Paiements allumés', ok: on, detail: on ? 'oui' : 'à poser dans Piklo : 1' },
    { key: 'PIKLO_BRIDGE_SECRET', label: 'Clé commune avec Nexus', ok: false, detail: 'à poser dans Piklo ET dans Nexus : la même valeur, 32 caractères au moins' },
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
    rows[1].detail = status === 403 ? 'absente ou différente dans Nexus : coller la même valeur des deux côtés' : 'posée ici, mais Nexus ne répond pas';
    return rows;
  }
  rows[1] = { ...rows[1], ok: true, detail: 'la même des deux côtés' };

  const here = env.PIKLO_LIVE === '1';
  rows.push({ key: 'STRIPE_SECRET_KEY', label: 'Stripe de Nexus', ok: s.mode !== null, detail: s.mode === 'live' ? 'clé réelle' : s.mode === 'test' ? 'clé de test : aucun vrai encaissement' : 'clé absente ou illisible dans Nexus' });
  const modeOk = s.mode === 'live' ? s.live && here : s.mode === 'test' && !s.live && !here;
  rows.push({
    key: 'PIKLO_LIVE', label: 'Vrais paiements', ok: modeOk,
    detail: s.mode === 'live'
      ? (modeOk ? 'ouverts' : `à poser à 1 dans ${[!s.live && 'Nexus', !here && 'Piklo'].filter(Boolean).join(' et ')}`)
      : modeOk ? 'fermés (mode test)' : `à retirer de ${[s.live && 'Nexus', here && 'Piklo'].filter(Boolean).join(' et ') || 'nulle part'} : la clé Stripe n'est pas une clé réelle`,
  });
  rows.push({
    key: 'STRIPE_WEBHOOK_SECRET', label: 'Stripe prévient Nexus', ok: Boolean(s.webhook?.found && !s.webhook.missing.length),
    detail: !s.webhook ? 'impossible à lire chez Stripe' : !s.webhook.found ? 'aucun webhook actif vers /api/stripe/webhook' : s.webhook.missing.length ? `événements à ajouter : ${s.webhook.missing.join(', ')}` : 'les événements d\'abonnement sont envoyés (webhook sur « votre compte »)',
  });
  rows.push({ key: 'PIKLO_PRICE_*', label: 'Formules Piklo en direct', ok: !s.prices.length, detail: s.prices.length ? `prix Stripe à poser dans Nexus : ${s.prices.join(', ')}. Pas nécessaire pour les offres UGM` : 'prix posés' });
  return rows;
}
