/**
 * Serveur MCP de Piklo : une IA (Claude, ChatGPT…) crée des sites depuis un preset, modifie le brouillon (sections,
 * thème, pages) et publie — dans le workspace de l'opérateur, avec ses droits (lecture / édition / publication).
 * Un serveur est construit par requête (sans état). Annotations `readOnlyHint` sur CHAQUE outil (exigé par ChatGPT).
 */
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { can, type Capability, type Operator } from '../auth/nexus';
import { PlatformError, type PlatformStore } from '../core/store';
import { createSite, editDraft, getSiteDetail, listSites, publish } from '../core/sites';
import { addPage, addSection, moveSection, removePage, removeSection, setSiteInfo, setTheme, updateSection } from '../core/editing';
import { SECTION_DOCS, SECTION_SCHEMAS } from '../core/registry';
import { PRESETS } from '../presets';
import { createInputFrom } from '../input';

type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
const ok = (data: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const failure = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

class PermissionError extends Error {}

export interface McpDeps { store: PlatformStore; baseHost: string }

const READ = { readOnlyHint: true } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true } as const;

const INSTRUCTIONS = `Tu es connecté à Piklo, le constructeur de sites du groupe : chaque site est servi à sa propre adresse.
Méthode :
1. get_context : presets (métiers) et types de sections avec leurs champs.
2. create_site : un site de démonstration (kind "demo", temporaire, non indexé, formulaires simulés) ou un site
   (kind "site"). Le site est en ligne aussitôt à l'adresse renvoyée (url) : donne-la à l'utilisateur.
3. get_site puis update_section / add_section / move_section / remove_section / update_theme / update_site_info /
   add_page : ces outils ne modifient que le BROUILLON.
4. publish_site met le brouillon en ligne : seulement quand l'utilisateur l'a validé.
Textes en français, concrets, sans promesse invérifiable ni mention « conseil en investissement ».`;

