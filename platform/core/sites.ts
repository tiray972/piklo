/**
 * Opérations du noyau : création (démo ou site), brouillon, publication, modules, intérêt, résolution d'un hôte.
 * Toutes les écritures prennent le workspace de l'appelant (vérifié côté serveur) et contrôlent l'appartenance du site,
 * dans une transaction du magasin (lecture du site → contrôle → écriture).
 */
import { createHash, randomUUID } from 'node:crypto';
import { normalizeHost, slugify } from './hosts';
import { MODULES, SECTION_MODULE, validateModuleSettings, validateSection, type SectionType } from './registry';
import { validateStyle } from './style';
import { PlatformError, SITE_COLLECTIONS, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import { isOffer } from './offers';
import { demoOffer } from './partner';
import type { Demo, DemoInterest, Domain, ModuleConfig, PageDef, PlatformEvent, Site, SiteContent } from './types';
import type { Preset } from '../presets';

const nowIso = (now: Date) => now.toISOString();
const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, '').slice(0, 16)}`;

function emit(tx: StoreTx, event: Omit<PlatformEvent, 'at'>, now: Date) {
  tx.set('events', newId('evt_'), { ...event, at: nowIso(now) });
}

/** Adresse publique d'un hôte : http seulement en local (localhost ou port explicite). */
export function siteUrl(hostname: string) {
  return `${/(^|\.)localhost(:\d+)?$/.test(hostname) || /:\d+$/.test(hostname) ? 'http' : 'https'}://${hostname}`;
}

/** Valide un contenu complet (sections connues, réglages conformes, chemins uniques). */
export function validateContent(content: SiteContent): SiteContent {
  if (!content || typeof content !== 'object' || !Array.isArray(content.pages)) throw new PlatformError('INVALID', 'Contenu attendu : { name, theme, pages: [...] }');
  const name = String(content.name || '').trim().slice(0, 80);
  if (!name) throw new PlatformError('INVALID', 'Nom du site obligatoire');
  if (content.pages.length === 0 || content.pages.length > 20) throw new PlatformError('INVALID', 'Un site a de 1 à 20 pages');
  const paths = new Set<string>();
  const pages: PageDef[] = content.pages.map((page) => {
    const pathClean = String(page.path ?? '').replace(/^\/+|\/+$/g, '');
    if (!/^[a-z0-9-]*(\/[a-z0-9-]+)*$/.test(pathClean)) throw new PlatformError('INVALID', `Chemin de page invalide : ${page.path}`);
    if (paths.has(pathClean)) throw new PlatformError('INVALID', `Page en double : /${pathClean}`);
    paths.add(pathClean);
    if (!Array.isArray(page.sections) || page.sections.length > 30) throw new PlatformError('INVALID', `/${pathClean} : 0 à 30 sections`);
    const ids = new Set<string>();
    return {
      path: pathClean,
      title: String(page.title || '').trim().slice(0, 120) || name,
      ...(page.description ? { description: String(page.description).trim().slice(0, 300) } : {}),
      ...(page.hideInMenu ? { hideInMenu: true } : {}),
      sections: page.sections.map((s) => {
        const v = validateSection(s.type, s.settings);
        if (!v.ok) throw new PlatformError('INVALID', v.error);
        let id = /^[a-z0-9_-]{1,40}$/i.test(String(s.id || '')) ? String(s.id) : randomUUID().slice(0, 8);
        while (ids.has(id)) id = randomUUID().slice(0, 8);
        ids.add(id);
        const st = validateStyle(s.style);
        if (!st.ok) throw new PlatformError('INVALID', `${s.type} (${id}) : ${st.error}`);
        const ref = s.ref && /^lib_[a-z0-9]{6,24}$/.test(String(s.ref.id)) && Number.isInteger(s.ref.version) && s.ref.version > 0 ? { id: String(s.ref.id), version: Number(s.ref.version) } : undefined;
        return { id, type: s.type, settings: v.settings, ...(st.style ? { style: st.style } : {}), ...(ref ? { ref } : {}) };
      }),
    };
  });
  if (!paths.has('')) throw new PlatformError('INVALID', 'La page d\'accueil (chemin vide) est obligatoire');
  const brand = validateBrand(content.brand), business = validateBusiness(content.business);
  const seoDesc = content.seo?.description ? String(content.seo.description).trim().slice(0, 300) : '';
  return {
    name, theme: validateTheme(content.theme), pages, ...(content.footer ? { footer: validateFooter(content.footer) } : {}),
    ...(brand ? { brand } : {}), ...(business ? { business } : {}), ...(seoDesc ? { seo: { description: seoDesc } } : {}),
  };
}

