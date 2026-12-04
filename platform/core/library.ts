/**
 * Bibliothèque de sections d'un site : sections enregistrées (identifiant stable `lib_…` + version), réutilisables
 * sur ses pages. Une instance insérée est une COPIE (settings, style) qui garde `ref: { id, version }` :
 *  - modifier le modèle crée une nouvelle version ou une copie, sans toucher aux pages ;
 *  - « mettre à jour les instances » recopie la dernière version dans le BROUILLON (le public change à la publication).
 * Chaque opération passe par editDraftRev : workspace vérifié, transaction, révision du brouillon.
 */
import { randomUUID } from 'node:crypto';
import { addSection } from './editing';
import { editDraftRev, siteOf } from './sites';
import { isSectionType, validateSection } from './registry';
import { validateStyle, type SectionStyle } from './style';
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import type { LibraryEntry, SectionInstance, SiteContent } from './types';

const nowIso = (d = new Date()) => d.toISOString();
const newLibId = () => `lib_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const MAX_ENTRIES = 60;

function checked(type: string, settings: unknown, style: unknown): { settings: Record<string, unknown>; style?: SectionStyle } {
  if (!isSectionType(type)) throw new PlatformError('INVALID', `Type de section inconnu : ${type}`);
  const v = validateSection(type, settings);
  if (!v.ok) throw new PlatformError('INVALID', v.error);
  const st = validateStyle(style);
  if (!st.ok) throw new PlatformError('INVALID', st.error);
  return { settings: v.settings, ...(st.style ? { style: st.style } : {}) };
}

function findSection(content: SiteContent, path: string, sectionId: string): SectionInstance {
  const page = content.pages.find((p) => p.path === String(path ?? '').replace(/^\/+|\/+$/g, ''));
  const s = page?.sections.find((x) => x.id === sectionId);
  if (!s) throw new PlatformError('NOT_FOUND', `Section introuvable : /${path} #${sectionId}`);
  return s;
}

export async function listLibrary(reader: StoreReader, workspaceId: string, siteId: string): Promise<LibraryEntry[]> {
  return (await siteOf(reader, workspaceId, siteId)).library ?? [];
}

/** Enregistre une section (existante sur une page, ou fournie) dans la bibliothèque ; version 1. */
export async function saveToLibrary(store: PlatformStore, workspaceId: string, siteId: string, input: {
  name: string; category?: string; from?: { path: string; sectionId: string }; section?: { type: string; settings: Record<string, unknown>; style?: SectionStyle };
}) {
  const name = String(input.name || '').trim().slice(0, 80);
  if (!name) throw new PlatformError('INVALID', 'Nom de la section obligatoire');
  let entry: LibraryEntry | null = null;
  const out = await editDraftRev(store, workspaceId, siteId, (draft, site) => {
    const lib = site.library ?? [];
    if (lib.length >= MAX_ENTRIES) throw new PlatformError('INVALID', `${MAX_ENTRIES} sections enregistrées au maximum par site`);
    const src = input.from ? findSection(draft, input.from.path, input.from.sectionId) : input.section;
    if (!src) throw new PlatformError('INVALID', 'Section à enregistrer : from { path, sectionId } ou section { type, settings }');
    const ok = checked(src.type, src.settings, src.style);
    entry = { id: newLibId(), name, category: String(input.category || 'Mes sections').trim().slice(0, 40) || 'Mes sections', version: 1, type: src.type, ...ok, createdAt: nowIso(), updatedAt: nowIso() };
    site.library = [...lib, entry];
    // La section d'origine devient une instance de ce modèle (version 1).
    if (input.from) findSection(draft, input.from.path, input.from.sectionId).ref = { id: entry.id, version: 1 };
    return draft;
  });
  return { entry: entry!, rev: out.rev };
}

/** Insère une copie du modèle sur une page du brouillon (position facultative, sinon en bas). */
export async function insertFromLibrary(store: PlatformStore, workspaceId: string, siteId: string, input: { libraryId: string; path: string; position?: number }) {
  let sectionId = '';
  const out = await editDraftRev(store, workspaceId, siteId, (draft, site) => {
    const e = (site.library ?? []).find((x) => x.id === input.libraryId);
    if (!e) throw new PlatformError('NOT_FOUND', `Section enregistrée introuvable sur ce site : ${input.libraryId}`);
    const r = addSection(draft, input.path, e.type, JSON.parse(JSON.stringify(e.settings)), input.position);
    const s = findSection(r.content, input.path, r.sectionId);
    if (e.style) s.style = JSON.parse(JSON.stringify(e.style));
    s.ref = { id: e.id, version: e.version };
    sectionId = r.sectionId;
    return r.content;
  });
  return { sectionId, rev: out.rev, draft: out.draft };
}

