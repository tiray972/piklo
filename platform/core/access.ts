/**
 * Espace client et espace agence sur le même projet Piklo.
 *
 * Un projet en libre-service appartient au client : son workspace Nexus et, dedans, l'utilisateur qui l'a créé
 * (`site.selfServe.ownerUserId`). Chaque personne a son propre compte Nexus ; l'agence (UGM) a le sien, dans son
 * workspace d'agence. Le client peut inviter l'agence, choisir ses permissions, les changer ou retirer l'accès :
 *  - lecture      : voir le projet, son brouillon, ses demandes ;
 *  - modification : + modifier le brouillon (sections, images, articles, biens) ;
 *  - publication  : + publier les modifications d'une page déjà débloquée.
 * Jamais pour l'agence : payer, acheter un domaine, connecter un domaine, le CRM, le pack, supprimer, archiver,
 * dupliquer, changer l'adresse ou gérer les accès. Le client valide seul les paiements et les achats de domaine.
 *
 * Deux niveaux (lot 13) :
 *  - le lien agence ↔ client (`links/<client>__<agence>`, voir `spaces.ts`) : une permission sur TOUTES les pages du
 *    client ;
 *  - le partage d'une page (`shares/<siteId>__<agence>`, Firestore `piklo_shares`) : exception pour cette page, qui
 *    l'emporte sur le lien, y compris « aucun accès ».
 * L'agence liste ses projets par une égalité simple (workspaceId), sans index composite. Tout est contrôlé côté
 * serveur : les routes passent par `siteAccess`, qui renvoie l'opérateur « délégué » (workspace du projet, droits
 * réduits).
 */
import { siteOf } from './sites';
import { PlatformError, type PlatformStore, type StoreReader } from './store';
import type { Site } from './types';
import { settingsFromEnv, type AgencyEntry } from './settings';
import type { Capability, Operator } from '../auth/nexus';
import { linkId, type ClientLink } from './spaces';

/** « aucun » : exception sur une page d'un client relié (l'agence ne la voit pas). */
export type SharePermission = 'lecture' | 'modification' | 'publication' | 'aucun';
export const SHARE_PERMISSIONS: Record<SharePermission, { label: string; capabilities: Capability[] }> = {
  lecture: { label: 'Lecture seule', capabilities: ['read'] },
  modification: { label: 'Modifier le brouillon', capabilities: ['read', 'edit'] },
  publication: { label: 'Modifier et publier', capabilities: ['read', 'edit', 'publish'] },
  aucun: { label: 'Aucun accès à cette page', capabilities: [] },
};

export interface Share {
  siteId: string;
  /** Workspace invité (agence). */
  workspaceId: string;
  workspaceName: string;
  /** Workspace propriétaire du projet. */
  ownerWorkspaceId: string;
  permission: SharePermission;
  grantedBy: string;
  grantedAt: string;
  updatedAt: string;
  /** page : partage de cette page ; espace : lien du client avec l'agence (toutes ses pages). */
  via?: 'page' | 'espace';
  /** Nom de l'espace du client (lien). */
  clientName?: string;
}

/** Accès venu du lien agence ↔ client, présenté comme un partage de la page. */
const fromLink = (link: ClientLink, site: Pick<Site, 'siteId' | 'workspaceId'>): Share => ({
  siteId: site.siteId, workspaceId: link.agencyWorkspaceId, workspaceName: link.agencyName, ownerWorkspaceId: site.workspaceId,
  permission: link.permission, grantedBy: link.createdBy, grantedAt: link.createdAt, updatedAt: link.updatedAt, via: 'espace', clientName: link.clientName,
});

export type Agency = AgencyEntry;

/**
 * Agences que le client peut inviter : les workspaces de l'agence déclarés dans les réglages de la plateforme
 * (`settingsNow().agencies`). Version « environnement seul » pour les tests et la compatibilité.
 */
export const agencyDirectory = (env: Record<string, string | undefined> = process.env): Agency[] => settingsFromEnv(env).agencies;

export const shareId = (siteId: string, workspaceId: string) => `${siteId}__${workspaceId}`;