const COLOR = /^#[0-9a-f]{6}$/i;
const FONT = /^[A-Za-z0-9 ,'"-]{1,120}$/;

export function validateTheme(theme: Partial<SiteContent['theme']> | undefined): SiteContent['theme'] {
  const t = (theme || {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of ['primary', 'background', 'text', 'accent']) {
    if (!COLOR.test(String(t[k] || ''))) throw new PlatformError('INVALID', `Thème : couleur ${k} au format #rrggbb`);
    out[k] = String(t[k]).toLowerCase();
  }
  for (const k of ['headingFont', 'bodyFont']) {
    if (!FONT.test(String(t[k] || ''))) throw new PlatformError('INVALID', `Thème : police ${k} invalide`);
    out[k] = String(t[k]);
  }
  const radius = Number(t.radius);
  if (!Number.isFinite(radius) || radius < 0 || radius > 40) throw new PlatformError('INVALID', 'Thème : arrondi de 0 à 40 px');
  out.radius = Math.round(radius);
  const st = validateStyle(t.style);
  if (!st.ok) throw new PlatformError('INVALID', `Thème : ${st.error}`);
  if (st.style) out.style = st.style;
  return out as unknown as SiteContent['theme'];
}

function validateFooter(footer: NonNullable<SiteContent['footer']>): NonNullable<SiteContent['footer']> {
  const text = footer.text ? String(footer.text).trim().slice(0, 300) : undefined;
  const email = footer.email ? String(footer.email).trim().slice(0, 200) : undefined;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'Pied de page : e-mail invalide');
  const phone = footer.phone ? String(footer.phone).trim().slice(0, 40) : undefined;
  if (phone && !/^[+0-9 ().-]{4,40}$/.test(phone)) throw new PlatformError('INVALID', 'Pied de page : téléphone invalide');
  return { ...(text ? { text } : {}), ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
}

const IMAGE = /^(\/[A-Za-z0-9/_.-]{1,300}|https:\/\/[^\s"'<>]{1,500})$/;

function validateBrand(brand: SiteContent['brand']): SiteContent['brand'] | undefined {
  if (!brand || typeof brand !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const k of ['logo', 'favicon', 'shareImage'] as const) {
    const v = String(brand[k] ?? '').trim();
    if (!v) continue;
    if (!IMAGE.test(v)) throw new PlatformError('INVALID', `Identité : image ${k} attendue en https:// ou téléversée`);
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

function validateBusiness(b: SiteContent['business']): SiteContent['business'] | undefined {
  if (!b || typeof b !== 'object') return undefined;
  const text = (v: unknown, max: number) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
  const out: Record<string, string> = {};
  const legalName = text(b.legalName, 120), address = text(b.address, 200), publisher = text(b.publisher, 120);
  const siret = text(b.siret, 20).replace(/\s+/g, ' ');
  if (siret && !/^[0-9 ]{9,17}$/.test(siret)) throw new PlatformError('INVALID', 'Mentions : SIREN / SIRET en chiffres');
  const whatsapp = text(b.whatsapp, 30);
  if (whatsapp && !/^\+?[0-9 ().-]{6,30}$/.test(whatsapp)) throw new PlatformError('INVALID', 'WhatsApp : numéro au format international (+33 6…)');
  for (const [k, v] of Object.entries({ legalName, address, siret, publisher, whatsapp })) if (v) out[k] = v;
  return Object.keys(out).length ? out : undefined;
}

function validateModules(modules: ModuleConfig[]): ModuleConfig[] {
  return modules.map((m) => {
    const desc = MODULES[m.id];
    if (!desc) throw new PlatformError('INVALID', `Module inconnu : ${m.id}`);
    const v = validateModuleSettings(m.id, m.settings);
    if (!v.ok) throw new PlatformError('INVALID', `${m.id} : ${v.error}`);
    return { id: m.id, version: desc.version, enabled: m.enabled, settings: v.settings };
  });
}

/** Site d'un workspace : l'appartenance est vérifiée ici, jamais déduite de la requête du navigateur. */
export async function siteOf(reader: StoreReader, workspaceId: string, siteId: string): Promise<Site> {
  const site = /^[A-Za-z0-9_-]{3,64}$/.test(siteId) ? await reader.get<Site>('sites', siteId) : null;
  if (!site) throw new PlatformError('NOT_FOUND', 'Site introuvable');
  if (site.workspaceId !== workspaceId) throw new PlatformError('FORBIDDEN', 'Ce site appartient à un autre workspace');
  return site;
}

// ─── Lecture (opérateur) ────────────────────────────────────────────────────

export interface SiteSummary {
  siteId: string;
  name: string;
  slug: string;
  status: Site['status'];
  preset: string;
  url: string | null;
  publishedVersion: number | null;
  unpublishedChanges: boolean;
  updatedAt: string;
  /** `code` : le code d'accès en clair (agence seulement) ; null si aucun code ou code ancien illisible. */
  demo: { expiresAt: string; expired: boolean; accessCode: boolean; code: string | null; checkout: boolean } | null;
  /** Landing en libre-service : débloquée (payée) ou brouillon privé ; null pour un site de l'agence. */
  selfServe: { unlocked: boolean; ownerUserId: string } | null;
}

const sameContent = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function summarize(reader: StoreReader, site: Site, now: Date): Promise<SiteSummary> {
  const [domains, demo] = await Promise.all([
    reader.find<Domain>('domains', 'siteId', site.siteId, 20),
    site.status === 'demo' ? reader.get<Demo>('demos', site.siteId) : Promise.resolve(null),
  ]);
  const canonical = domains.find((d) => d.canonical && d.status === 'verified') ?? domains.find((d) => d.status === 'verified');
  return {
    siteId: site.siteId, name: site.draft.name, slug: site.slug, status: site.status, preset: site.preset.id,
    url: canonical ? siteUrl(canonical.hostname) : null,
    publishedVersion: site.published?.version ?? null,
    unpublishedChanges: !site.published || !sameContent(site.draft, site.published.content),
    updatedAt: site.updatedAt,
    demo: demo ? { expiresAt: demo.expiresAt, expired: Boolean(demo.archivedAt) || Date.parse(demo.expiresAt) <= now.getTime(), accessCode: Boolean(demo.accessCodeHash), code: demo.accessCodeHash ? demo.accessCode ?? null : null, checkout: Boolean(demo.checkout?.enabled) } : null,
    selfServe: site.selfServe ? { unlocked: Boolean(site.selfServe.unlockedAt), ownerUserId: site.selfServe.ownerUserId } : null,
  };
}

/** Sites du workspace ; `archived: true` donne seulement les sites archivés (restaurables ou à supprimer). */
export async function listSites(reader: StoreReader, workspaceId: string, now = new Date(), opts: { archived?: boolean } = {}): Promise<SiteSummary[]> {
  const sites = await reader.find<Site>('sites', 'workspaceId', workspaceId, 200);
  const out = await Promise.all(sites.filter((s) => (s.status === 'archived') === Boolean(opts.archived)).map((s) => summarize(reader, s, now)));
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Détail d'un site pour l'opérateur de SON workspace (brouillon compris ; jamais le hachage du code d'accès). */
export async function getSiteDetail(reader: StoreReader, workspaceId: string, siteId: string, now = new Date()) {
  const site = await siteOf(reader, workspaceId, siteId);
  const [summary, domains, demo] = await Promise.all([
    summarize(reader, site, now),
    reader.find<Domain>('domains', 'siteId', siteId, 20),
    reader.get<Demo>('demos', siteId),
  ]);
  return {
    ...summary,
    draft: site.draft,
    draftRev: site.draftRev ?? 0,
    library: site.library ?? [],
    modules: site.modules.map((m) => ({ id: m.id, enabled: m.enabled })),
    domains: domains.map((d) => ({ hostname: d.hostname, status: d.status, canonical: d.canonical })),
    prospectRef: demo?.prospectRef ?? null,
    offer: site.status === 'demo' ? demoOffer(site, site.workspaceId) : site.offer ?? null,
  };
}

export async function listInterests(reader: StoreReader, workspaceId: string, siteId: string) {
  await siteOf(reader, workspaceId, siteId);
  const rows = await reader.find<DemoInterest>('interests', 'siteId', siteId, 200);
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

// ─── Écriture ───────────────────────────────────────────────────────────────

/** Modifie le brouillon dans une transaction : `mutate` reçoit une copie, le résultat est validé avant écriture. */
export async function editDraft(store: PlatformStore, workspaceId: string, siteId: string, mutate: (draft: SiteContent) => SiteContent, now = new Date()) {
  return (await editDraftRev(store, workspaceId, siteId, mutate, { now })).draft;
}

/**
 * Comme editDraft, avec la révision du brouillon : `expectedRev` (révision lue par l'éditeur) refuse d'écraser une
 * modification faite entre-temps ailleurs (autre onglet, assistant IA). `site` permet de modifier aussi la
 * bibliothèque dans la même transaction.
 */
export async function editDraftRev(store: PlatformStore, workspaceId: string, siteId: string, mutate: (draft: SiteContent, site: Site) => SiteContent, opts: { expectedRev?: number; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    const rev = site.draftRev ?? 0;
    if (opts.expectedRev !== undefined && opts.expectedRev !== rev) throw new PlatformError('CONFLICT', `Le brouillon a été modifié ailleurs entre-temps (révision ${rev}, vous aviez la ${opts.expectedRev}) : rechargez avant d'enregistrer.`);
    const next = validateContent(mutate(JSON.parse(JSON.stringify(site.draft)) as SiteContent, site));
    site.draft = next;
    site.draftRev = rev + 1;
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    return { draft: next, rev: site.draftRev };
  });
}

export async function saveDraft(store: PlatformStore, workspaceId: string, siteId: string, content: SiteContent, now = new Date(), expectedRev?: number) {
  const valid = validateContent(content);
  return editDraftRev(store, workspaceId, siteId, () => valid, { now, expectedRev });
}

/** Landing en libre-service pas encore payée : rien ne se publie (le paiement confirmé la publie). */
export function assertUnlocked(site: Site) {
  if (site.selfServe && !site.selfServe.unlockedAt) throw new PlatformError('CONFLICT', 'Cette page est un brouillon privé : « Débloquer et publier » (paiement) la met en ligne. Vous pouvez la modifier et la prévisualiser en attendant.');
}

/** Publie le brouillon : seul ce site change (instantané versionné). */
export async function publish(store: PlatformStore, workspaceId: string, siteId: string, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    assertUnlocked(site);
    const version = (site.published?.version ?? 0) + 1;
    site.published = { version, publishedAt: nowIso(now), content: validateContent(site.draft) };
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    emit(tx, { type: 'content.published', workspaceId, siteId, data: { version } }, now);
    return { siteId, version };
  });
}

export async function setModuleEnabled(store: PlatformStore, workspaceId: string, siteId: string, moduleId: string, enabled: boolean, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    const mod = site.modules.find((m) => m.id === moduleId);
    if (!mod) throw new PlatformError('NOT_FOUND', `Module ${moduleId} non configuré sur ce site`);
    mod.enabled = enabled; // les données du module sont conservées
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    return site.modules.map((m) => ({ id: m.id, enabled: m.enabled }));
  });
}

/** Réglages initiaux d'un module ajouté après la création du site. */
const MODULE_DEFAULTS: Record<string, Record<string, unknown>> = { blog: { source: 'piklo' }, property: {} };

/**
 * Ajoute (ou réactive) un module sur un site existant : blog natif ou biens. Pour le blog, ajoute aussi au BROUILLON une
 * page « blog » avec la liste des articles si le site n'en a pas (visible après publication).
 */
export async function enableModule(store: PlatformStore, workspaceId: string, siteId: string, moduleId: string, now = new Date()) {
  if (!MODULE_DEFAULTS[moduleId]) throw new PlatformError('INVALID', `Module inconnu : ${moduleId}`);
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    const mod = site.modules.find((m) => m.id === moduleId);
    if (mod) mod.enabled = true;
    else site.modules = [...site.modules, { id: moduleId, version: 1, enabled: true, settings: { ...MODULE_DEFAULTS[moduleId] } }];
    let pageAdded = false;
    const listType = moduleId === 'blog' ? 'blog-list' : 'property-list';
    const path = moduleId === 'blog' ? 'blog' : 'biens';
    if (!site.draft.pages.some((p) => p.sections.some((x) => x.type === listType)) && !site.draft.pages.some((p) => p.path === path)) {
      site.draft.pages = [...site.draft.pages, { path, title: moduleId === 'blog' ? 'Actualités' : 'Biens', sections: [{
        id: `${path}-liste`, type: listType, settings: moduleId === 'blog' ? { title: 'Actualités', limit: 12 } : { title: 'Nos biens', limit: 24, search: true },
      }] }];
      pageAdded = true;
      site.draftRev = (site.draftRev ?? 0) + 1; // l'éditeur ouvert ailleurs rechargera avant d'écraser
    }
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    return { modules: site.modules.map((m) => ({ id: m.id, enabled: m.enabled })), pageAdded: pageAdded ? `/${path} (brouillon : à publier)` : null };
  });
}

/** Démo → site actif (même siteId, même adresse) : la démo n'expire plus, les formulaires ne sont plus simulés. */
export async function activateSite(store: PlatformStore, workspaceId: string, siteId: string, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status !== 'demo' || site.selfServe) throw new PlatformError('CONFLICT', 'Seule une démo peut être activée');
    const demo = await tx.get<Demo>('demos', siteId);
    site.status = 'active';
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    if (demo) tx.set('demos', siteId, { ...demo, archivedAt: nowIso(now) } as unknown as Record<string, unknown>);
    emit(tx, { type: 'site.activated', workspaceId, siteId, data: {} }, now);
    return { siteId, status: site.status };
  });
}