/**
 * Modifie un modèle à partir d'une instance (ou de réglages fournis) :
 *  - mode « version » : même id, version + 1 ; les pages gardent leur copie (signalées « mise à jour disponible ») ;
 *  - mode « copie » : nouveau modèle (nouvel id, version 1), l'original ne change pas.
 */
export async function updateLibraryEntry(store: PlatformStore, workspaceId: string, siteId: string, input: {
  libraryId: string; mode: 'version' | 'copie'; name?: string; category?: string;
  from?: { path: string; sectionId: string }; settings?: Record<string, unknown>; style?: SectionStyle | null;
}) {
  let result: LibraryEntry | null = null;
  const out = await editDraftRev(store, workspaceId, siteId, (draft, site) => {
    const lib = site.library ?? [];
    const i = lib.findIndex((x) => x.id === input.libraryId);
    if (i < 0) throw new PlatformError('NOT_FOUND', `Section enregistrée introuvable sur ce site : ${input.libraryId}`);
    const cur = lib[i];
    const src = input.from ? findSection(draft, input.from.path, input.from.sectionId) : null;
    if (src && src.type !== cur.type) throw new PlatformError('INVALID', `La section #${src.id} (${src.type}) n'est pas du type du modèle (${cur.type})`);
    const settings = src ? src.settings : { ...cur.settings, ...(input.settings || {}) };
    const style = src ? src.style : input.style === null ? undefined : (input.style ?? cur.style);
    const ok = checked(cur.type, settings, style);
    const name = input.name ? String(input.name).trim().slice(0, 80) : undefined;
    if (input.mode === 'copie') {
      if (lib.length >= MAX_ENTRIES) throw new PlatformError('INVALID', `${MAX_ENTRIES} sections enregistrées au maximum par site`);
      result = { id: newLibId(), name: name || `${cur.name} (copie)`, category: input.category || cur.category, version: 1, type: cur.type, ...ok, createdAt: nowIso(), updatedAt: nowIso() };
      site.library = [...lib, result];
      if (src) src.ref = { id: result.id, version: 1 };
    } else {
      result = { ...cur, ...ok, ...(ok.style ? {} : { style: undefined }), name: name || cur.name, category: input.category || cur.category, version: cur.version + 1, updatedAt: nowIso() };
      if (!result.style) delete result.style;
      site.library = lib.map((x, j) => (j === i ? result! : x));
      // L'instance qui a servi de source est déjà à jour.
      if (src) src.ref = { id: cur.id, version: result.version };
    }
    return draft;
  });
  return { entry: result!, rev: out.rev };
}

/** Instances du brouillon qui utilisent un modèle, avec leur version. */
export function instancesOf(content: SiteContent, libraryId: string) {
  return content.pages.flatMap((p) => p.sections.filter((s) => s.ref?.id === libraryId).map((s) => ({ path: p.path, sectionId: s.id, version: s.ref!.version })));
}

/** Recopie la dernière version du modèle dans toutes ses instances du BROUILLON (le public change à la publication). */
export async function applyLibraryEntry(store: PlatformStore, workspaceId: string, siteId: string, libraryId: string) {
  let updated: Array<{ path: string; sectionId: string; from: number; to: number }> = [];
  const out = await editDraftRev(store, workspaceId, siteId, (draft, site) => {
    const e = (site.library ?? []).find((x) => x.id === libraryId);
    if (!e) throw new PlatformError('NOT_FOUND', `Section enregistrée introuvable sur ce site : ${libraryId}`);
    updated = [];
    for (const p of draft.pages) for (const s of p.sections) {
      if (s.ref?.id !== libraryId || s.ref.version === e.version) continue;
      updated.push({ path: p.path, sectionId: s.id, from: s.ref.version, to: e.version });
      s.settings = JSON.parse(JSON.stringify(e.settings));
      if (e.style) s.style = JSON.parse(JSON.stringify(e.style)); else delete s.style;
      s.ref = { id: e.id, version: e.version };
    }
    return draft;
  });
  return { updated, rev: out.rev };
}

/** Retire un modèle de la bibliothèque : les instances gardent leur contenu (elles ne sont plus liées). */
export async function removeLibraryEntry(store: PlatformStore, workspaceId: string, siteId: string, libraryId: string) {
  const out = await editDraftRev(store, workspaceId, siteId, (draft, site) => {
    if (!(site.library ?? []).some((x) => x.id === libraryId)) throw new PlatformError('NOT_FOUND', `Section enregistrée introuvable sur ce site : ${libraryId}`);
    site.library = (site.library ?? []).filter((x) => x.id !== libraryId);
    for (const p of draft.pages) for (const s of p.sections) if (s.ref?.id === libraryId) delete s.ref;
    return draft;
  });
  return { removed: libraryId, rev: out.rev };
}
