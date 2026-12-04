/**
 * Modifications ciblées d'un brouillon (back-office, MCP) : fonctions pures sur une copie du contenu.
 * Le résultat est toujours revalidé par `validateContent` (via `editDraft`) avant d'être enregistré.
 */
import { randomUUID } from 'node:crypto';
import { isSectionType, SECTION_DEFAULTS } from './registry';
import { PlatformError } from './store';
import type { PageDef, SiteContent, ThemeTokens } from './types';
import { patchStyle } from './style';

const cleanPath = (p: string) => String(p ?? '').replace(/^\/+|\/+$/g, '');

function pageOf(content: SiteContent, path: string): PageDef {
  const page = content.pages.find((p) => p.path === cleanPath(path));
  if (!page) throw new PlatformError('NOT_FOUND', `Page introuvable : /${cleanPath(path)} (pages : ${content.pages.map((p) => `/${p.path}`).join(', ')})`);
  return page;
}

function sectionIndex(page: PageDef, sectionId: string) {
  const i = page.sections.findIndex((s) => s.id === sectionId);
  if (i < 0) throw new PlatformError('NOT_FOUND', `Section introuvable sur /${page.path} : ${sectionId}`);
  return i;
}

export function setTheme(content: SiteContent, theme: Partial<ThemeTokens>): SiteContent {
  return { ...content, theme: { ...content.theme, ...theme } };
}

export function setSiteInfo(content: SiteContent, info: { name?: string; footer?: SiteContent['footer'] }): SiteContent {
  return { ...content, ...(info.name ? { name: info.name } : {}), ...(info.footer ? { footer: { ...content.footer, ...info.footer } } : {}) };
}

/** Fusionne `patch` dans les réglages (remplacement complet des tableaux `items`). */
export function updateSection(content: SiteContent, path: string, sectionId: string, patch: Record<string, unknown>): SiteContent {
  const page = pageOf(content, path);
  const i = sectionIndex(page, sectionId);
  page.sections[i] = { ...page.sections[i], settings: { ...page.sections[i].settings, ...patch } };
  return content;
}

export function addSection(content: SiteContent, path: string, type: string, settings?: Record<string, unknown>, position?: number, style?: Record<string, unknown>): { content: SiteContent; sectionId: string } {
  if (!isSectionType(type)) throw new PlatformError('INVALID', `Type de section inconnu : ${type}`);
  const page = pageOf(content, path);
  const id = `${type.replace(/[^a-z]/g, '').slice(0, 10)}-${randomUUID().slice(0, 6)}`;
  const section = { id, type, settings: { ...SECTION_DEFAULTS[type], ...(settings ?? {}) }, ...(style && Object.keys(style).length ? { style } : {}) };
  const at = position === undefined ? page.sections.length : Math.max(0, Math.min(page.sections.length, Math.round(position)));
  page.sections.splice(at, 0, section);
  return { content, sectionId: id };
}

/** Copie une section juste en dessous (nouvel id ; même réglages, style et lien de bibliothèque). */
export function duplicateSection(content: SiteContent, path: string, sectionId: string): { content: SiteContent; sectionId: string } {
  const page = pageOf(content, path);
  const i = sectionIndex(page, sectionId);
  const src = page.sections[i];
  const id = `${src.type.replace(/[^a-z]/g, '').slice(0, 10)}-${randomUUID().slice(0, 6)}`;
  page.sections.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(src)), id });
  return { content, sectionId: id };
}

/**
 * Change seulement les clés de style données (null = retour au défaut de la clé) d'UNE section ; les autres réglages
 * et les autres sections ne bougent pas. Renvoie la liste des changements (avant → après).
 */
export function setSectionStyle(content: SiteContent, path: string, sectionId: string, patch: Record<string, unknown>) {
  const page = pageOf(content, path);
  const s = page.sections[sectionIndex(page, sectionId)];
  let out;
  try { out = patchStyle(s.style, patch); } catch (e) { throw new PlatformError('INVALID', (e as Error).message); }
  if (out.style) s.style = out.style; else delete s.style;
  return { content, changes: out.changes, style: out.style ?? {} };
}

/** Différences de réglages entre deux états d'une section (pour montrer ce qui a changé). */
export function diffSettings(before: Record<string, unknown>, after: Record<string, unknown>) {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => ({ key: k, before: before[k] ?? null, after: after[k] ?? null }));
}

export function removeSection(content: SiteContent, path: string, sectionId: string): SiteContent {
  const page = pageOf(content, path);
  page.sections.splice(sectionIndex(page, sectionId), 1);
  return content;
}

/** Déplace une section à la position `to` (0 = en haut de la page). */
export function moveSection(content: SiteContent, path: string, sectionId: string, to: number): SiteContent {
  const page = pageOf(content, path);
  const [s] = page.sections.splice(sectionIndex(page, sectionId), 1);
  page.sections.splice(Math.max(0, Math.min(page.sections.length, Math.round(to))), 0, s);
  return content;
}

export function addPage(content: SiteContent, path: string, title: string): SiteContent {
  const p = cleanPath(path);
  if (!p) throw new PlatformError('INVALID', 'Chemin de page obligatoire (ex. « a-propos »)');
  if (content.pages.some((pg) => pg.path === p)) throw new PlatformError('CONFLICT', `La page /${p} existe déjà`);
  content.pages.push({ path: p, title: title.trim() || p, sections: [] });
  return content;
}

export function removePage(content: SiteContent, path: string): SiteContent {
  const p = cleanPath(path);
  if (!p) throw new PlatformError('INVALID', 'La page d\'accueil ne peut pas être supprimée');
  pageOf(content, p);
  content.pages = content.pages.filter((pg) => pg.path !== p);
  return content;
}