/** Archive : le site n'est plus servi (404) ; ses données et son adresse restent réservées. */
export async function archiveSite(store: PlatformStore, workspaceId: string, siteId: string, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') return { siteId, status: site.status };
    site.archivedFrom = site.status;
    site.status = 'archived';
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    emit(tx, { type: 'site.archived', workspaceId, siteId, data: {} }, now);
    return { siteId, status: site.status };
  });
}

/** Restaure un site archivé dans son statut d'avant (une démo expirée reste expirée : la prolonger à part). */
export async function restoreSite(store: PlatformStore, workspaceId: string, siteId: string, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status !== 'archived') throw new PlatformError('CONFLICT', 'Ce site n\'est pas archivé');
    const demo = await tx.get<Demo>('demos', siteId);
    site.status = site.archivedFrom && site.archivedFrom !== 'archived' ? site.archivedFrom : (demo && !demo.archivedAt ? 'demo' : 'active');
    delete site.archivedFrom;
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    emit(tx, { type: 'site.restored', workspaceId, siteId, data: { status: site.status } }, now);
    return { siteId, status: site.status };
  });
}

const comparable = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Suppression DÉFINITIVE d'un site : contenu, démo, adresses, intérêts « Je veux ce site », biens, articles, demandes
 * reçues et connexion CRM (les contacts déjà transmis restent dans le CRM). Irréversible : l'appelant fait taper le
 * nom du site (`confirmName`). Données du site supprimées par lots, le document du site en dernier (une reprise
 * après panne repart proprement). L'adresse /s/<slug> redevient libre ; le journal d'événements est conservé.
 */
