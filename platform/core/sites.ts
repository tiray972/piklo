/**
 * Opérations du noyau : brouillon, publication, démo, intérêt, résolution d'un hôte vers un site.
 * Toutes les écritures prennent le workspace de l'appelant (vérifié côté serveur) et contrôlent l'appartenance du site.
 */
import { createHash, randomUUID } from 'node:crypto';
import { normalizeHost, slugify } from './hosts';
import { MODULES, SECTION_MODULE, validateModuleSettings, validateSection, type SectionType } from './registry';
import { PlatformError, siteOf, type PlatformState, type PlatformStore } from './store';
import type { Demo, ModuleConfig, PageDef, PlatformEvent, Site, SiteContent } from './types';
import type { Preset } from '../presets';

const nowIso = (now: Date) => now.toISOString();

function emit(state: PlatformState, event: Omit<PlatformEvent, 'at'>, now: Date) {
  state.events.push({ ...event, at: nowIso(now) });
  if (state.events.length > 500) state.events.splice(0, state.events.length - 500);
}

/** Valide un contenu complet (sections connues, réglages conformes, chemins uniques). */
export function validateContent(content: SiteContent): SiteContent {
  const paths = new Set<string>();
  const pages: PageDef[] = content.pages.map((page) => {
    const pathClean = page.path.replace(/^\/+|\/+$/g, '');
    if (!/^[a-z0-9-]*(\/[a-z0-9-]+)*$/.test(pathClean)) throw new PlatformError('INVALID', `Chemin de page invalide : ${page.path}`);
    if (paths.has(pathClean)) throw new PlatformError('INVALID', `Page en double : /${pathClean}`);
    paths.add(pathClean);
    return {
      ...page, path: pathClean,
      sections: page.sections.map((s) => {
        const v = validateSection(s.type, s.settings);
        if (!v.ok) throw new PlatformError('INVALID', v.error);
        return { id: s.id || randomUUID().slice(0, 8), type: s.type, settings: v.settings };
      }),
    };
  });
  return { ...content, pages };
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

export async function saveDraft(store: PlatformStore, workspaceId: string, siteId: string, content: SiteContent, now = new Date()) {
  const valid = validateContent(content);
  return store.update((state) => {
    const site = siteOf(state, workspaceId, siteId);
    site.draft = valid;
    site.updatedAt = nowIso(now);
    return site;
  });
}

/** Publie le brouillon : seul ce site change (instantané versionné). */
export async function publish(store: PlatformStore, workspaceId: string, siteId: string, now = new Date()) {
  return store.update((state) => {
    const site = siteOf(state, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    const version = (site.published?.version ?? 0) + 1;
    site.published = { version, publishedAt: nowIso(now), content: validateContent(site.draft) };
    site.updatedAt = nowIso(now);
    emit(state, { type: 'content.published', workspaceId, siteId, data: { version } }, now);
    return { siteId, version };
  });
}

export async function setModuleEnabled(store: PlatformStore, workspaceId: string, siteId: string, moduleId: string, enabled: boolean, now = new Date()) {
  return store.update((state) => {
    const site = siteOf(state, workspaceId, siteId);
    const mod = site.modules.find((m) => m.id === moduleId);
    if (!mod) throw new PlatformError('NOT_FOUND', `Module ${moduleId} non configuré sur ce site`);
    mod.enabled = enabled; // les données du module sont conservées
    site.updatedAt = nowIso(now);
    return site.modules;
  });
}

// ─── Démos ──────────────────────────────────────────────────────────────────

export interface CreateDemoInput {
  /** Workspace de l'agence (UGM) qui fabrique la démo. */
  workspaceId: string;
  createdBy: string;
  preset: Preset;
  name: string;
  theme?: Partial<SiteContent['theme']>;
  /** Fiche prospect UGM : stockée côté serveur uniquement. */
  prospectRef?: string | null;
  expiresInDays?: number;
  /** Domaine de base des démos, ex. « demo.ugm-communication.com » ou « localhost:3000 » en local. */
  demoBaseHost: string;
  accessCode?: string | null;
}

export const hashCode = (code: string) => createHash('sha256').update(`site-platform:${code}`).digest('hex');

export async function createDemo(store: PlatformStore, input: CreateDemoInput, now = new Date()) {
  const days = Math.min(90, Math.max(1, Math.round(input.expiresInDays ?? 14)));
  const draft = validateContent(input.preset.build(input.name, input.theme));
  const modules = validateModules(input.preset.modules(true));
  return store.update((state) => {
    const base = slugify(input.name);
    let slug = base;
    for (let i = 2; state.sites.some((s) => s.slug === slug); i++) slug = `${base}-${i}`;
    const siteId = `site_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const hostname = normalizeHost(`${slug}.${input.demoBaseHost}`);
    if (!hostname) throw new PlatformError('INVALID', 'Domaine de démo invalide');
    if (state.domains.some((d) => d.hostname === hostname)) throw new PlatformError('CONFLICT', 'Domaine déjà utilisé');
    const site: Site = {
      siteId, workspaceId: input.workspaceId, slug, preset: { id: input.preset.id, version: input.preset.version },
      status: 'demo', locale: 'fr', modules, draft,
      published: { version: 1, publishedAt: nowIso(now), content: draft },
      createdAt: nowIso(now), updatedAt: nowIso(now),
    };
    const demo: Demo = {
      siteId, createdBy: input.createdBy, createdAt: nowIso(now),
      expiresAt: new Date(now.getTime() + days * 86_400_000).toISOString(),
      prospectRef: input.prospectRef ?? null,
      accessCodeHash: input.accessCode ? hashCode(input.accessCode) : null,
      archivedAt: null,
    };
    state.sites.push(site);
    state.domains.push({ hostname, siteId, status: 'verified', canonical: true });
    state.demos.push(demo);
    emit(state, { type: 'demo.created', workspaceId: input.workspaceId, siteId, data: { preset: input.preset.id, expiresAt: demo.expiresAt } }, now);
    return { siteId, slug, url: `http://${hostname}`, expiresAt: demo.expiresAt };
  });
}

/** « Je veux ce site » : seul formulaire actif d'une démo ; enregistre l'intérêt côté agence. */
export async function recordInterest(store: PlatformStore, siteId: string, input: { name: string; email: string; message?: string }, now = new Date()) {
  const name = input.name.trim().slice(0, 100), email = input.email.trim().toLowerCase().slice(0, 200);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'Nom et e-mail valides requis');
  return store.update((state) => {
    const site = state.sites.find((s) => s.siteId === siteId);
    if (!site || site.status !== 'demo') throw new PlatformError('NOT_FOUND', 'Démo introuvable');
    const id = randomUUID();
    state.interests.push({ id, siteId, at: nowIso(now), name, email, message: input.message?.trim().slice(0, 1000) || undefined });
    emit(state, { type: 'demo.interest', workspaceId: site.workspaceId, siteId, data: { interestId: id } }, now);
    return { id };
  });
}

// ─── Résolution publique ────────────────────────────────────────────────────

export type Resolution =
  | { kind: 'not_found' }
  | { kind: 'expired'; siteName: string }
  | { kind: 'locked'; siteId: string }
  | { kind: 'redirect'; to: string }
  | { kind: 'site'; site: PublicSite };

/** Ce que le rendu public reçoit : jamais le brouillon, jamais la référence prospect ni l'id du workspace. */
export interface PublicSite {
  siteId: string;
  status: 'demo' | 'active';
  noindex: boolean;
  content: SiteContent;
  modules: { id: string; settings: Record<string, unknown> }[];
  version: number;
}

export function resolveHost(state: PlatformState, rawHost: string, opts: { now?: Date; accessCode?: string | null } = {}): Resolution {
  const now = opts.now ?? new Date();
  const host = normalizeHost(rawHost);
  const domain = state.domains.find((d) => d.hostname === host);
  if (!domain) return { kind: 'not_found' }; // un hôte inconnu n'affiche jamais un site par défaut
  const site = state.sites.find((s) => s.siteId === domain.siteId);
  if (!site || !site.published || site.status === 'archived' || site.status === 'paused') return { kind: 'not_found' };
  if (domain.status !== 'verified') return { kind: 'not_found' };
  if (!domain.canonical) {
    const canonical = state.domains.find((d) => d.siteId === site.siteId && d.canonical && d.status === 'verified');
    if (canonical) return { kind: 'redirect', to: canonical.hostname };
  }
  if (site.status === 'demo') {
    const demo = state.demos.find((d) => d.siteId === site.siteId);
    if (!demo || demo.archivedAt || Date.parse(demo.expiresAt) <= now.getTime()) return { kind: 'expired', siteName: site.published.content.name };
    if (demo.accessCodeHash && (!opts.accessCode || hashCode(opts.accessCode) !== demo.accessCodeHash)) return { kind: 'locked', siteId: site.siteId };
  }
  return {
    kind: 'site',
    site: {
      siteId: site.siteId, status: site.status === 'demo' ? 'demo' : 'active', noindex: site.status === 'demo',
      content: site.published.content, version: site.published.version,
      modules: site.modules.filter((m) => m.enabled).map((m) => ({ id: m.id, settings: m.settings })),
    },
  };
}

/** Page publique d'un site : sections d'un module désactivé retirées ; route d'un module désactivé → null (404). */
export function pageFor(site: PublicSite, rawPath: string): PageDef | null {
  const p = rawPath.replace(/^\/+|\/+$/g, '');
  const enabled = new Set(site.modules.map((m) => m.id));
  const page = site.content.pages.find((pg) => pg.path === p);
  if (!page) return null;
  for (const [id, mod] of Object.entries(MODULES)) {
    if (!enabled.has(id) && mod.routes.some((r) => r.split('/')[0] === p.split('/')[0] && p !== '')) return null;
  }
  return { ...page, sections: page.sections.filter((s) => { const m = SECTION_MODULE[s.type as SectionType]; return !m || enabled.has(m); }) };
}
