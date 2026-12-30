/**
 * Serveur MCP de Piklo : une IA (Claude, ChatGPT…) crée des sites depuis un preset, modifie le brouillon (sections,
 * thème, pages) et publie — dans le workspace de l'opérateur, avec ses droits (lecture / édition / publication).
 * Un serveur est construit par requête (sans état). Annotations `readOnlyHint` sur CHAQUE outil (exigé par ChatGPT).
 */
import { demoShareUrl, isLocalUrl } from '../core/demo-link';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { can, type Capability, type Operator } from '../auth/nexus';
import { PlatformError, type PlatformStore } from '../core/store';
import { createSite, duplicateSite, editDraft, editDraftRev, enableModule, getSiteDetail, listInterests, listSites, publish, siteOf } from '../core/sites';
import { listLeads } from '../core/leads';
import { listDomains } from '../core/domains';
import { listProperties, saveProperty, setPropertyStatus } from '../core/properties';
import { listBookingServices } from '../core/booking';
import { listDemoTracking } from '../core/tracking';
import { appHosts } from '../core/hosts';
import { getArticle, listArticles, saveArticle, setArticleStatus } from '../core/articles';
import { addPage, addSection, diffSettings, duplicateSection, moveSection, removePage, removeSection, setSectionStyle, setSiteInfo, setTheme, updateSection } from '../core/editing';
import { applyLibraryEntry, insertFromLibrary, instancesOf, listLibrary, saveToLibrary, updateLibraryEntry } from '../core/library';
import { ADVANCED_KEYS, patchStyle, QUICK_KEYS, resolveStyle, STYLE_DOCS, STYLE_SCHEMA, VARIANT_STYLE } from '../core/style';
import { categoryOf, describeSchema, isSectionType, SECTION_CATEGORIES, SECTION_DEFAULTS, SECTION_DOCS, SECTION_SCHEMAS } from '../core/registry';
import { PRESETS } from '../presets';
import { DAYS } from '../core/hours';
import { REVIEW_SOURCES } from '../core/business';
import { createInputFrom } from '../input';
import { createProspectLandings } from '../prospect';
import { ownerDenial } from '../core/billing';
import { sharedWith, siteAccess, SHARE_PERMISSIONS } from '../core/access';
import { openSale, setClientOffer } from '../core/sale';
import { linkOrigin, offersOfAgency } from '../core/partner';
import { OFFER_IDS, OFFERS, offerPrice } from '../core/offers';
import type { Site } from '../core/types';