export async function deleteSite(store: PlatformStore, workspaceId: string, siteId: string, confirmName: string, now = new Date()) {
  const site = await siteOf(store, workspaceId, siteId);
  if (comparable(confirmName || '') !== comparable(site.draft.name)) throw new PlatformError('INVALID', 'Pour confirmer, tapez exactement le nom du site');
  const counts: Record<string, number> = {};
  for (const name of SITE_COLLECTIONS) {
    const col = siteCol(siteId, name);
    if (name === 'private') { await store.transaction(async (tx) => { tx.delete(col, 'crm'); }); continue; }
    for (;;) {
      const ids = (await store.find<{ id: string }>(col, 'siteId', siteId, 200)).map((r) => r.id);
      if (!ids.length) break;
      await store.transaction(async (tx) => { for (const id of ids) tx.delete(col, id); });
      counts[name] = (counts[name] ?? 0) + ids.length;
    }
  }
  return store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    const [domains, interests] = await Promise.all([tx.find<Domain>('domains', 'siteId', siteId, 50), tx.find<{ id: string }>('interests', 'siteId', siteId, 400)]);
    for (const d of domains) tx.delete('domains', d.hostname);
    for (const i of interests) tx.delete('interests', i.id);
    for (const sh of await tx.find<{ siteId: string; workspaceId: string }>('shares', 'siteId', siteId, 20)) tx.delete('shares', `${siteId}__${sh.workspaceId}`);
    tx.delete('demos', siteId);
    tx.delete('sites', siteId);
    emit(tx, { type: 'site.deleted', workspaceId, siteId, data: { name: site.draft.name.slice(0, 80), slug: site.slug } }, now);
    return { siteId, deleted: true, counts: { ...counts, domains: domains.length, interests: interests.length } };
  });
}