/** Projet du client : seul son propriétaire (utilisateur Nexus, dans le workspace du projet) gère les accès. */
async function ownedProject(reader: StoreReader, op: Pick<Operator, 'userId' | 'workspaceId'>, siteId: string) {
  const site = await siteOf(reader, op.workspaceId, siteId);
  if (!site.selfServe) throw new PlatformError('INVALID', 'Le partage concerne les projets créés en libre-service.');
  if (site.selfServe.ownerUserId !== op.userId) throw new PlatformError('FORBIDDEN', 'Seul le propriétaire du projet gère les accès.');
  return site;
}

export async function listShares(reader: StoreReader, op: Pick<Operator, 'userId' | 'workspaceId'>, siteId: string) {
  const site = await siteOf(reader, op.workspaceId, siteId);
  const rows = (await reader.find<Share>('shares', 'siteId', siteId, 20)).filter((s) => s.siteId === siteId && s.ownerWorkspaceId === site.workspaceId);
  return rows.sort((a, b) => a.workspaceName.localeCompare(b.workspaceName));
}

/** Invite une agence (ou change ses permissions). */
export async function grantShare(store: PlatformStore, op: Pick<Operator, 'userId' | 'workspaceId' | 'label'>, siteId: string, input: { workspaceId: string; permission: string }, agencies: Agency[], now = new Date()) {
  const permission = input.permission as SharePermission;
  if (!SHARE_PERMISSIONS[permission]) throw new PlatformError('INVALID', 'Permission : lecture, modification, publication ou aucun');
  const agency = agencies.find((a) => a.workspaceId === input.workspaceId);
  if (!agency) throw new PlatformError('INVALID', 'Agence inconnue');
  if (agency.workspaceId === op.workspaceId) throw new PlatformError('INVALID', 'Ce projet appartient déjà à ce workspace');
  await store.transaction(async (tx) => {
    const site = await ownedProject(tx, op, siteId);
    const id = shareId(siteId, agency.workspaceId);
    const existing = await tx.get<Share>('shares', id);
    tx.set('shares', id, {
      siteId, workspaceId: agency.workspaceId, workspaceName: agency.name, ownerWorkspaceId: site.workspaceId, permission,
      grantedBy: op.userId, grantedAt: existing?.grantedAt ?? now.toISOString(), updatedAt: now.toISOString(),
    } satisfies Share as unknown as Record<string, unknown>);
    tx.set('events', `evt_share_${id}_${now.getTime()}`, { type: 'access.granted', at: now.toISOString(), workspaceId: site.workspaceId, siteId, data: { agency: agency.workspaceId, permission } });
  });
  return listShares(store, op, siteId);
}

/** Retire l'accès d'une agence : effet immédiat (chaque requête relit le partage). */
export async function revokeShare(store: PlatformStore, op: Pick<Operator, 'userId' | 'workspaceId'>, siteId: string, workspaceId: string, now = new Date()) {
  await store.transaction(async (tx) => {
    const site = await ownedProject(tx, op, siteId);
    const id = shareId(siteId, workspaceId);
    if (!(await tx.get<Share>('shares', id))) throw new PlatformError('NOT_FOUND', 'Aucun accès à retirer');
    tx.delete('shares', id);
    tx.set('events', `evt_unshare_${id}_${now.getTime()}`, { type: 'access.revoked', at: now.toISOString(), workspaceId: site.workspaceId, siteId, data: { agency: workspaceId } });
  });
  return listShares(store, op, siteId);
}

/**
 * Projets des clients visibles par un workspace (agence), en plus des siens : toutes les pages des clients reliés
 * (lien), plus les pages partagées une à une ; une exception « aucun accès » retire la page.
 */
export async function sharedWith(reader: StoreReader, workspaceId: string) {
  const [shares, links] = await Promise.all([
    reader.find<Share>('shares', 'workspaceId', workspaceId, 500),
    reader.find<ClientLink>('links', 'agencyWorkspaceId', workspaceId, 500),
  ]);
  const out = new Map<string, { share: Share; site: Site }>();
  const exceptions = new Set<string>();
  for (const share of shares) {
    const site = await reader.get<Site>('sites', share.siteId);
    if (!site || site.workspaceId !== share.ownerWorkspaceId || site.status === 'archived' || !site.selfServe) continue;
    exceptions.add(site.siteId);
    if (share.permission !== 'aucun') out.set(site.siteId, { share: { ...share, via: 'page' }, site });
  }
  for (const link of links.filter((l) => l.agencyWorkspaceId === workspaceId)) {
    const sites = await reader.find<Site>('sites', 'workspaceId', link.clientWorkspaceId, 200);
    for (const site of sites) {
      if (site.workspaceId !== link.clientWorkspaceId || !site.selfServe || site.status === 'archived' || exceptions.has(site.siteId)) continue;
      out.set(site.siteId, { share: fromLink(link, site), site });
    }
  }
  return Array.from(out.values()).sort((a, b) => (a.share.clientName ?? '').localeCompare(b.share.clientName ?? '') || a.site.draft.name.localeCompare(b.site.draft.name));
}

