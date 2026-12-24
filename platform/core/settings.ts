/**
 * Réglages de la plateforme Piklo (document `settings/platform`, Firestore `piklo_settings/platform`).
 *
 * Les comptes, workspaces, membres et rôles restent gérés par Nexus Core. Piklo ne garde ici que ce que Nexus ne sait
 * pas : quels workspaces Nexus sont l'agence (UGM), si le libre-service est ouvert, le tarif d'une landing et la marge
 * sur les domaines. Ces réglages se changent dans le back-office (`/admin/plateforme`, admins de l'agence), sans
 * redéployer.
 *
 * Variables d'environnement :
 *  - PIKLO_ALLOWED_WORKSPACES : point de départ, toujours « agence » (on ne peut pas s'enfermer dehors) ;
 *  - PIKLO_SELF_SERVE, PIKLO_AGENCIES, PIKLO_PAGE_*, PIKLO_DOMAIN_MARGIN_CENTS : valeurs par défaut tant que les réglages
 *    n'ont jamais été enregistrés (compatibilité) ;
 *  - les SECRETS (clés Stripe, jeton Vercel) restent uniquement dans l'environnement, jamais en base.
 */
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import type { Operator, Tier } from '../auth/nexus';

type Env = Record<string, string | undefined>;

export interface AgencyEntry { workspaceId: string; name: string }