// ─── Création ───────────────────────────────────────────────────────────────

export interface CreateSiteInput {
  shop?:boolean; brief?:string;
  /** Workspace (Nexus) qui possède le site. */
  workspaceId: string;
  createdBy: string;
  preset: Preset;
  name: string;
  theme?: Partial<SiteContent['theme']>;
  /**
   * « demo » : temporaire, non indexée, formulaires simulés ; « site » : site actif ; « self » : landing en
   * libre-service, brouillon privé jusqu'au paiement (propriétaire = createdBy, identifiant Nexus).
   */
  kind: 'demo' | 'site' | 'self';
  /** Domaine de base : le site reçoit `<slug>.<baseHost>` (ex. « piklo.site », « localhost:3000 » en local). */
  baseHost: string;
  /** Fiche prospect UGM (démo) : stockée côté serveur uniquement. */
  prospectRef?: string | null;
  expiresInDays?: number;
  accessCode?: string | null;
}

/** Première adresse libre pour `name` (`slug`, `slug-2`…) : ni prise par un site, ni par un domaine. */
async function freeSlug(tx: StoreReader, name: string, base: string) {
  const root = slugify(name);
  let slug = root, hostname = '';
  for (let i = 2; ; i++) {
    hostname = normalizeHost(`${slug}.${base}`);
    if (!hostname) throw new PlatformError('INVALID', 'Adresse du site invalide');
    const [taken, domain] = await Promise.all([tx.find('sites', 'slug', slug, 1), tx.get('domains', hostname)]);
    if (taken.length === 0 && !domain) return { slug, hostname };
    if (i > 60) throw new PlatformError('CONFLICT', 'Aucune adresse libre pour ce nom');
    slug = `${root.slice(0, 36)}-${i}`;
  }
}

export const hashCode = (code: string) => createHash('sha256').update(`piklo:${code}`).digest('hex');

