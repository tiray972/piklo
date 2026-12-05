/**
 * Achat de noms de domaine (« Acheter un domaine chez Piklo »).
 *
 * Le noyau parle à l'interface `Registrar` (injectée). Sans registrar branché, l'achat est FERMÉ : aucune recherche
 * de prix, aucune commande, aucun débit. Le client est invité à acheter son domaine ailleurs puis à le connecter.
 *
 * Branchement prévu : registrar de Vercel (API « Domains Registrar », https://vercel.com/docs/rest-api/domains-registrar),
 * activé seulement avec PIKLO_REGISTRAR=vercel + PIKLO_VERCEL_TOKEN (jeton de l'équipe qui porte le projet). L'achat
 * est débité sur le moyen de paiement de l'équipe Vercel ; le client paie Piklo à part (Stripe), AVANT l'achat.
 * Adaptateur écrit d'après la documentation, pas encore essayé sur un vrai achat : le valider en réel (voir
 * docs/LOT12-LIBRE-SERVICE.md) avant d'ouvrir l'achat aux clients.
 */

type Env = Record<string, string | undefined>;

export interface RegistrarQuote {
  available: boolean;
  years: number;
  /** Prix du registrar en centimes (achat pour `years`, renouvellement annuel). */
  purchasePrice: number;
  renewalPrice: number;
  currency: string;
}

/** Coordonnées du titulaire exigées par les registres (WHOIS). */
export interface RegistrantContact {
  firstName: string; lastName: string; email: string; phone: string;
  address1: string; city: string; state: string; zip: string; country: string;
  companyName?: string;
}

export type RegistrarOrderStatus = 'draft' | 'purchasing' | 'completed' | 'failed';

export interface Registrar {
  readonly name: string;
  quote(domain: string): Promise<RegistrarQuote>;
  /** Achète ; `expectedPrice` (centimes) doit égaler le prix du registrar, sinon il refuse (pas de surprise). */
  buy(domain: string, input: { years: number; expectedPrice: number; contact: RegistrantContact; autoRenew: boolean }): Promise<{ orderId: string }>;
  order(orderId: string): Promise<{ status: RegistrarOrderStatus; error?: string }>;
}

export interface RegistrarConfig {
  registrar: Registrar | null;
  /** Ce qui reste à brancher (affiché au client et dans la doc) ; vide si l'achat est ouvert. */
  missing: string[];
  /** Marge de Piklo ajoutée au prix du registrar, en centimes (PIKLO_DOMAIN_MARGIN_CENTS, défaut 0). */
  marginCents: number;
  /** Renouvellement automatique chez le registrar (PIKLO_DOMAIN_AUTORENEW=1) ; facturation du renouvellement à brancher. */
  autoRenew: boolean;
}

const cents = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
  if (!Number.isFinite(n) || n <= 0) throw new Error('prix du registrar illisible');
  return Math.round(n * 100);
};

/** Registrar de Vercel (prix en dollars US dans l'API, convertis ici en centimes). */
export function vercelRegistrar(token: string, teamId: string | undefined, fetcher: typeof fetch = fetch): Registrar {
  const team = teamId ? `teamId=${encodeURIComponent(teamId)}` : '';
  const call = async (method: string, path: string, query = '', body?: unknown) => {
    const qs = [query, team].filter(Boolean).join('&');
    const res = await fetcher(`https://api.vercel.com${path}${qs ? `?${qs}` : ''}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, any>;
    if (!res.ok) throw new Error(String(data?.error?.code || data?.error?.message || `HTTP ${res.status}`).slice(0, 200));
    return data;
  };
  const d = (domain: string) => encodeURIComponent(domain);
  return {
    name: 'Vercel',
    async quote(domain) {
      const [avail, price] = await Promise.all([
        call('GET', `/v1/registrar/domains/${d(domain)}/availability`),
        call('GET', `/v1/registrar/domains/${d(domain)}/price`, 'years=1'),
      ]);
      return { available: avail.available === true, years: Number(price.years) || 1, purchasePrice: cents(price.purchasePrice), renewalPrice: cents(price.renewalPrice), currency: 'usd' };
    },
    async buy(domain, input) {
      const out = await call('POST', `/v1/registrar/domains/${d(domain)}/buy`, '', {
        autoRenew: input.autoRenew, years: input.years, expectedPrice: input.expectedPrice / 100,
        contactInformation: { ...input.contact },
      });
      if (!out.orderId) throw new Error('commande du registrar sans identifiant');
      return { orderId: String(out.orderId) };
    },
    async order(orderId) {
      const out = await call('GET', `/v1/registrar/orders/${encodeURIComponent(orderId)}`);
      const status = (['draft', 'purchasing', 'completed', 'failed'] as const).find((s) => s === out.status) ?? 'purchasing';
      return { status, ...(out.error ? { error: String(out.error.code || out.error.details || 'échec').slice(0, 200) } : {}) };
    },
  };
}

export function registrarFromEnv(env: Env = process.env, fetcher?: typeof fetch): RegistrarConfig {
  const margin = Number(env.PIKLO_DOMAIN_MARGIN_CENTS || 0);
  const marginCents = Number.isInteger(margin) && margin >= 0 && margin <= 100_000 ? margin : 0;
  const autoRenew = env.PIKLO_DOMAIN_AUTORENEW === '1';
  const missing: string[] = [];
  if (env.PIKLO_REGISTRAR !== 'vercel') missing.push('aucun registrar relié (PIKLO_REGISTRAR=vercel, après validation d\'un premier achat réel)');
  if (!env.PIKLO_VERCEL_TOKEN) missing.push('PIKLO_VERCEL_TOKEN (jeton Vercel avec droit d\'achat de domaines, moyen de paiement sur l\'équipe)');
  if (missing.length) return { registrar: null, missing, marginCents, autoRenew };
  return { registrar: vercelRegistrar(String(env.PIKLO_VERCEL_TOKEN), env.PIKLO_VERCEL_TEAM_ID || undefined, fetcher), missing, marginCents, autoRenew };
}