// ─── Contrôle d'accès des requêtes ──────────────────────────────────────────

/** Parties d'un projet réservées à son propriétaire (même en lecture pour crm, pack et agenda). */
const OWNER_WRITE = new Set(['', 'billing', 'domains', 'crm', 'pack', 'modules', 'activate', 'access', 'directory', 'agenda']);
const OWNER_READ = new Set(['crm', 'pack', 'agenda']);

export type SiteAccess =
  | { ok: true; operator: Operator; shared: Share | null }
  | { ok: false; status: 403 | 404; error: string };

/**
 * Droit d'un opérateur sur un projet, pour une capacité et une partie (`area` : segment de route après le siteId, ''
 * pour le projet lui-même, 'draft', 'billing'…). Renvoie l'opérateur effectif :
 *  - projet de son workspace : lui-même (une landing en libre-service n'est modifiable que par son propriétaire) ;
 *  - projet partagé : opérateur DÉLÉGUÉ (workspace du projet, capacités = rôle ∩ permission du partage), jamais
 *    pour les parties réservées au propriétaire ;
 *  - sinon : introuvable (on ne révèle pas l'existence du projet d'un autre client).
 */
export async function siteAccess(reader: StoreReader, op: Operator, siteId: string, need: Capability, area = ''): Promise<SiteAccess> {
  const site = /^[A-Za-z0-9_-]{3,64}$/.test(siteId) ? await reader.get<Site>('sites', siteId) : null;
  if (!site) return { ok: false, status: 404, error: 'Site introuvable' };
  if (site.workspaceId === op.workspaceId) {
    if (site.selfServe && site.selfServe.ownerUserId !== op.userId) {
      // Autre membre du workspace du client : lecture seule.
      if (need !== 'read') return { ok: false, status: 403, error: 'Seul le propriétaire de cette page peut la modifier, la payer ou lui connecter un domaine.' };
      return { ok: true, operator: { ...op, capabilities: op.capabilities.filter((c) => c === 'read') }, shared: null };
    }
    return { ok: true, operator: op, shared: null };
  }
  if (!site.selfServe) return { ok: false, status: 404, error: 'Site introuvable' };
  // Exception de la page d'abord, sinon lien du client avec cette agence.
  const pageShare = await reader.get<Share>('shares', shareId(siteId, op.workspaceId));
  let share: Share | null = pageShare && pageShare.ownerWorkspaceId === site.workspaceId ? { ...pageShare, via: 'page' } : null;
  if (!share) {
    const link = await reader.get<ClientLink>('links', linkId(site.workspaceId, op.workspaceId));
    if (link && link.clientWorkspaceId === site.workspaceId && link.agencyWorkspaceId === op.workspaceId) share = fromLink(link, site);
  }
  if (!share || share.permission === 'aucun') return { ok: false, status: 404, error: 'Site introuvable' };
  if (OWNER_READ.has(area) || (need !== 'read' && OWNER_WRITE.has(area))) return { ok: false, status: 403, error: 'Réservé au propriétaire du projet (paiements, domaines, réglages et accès).' };
  const allowed = SHARE_PERMISSIONS[share.permission]?.capabilities ?? [];
  const capabilities = op.capabilities.filter((c) => allowed.includes(c));
  if (!capabilities.includes(need)) return { ok: false, status: 403, error: `Accès « ${SHARE_PERMISSIONS[share.permission]?.label ?? 'lecture'} » accordé par le client : action non permise.` };
  return {
    ok: true, shared: share,
    operator: { ...op, workspaceId: site.workspaceId, workspaceName: null, capabilities, tier: 'libre', label: `${op.name} (${share.workspaceName})` },
  };
}