export async function createSite(store: PlatformStore, input: CreateSiteInput, now = new Date()) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new PlatformError('INVALID', 'Nom obligatoire');
  const draft = validateContent(input.preset.build(name, input.theme));
  const modules = validateModules(input.preset.modules(input.kind === 'demo'));
  const base = normalizeHost(input.baseHost);
  if (!base) throw new PlatformError('INVALID', 'Domaine de base invalide');
  const days = Math.min(90, Math.max(1, Math.round(input.expiresInDays ?? 14)));
  const siteId = newId('site_');
  return store.transaction(async (tx) => {
    const { slug, hostname } = await freeSlug(tx, name, base);
    const site: Site = {
      siteId, ...(input.shop?{shop:true}:{}), ...(input.brief?{brief:input.brief}:{}), workspaceId: input.workspaceId, slug, preset: { id: input.preset.id, version: input.preset.version },
      status: input.kind === 'demo' ? 'demo' : 'active', locale: 'fr', modules, draft,
      published: input.kind === 'self' ? null : { version: 1, publishedAt: nowIso(now), content: draft },
      ...(input.kind === 'self' ? { selfServe: { ownerUserId: input.createdBy, unlockedAt: null } } : {}),
      createdAt: nowIso(now), updatedAt: nowIso(now),
    };
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    tx.set('domains', hostname, { hostname, siteId, status: 'verified', canonical: true } satisfies Domain);
    let expiresAt: string | null = null;
    if (input.kind === 'demo') {
      expiresAt = new Date(now.getTime() + days * 86_400_000).toISOString();
      const demo: Demo = {
        siteId, createdBy: input.createdBy, createdAt: nowIso(now), expiresAt,
        prospectRef: input.prospectRef ? String(input.prospectRef).slice(0, 120) : null,
        accessCodeHash: input.accessCode ? hashCode(input.accessCode) : null,
        accessCode: input.accessCode ? input.accessCode : null,
        archivedAt: null,
      };
      tx.set('demos', siteId, demo as unknown as Record<string, unknown>);
      emit(tx, { type: 'demo.created', workspaceId: input.workspaceId, siteId, data: { preset: input.preset.id, expiresAt } }, now);
    }
    return { siteId, slug, url: siteUrl(hostname), status: site.status, expiresAt };
  });
}

/**
 * Duplique un site du MÊME workspace : brouillon (renommé), thème, pages, modules et sections enregistrées.
 * Les articles, biens, demandes, domaines propres et la connexion CRM ne sont pas copiés. La copie est publiée telle
 * quelle (version 1), en démo (14 jours, non indexée) ou en site actif.
 */
export async function duplicateSite(store: PlatformStore, workspaceId: string, siteId: string, input: { name: string; kind: 'demo' | 'site' | 'self'; by: string; baseHost: string; ownerUserId?: string }, now = new Date()) {
  if (input.kind === 'self' && !input.ownerUserId) throw new PlatformError('INVALID', 'Propriétaire de la copie obligatoire');
  const name = String(input.name || '').trim().slice(0, 80);
  if (!name) throw new PlatformError('INVALID', 'Nom de la copie obligatoire');
  const base = normalizeHost(input.baseHost);
  if (!base) throw new PlatformError('INVALID', 'Domaine de base invalide');
  return store.transaction(async (tx) => {
    const source = await siteOf(tx, workspaceId, siteId);
    const copy = JSON.parse(JSON.stringify(source.draft)) as SiteContent;
    // Titres de page égaux à l'ancien nom (souvent l'accueil) : renommés avec le site.
    copy.pages = copy.pages.map((p) => (p.title === source.draft.name ? { ...p, title: name } : p));
    const draft = validateContent({ ...copy, name });
    const { slug, hostname } = await freeSlug(tx, name, base);
    const id = newId('site_');
    const site: Site = {
      siteId: id, workspaceId, slug, preset: { ...source.preset }, status: input.kind === 'demo' ? 'demo' : 'active', locale: source.locale,
      modules: JSON.parse(JSON.stringify(source.modules)), draft, draftRev: 0,
      ...(source.library?.length ? { library: JSON.parse(JSON.stringify(source.library)) } : {}),
      published: input.kind === 'self' ? null : { version: 1, publishedAt: nowIso(now), content: draft },
      ...(input.kind === 'self' ? { selfServe: { ownerUserId: input.ownerUserId!, unlockedAt: null } } : {}),
      createdAt: nowIso(now), updatedAt: nowIso(now),
    };
    tx.set('sites', id, site as unknown as Record<string, unknown>);
    tx.set('domains', hostname, { hostname, siteId: id, status: 'verified', canonical: true } satisfies Domain);
    let expiresAt: string | null = null;
    if (input.kind === 'demo') {
      expiresAt = new Date(now.getTime() + 14 * 86_400_000).toISOString();
      tx.set('demos', id, { siteId: id, createdBy: input.by, createdAt: nowIso(now), expiresAt, prospectRef: null, accessCodeHash: null, archivedAt: null } satisfies Demo as unknown as Record<string, unknown>);
      emit(tx, { type: 'demo.created', workspaceId, siteId: id, data: { preset: source.preset.id, expiresAt, from: siteId } }, now);
    }
    return { siteId: id, slug, url: siteUrl(hostname), status: site.status, expiresAt };
  });
}