export interface PlatformSettings {
  /** Libre-service : tout compte Nexus hors agence peut créer ses landings (brouillon privé, publiées après paiement). */
  selfServe: boolean;
  /** Workspaces Nexus de l'agence : toutes les fonctions, et invitables par les clients sur leurs projets. */
  agencies: AgencyEntry[];
  page: {
    /** Prix d'une landing en centimes (paiement unique) ; null = pas de tarif, paiement fermé. */
    priceCents: number | null;
    currency: string;
    productName: string;
    /** Ce que comprend le déblocage, affiché avant le paiement. */
    includes: string[];
  };
  /** Marge de Piklo ajoutée au prix du registrar pour un domaine acheté, en centimes. */
  domainMarginCents: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export const SETTINGS_ID = 'platform';
export const CURRENCIES = ['eur', 'usd', 'aed', 'gbp', 'chf'] as const;
export const DEFAULT_INCLUDES = [
  'La mise en ligne de cette landing page sur une adresse Piklo, en HTTPS.',
  'Les modifications et republications de cette page, sans limite et sans repayer.',
  'Les formulaires de la page : les demandes arrivent dans Piklo (et dans votre CRM si vous le reliez).',
  'La connexion de votre propre nom de domaine (l\'achat d\'un domaine est facultatif et payé à part).',
];
const WS = /^[A-Za-z0-9_-]{3,64}$/;

const list = (raw: string | undefined) => String(raw || '').split(',').map((x) => x.trim()).filter(Boolean);

/** Workspaces de l'agence fixés par l'environnement (toujours « agence », non retirables depuis le back-office). */
export const bootstrapAgencies = (env: Env = process.env) => list(env.PIKLO_ALLOWED_WORKSPACES).filter((id) => WS.test(id));

function envAgencies(env: Env): AgencyEntry[] {
  const named = list(env.PIKLO_AGENCIES).map((x) => {
    const [id, ...name] = x.split('=');
    return { workspaceId: id.trim(), name: name.join('=').trim() || 'UGM Communication' };
  });
  return mergeAgencies(named, env);
}

/** Ajoute les workspaces de départ (PIKLO_ALLOWED_WORKSPACES) à la liste, sans doublon. */
function mergeAgencies(entries: AgencyEntry[], env: Env): AgencyEntry[] {
  const out = entries.filter((a) => WS.test(a.workspaceId));
  for (const id of bootstrapAgencies(env)) if (!out.some((a) => a.workspaceId === id)) out.push({ workspaceId: id, name: 'UGM Communication' });
  return out.slice(0, 20);
}

/** Réglages tirés de l'environnement : valeurs utilisées tant qu'ils n'ont jamais été enregistrés. */
export function settingsFromEnv(env: Env = process.env): PlatformSettings {
  const raw = String(env.PIKLO_PAGE_PRICE_CENTS ?? '').trim();
  const price = /^\d+$/.test(raw) ? Number(raw) : NaN;
  const margin = Number(env.PIKLO_DOMAIN_MARGIN_CENTS || 0);
  return {
    selfServe: env.PIKLO_SELF_SERVE === '1',
    agencies: envAgencies(env),
    page: {
      priceCents: Number.isInteger(price) && price >= 50 && price <= 1_000_000 ? price : null,
      currency: String(env.PIKLO_PAGE_CURRENCY || 'eur').trim().toLowerCase(),
      productName: String(env.PIKLO_PAGE_PRODUCT_NAME || 'Landing page Piklo').slice(0, 80),
      includes: DEFAULT_INCLUDES,
    },
    domainMarginCents: Number.isInteger(margin) && margin >= 0 && margin <= 100_000 ? margin : 0,
    updatedAt: null, updatedBy: null,
  };
}

/** Valide des réglages envoyés par le back-office. */
export function cleanSettings(input: Record<string, any>, env: Env = process.env): Omit<PlatformSettings, 'updatedAt' | 'updatedBy'> {
  const agencies: AgencyEntry[] = [];
  for (const a of Array.isArray(input.agencies) ? input.agencies : []) {
    const workspaceId = String(a?.workspaceId ?? '').trim();
    const name = String(a?.name ?? '').trim().slice(0, 60);
    if (!WS.test(workspaceId)) throw new PlatformError('INVALID', `Identifiant de workspace Nexus invalide : « ${workspaceId.slice(0, 64)} »`);
    if (!name) throw new PlatformError('INVALID', `Donnez un nom à l'agence ${workspaceId}`);
    if (!agencies.some((x) => x.workspaceId === workspaceId)) agencies.push({ workspaceId, name });
  }
  const merged = mergeAgencies(agencies, env);
  const page = input.page ?? {};
  const priceRaw = page.priceCents;
  let priceCents: number | null = null;
  if (priceRaw !== null && priceRaw !== undefined && priceRaw !== '') {
    priceCents = Number(priceRaw);
    if (!Number.isInteger(priceCents) || priceCents < 50 || priceCents > 1_000_000) throw new PlatformError('INVALID', 'Prix de la page : entre 0,50 et 10 000');
  }
  const currency = String(page.currency || 'eur').toLowerCase();
  if (!(CURRENCIES as readonly string[]).includes(currency)) throw new PlatformError('INVALID', `Devise : ${CURRENCIES.join(', ')}`);
  const productName = String(page.productName || '').trim().slice(0, 80) || 'Landing page Piklo';
  const includes = (Array.isArray(page.includes) ? page.includes : []).map((x: unknown) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 8);
  const margin = Number(input.domainMarginCents ?? 0);
  if (!Number.isInteger(margin) || margin < 0 || margin > 100_000) throw new PlatformError('INVALID', 'Marge sur les domaines : entre 0 et 1 000');
  const selfServe = input.selfServe === true;
  if (selfServe && !merged.length) throw new PlatformError('INVALID', 'Ajoutez d\'abord le workspace de l\'agence : sans lui, plus personne ne pourrait gérer Piklo une fois le libre-service ouvert.');
  return { selfServe, agencies: merged, page: { priceCents, currency, productName, includes: includes.length ? includes : DEFAULT_INCLUDES }, domainMarginCents: margin };
}

/** Réglages en vigueur : ceux enregistrés (plus les workspaces de départ), sinon ceux de l'environnement. */
export async function readSettings(reader: StoreReader, env: Env = process.env): Promise<PlatformSettings> {
  const saved = await reader.get<PlatformSettings>('settings', SETTINGS_ID);
  if (!saved) return settingsFromEnv(env);
  const base = settingsFromEnv(env);
  return {
    selfServe: saved.selfServe === true,
    agencies: mergeAgencies(Array.isArray(saved.agencies) ? saved.agencies : [], env),
    page: { ...base.page, ...(saved.page ?? {}), includes: saved.page?.includes?.length ? saved.page.includes : DEFAULT_INCLUDES },
    domainMarginCents: Number.isInteger(saved.domainMarginCents) ? saved.domainMarginCents : 0,
    updatedAt: saved.updatedAt ?? null, updatedBy: saved.updatedBy ?? null,
  };
}

// Lecture fréquente (chaque requête authentifiée) : cache court par magasin, vidé à l'enregistrement.
const cache = new WeakMap<object, { at: number; value: Promise<PlatformSettings> }>();
const TTL = 15_000;

export function platformSettings(reader: StoreReader, now = Date.now()): Promise<PlatformSettings> {
  const hit = cache.get(reader);
  if (hit && now - hit.at < TTL) return hit.value;
  const value = readSettings(reader).catch((error) => { cache.delete(reader); throw error; });
  cache.set(reader, { at: now, value });
  return value;
}

export const clearSettingsCache = (reader: StoreReader) => cache.delete(reader);

/**
 * Niveau d'un workspace Nexus :
 *  - workspace de l'agence → « agence » ;
 *  - libre-service ouvert → « libre » (landings payantes uniquement) ;
 *  - aucune agence déclarée et libre-service fermé → « agence » (installation locale ouverte) ;
 *  - sinon refusé (null).
 */
export function tierOf(settings: Pick<PlatformSettings, 'selfServe' | 'agencies'>, workspaceId: string): Tier | null {
  if (settings.agencies.some((a) => a.workspaceId === workspaceId)) return 'agence';
  if (settings.selfServe) return 'libre';
  return settings.agencies.length === 0 ? 'agence' : null;
}

/**
 * Workspace de la PLATEFORME (Piklo) : ceux de départ (PIKLO_ALLOWED_WORKSPACES). Les agences validées ensuite ont
 * toutes les fonctions d'une agence, pas les réglages. Sans workspace de départ (installation locale), toute agence.
 */
export function isPlatformWorkspace(workspaceId: string, env: Env = process.env) {
  const boot = bootstrapAgencies(env);
  return boot.length ? boot.includes(workspaceId) : true;
}

/** Modifier les réglages et valider les agences : admin ou propriétaire (rôle Nexus) d'un workspace de la plateforme. */
export const canEditSettings = (op: Pick<Operator, 'role' | 'tier' | 'via' | 'workspaceId'>, env: Env = process.env) =>
  op.via === 'nexus' && op.tier === 'agence' && (op.role === 'owner' || op.role === 'admin') && isPlatformWorkspace(op.workspaceId, env);

export async function saveSettings(store: PlatformStore, op: Pick<Operator, 'role' | 'tier' | 'via' | 'userId' | 'workspaceId' | 'label'>, input: Record<string, any>, env: Env = process.env, now = new Date()) {
  if (!canEditSettings(op, env)) throw new PlatformError('FORBIDDEN', 'Réservé aux administrateurs de la plateforme.');
  const clean = cleanSettings(input, env);
  if (!clean.agencies.some((a) => a.workspaceId === op.workspaceId) && clean.agencies.length > 0) {
    throw new PlatformError('INVALID', 'Vous retireriez votre propre workspace de l\'agence : gardez-le dans la liste.');
  }
  const doc: PlatformSettings = { ...clean, updatedAt: now.toISOString(), updatedBy: op.label };
  await store.transaction(async (tx) => {
    tx.set('settings', SETTINGS_ID, doc as unknown as Record<string, unknown>);
    tx.set('events', `evt_settings_${now.getTime()}`, { type: 'settings.updated', at: now.toISOString(), workspaceId: op.workspaceId, data: { by: op.userId, selfServe: doc.selfServe, priceCents: doc.page.priceCents, agencies: doc.agencies.map((a) => a.workspaceId) } });
  });
  clearSettingsCache(store);
  return readSettings(store, env);
}