export function buildMcpServer(operator: Operator, deps: McpDeps) {
  const server = new McpServer({ name: 'piklo', version: '0.2.0' }, { instructions: INSTRUCTIONS });
  const ws = operator.workspaceId;
  const need = (c: Capability) => { if (!can(operator, c)) throw new PermissionError(`Accès insuffisant : « ${c} » n'est pas accordé (rôle ${operator.role}${operator.via === 'oauth' ? ', portées de l\'autorisation' : ''}).`); };
  const run = async (c: Capability, fn: () => Promise<unknown>): Promise<ToolResult> => {
    try { need(c); return ok(await fn()); } catch (error) {
      if (error instanceof PermissionError || error instanceof PlatformError) return failure(error.message);
      console.error('[piklo:mcp]', error);
      return failure('Erreur interne du serveur.');
    }
  };
  const draftResult = async (siteId: string) => {
    const d = await getSiteDetail(deps.store, ws, siteId);
    return { siteId, url: d.url, unpublishedChanges: d.unpublishedChanges, draft: d.draft };
  };

  const siteId = z.string().min(3).max(64).describe('Identifiant du site (site_…), voir list_sites');
  const page = z.string().max(80).default('').describe('Chemin de la page sans « / » initial : "" = accueil, "contact"…');
  const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur #rrggbb');

  // ─── Lecture ──────────────────────────────────────────────────────────────

  server.registerTool('get_context', {
    title: 'Presets et sections',
    description: 'Presets métier disponibles, types de sections et leurs champs, domaine des sites. À appeler en premier.',
    annotations: READ,
  }, () => run('read', async () => ({
    workspaceId: ws, role: operator.role, capabilities: operator.capabilities, sitesDomain: deps.baseHost,
    presets: Object.values(PRESETS).map((p) => ({ id: p.id, label: p.label })),
    sections: Object.keys(SECTION_SCHEMAS).map((type) => ({ type, ...SECTION_DOCS[type as keyof typeof SECTION_DOCS] })),
  })));

  server.registerTool('list_sites', {
    title: 'Lister les sites',
    description: 'Sites du workspace : nom, adresse, état (démo, actif), version publiée, modifications non publiées.',
    annotations: READ,
  }, () => run('read', () => listSites(deps.store, ws)));

  server.registerTool('get_site', {
    title: 'Lire un site',
    description: 'Brouillon complet (pages, sections avec leurs id et réglages, thème), adresse et état de publication.',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', () => getSiteDetail(deps.store, ws, id)));

  // ─── Écriture (brouillon) ─────────────────────────────────────────────────

  server.registerTool('create_site', {
    title: 'Créer un site',
    description: 'Crée un site depuis un preset (métier), en ligne immédiatement à <slug>.<domaine>. kind "demo" : démo temporaire (14 j par défaut) avec bandeau, non indexée, formulaires simulés ; kind "site" : site actif.',
    inputSchema: {
      preset: z.string().describe('Identifiant du preset (voir get_context)'),
      name: z.string().min(1).max(80).describe('Nom du site / de l\'entreprise'),
      kind: z.enum(['demo', 'site']).default('demo'),
      colors: z.object({ primary: color.optional(), accent: color.optional(), background: color.optional(), text: color.optional() }).optional(),
      expiresInDays: z.number().int().min(1).max(90).optional().describe('Démo seulement'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, (input) => run('edit', () => createSite(deps.store, createInputFrom(input as Record<string, unknown>, operator, deps.baseHost))));

  server.registerTool('update_section', {
    title: 'Modifier une section',
    description: 'Fusionne des réglages dans une section du brouillon (les tableaux comme items sont remplacés en entier). Voir get_context pour les champs.',
    inputSchema: { siteId, page, sectionId: z.string().max(40), settings: z.record(z.unknown()).describe('Réglages à changer') },
    annotations: WRITE,
  }, ({ siteId: id, page: p, sectionId, settings }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => updateSection(d, p, sectionId, settings));
    return draftResult(id);
  }));

  server.registerTool('add_section', {
    title: 'Ajouter une section',
    description: 'Ajoute une section au brouillon (réglages par défaut complétés par settings) ; position 0 = en haut, absente = en bas.',
    inputSchema: { siteId, page, type: z.string().describe('Type de section (voir get_context)'), settings: z.record(z.unknown()).optional(), position: z.number().int().min(0).optional() },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, type, settings, position }) => run('edit', async () => {
    let sectionId = '';
    await editDraft(deps.store, ws, id, (d) => { const r = addSection(d, p, type, settings, position); sectionId = r.sectionId; return r.content; });
    return { sectionId, ...(await draftResult(id)) };
  }));

  server.registerTool('move_section', {
    title: 'Déplacer une section',
    description: 'Place la section à la position donnée sur sa page (0 = en haut).',
    inputSchema: { siteId, page, sectionId: z.string().max(40), position: z.number().int().min(0) },
    annotations: WRITE,
  }, ({ siteId: id, page: p, sectionId, position }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => moveSection(d, p, sectionId, position));
    return draftResult(id);
  }));

  server.registerTool('remove_section', {
    title: 'Retirer une section',
    description: 'Retire une section du brouillon (le site publié ne change qu\'à la prochaine publication).',
    inputSchema: { siteId, page, sectionId: z.string().max(40) },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  }, ({ siteId: id, page: p, sectionId }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => removeSection(d, p, sectionId));
    return draftResult(id);
  }));

  server.registerTool('update_theme', {
    title: 'Modifier le thème',
    description: 'Couleurs (#rrggbb), polices (piles CSS, ex. "Georgia, serif") et arrondi (0–40 px) du brouillon.',
    inputSchema: {
      siteId, primary: color.optional(), accent: color.optional(), background: color.optional(), text: color.optional(),
      headingFont: z.string().max(120).optional(), bodyFont: z.string().max(120).optional(), radius: z.number().min(0).max(40).optional(),
    },
    annotations: WRITE,
  }, ({ siteId: id, ...theme }) => run('edit', async () => {
    const patch = Object.fromEntries(Object.entries(theme).filter(([, v]) => v !== undefined));
    const draft = await editDraft(deps.store, ws, id, (d) => setTheme(d, patch));
    return { siteId: id, theme: draft.theme };
  }));

  server.registerTool('update_site_info', {
    title: 'Nom et pied de page',
    description: 'Nom affiché du site et pied de page (texte, e-mail, téléphone publics) du brouillon.',
    inputSchema: { siteId, name: z.string().min(1).max(80).optional(), footer: z.object({ text: z.string().max(300).optional(), email: z.string().max(200).optional(), phone: z.string().max(40).optional() }).optional() },
    annotations: WRITE,
  }, ({ siteId: id, name, footer }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => setSiteInfo(d, { name, footer }));
    return draftResult(id);
  }));

  server.registerTool('add_page', {
    title: 'Ajouter une page',
    description: 'Ajoute une page vide au brouillon (puis add_section pour la remplir).',
    inputSchema: { siteId, path: z.string().min(1).max(80).describe('Ex. "a-propos"'), title: z.string().min(1).max(120) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, path, title }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => addPage(d, path, title));
    return draftResult(id);
  }));

  server.registerTool('remove_page', {
    title: 'Retirer une page',
    description: 'Retire une page (hors accueil) du brouillon.',
    inputSchema: { siteId, path: z.string().min(1).max(80) },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  }, ({ siteId: id, path }) => run('edit', async () => {
    await editDraft(deps.store, ws, id, (d) => removePage(d, path));
    return draftResult(id);
  }));

  // ─── Publication ──────────────────────────────────────────────────────────

  server.registerTool('publish_site', {
    title: 'Publier le site',
    description: 'Met le brouillon en ligne (nouvelle version visible immédiatement). Seulement avec l\'accord explicite de l\'utilisateur.',
    inputSchema: { siteId },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, ({ siteId: id }) => run('publish', async () => {
    const out = await publish(deps.store, ws, id);
    const d = await getSiteDetail(deps.store, ws, id);
    return { ...out, url: d.url };
  }));

  return server;
}