/** Change l'adresse `/s/<slug>` (et le sous-domaine de la plateforme) ; les domaines propres ne bougent pas. */
export async function changeSlug(store: PlatformStore, workspaceId: string, siteId: string, wanted: string, baseHost: string, now = new Date()) {
  const slug = String(wanted || '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug) || slug.includes('--')) throw new PlatformError('INVALID', 'Adresse : 3 à 40 caractères, minuscules, chiffres et tirets (ni au début ni à la fin)');
  const base = normalizeHost(baseHost);
  const hostname = normalizeHost(`${slug}.${base}`);
  if (!base || !hostname) throw new PlatformError('INVALID', 'Adresse du site invalide');
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.slug === slug) return { siteId, slug, url: siteUrl(hostname) };
    const [taken, domain] = await Promise.all([tx.find<Site>('sites', 'slug', slug, 1), tx.get<Domain>('domains', hostname)]);
    if (taken.some((x) => x.siteId !== siteId) || (domain && domain.siteId !== siteId)) throw new PlatformError('CONFLICT', 'Cette adresse est déjà prise');
    const old = await tx.get<Domain>('domains', normalizeHost(`${site.slug}.${base}`));
    if (old && old.siteId === siteId) tx.delete('domains', old.hostname);
    tx.set('domains', hostname, { hostname, siteId, status: 'verified', canonical: old ? old.canonical : false } satisfies Domain);
    site.slug = slug;
    site.updatedAt = nowIso(now);
    tx.set('sites', siteId, site as unknown as Record<string, unknown>);
    return { siteId, slug, url: siteUrl(hostname) };
  });
}

/** Compatibilité lot 1 : démo commerciale. */
export interface CreateDemoInput extends Omit<CreateSiteInput, 'kind' | 'baseHost'> { demoBaseHost: string }
export const createDemo = (store: PlatformStore, input: CreateDemoInput, now = new Date()) =>
  createSite(store, { ...input, kind: 'demo', baseHost: input.demoBaseHost }, now);

/** « Je veux ce site » : seul formulaire actif d'une démo ; enregistre l'intérêt côté agence. */
export async function recordInterest(store: PlatformStore, siteId: string, input: { name: string; email: string; message?: string }, now = new Date()) {
  const name = input.name.trim().slice(0, 100), email = input.email.trim().toLowerCase().slice(0, 200);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'Nom et e-mail valides requis');
  return store.transaction(async (tx) => {
    const site = await tx.get<Site>('sites', siteId);
    if (!site || site.status !== 'demo') throw new PlatformError('NOT_FOUND', 'Démo introuvable');
    const id = newId('int_');
    const message = input.message?.trim().slice(0, 1000);
    tx.set('interests', id, { id, siteId, at: nowIso(now), name, email, ...(message ? { message } : {}) } satisfies DemoInterest);
    emit(tx, { type: 'demo.interest', workspaceId: site.workspaceId, siteId, data: { interestId: id } }, now);
    return { id };
  });
}

// ─── Résolution publique ────────────────────────────────────────────────────

export type Resolution =
  | { kind: 'not_found' }
  | { kind: 'expired'; siteName: string }
  | { kind: 'locked'; siteId: string; wrongCode?: boolean }
  | { kind: 'redirect'; to: string }
  | { kind: 'site'; site: PublicSite };

/** Ce que le rendu public reçoit : jamais le brouillon, jamais la référence prospect ni l'id du workspace. */
export interface PublicSite {
  catalog?: import('./studio').Product[];
  slug?:string;
  siteId: string;
  status: 'demo' | 'active';
  noindex: boolean;
  content: SiteContent;
  modules: { id: string; settings: Record<string, unknown> }[];
  version: number;
  /** Démo dont l'agence a ouvert le paiement en ligne : bouton « Mettre ce site en ligne » dans le bandeau. */
  activation?: boolean;
  /** Démo : agence qui l'a préparée, affichée dans le bandeau. */
  agencyName?: string;
}

/** Code d'accès d'une démo : 3 à 64 caractères imprimables, espaces de bord retirés. */
export function cleanAccessCode(raw: unknown): string {
  const code = String(raw ?? '').trim();
  if (code.length < 3 || code.length > 64 || /[\u0000-\u001f\u007f]/.test(code)) throw new PlatformError('INVALID', 'Code d\'accès : 3 à 64 caractères');
  return code;
}

/**
 * Lien de la démo pour l'agence : changer le code (`code`, une chaîne), le retirer (`code: null`), prolonger
 * (`extendDays`, depuis la date la plus tardive entre maintenant et l'échéance, 90 jours au plus devant soi).
 * Démo du workspace seulement ; une démo activée ou archivée ne bouge plus.
 */
/**
 * Offre que le client paiera pour ce site (grille ./offers.ts), fixée par l'agence avant l'envoi ; null = le client
 * choisit une formule Piklo. Impossible une fois l'abonnement souscrit (à changer depuis le portail).
 */