type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
const ok = (data: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const failure = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

class PermissionError extends Error {}

export interface McpDeps { store: PlatformStore; baseHost: string; /** Origine de l'application (adresses /s/<slug>). */ appOrigin?: string; /** API Nexus (services SimplyMeet). */ nexusBaseUrl?: string }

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
Présentation : list_sections / describe_section donnent les types, réglages et VALEURS AUTORISÉES (ne jamais en
inventer). update_section_style change seulement les clés données d'UNE section (null = retour au défaut) et renvoie
ce qui a changé ; ex. « 3 colonnes sur ordinateur, 1 sur mobile, angles adoucis, ombre légère » =
{ columns: 3, mobile: { columns: 1 }, corners: "arrondi", shadow: "douce" }. Le style du thème (update_theme style)
s'applique à toutes les sections. duplicate_section copie une section. Chaque réponse d'écriture donne previewUrl
(aperçu du brouillon, connexion requise) : le public ne change qu'avec publish_site.
Sections personnalisées : create_custom_section assemble des blocs connus (titre, texte, image, bouton, cartes, liste,
separateur) ; saveAs l'enregistre dans la bibliothèque DU SITE (id stable lib_…, version). update_library_section :
mode "version" (même modèle, version + 1, pages inchangées) ou "copie" (nouveau modèle) ; apply_library_update
recopie la dernière version dans les instances du brouillon. Aucun HTML, CSS ou script libre n'existe.
Prospection : create_prospect_landings crée en un appel une landing page de démonstration PAR PROSPECT (nom, ville,
accroche, services, téléphone, adresse, visuel d'accueil heroImage, présentation about), en ligne aussitôt, et renvoie pour chacun liveUrl et une phrase prête à coller dans
l'e-mail. Accroche courte et concrète tirée de ce que l'on sait du prospect (métier, ville, points forts) ; jamais de
chiffre, d'avis ou de référence inventés présentés comme réels. L'e-mail du prospect reste privé (jamais affiché).
Agences immobilières (preset « immobilier ») : la démo contient accueil, biens, page « L'agence » (histoire, équipe,
coordonnées, plan), page « Rendez-vous » (estimation, visite…), contact et blog ; les biens et les articles d'exemple
sont signalés comme tels. Démarchage type : « Voici le site que vous pourriez avoir avec nous » + liveUrl.
Beauté (presets « salon », « barbier », « ongles » pour les nail artists, « institut ») : réservation dès l'accueil, carte des prestations, réalisations.
Donne menu, hours, phone, whatsapp, reviews et photos quand tu les as : sans eux, la carte reste signalée comme un exemple
et les horaires, avis et chiffres d'exemple sont retirés de la page.
Vente (agence) : chaque démo porte la formule que le client paiera ; la réponse la donne dans « sale » (formule, prix, bouton
de paiement). Annonce-la à l'utilisateur avec les liens ; set_client_offer la change. Les pages déjà passées chez un client
restent accessibles par list_sites (champ client) : elles se modifient avec les droits que le client a donnés, jamais ses
paiements, ses domaines ni ses accès.
list_interests : qui a cliqué « Je veux ce site » sur une démo.
Blog : enable_blog active le blog natif d'un site (et ajoute une page « blog » au brouillon s'il n'en a pas) ;
save_article écrit un article en BROUILLON (texte simple : paragraphes séparés par une ligne vide, **gras**,
listes « - » ; aucune balise) ; publish_article le met en ligne, seulement avec l'accord de l'utilisateur.
Rendez-vous : la section « booking » (add_section) affiche une demande de créneau (motif, jour, moment) envoyée au CRM ;
avec simplymeetServiceId (id donné par list_booking_services), elle affiche les VRAIS créneaux SimplyMeet et réserve
ferme, acompte ou paiement compris (plage libre : bouton vers SimplyMeet) ; à publier ensuite. Même champ dans
« hero-booking » et, ligne par ligne, dans « service-menu » et « team-cards ». Sur une démo, l'envoi est simulé.
Biens (agences, module « property ») : list_properties, save_property (brouillon), set_property_status (en ligne,
retiré, archivé : seulement avec l'accord de l'utilisateur). N'invente ni prix, ni surface, ni adresse.
Suivi des landings : get_landing_tracking dit quelles démos ont été ouvertes (visites, dernière visite, « Je veux ce
site ») : utile pour savoir qui relancer en premier.
Libre-service (workspace client, get_context.tier = "libre") : create_site crée une landing en BROUILLON PRIVÉ (aucune
démo, aucune prospection). Elle se modifie et se prévisualise librement ; publish_site est refusé tant que le client
n'a pas payé : donne-lui le lien unlockUrl (« Débloquer et publier », prix affiché avant paiement). Une fois payée, elle
se modifie et se republie sans repayer. Seul le propriétaire de la page la modifie. Ne parle jamais de paiement à
sa place et n'invente aucun prix.
Textes en français, concrets, sans promesse invérifiable ni mention « conseil en investissement ».`;

type Handler = (...a: unknown[]) => unknown;
/** Parties réservées au client (siteAccess), par outil ; les autres outils touchent au brouillon. */
const TOOL_AREA: Record<string, string> = { duplicate_site: '', enable_blog: 'modules', list_booking_services: 'agenda', get_domains: 'domains' };

/**
 * `delegated` : outils reconstruits pour UNE page d'un client, avec l'opérateur délégué rendu par `siteAccess` (espace du
 * client, droits = rôle de l'agence ∩ permission donnée par le client).
 */
export function buildMcpServer(operator: Operator, deps: McpDeps, delegated?: Map<string, Handler>) {
  const server = new McpServer({ name: 'piklo', version: '0.8.0' }, { instructions: INSTRUCTIONS });
  const ws = operator.workspaceId;
  const selfServe = operator.tier === 'libre';
  // Landing en libre-service : tout outil d'écriture qui vise un site est réservé à son propriétaire.
  const register = server.registerTool.bind(server) as (...a: unknown[]) => unknown;
  type ToolDef = { inputSchema?: unknown; annotations?: { readOnlyHint?: boolean } };
  (server as unknown as { registerTool: (name: unknown, def: ToolDef, handler: (...a: unknown[]) => unknown) => unknown }).registerTool = (name, def, handler) =>
    delegated ? delegated.set(String(name), handler) : register(name, def, async (...args: unknown[]) => {
      const input = def.inputSchema ? args[0] as { siteId?: unknown } : undefined;
      if (typeof input?.siteId === 'string') {
        const target = await deps.store.get<Site>('sites', input.siteId).catch(() => null);
        // Page d'un client de l'agence : mêmes contrôles que le back-office, relus à chaque appel.
        if (target && target.workspaceId !== ws && operator.tier === 'agence' && name !== 'set_client_offer') {
          const access = await siteAccess(deps.store, operator, input.siteId, def.annotations?.readOnlyHint === false ? 'edit' : 'read', TOOL_AREA[String(name)] ?? 'draft');
          if (!access.ok) return failure(access.error);
          const tools = new Map<string, Handler>();
          buildMcpServer(access.operator, deps, tools);
          return tools.get(String(name))!(...args);
        }
        const denial = def.annotations?.readOnlyHint === false ? ownerDenial(target, operator) : null;
        if (denial) return failure(denial);
      }
      return handler(...args);
    });
  const need = (c: Capability) => { if (!can(operator, c)) throw new PermissionError(`Accès insuffisant : « ${c} » n'est pas accordé (rôle ${operator.role}${operator.via === 'oauth' ? ', portées de l\'autorisation' : ''}).`); };
  const run = async (c: Capability, fn: () => Promise<unknown>): Promise<ToolResult> => {
    try { need(c); return ok(await fn()); } catch (error) {
      if (error instanceof PermissionError || error instanceof PlatformError) return failure(error.message);
      console.error('[piklo:mcp]', error);
      return failure('Erreur interne du serveur.');
    }
  };
  const origin = (deps.appOrigin || `https://${deps.baseHost}`).replace(/\/$/, '');
  // Liens envoyés aux prospects et aux clients : adresse de l'agence (UGM) ; l'aperçu reste sur l'adresse connectée.
  const publicOrigin = linkOrigin(ws, origin);
  // Sans domaine de sites branché, l'adresse enregistrée ne s'ouvre qu'en local : donner le lien /s/ à la place.
  const reachable = (d: { url: string | null; slug: string }) => (d.url && isLocalUrl(d.url) ? `${publicOrigin}/s/${d.slug}` : d.url);
  const previewUrl = (siteId: string, path: string, sectionId?: string) => `${origin}/admin/sites/${siteId}/apercu/${path}${sectionId ? `#s=${sectionId}` : ''}`;
  const sectionOf = (content: { pages: Array<{ path: string; sections: Array<{ id: string; type: string; settings: Record<string, unknown>; style?: unknown }> }> }, path: string, id: string) =>
    content.pages.find((x) => x.path === path)?.sections.find((x) => x.id === id);
  const draftResult = async (siteId: string) => {
    const d = await getSiteDetail(deps.store, ws, siteId);
    return { siteId, url: reachable(d), unpublishedChanges: d.unpublishedChanges, draft: d.draft };
  };

  const siteId = z.string().min(3).max(64).describe('Identifiant du site (site_…), voir list_sites');
  const page = z.string().max(80).default('').describe('Chemin de la page sans « / » initial : "" = accueil, "contact"…');
  const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur #rrggbb');
  // Correctif de style : valeurs fermées ; null = retour au défaut de la clé.
  const styleShape = Object.fromEntries(Object.entries(STYLE_SCHEMA.shape).map(([k, v]) => [k, k === 'mobile'
    ? z.object({ columns: z.union([z.literal(1), z.literal(2)]).nullable().optional(), align: z.enum(['gauche', 'centre']).nullable().optional(), spacing: z.enum(['aucun', 'S', 'M', 'L']).nullable().optional() }).nullable().optional()
    : (v as z.ZodOptional<z.ZodTypeAny>).unwrap().nullable().optional()]));
  const styleInput = z.object(styleShape as z.ZodRawShape);

  // Vente par l'agence : formule que le client paiera, bouton de paiement de la démo.
  const offerIds = operator.tier === 'agence' ? offersOfAgency(ws) : [];
  const offerDoc = `Formule que le client paiera : ${offerIds.map((id) => `${id} = ${OFFERS[id].label}, ${offerPrice(id)}`).join(' ; ')} ; choix_client = grille Piklo au choix du client`;
  const offerParam = z.enum(['choix_client', ...OFFER_IDS] as [string, ...string[]]);
  const offerOf = (v?: string) => (v === undefined ? undefined : v === 'choix_client' ? null : v);
  const saleInput = {
    offer: offerParam.optional().describe(`Agence, démo seulement. ${offerDoc}. Absent : pour UGM, landing (une page, avec ou sans page de contact ou rendez-vous) ou vitrine (plusieurs pages)`),
    onlinePayment: z.boolean().optional().describe('Agence, démo seulement : bouton « Mettre ce site en ligne » sur la démo. Absent : ouvert pour UGM si les vrais paiements sont branchés'),
  };

  // ─── Lecture ──────────────────────────────────────────────────────────────

  server.registerTool('get_context', {
    title: 'Presets et sections',
    description: 'Presets métier disponibles, types de sections et leurs champs, domaine des sites. À appeler en premier.',
    annotations: READ,
  }, () => run('read', async () => ({
    workspaceId: ws, role: operator.role, capabilities: operator.capabilities, sitesDomain: deps.baseHost, tier: operator.tier ?? 'agence',
    presets: Object.values(PRESETS).map((p) => ({ id: p.id, label: p.label })),
    sections: Object.keys(SECTION_SCHEMAS).map((type) => ({ type, ...SECTION_DOCS[type as keyof typeof SECTION_DOCS] })),
  })));

  server.registerTool('list_sites', {
    title: 'Lister les sites',
    description: 'Sites du workspace : nom, adresse, état (démo, actif), version publiée, modifications non publiées. Agence : aussi les pages de ses clients (client = nom, access = droits donnés par le client, paid, offer).',
    annotations: READ,
  }, () => run('read', async () => {
    const own = await listSites(deps.store, ws);
    if (operator.tier !== 'agence') return own;
    const clients = (await sharedWith(deps.store, ws)).map(({ share, site }) => ({
      siteId: site.siteId, name: site.draft.name, slug: site.slug, client: share.clientName ?? null, access: SHARE_PERMISSIONS[share.permission].label,
      paid: Boolean(site.selfServe?.unlockedAt), offer: site.offer ?? null, ...(site.selfServe?.unlockedAt ? {} : { payUrl: `${publicOrigin}/admin/payer/${site.siteId}` }),
    }));
    return [...own, ...clients];
  }));

  server.registerTool('get_site', {
    title: 'Lire un site',
    description: 'Brouillon complet (pages, sections avec leurs id et réglages, thème), adresse et état de publication.',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', () => getSiteDetail(deps.store, ws, id)));

  // ─── Écriture (brouillon) ─────────────────────────────────────────────────

  server.registerTool('create_site', {
    title: 'Créer un site',
    description: 'Crée un site depuis un preset (métier), en ligne immédiatement à <slug>.<domaine>. kind "demo" : démo temporaire (14 j par défaut) avec bandeau, non indexée, formulaires simulés ; kind "site" : site actif. Client en libre-service : toujours une landing en brouillon privé (non publique avant paiement, voir unlockUrl).',
    inputSchema: {
      preset: z.string().describe('Identifiant du preset (voir get_context)'),
      name: z.string().min(1).max(80).describe('Nom du site / de l\'entreprise'),
      kind: z.enum(['demo', 'site']).default('demo'),
      colors: z.object({ primary: color.optional(), accent: color.optional(), background: color.optional(), text: color.optional() }).optional(),
      expiresInDays: z.number().int().min(1).max(90).optional().describe('Démo seulement'),
      accessCode: z.string().max(64).optional().describe('Démo seulement : code demandé pour ouvrir la page'),
      prospectRef: z.string().max(120).optional().describe('Démo seulement : e-mail ou référence CRM du prospect (privé, jamais affiché)'),
      ...saleInput,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ offer, onlinePayment, ...input }) => run('edit', async () => {
    const out = await createSite(deps.store, createInputFrom(input as Record<string, unknown>, operator, deps.baseHost));
    if (selfServe) return { ...out, url: null, private: true, previewUrl: previewUrl(out.siteId, ''), unlockUrl: `${origin}/admin/sites/${out.siteId}/publier` };
    // Démo : lien à envoyer au prospect, code d'accès inclus (les liens d'aperçu de l'admin ne s'ouvrent pas sans compte).
    const sale = out.status === 'demo' && operator.tier === 'agence' && can(operator, 'publish') ? await openSale(deps.store, operator, out.siteId, { offer: offerOf(offer), onlinePayment }) : undefined;
    return out.status === 'demo'
      ? { ...out, ...(sale ? { sale } : {}), shareUrl: demoShareUrl(`${publicOrigin}/s/${out.slug}`, typeof input.accessCode === 'string' ? input.accessCode.trim() || null : null), note: 'Envoyer shareUrl au prospect ; previewUrl et les liens /admin sont réservés à l\'agence.' }
      : out;
  }));

  server.registerTool('update_section', {
    title: 'Modifier une section',
    description: 'Fusionne des réglages dans une section du brouillon (les tableaux comme items sont remplacés en entier). Voir get_context pour les champs.',
    inputSchema: { siteId, page, sectionId: z.string().max(40), settings: z.record(z.unknown()).describe('Réglages à changer') },
    annotations: WRITE,
  }, ({ siteId: id, page: p, sectionId, settings }) => run('edit', async () => {
    let before: Record<string, unknown> = {};
    const out = await editDraftRev(deps.store, ws, id, (d) => { before = { ...(sectionOf(d, p, sectionId)?.settings || {}) }; return updateSection(d, p, sectionId, settings); });
    const after = sectionOf(out.draft, p, sectionId)?.settings || {};
    return { siteId: id, sectionId, changes: diffSettings(before, after), settings: after, rev: out.rev, previewUrl: previewUrl(id, p, sectionId), note: 'Brouillon seulement : publish_site pour mettre en ligne.' };
  }));

  server.registerTool('add_section', {
    title: 'Ajouter une section',
    description: 'Ajoute une section au brouillon (réglages par défaut complétés par settings) ; position 0 = en haut, absente = en bas.',
    inputSchema: { siteId, page, type: z.string().describe('Type de section (voir list_sections)'), settings: z.record(z.unknown()).optional(), position: z.number().int().min(0).optional(), style: styleInput.optional().describe('Présentation de cette section (voir list_sections)') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, type, settings, position, style }) => run('edit', async () => {
    let sectionId = '';
    const out = await editDraftRev(deps.store, ws, id, (d) => { const r = addSection(d, p, type, settings, position, style); sectionId = r.sectionId; return r.content; });
    const sec = sectionOf(out.draft, p, sectionId);
    return { siteId: id, sectionId, type, settings: sec?.settings, style: sec?.style ?? {}, rev: out.rev, previewUrl: previewUrl(id, p, sectionId) };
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
      style: styleInput.optional().describe('Style par défaut de TOUTES les sections (correctif partiel, null = défaut)'),
    },
    annotations: WRITE,
  }, ({ siteId: id, style, ...theme }) => run('edit', async () => {
    const patch = Object.fromEntries(Object.entries(theme).filter(([, v]) => v !== undefined));
    let changes: unknown[] = [];
    const out = await editDraftRev(deps.store, ws, id, (d) => {
      const next = setTheme(d, patch);
      if (style) {
        let r; try { r = patchStyle(next.theme.style, style); } catch (e) { throw new PlatformError('INVALID', (e as Error).message); }
        changes = r.changes;
        if (r.style) next.theme.style = r.style; else delete next.theme.style;
      }
      return next;
    });
    return { siteId: id, theme: out.draft.theme, styleChanges: changes, rev: out.rev, previewUrl: previewUrl(id, '') };
  }));

  server.registerTool('update_site_info', {
    title: 'Identité, coordonnées et mentions',
    description: 'Brouillon : nom du site, pied de page (texte, e-mail, téléphone), logo / icône / image de partage (https ou /m/… téléversée), description pour les moteurs de recherche, coordonnées et mentions légales (raison sociale, adresse, SIREN/SIRET, directeur de publication, WhatsApp → bouton flottant). Les pages /mentions-legales et /confidentialite sont générées à partir de ces champs. Chaîne vide = retirer le champ. N\'inventez aucune information légale : uniquement des faits fournis.',
    inputSchema: {
      siteId, name: z.string().min(1).max(80).optional(),
      footer: z.object({ text: z.string().max(300).optional(), email: z.string().max(200).optional(), phone: z.string().max(40).optional() }).optional(),
      brand: z.object({ logo: z.string().max(500).optional(), favicon: z.string().max(500).optional(), shareImage: z.string().max(500).optional() }).optional(),
      business: z.object({ legalName: z.string().max(120).optional(), address: z.string().max(200).optional(), siret: z.string().max(20).optional(), publisher: z.string().max(120).optional(), whatsapp: z.string().max(30).optional() }).optional(),
      seoDescription: z.string().max(300).optional(),
    },
    annotations: WRITE,
  }, ({ siteId: id, name, footer, brand, business, seoDescription }) => run('edit', async () => {
    const merge = <T extends Record<string, unknown>>(cur: T | undefined, patch: Record<string, string | undefined> | undefined) => {
      if (!patch) return cur;
      const next: Record<string, unknown> = { ...cur };
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) next[k] = v.trim() || undefined;
      return Object.values(next).some(Boolean) ? next as T : undefined;
    };
    await editDraft(deps.store, ws, id, (d) => {
      const out = setSiteInfo(d, { name, footer });
      return { ...out, brand: merge(out.brand, brand), business: merge(out.business, business),
        seo: seoDescription === undefined ? out.seo : (seoDescription.trim() ? { description: seoDescription.trim() } : undefined) };
    });
    return draftResult(id);
  }));

  server.registerTool('duplicate_site', {
    title: 'Dupliquer un site',
    description: 'Copie un site du workspace (pages, thème, modules, sections enregistrées ; ni articles, ni biens, ni demandes, ni domaines) sous un nouveau nom. Démo de 14 jours par défaut ; « site » (actif) demande la publication. Utile pour décliner une landing qui a bien marché vers un prospect du même métier.',
    inputSchema: { siteId, name: z.string().min(1).max(80), kind: z.enum(['demo', 'site']).default('demo') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ siteId: id, name, kind }) => run(kind === 'site' && !selfServe ? 'publish' : 'edit', async () => {
    const out = await duplicateSite(deps.store, ws, id, { name, kind: selfServe ? 'self' : kind, by: operator.label, ownerUserId: operator.userId, baseHost: deps.baseHost });
    if (selfServe) return { ...out, private: true, unlockUrl: `${origin}/admin/sites/${out.siteId}/publier` };
    return { ...out, liveUrl: `${origin}/s/${out.slug}` };
  }));

  server.registerTool('list_leads', {
    title: 'Demandes reçues',
    description: 'Demandes envoyées par les visiteurs d\'un site (contact, rendez-vous, bien, newsletter), avec leur état d\'envoi au CRM (sent, pending, simulated). Données personnelles : à n\'utiliser que pour le suivi commercial du site.',
    inputSchema: { siteId, limit: z.number().int().min(1).max(100).default(30) },
    annotations: READ,
  }, ({ siteId: id, limit }) => run('read', async () => (await listLeads(deps.store, ws, id)).slice(0, limit)
    .map((l) => ({ id: l.id, form: l.form, createdAt: l.createdAt, name: l.name, email: l.email, phone: l.phone, message: l.message, appointment: l.appointment, property: l.property?.title, status: l.status, lastError: l.lastError ?? null }))));

  server.registerTool('list_properties', {
    title: 'Biens du site',
    description: 'Biens (annonces) d\'un site immobilier : brouillon, en ligne ou archivés, avec prix, type, disponibilité et photos.',
    inputSchema: { siteId, status: z.enum(['draft', 'published', 'archived']).optional(), q: z.string().max(80).optional().describe('Recherche : titre, référence, quartier…') },
    annotations: READ,
  }, ({ siteId: id, status, q }) => run('read', async () => (await listProperties(deps.store, ws, id, { status, q })).slice(0, 100)));

  server.registerTool('save_property', {
    title: 'Créer ou modifier un bien',
    description: 'Crée un bien en BROUILLON (sans propertyId) ou modifie un bien existant (tous les champs sont renvoyés). Champs : title (obligatoire), transaction (sale | rent), rentPeriod (daily | weekly | monthly | yearly, location), price (entier), currency (EUR | AED | USD | GBP), priceOnRequest, propertyType (apartment | studio | villa | townhouse | penthouse | duplex | room | office | retail | land | other), bedrooms, bathrooms, size, sizeUnit (m2 | sqft), location { area, city, country }, summary (≤300), description (≤6000), images [{ url https ou /m/…, alt }], availability (available | reserved | rented | sold), reference, slug. Mise en ligne : set_property_status.',
    inputSchema: { siteId, propertyId: z.string().max(64).optional(), property: z.record(z.unknown()).describe('Champs du bien (voir la description)') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, propertyId, property }) => run('edit', async () => saveProperty(deps.store, ws, id, property, { propertyId, by: operator.label })));

  server.registerTool('set_property_status', {
    title: 'Mettre en ligne / retirer un bien',
    description: 'published = visible sur le site ; draft = retiré ; archived = archivé. Seulement avec l\'accord de l\'utilisateur.',
    inputSchema: { siteId, propertyId: z.string().min(3).max(64), status: z.enum(['published', 'draft', 'archived']) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, ({ siteId: id, propertyId, status }) => run('publish', async () => setPropertyStatus(deps.store, ws, id, propertyId, status)));

  server.registerTool('list_booking_services', {
    title: 'Agendas SimplyMeet',
    description: 'Services de réservation SimplyMeet actifs du workspace (id, nom, durée, prix, mode). L\'id se met dans simplymeetServiceId d\'une section « booking », « hero-booking », ou d\'une ligne de « service-menu » / « team-cards » pour afficher les vrais créneaux.',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', async () => {
    const site = await siteOf(deps.store, ws, id);
    if (!deps.nexusBaseUrl) throw new PlatformError('INVALID', 'CRM non configuré');
    return listBookingServices(site.workspaceId, { nexusBaseUrl: deps.nexusBaseUrl });
  }));

  server.registerTool('get_landing_tracking', {
    title: 'Suivi des landings',
    description: 'Démos du workspace avec leurs visites (nombre, première et dernière), les « Je veux ce site » et si le prospect est joignable. Les plus récemment ouvertes d\'abord.',
    inputSchema: {},
    annotations: READ,
  }, () => run('read', async () => (await listDemoTracking(deps.store, ws)).map((d) => ({ ...d, liveUrl: `${publicOrigin}/s/${d.slug}` }))));

  server.registerTool('get_domains', {
    title: 'Domaines du site',
    description: 'Adresses du site : adresse de la plateforme et domaines propres (état actif / en attente, enregistrements DNS à créer chez le registraire). L\'ajout et la vérification d\'un domaine se font dans Piklo : Réglages du site.',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', async () => ({ domains: await listDomains(deps.store, ws, id, { baseHost: deps.baseHost, appHosts: appHosts(), vercel: null }), settingsUrl: `${origin}/admin/sites/${id}/reglages` })));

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

  // ─── Bibliothèque de sections et présentation ─────────────────────────────

  server.registerTool('list_sections', {
    title: 'Bibliothèque de sections',
    description: 'Types de sections par famille (navigation, contenu, conversion, preuves, catalogue, contact), variantes, réglages de présentation (rapides, avancés, mobile) avec leurs valeurs autorisées ; avec siteId : sections enregistrées du site.',
    inputSchema: { siteId: siteId.optional() },
    annotations: READ,
  }, ({ siteId: id }) => run('read', async () => ({
    categories: Object.fromEntries(Object.entries(SECTION_CATEGORIES).map(([c, list]) => [c, list.map((t) => ({ type: t, label: SECTION_DOCS[t].label }))])),
    style: {
      order: 'thème du site (update_theme style) → variante de la section → réglages de la section (update_section_style)',
      quick: Object.fromEntries(QUICK_KEYS.map((k) => [k, STYLE_DOCS[k]])),
      advanced: Object.fromEntries(ADVANCED_KEYS.map((k) => [k, STYLE_DOCS[k]])),
      mobile: { columns: [1, 2], align: Object.keys(STYLE_DOCS.align.values), spacing: Object.keys(STYLE_DOCS.spacing.values) },
      variants: VARIANT_STYLE,
    },
    ...(id ? { library: (await listLibrary(deps.store, ws, id)).map((e) => ({ id: e.id, name: e.name, category: e.category, type: e.type, version: e.version })) } : {}),
  })));

  server.registerTool('describe_section', {
    title: 'Réglages d\'un type de section',
    description: 'Champs d\'un type de section : type, obligatoire, valeurs autorisées, bornes, défaut, exemple ; style de ses variantes.',
    inputSchema: { type: z.string().max(40) },
    annotations: READ,
  }, ({ type }) => run('read', async () => {
    if (!isSectionType(type)) throw new PlatformError('NOT_FOUND', `Type inconnu : ${type} (voir list_sections)`);
    return { type, label: SECTION_DOCS[type].label, category: categoryOf(type), summary: SECTION_DOCS[type].fields, settings: describeSchema(SECTION_SCHEMAS[type]).fields, example: SECTION_DEFAULTS[type], variantStyles: VARIANT_STYLE[type] ?? null };
  }));

  server.registerTool('update_section_style', {
    title: 'Présentation d\'une section',
    description: 'Change seulement les clés de style données d\'UNE section du brouillon (null = retour au défaut) ; les autres réglages et les autres sections ne bougent pas. Renvoie les changements (avant → après), le style effectif et l\'aperçu.',
    inputSchema: { siteId, page, sectionId: z.string().max(40), style: styleInput },
    annotations: WRITE,
  }, ({ siteId: id, page: p, sectionId, style }) => run('edit', async () => {
    let changes: unknown[] = []; let own: unknown = {};
    const out = await editDraftRev(deps.store, ws, id, (d) => { const r = setSectionStyle(d, p, sectionId, style as Record<string, unknown>); changes = r.changes; own = r.style; return r.content; });
    const sec = sectionOf(out.draft, p, sectionId)!;
    return { siteId: id, sectionId, changes, style: own, effective: resolveStyle(out.draft.theme.style, sec.type, sec.settings, sec.style as never), rev: out.rev, previewUrl: previewUrl(id, p, sectionId), note: 'Brouillon seulement : publish_site pour mettre en ligne.' };
  }));

  server.registerTool('duplicate_section', {
    title: 'Dupliquer une section',
    description: 'Copie une section juste en dessous (mêmes réglages et style, nouvel identifiant).',
    inputSchema: { siteId, page, sectionId: z.string().max(40) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, sectionId }) => run('edit', async () => {
    let copy = '';
    const out = await editDraftRev(deps.store, ws, id, (d) => { const r = duplicateSection(d, p, sectionId); copy = r.sectionId; return r.content; });
    return { siteId: id, sectionId: copy, copiedFrom: sectionId, rev: out.rev, previewUrl: previewUrl(id, p, copy) };
  }));

  const block = z.object({
    kind: z.enum(['titre', 'texte', 'image', 'bouton', 'cartes', 'liste', 'separateur']),
    text: z.string().max(3000).optional(), size: z.enum(['S', 'M', 'L']).optional(), src: z.string().max(500).optional(), alt: z.string().max(160).optional(),
    label: z.string().max(40).optional(), href: z.string().max(300).optional(), variant: z.enum(['plein', 'contour', 'lien']).optional(), icon: z.string().max(4).optional(),
    items: z.array(z.object({ title: z.string().max(80), text: z.string().max(400).optional(), image: z.string().max(500).optional(), icon: z.string().max(4).optional(), href: z.string().max(300).optional() })).max(12).optional(),
    col: z.union([z.literal(1), z.literal(2)]).optional(),
  });

  server.registerTool('create_custom_section', {
    title: 'Créer une section personnalisée',
    description: 'Assemble des blocs connus (titre, texte, image, bouton, cartes, liste, separateur) dans une mise en page (pile, centre, deux-colonnes), avec un style ; l\'insère dans le brouillon et, avec saveAs, l\'enregistre dans la bibliothèque du site (id stable, version 1).',
    inputSchema: {
      siteId, page, position: z.number().int().min(0).optional(), layout: z.enum(['pile', 'centre', 'deux-colonnes']).default('pile'),
      blocks: z.array(block).min(1).max(20), style: styleInput.optional(),
      saveAs: z.object({ name: z.string().min(1).max(80), category: z.string().max(40).optional() }).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, position, layout, blocks, style, saveAs }) => run('edit', async () => {
    let sectionId = '';
    const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    let st: Record<string, unknown> | undefined;
    if (style) { try { st = patchStyle(undefined, style as Record<string, unknown>).style as Record<string, unknown> | undefined; } catch (e) { throw new PlatformError('INVALID', (e as Error).message); } }
    let out = await editDraftRev(deps.store, ws, id, (d) => { const r = addSection(d, p, 'custom', { layout, blocks: blocks.map((b) => clean(b)) }, position, st); sectionId = r.sectionId; return r.content; });
    let entry = null;
    if (saveAs) { const r = await saveToLibrary(deps.store, ws, id, { name: saveAs.name, category: saveAs.category, from: { path: p, sectionId } }); entry = { id: r.entry.id, name: r.entry.name, version: r.entry.version }; out = { ...out, rev: r.rev }; }
    return { siteId: id, sectionId, library: entry, rev: out.rev, previewUrl: previewUrl(id, p, sectionId) };
  }));

  server.registerTool('list_library', {
    title: 'Sections enregistrées du site',
    description: 'Sections réutilisables du site (id, nom, famille, type, version) et pages qui les utilisent (avec leur version).',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', async () => {
    const site = await siteOf(deps.store, ws, id);
    return (site.library ?? []).map((e) => ({ id: e.id, name: e.name, category: e.category, type: e.type, version: e.version, updatedAt: e.updatedAt, instances: instancesOf(site.draft, e.id) }));
  }));

  server.registerTool('save_section_to_library', {
    title: 'Enregistrer une section réutilisable',
    description: 'Enregistre une section du brouillon dans la bibliothèque du site (id stable lib_…, version 1) ; la section devient une instance de ce modèle.',
    inputSchema: { siteId, page, sectionId: z.string().max(40), name: z.string().min(1).max(80), category: z.string().max(40).optional() },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, sectionId, name, category }) => run('edit', async () => {
    const r = await saveToLibrary(deps.store, ws, id, { name, category, from: { path: p, sectionId } });
    return { entry: { id: r.entry.id, name: r.entry.name, version: r.entry.version, type: r.entry.type }, rev: r.rev };
  }));

  server.registerTool('insert_library_section', {
    title: 'Insérer une section enregistrée',
    description: 'Insère une COPIE d\'une section enregistrée du site sur une page du brouillon (elle garde la référence du modèle et de sa version).',
    inputSchema: { siteId, page, libraryId: z.string().max(40), position: z.number().int().min(0).optional() },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, page: p, libraryId, position }) => run('edit', async () => {
    const r = await insertFromLibrary(deps.store, ws, id, { libraryId, path: p, position });
    return { siteId: id, sectionId: r.sectionId, rev: r.rev, previewUrl: previewUrl(id, p, r.sectionId) };
  }));

  server.registerTool('update_library_section', {
    title: 'Modifier une section enregistrée',
    description: 'Met à jour un modèle depuis une instance du brouillon. mode "version" : même id, version + 1, les pages gardent leur copie (apply_library_update pour les aligner) ; mode "copie" : nouveau modèle, l\'original ne change pas.',
    inputSchema: { siteId, libraryId: z.string().max(40), mode: z.enum(['version', 'copie']), page, sectionId: z.string().max(40), name: z.string().max(80).optional() },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ siteId: id, libraryId, mode, page: p, sectionId, name }) => run('edit', async () => {
    const r = await updateLibraryEntry(deps.store, ws, id, { libraryId, mode, from: { path: p, sectionId }, name });
    return { entry: { id: r.entry.id, name: r.entry.name, version: r.entry.version }, mode, rev: r.rev, note: mode === 'version' ? 'Les autres pages gardent leur copie : apply_library_update pour les mettre à jour (brouillon).' : 'Nouveau modèle ; l\'original est inchangé.' };
  }));

  server.registerTool('apply_library_update', {
    title: 'Mettre à jour les instances',
    description: 'Recopie la dernière version d\'une section enregistrée dans toutes ses instances du BROUILLON (le site public ne change qu\'à la publication).',
    inputSchema: { siteId, libraryId: z.string().max(40) },
    annotations: WRITE,
  }, ({ siteId: id, libraryId }) => run('edit', async () => {
    const r = await applyLibraryEntry(deps.store, ws, id, libraryId);
    return { updated: r.updated, rev: r.rev, previewUrl: previewUrl(id, r.updated[0]?.path ?? '') };
  }));

  server.registerTool('get_preview_link', {
    title: 'Lien d\'aperçu',
    description: 'Lien d\'aperçu du BROUILLON d\'une page (connexion à Piklo requise, non indexé ; #s=<section> pour arriver sur une section) et adresses publiques du site.',
    inputSchema: { siteId, page, sectionId: z.string().max(40).optional() },
    annotations: READ,
  }, ({ siteId: id, page: p, sectionId }) => run('read', async () => {
    const d = await getSiteDetail(deps.store, ws, id);
    return { previewUrl: previewUrl(id, p, sectionId), liveUrl: `${publicOrigin}/s/${d.slug}${p ? `/${p}` : ''}`, url: reachable(d), unpublishedChanges: d.unpublishedChanges, publishedVersion: d.publishedVersion };
  }));

  // ─── Prospection ──────────────────────────────────────────────────────────

  const prospect = z.object({
    company: z.string().min(1).max(80).describe('Nom de l\'entreprise prospectée (devient le nom du site)'),
    preset: z.string().max(40).optional().describe('Preset (voir get_context) ou métier en clair : « plombier », « coiffure », « restaurant »… ; vitrine par défaut'),
    city: z.string().max(60).optional(),
    contactName: z.string().max(60).optional().describe('Prénom/nom du contact : « Maquette préparée pour … »'),
    email: z.string().max(120).optional().describe('E-mail du prospect : gardé côté serveur, jamais affiché'),
    prospectRef: z.string().max(120).optional().describe('Référence CRM (sinon l\'e-mail)'),
    headline: z.string().max(120).optional().describe('Titre du bandeau d\'accueil'),
    subtitle: z.string().max(300).optional(),
    services: z.array(z.string().max(80)).max(12).optional().describe('Services du prospect (remplacent ceux du modèle)'),
    phone: z.string().max(40).optional().describe('Téléphone public du prospect'),
    address: z.string().max(200).optional(),
    colors: z.object({ primary: color.optional(), accent: color.optional(), background: color.optional(), text: color.optional() }).optional(),
    heroImage: z.string().max(500).optional().describe('Visuel d\'accueil https (photo de l\'agence, d\'un bien, de la vitrine) : remplace la photo du modèle'),
    about: z.string().max(600).optional().describe('Présentation du prospect (page « L\'agence » / « Notre histoire ») : uniquement des faits connus'),
    menu: z.array(z.object({ category: z.string().max(40).optional(), title: z.string().min(1).max(80), text: z.string().max(240).optional(), duration: z.string().max(30).optional(), price: z.string().max(30).optional() })).max(60).optional().describe('Vraie carte du prospect (catégorie, prestation, durée « 45 min », prix « 45 € ») : remplace les prestations d\'exemple'),
    hours: z.object(Object.fromEntries(DAYS.map((d) => [d, z.string().max(80).optional()])) as Record<(typeof DAYS)[number], z.ZodOptional<z.ZodString>>).optional().describe('Vrais horaires par jour : « 9:00-12:00, 14:00-19:00 » ou « fermé » ; un jour absent = fermé'),
    whatsapp: z.string().max(30).optional().describe('Numéro WhatsApp public (sinon le téléphone, si c\'est un mobile)'),
    instagram: z.string().max(300).optional().describe('Adresse https du compte Instagram'),
    reviews: z.object({ source: z.enum(REVIEW_SOURCES).optional(), rating: z.number().min(1).max(5).optional(), count: z.number().int().min(1).optional(), url: z.string().max(300) }).optional().describe('Note publique RÉELLE et lien https de la fiche (Google, Planity…) ; ne jamais estimer ni recopier des avis'),
    photos: z.array(z.string().max(500)).max(40).optional().describe('Photos https du prospect, fournies ou autorisées par lui (la première sert d\'accueil sans heroImage)'),
    accessCode: z.string().max(64).optional(),
    expiresInDays: z.number().int().min(1).max(90).optional().describe('30 jours par défaut'),
  });

  server.registerTool('create_prospect_landings', {
    title: 'Landing pages de prospection',
    description: 'Crée 1 à 20 démos personnalisées (une par prospect), en ligne aussitôt (non indexées, formulaires simulés, bouton « Je veux ce site »). Renvoie liveUrl (/s/<slug>) et emailLine à coller dans l\'e-mail. publish=false : personnalisation laissée en brouillon.',
    inputSchema: { prospects: z.array(prospect).min(1).max(20), publish: z.boolean().default(true), ...saleInput },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, ({ prospects, publish: pub, offer, onlinePayment }) => run('edit', async () => {
    if (selfServe) throw new PermissionError('Prospection réservée à l\'agence.');
    return createProspectLandings(
    { store: deps.store, operator, baseHost: deps.baseHost, appOrigin: deps.appOrigin || `https://${deps.baseHost}` }, prospects, { publish: pub, offer: offerOf(offer), onlinePayment },
    );
  }));

  server.registerTool('set_client_offer', {
    title: 'Formule du client',
    description: `Agence : fixe la formule que le client paiera, sur une démo ou sur la page d'un client pas encore payée (accès « Modifier et publier »). ${offerDoc}. Ne change jamais un abonnement déjà payé. Confirmer le prix avec l'utilisateur avant l'appel.`,
    inputSchema: { siteId, offer: offerParam, onlinePayment: saleInput.onlinePayment },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ siteId: id, offer, onlinePayment }) => run('publish', async () => {
    const own = (await deps.store.get<Site>('sites', id))?.workspaceId === ws;
    return own ? openSale(deps.store, operator, id, { offer: offerOf(offer), onlinePayment, keepPayment: onlinePayment === undefined }) : setClientOffer(deps.store, operator, id, offerOf(offer));
  }));

  server.registerTool('list_interests', {
    title: 'Intérêts sur une démo',
    description: 'Personnes qui ont cliqué « Je veux ce site » sur une démo (nom, e-mail, message, date), les plus récentes d\'abord.',
    inputSchema: { siteId },
    annotations: READ,
  }, ({ siteId: id }) => run('read', () => listInterests(deps.store, ws, id)));

  // ─── Blog natif ───────────────────────────────────────────────────────────

  server.registerTool('enable_blog', {
    title: 'Activer le blog',
    description: 'Active le blog natif du site (articles écrits dans Piklo). Ajoute au BROUILLON une page /blog avec la liste des articles si le site n\'en a pas (à publier ensuite).',
    inputSchema: { siteId },
    annotations: WRITE,
  }, ({ siteId: id }) => run('publish', () => enableModule(deps.store, ws, id, 'blog')));

  server.registerTool('list_articles', {
    title: 'Articles du blog',
    description: 'Articles du site (brouillons, publiés, archivés) : id, titre, adresse, statut, dates.',
    inputSchema: { siteId, status: z.enum(['draft', 'published', 'archived']).optional() },
    annotations: READ,
  }, ({ siteId: id, status }) => run('read', async () => (await listArticles(deps.store, ws, id, { status })).map(({ body: _b, createdBy: _c, ...a }) => a)));

  server.registerTool('get_article', {
    title: 'Lire un article',
    description: 'Article complet (texte compris).',
    inputSchema: { siteId, articleId: z.string().min(3).max(64) },
    annotations: READ,
  }, ({ siteId: id, articleId }) => run('read', () => getArticle(deps.store, ws, id, articleId)));

  server.registerTool('save_article', {
    title: 'Écrire un article',
    description: 'Crée (sans articleId) ou modifie un article en BROUILLON. body : texte simple (paragraphes séparés par une ligne vide, **gras**, listes « - »), 20 à 20 000 caractères. image : https (facultatif). Bloc sur une ligne isolée entre paragraphes : [[PIKLO:lampe]], [[PIKLO:sculpture]] ou [[PIKLO:https://example.org/objet.glb]] (2 max). Renvoie previewUrl après publication de l\'article.',
    inputSchema: {
      siteId, articleId: z.string().min(3).max(64).optional(),
      title: z.string().min(3).max(140), excerpt: z.string().max(300).optional().describe('Résumé (sinon début du texte)'),
      body: z.string().min(20).max(20_000), slug: z.string().max(80).optional(),
      image: z.string().max(500).optional(), imageAlt: z.string().max(160).optional(),
    },
    annotations: WRITE,
  }, ({ siteId: id, articleId, ...input }) => run('edit', async () => {
    const a = await saveArticle(deps.store, ws, id, input, { articleId, by: operator.userId });
    const d = await getSiteDetail(deps.store, ws, id);
    return { id: a.id, slug: a.slug, status: a.status, liveUrlOncePublished: `${origin}/s/${d.slug}/blog/${a.slug}`, note: a.status === 'published' ? 'Article déjà publié : la modification est en ligne.' : 'Brouillon : publish_article pour le mettre en ligne.' };
  }));

  server.registerTool('publish_article', {
    title: 'Publier / retirer un article',
    description: 'status "published" : met l\'article en ligne (accord de l\'utilisateur requis) ; "draft" : le retire ; "archived" : l\'archive.',
    inputSchema: { siteId, articleId: z.string().min(3).max(64), status: z.enum(['published', 'draft', 'archived']).default('published') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, ({ siteId: id, articleId, status }) => run('publish', async () => {
    const out = await setArticleStatus(deps.store, ws, id, articleId, status);
    const d = await getSiteDetail(deps.store, ws, id);
    return { ...out, liveUrl: `${origin}/s/${d.slug}/blog/${out.slug}` };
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
    return { ...out, url: reachable(d) };
  }));

  return server;
}