export async function setSiteOffer(store: PlatformStore, workspaceId: string, siteId: string, offer: unknown, now = new Date()) {
  if (offer !== null && !isOffer(offer)) throw new PlatformError('INVALID', 'Offre inconnue');
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.membership?.subscription || site.selfServe?.unlockedAt) throw new PlatformError('CONFLICT', 'Le client a déjà payé : la formule se change depuis son portail.');
    tx.set('sites', siteId, { ...site, offer, updatedAt: now.toISOString() } as unknown as Record<string, unknown>);
    return { offer };
  });
}

export async function updateDemoLink(store: PlatformStore, workspaceId: string, siteId: string, input: { code?: string | null; extendDays?: number; checkout?: { enabled: boolean; by: string; byName: string } }, now = new Date()) {
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    const demo = site.status === 'demo' ? await tx.get<Demo>('demos', siteId) : null;
    if (!demo || demo.archivedAt) throw new PlatformError('CONFLICT', 'Ce site n\'est pas une démo en cours');
    const next: Demo = { ...demo };
    if (input.code !== undefined) {
      const code = input.code === null ? null : cleanAccessCode(input.code);
      next.accessCodeHash = code ? hashCode(code) : null;
      next.accessCode = code;
    }
    if (input.extendDays !== undefined) {
      const days = Math.round(Number(input.extendDays));
      if (!Number.isFinite(days) || days < 1 || days > 90) throw new PlatformError('INVALID', 'Prolongation : 1 à 90 jours');
      const from = Math.max(now.getTime(), Date.parse(demo.expiresAt) || 0);
      next.expiresAt = new Date(Math.min(from + days * 86_400_000, now.getTime() + 90 * 86_400_000)).toISOString();
    }
    if (input.checkout) {
      next.checkout = input.checkout.enabled
        ? { enabled: true, by: input.checkout.by, byName: String(input.checkout.byName || '').slice(0, 100), permission: 'publication', at: nowIso(now) }
        : null;
    }
    tx.set('demos', siteId, next as unknown as Record<string, unknown>);
    return { expiresAt: next.expiresAt, accessCode: Boolean(next.accessCodeHash), code: next.accessCode ?? null, checkout: Boolean(next.checkout?.enabled) };
  });
}

/** Lit seulement le domaine, le site et (démo) sa fiche de démo. */
export async function resolveHost(reader: StoreReader, rawHost: string, opts: { now?: Date; accessCode?: string | null } = {}): Promise<Resolution> {
  const now = opts.now ?? new Date();
  const host = normalizeHost(rawHost);
  if (!host) return { kind: 'not_found' };
  const domain = await reader.get<Domain>('domains', host);
  if (!domain || domain.status !== 'verified') return { kind: 'not_found' }; // un hôte inconnu n'affiche jamais un site par défaut
  const site = await reader.get<Site>('sites', domain.siteId);
  if (!site || !site.published || site.status === 'archived' || site.status === 'paused') return { kind: 'not_found' };
  // Landing en libre-service non payée : brouillon privé, même si une version publiée traînait.
  if (site.selfServe && (!site.selfServe.unlockedAt || (site.membership && (site.membership.until||0)*1000 <= (opts.now||new Date()).getTime()))) return { kind: 'not_found' };
  if (!domain.canonical) {
    const canonical = (await reader.find<Domain>('domains', 'siteId', site.siteId, 20)).find((d) => d.canonical && d.status === 'verified');
    if (canonical) return { kind: 'redirect', to: canonical.hostname };
  }
  if (site.status === 'demo') {
    const demo = await reader.get<Demo>('demos', site.siteId);
    if (!demo || demo.archivedAt || Date.parse(demo.expiresAt) <= now.getTime()) return { kind: 'expired', siteName: site.published.content.name };
    if (demo.accessCodeHash && (!opts.accessCode || (hashCode(opts.accessCode) !== demo.accessCodeHash && hashCode(opts.accessCode.trim()) !== demo.accessCodeHash))) return { kind: 'locked', siteId: site.siteId, wrongCode: Boolean(opts.accessCode) };
    if (demo.checkout?.enabled) return { kind: 'site', site: { ...toPublicSite(site, site.published.content, site.published.version), activation: true } };
  }
  return { kind: 'site', site: toPublicSite(site, site.published.content, site.published.version) };
}

/** Vue publique d'un contenu (sert aussi à l'aperçu du brouillon dans le back-office). */
export function toPublicSite(site: Site, content: SiteContent, version: number): PublicSite {
  return {
    siteId: site.siteId, status: site.status === 'demo' ? 'demo' : 'active', noindex: site.status === 'demo',
    ...(site.shop&&site.catalog?.length?{catalog:site.catalog,slug:site.slug}:{}),
    content, version,
    modules: site.modules.filter((m) => m.enabled).map((m) => ({ id: m.id, settings: m.settings })),
  };
}

export { pageFor } from './view';
