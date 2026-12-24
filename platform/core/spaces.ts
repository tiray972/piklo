/**
 * Espaces client, agence et plateforme (lot 13, temps 1).
 *
 * Trois sortes d'espaces, chacun un workspace Nexus indépendant (les comptes, membres et rôles restent dans Nexus) :
 *  - client : possède ses pages, les paie, garde tout s'il change d'agence ou s'en sépare ;
 *  - agence : UGM et toute agence validée par la plateforme ; travaille pour plusieurs clients ;
 *  - plateforme : workspaces de départ (PIKLO_ALLOWED_WORKSPACES) ; règle les prix et valide les agences.
 *
 * Le lien agence ↔ client se fait PAR CLIENT (document `links/<client>__<agence>`, Firestore `piklo_links`) : une
 * permission par défaut sur toutes les pages du client ; un partage page par page (`shares`) reste possible comme
 * exception, y compris « aucun accès ». Le lien part de l'un ou l'autre côté :
 *  - le client choisit son agence : effet immédiat ;
 *  - l'agence envoie une invitation (lien à usage unique) que le client accepte, avec ou sans page à reprendre
 *    (« Transférer au client » : la démo passe dans l'espace du client, en brouillon privé, puis « Payer et publier »).
 * Chacun peut couper le lien à tout moment ; les pages restent au client.
 *
 * Un client relié à une agence entre dans Piklo même si le libre-service public est fermé (`workspaceTierOf`).
 */
import { createHash, randomBytes } from 'node:crypto';
import { siteOf } from './sites';
import { demoOffer } from './partner';
import { PlatformError, siteCol, type PlatformStore, type StoreReader, type StoreTx } from './store';
import type { Demo, Site } from './types';
import { SHARE_PERMISSIONS, type Agency, type Share, type SharePermission } from './access';
import { canEditSettings, clearSettingsCache, readSettings, tierOf, type PlatformSettings, SETTINGS_ID } from './settings';
import type { Operator, Tier } from '../auth/nexus';

type Env = Record<string, string | undefined>;
/** Permission d'un lien (toutes les pages du client) : jamais « aucun ». */
export type LinkPermission = Exclude<SharePermission, 'aucun'>;
const LINK_PERMISSIONS: LinkPermission[] = ['lecture', 'modification', 'publication'];

export interface ClientLink {
  clientWorkspaceId: string;
  clientName: string;
  agencyWorkspaceId: string;
  agencyName: string;
  permission: LinkPermission;
  /** Qui a créé le lien : le client (choix de son agence) ou l'agence (invitation acceptée par le client). */
  initiatedBy: 'client' | 'agence';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type InviteKind = 'client' | 'transfer';
export interface Invite {
  id: string;
  kind: InviteKind;
  agencyWorkspaceId: string;
  agencyName: string;
  /** Transfert : page de l'agence reprise par le client. */
  siteId: string | null;
  siteName: string | null;
  permission: LinkPermission;
  /** Destinataire indiqué par l'agence (rappel ; le lien n'est pas nominatif). */
  email: string | null;
  status: 'pending' | 'accepted' | 'canceled';
  createdBy: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string;
  acceptedWorkspaceId?: string;
  /** Fiche prospect de la démo transférée : reste côté agence (jamais copiée chez le client). */
  prospect?: Demo['prospect'] | null;
  prospectRef?: string | null;
}

export interface AgencyRequest {
  workspaceId: string;
  workspaceName: string;
  name: string;
  message: string;
  contactName: string;
  contactEmail: string | null;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  createdAt: string;
  updatedAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export const linkId = (clientWorkspaceId: string, agencyWorkspaceId: string) => `${clientWorkspaceId}__${agencyWorkspaceId}`;
const INVITE_DAYS = 14;
const TOKEN = /^pkinv_[a-f0-9]{48}$/;
const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const inviteIdOf = (token: string) => `inv_${sha(token).slice(0, 40)}`;
const iso = (d: Date) => d.toISOString();
const evt = (tx: StoreTx, type: string, workspaceId: string, siteId: string | null, data: Record<string, string | number | boolean | null>, now: Date) =>
  tx.set('events', `evt_${type.replace('.', '_')}_${randomBytes(6).toString('hex')}`, { type, at: iso(now), workspaceId, siteId: siteId ?? '', data });

const isPermission = (p: unknown): p is LinkPermission => LINK_PERMISSIONS.includes(p as LinkPermission);
const spaceName = (op: Pick<Operator, 'workspaceName' | 'name' | 'workspaceId'>) => (op.workspaceName || op.name || op.workspaceId).slice(0, 100);

/** Gérer les liens et accepter une invitation : propriétaire ou admin du workspace (Nexus), jamais un assistant IA. */
export const canManageSpace = (op: Pick<Operator, 'role' | 'via'>) => op.via === 'nexus' && (op.role === 'owner' || op.role === 'admin');
const assertManager = (op: Pick<Operator, 'role' | 'via'>) => {
  if (!canManageSpace(op)) throw new PlatformError('FORBIDDEN', 'Réservé au propriétaire ou à un admin de l\'espace.');
};
const assertAgency = (op: Pick<Operator, 'role' | 'via' | 'tier'>) => {
  assertManager(op);
  if (op.tier !== 'agence') throw new PlatformError('FORBIDDEN', 'Réservé aux agences.');
};

// ─── Niveau d'un workspace ──────────────────────────────────────────────────

/** Niveau d'après les réglages ; à défaut, un client relié à une agence, ou qui a déjà ses pages, entre en « libre » (libre-service fermé). */
export async function workspaceTierOf(reader: StoreReader, settings: Pick<PlatformSettings, 'selfServe' | 'agencies'>, workspaceId: string): Promise<Tier | null> {
  const tier = tierOf(settings, workspaceId);
  if (tier) return tier;
  if ((await reader.find('links', 'clientWorkspaceId', workspaceId, 1)).length) return 'libre';
  // Déjà client : refermer l'inscription (ou retirer son agence) ne le met jamais dehors de ses propres pages.
  return (await reader.find<Site>('sites', 'workspaceId', workspaceId, 50)).some((s) => s.selfServe) ? 'libre' : null;
}

// ─── Liens agence ↔ client ──────────────────────────────────────────────────

const byName = <T extends { agencyName?: string; clientName?: string }>(key: 'agencyName' | 'clientName') => (a: T, b: T) => String(a[key]).localeCompare(String(b[key]));

/** Agences du client (côté client). */
export async function agenciesOfClient(reader: StoreReader, clientWorkspaceId: string) {
  return (await reader.find<ClientLink>('links', 'clientWorkspaceId', clientWorkspaceId, 20)).filter((l) => l.clientWorkspaceId === clientWorkspaceId).sort(byName('agencyName'));
}

/** Clients de l'agence (côté agence), avec leur nombre de pages. */
export async function clientsOfAgency(reader: StoreReader, agencyWorkspaceId: string) {
  const links = (await reader.find<ClientLink>('links', 'agencyWorkspaceId', agencyWorkspaceId, 500)).filter((l) => l.agencyWorkspaceId === agencyWorkspaceId);
  return Promise.all(links.sort(byName('clientName')).map(async (link) => {
    const sites = (await reader.find<Site>('sites', 'workspaceId', link.clientWorkspaceId, 200)).filter((s) => s.selfServe && s.status !== 'archived');
    return { ...link, pages: sites.length, unpaid: sites.filter((s) => !s.selfServe?.unlockedAt).length };
  }));
}

/** Le client confie son espace à une agence (ou change la permission) : effet immédiat. */
export async function linkAgency(store: PlatformStore, op: Operator, input: { agencyWorkspaceId: string; permission: string }, agencies: Agency[], now = new Date()) {
  assertManager(op);
  if (!isPermission(input.permission)) throw new PlatformError('INVALID', 'Permission : lecture, modification ou publication');
  const agency = agencies.find((a) => a.workspaceId === input.agencyWorkspaceId);
  if (!agency) throw new PlatformError('INVALID', 'Agence inconnue');
  if (agency.workspaceId === op.workspaceId) throw new PlatformError('INVALID', 'C\'est votre propre espace.');
  await store.transaction(async (tx) => {
    const id = linkId(op.workspaceId, agency.workspaceId);
    const existing = await tx.get<ClientLink>('links', id);
    const link: ClientLink = {
      clientWorkspaceId: op.workspaceId, clientName: existing?.clientName ?? spaceName(op), agencyWorkspaceId: agency.workspaceId, agencyName: agency.name,
      permission: input.permission as LinkPermission, initiatedBy: existing?.initiatedBy ?? 'client', createdBy: existing?.createdBy ?? op.userId,
      createdAt: existing?.createdAt ?? iso(now), updatedAt: iso(now),
    };
    tx.set('links', id, link as unknown as Record<string, unknown>);
    evt(tx, existing ? 'link.updated' : 'link.created', op.workspaceId, null, { agency: agency.workspaceId, permission: link.permission, by: 'client' }, now);
  });
  return agenciesOfClient(store, op.workspaceId);
}

/** Supprime le lien ET les accès page par page de cette agence chez ce client. */
async function cutLink(store: PlatformStore, clientWorkspaceId: string, agencyWorkspaceId: string, by: 'client' | 'agence', now: Date) {
  const shares = (await store.find<Share>('shares', 'workspaceId', agencyWorkspaceId, 500)).filter((s) => s.ownerWorkspaceId === clientWorkspaceId);
  await store.transaction(async (tx) => {
    const id = linkId(clientWorkspaceId, agencyWorkspaceId);
    const existing = await tx.get<ClientLink>('links', id);
    if (!existing && !shares.length) throw new PlatformError('NOT_FOUND', 'Aucun lien à retirer');
    tx.delete('links', id);
    for (const s of shares) tx.delete('shares', `${s.siteId}__${agencyWorkspaceId}`);
    evt(tx, 'link.removed', clientWorkspaceId, null, { agency: agencyWorkspaceId, by }, now);
  });
}

/** Le client retire son agence : plus aucun accès à ses pages ; elles restent à lui, en ligne si elles l'étaient. */
export async function unlinkAgency(store: PlatformStore, op: Operator, agencyWorkspaceId: string, now = new Date()) {
  assertManager(op);
  await cutLink(store, op.workspaceId, agencyWorkspaceId, 'client', now);
  return agenciesOfClient(store, op.workspaceId);
}

/** L'agence cesse de suivre un client. */
export async function dropClient(store: PlatformStore, op: Operator, clientWorkspaceId: string, now = new Date()) {
  assertAgency(op);
  await cutLink(store, clientWorkspaceId, op.workspaceId, 'agence', now);
  return clientsOfAgency(store, op.workspaceId);
}

// ─── Invitations de l'agence (client, transfert d'une page) ─────────────────

export interface InviteView {
  kind: InviteKind; agencyName: string; siteName: string | null; permission: LinkPermission; permissionLabel: string;
  status: Invite['status'] | 'expired'; expiresAt: string;
}
const viewOf = (inv: Invite, now: Date): InviteView => ({
  kind: inv.kind, agencyName: inv.agencyName, siteName: inv.siteName, permission: inv.permission, permissionLabel: SHARE_PERMISSIONS[inv.permission].label,
  status: inv.status === 'pending' && Date.parse(inv.expiresAt) <= now.getTime() ? 'expired' : inv.status, expiresAt: inv.expiresAt,
});

/** Invitations en attente de l'agence (sans le jeton, jamais stocké en clair). */
export async function pendingInvites(reader: StoreReader, agencyWorkspaceId: string, now = new Date()) {
  const rows = (await reader.find<Invite>('invites', 'agencyWorkspaceId', agencyWorkspaceId, 200))
    .filter((i) => i.agencyWorkspaceId === agencyWorkspaceId && i.status === 'pending' && Date.parse(i.expiresAt) > now.getTime());
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((i) => ({ id: i.id, kind: i.kind, siteId: i.siteId, siteName: i.siteName, email: i.email, permission: i.permission, createdAt: i.createdAt, expiresAt: i.expiresAt }));
}

/**
 * L'agence invite un client (`client`) ou lui transfère une page (`transfer`, démo ou site de l'agence). Renvoie le
 * jeton une seule fois : l'agence envoie le lien `/admin/rejoindre/<jeton>` (copie ou e-mail).
 */
export async function createInvite(store: PlatformStore, op: Operator, input: { kind: string; siteId?: string | null; permission: string; email?: string | null }, agencies: Agency[], now = new Date()) {
  assertAgency(op);
  const kind = input.kind === 'transfer' ? 'transfer' : input.kind === 'client' ? 'client' : null;
  if (!kind) throw new PlatformError('INVALID', 'Invitation : client ou transfer');
  if (!isPermission(input.permission)) throw new PlatformError('INVALID', 'Permission gardée par l\'agence : lecture, modification ou publication');
  const email = input.email ? String(input.email).trim().toLowerCase().slice(0, 200) : null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new PlatformError('INVALID', 'E-mail du client invalide');
  const token = `pkinv_${randomBytes(24).toString('hex')}`;
  const id = inviteIdOf(token);
  const agencyName = agencies.find((a) => a.workspaceId === op.workspaceId)?.name ?? spaceName(op);
  await store.transaction(async (tx) => {
    let site: Site | null = null;
    let previous: Invite[] = [];
    if (kind === 'transfer') {
      site = await siteOf(tx, op.workspaceId, String(input.siteId ?? ''));
      if (site.selfServe) throw new PlatformError('CONFLICT', 'Cette page appartient déjà à un client.');
      if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Restaurez d\'abord ce site.');
      previous = (await tx.find<Invite>('invites', 'siteId', site.siteId, 20)).filter((i) => i.status === 'pending');
    }
    // Un seul transfert en attente par page : le nouveau lien remplace l'ancien.
    for (const p of previous) tx.set('invites', p.id, { ...p, status: 'canceled' } as unknown as Record<string, unknown>);
    const invite: Invite = {
      id, kind, agencyWorkspaceId: op.workspaceId, agencyName, siteId: site?.siteId ?? null, siteName: site?.draft.name ?? null,
      permission: input.permission as LinkPermission, email, status: 'pending', createdBy: op.userId, createdByName: op.name,
      createdAt: iso(now), expiresAt: iso(new Date(now.getTime() + INVITE_DAYS * 86_400_000)),
    };
    tx.set('invites', id, invite as unknown as Record<string, unknown>);
    evt(tx, 'invite.created', op.workspaceId, invite.siteId, { kind, permission: invite.permission }, now);
  });
  return { token, path: `/admin/rejoindre/${token}`, invites: await pendingInvites(store, op.workspaceId, now) };
}

export async function cancelInvite(store: PlatformStore, op: Operator, inviteId: string, now = new Date()) {
  assertAgency(op);
  await store.transaction(async (tx) => {
    const inv = /^inv_[a-f0-9]{40}$/.test(inviteId) ? await tx.get<Invite>('invites', inviteId) : null;
    if (!inv || inv.agencyWorkspaceId !== op.workspaceId) throw new PlatformError('NOT_FOUND', 'Invitation introuvable');
    if (inv.status !== 'pending') throw new PlatformError('CONFLICT', 'Invitation déjà utilisée ou annulée');
    tx.set('invites', inv.id, { ...inv, status: 'canceled' } as unknown as Record<string, unknown>);
  });
  return pendingInvites(store, op.workspaceId, now);
}

/**
 * « Mettre ce site en ligne » depuis une démo dont l'agence a ouvert le paiement en ligne : lien de transfert créé au
 * nom de l'agence (permission choisie par elle), sans action de sa part. Le prospect crée son compte (ou se connecte),
 * accepte, la page passe à son nom en brouillon privé puis il paie (« Payer et publier »). Démo active et visible
 * seulement (l'appelant a déjà vérifié le code d'accès) ; 10 liens par démo et par 24 h au plus.
 */
export async function startDemoActivation(store: PlatformStore, siteId: string, agencies: Agency[], now = new Date()) {
  const token = `pkinv_${randomBytes(24).toString('hex')}`;
  const id = inviteIdOf(token);
  const agencyWorkspaceId = await store.transaction(async (tx) => {
    const site = await tx.get<Site>('sites', siteId);
    const demo = site && site.status === 'demo' ? await tx.get<Demo>('demos', siteId) : null;
    if (!site || !demo || demo.archivedAt || Date.parse(demo.expiresAt) <= now.getTime() || !demo.checkout?.enabled) {
      throw new PlatformError('NOT_FOUND', 'Cette démo ne peut pas être mise en ligne en ligne directe : contactez l\'agence.');
    }
    const recent = await tx.find<Invite>('invites', 'siteId', siteId, 50);
    if (recent.filter((i) => Date.parse(i.createdAt) > now.getTime() - 86_400_000).length >= 10) {
      throw new PlatformError('CONFLICT', 'Trop de demandes pour cette démo aujourd\'hui : réessayez demain ou contactez l\'agence.');
    }
    // Un seul transfert en attente par page : le nouveau lien remplace l'ancien (comme « Transférer au client »).
    for (const p of recent.filter((i) => i.status === 'pending')) tx.set('invites', p.id, { ...p, status: 'canceled' } as unknown as Record<string, unknown>);
    const invite: Invite = {
      id, kind: 'transfer', agencyWorkspaceId: site.workspaceId,
      agencyName: agencies.find((a) => a.workspaceId === site.workspaceId)?.name ?? (demo.checkout.byName || 'Votre agence'),
      siteId, siteName: site.draft.name, permission: demo.checkout.permission, email: null, status: 'pending',
      createdBy: demo.checkout.by, createdByName: 'Lien de la démo', createdAt: iso(now), expiresAt: iso(new Date(now.getTime() + INVITE_DAYS * 86_400_000)),
    };
    tx.set('invites', id, invite as unknown as Record<string, unknown>);
    evt(tx, 'demo.activation', site.workspaceId, siteId, { permission: invite.permission }, now);
    return site.workspaceId;
  });
  return { token, path: `/admin/rejoindre/${token}`, agencyWorkspaceId };
}

/** Invitation d'après son jeton (page publique d'acceptation) : nom de l'agence, page, droits ; rien d'autre. */
export async function inviteByToken(reader: StoreReader, token: string, now = new Date()): Promise<(InviteView & { agencyWorkspaceId: string }) | null> {
  if (!TOKEN.test(token)) return null;
  const inv = await reader.get<Invite>('invites', inviteIdOf(token));
  return inv ? { ...viewOf(inv, now), agencyWorkspaceId: inv.agencyWorkspaceId } : null;
}

/**
 * Le client accepte : lien agence ↔ client créé (permission proposée par l'agence, modifiable ensuite par le client)
 * et, pour un transfert, la page passe dans SON espace : propriétaire = lui, brouillon privé jusqu'au paiement, démo
 * close (la fiche prospect reste côté agence), connexion au CRM de l'agence retirée.
 */
export async function acceptInvite(store: PlatformStore, op: Operator, token: string, now = new Date()) {
  assertManager(op);
  if (!TOKEN.test(token)) throw new PlatformError('NOT_FOUND', 'Invitation introuvable');
  return store.transaction(async (tx) => {
    const inv = await tx.get<Invite>('invites', inviteIdOf(token));
    if (!inv) throw new PlatformError('NOT_FOUND', 'Invitation introuvable');
    if (inv.status !== 'pending') throw new PlatformError('CONFLICT', inv.status === 'accepted' ? 'Invitation déjà acceptée.' : 'Invitation annulée par l\'agence.');
    if (Date.parse(inv.expiresAt) <= now.getTime()) throw new PlatformError('EXPIRED', 'Invitation expirée : demandez un nouveau lien à votre agence.');
    if (inv.agencyWorkspaceId === op.workspaceId) throw new PlatformError('INVALID', 'Choisissez l\'espace du client, pas celui de l\'agence.');
    let site: Site | null = null, demo: Demo | null = null;
    if (inv.kind === 'transfer') {
      site = inv.siteId ? await tx.get<Site>('sites', inv.siteId) : null;
      if (!site || site.workspaceId !== inv.agencyWorkspaceId || site.selfServe || site.status === 'archived') throw new PlatformError('CONFLICT', 'Cette page n\'est plus disponible pour un transfert : demandez un nouveau lien à votre agence.');
      demo = await tx.get<Demo>('demos', site.siteId);
    }
    const id = linkId(op.workspaceId, inv.agencyWorkspaceId);
    const existing = await tx.get<ClientLink>('links', id);
    // Écritures (toutes les lectures sont faites).
    tx.set('links', id, {
      clientWorkspaceId: op.workspaceId, clientName: existing?.clientName ?? spaceName(op), agencyWorkspaceId: inv.agencyWorkspaceId, agencyName: inv.agencyName,
      permission: existing ? existing.permission : inv.permission, initiatedBy: existing?.initiatedBy ?? 'agence', createdBy: existing?.createdBy ?? op.userId,
      createdAt: existing?.createdAt ?? iso(now), updatedAt: iso(now),
    } satisfies ClientLink as unknown as Record<string, unknown>);
    if (site) {
      const moved: Site = { ...site, workspaceId: op.workspaceId, status: 'active', selfServe: { ownerUserId: op.userId, unlockedAt: null }, updatedAt: iso(now) };
      // La formule de l'agence suit la page : le client d'UGM ne retombe pas sur la grille Piklo.
      const offer = demoOffer(site, inv.agencyWorkspaceId);
      if (offer) moved.offer = offer;
      delete moved.archivedFrom;
      tx.set('sites', site.siteId, moved as unknown as Record<string, unknown>);
      tx.delete('demos', site.siteId);
      tx.delete(siteCol(site.siteId, 'private'), 'crm');
      evt(tx, 'site.transferred', op.workspaceId, site.siteId, { from: inv.agencyWorkspaceId, wasDemo: site.status === 'demo' }, now);
    }
    tx.set('invites', inv.id, {
      ...inv, status: 'accepted', acceptedAt: iso(now), acceptedWorkspaceId: op.workspaceId,
      ...(demo ? { prospect: demo.prospect ?? null, prospectRef: demo.prospectRef ?? null } : {}),
    } as unknown as Record<string, unknown>);
    evt(tx, 'invite.accepted', op.workspaceId, site?.siteId ?? null, { agency: inv.agencyWorkspaceId, kind: inv.kind }, now);
    return { siteId: site?.siteId ?? null, agencyName: inv.agencyName, next: site ? `/admin/sites/${site.siteId}/publier?transfert=1` : '/admin' };
  });
}

// ─── Demande de statut agence (validée par la plateforme) ───────────────────

export const agencyRequestOf = (reader: StoreReader, workspaceId: string) => reader.get<AgencyRequest>('agency_requests', workspaceId);

export async function requestAgency(store: PlatformStore, op: Operator, input: { name: string; message?: string }, now = new Date()) {
  assertManager(op);
  if (op.tier === 'agence') throw new PlatformError('CONFLICT', 'Cet espace est déjà une agence.');
  const name = String(input.name ?? '').trim().slice(0, 60);
  if (name.length < 2) throw new PlatformError('INVALID', 'Nom de l\'agence obligatoire');
  const message = String(input.message ?? '').trim().slice(0, 1000);
  await store.transaction(async (tx) => {
    const existing = await tx.get<AgencyRequest>('agency_requests', op.workspaceId);
    if (existing?.status === 'approved') throw new PlatformError('CONFLICT', 'Demande déjà acceptée.');
    tx.set('agency_requests', op.workspaceId, {
      workspaceId: op.workspaceId, workspaceName: spaceName(op), name, message, contactName: op.name, contactEmail: op.email,
      status: 'pending', requestedBy: op.userId, createdAt: existing?.createdAt ?? iso(now), updatedAt: iso(now),
    } satisfies AgencyRequest as unknown as Record<string, unknown>);
    evt(tx, 'agency.requested', op.workspaceId, null, { name }, now);
  });
  return agencyRequestOf(store, op.workspaceId);
}

export async function listAgencyRequests(reader: StoreReader) {
  return (await reader.find<AgencyRequest>('agency_requests', 'status', 'pending', 100)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** La plateforme accepte (l'espace devient une agence, ajoutée aux réglages) ou refuse une demande. */
export async function decideAgencyRequest(store: PlatformStore, op: Operator, workspaceId: string, approve: boolean, env: Env = process.env, now = new Date()) {
  if (!canEditSettings(op, env)) throw new PlatformError('FORBIDDEN', 'Réservé à la plateforme.');
  await store.transaction(async (tx) => {
    const req = await tx.get<AgencyRequest>('agency_requests', workspaceId);
    if (!req || req.status !== 'pending') throw new PlatformError('NOT_FOUND', 'Demande introuvable ou déjà traitée');
    if (approve) {
      const settings = await readSettings(tx, env);
      if (!settings.agencies.some((a) => a.workspaceId === workspaceId)) {
        if (settings.agencies.length >= 20) throw new PlatformError('CONFLICT', '20 agences au plus : retirez-en une dans les réglages.');
        const { updatedAt: _u, updatedBy: _b, ...rest } = settings;
        tx.set('settings', SETTINGS_ID, { ...rest, agencies: [...settings.agencies, { workspaceId, name: req.name }], updatedAt: iso(now), updatedBy: op.label } as unknown as Record<string, unknown>);
      }
    }
    tx.set('agency_requests', workspaceId, { ...req, status: approve ? 'approved' : 'rejected', decidedAt: iso(now), decidedBy: op.label, updatedAt: iso(now) } as unknown as Record<string, unknown>);
    evt(tx, approve ? 'agency.approved' : 'agency.rejected', workspaceId, null, { by: op.userId }, now);
  });
  clearSettingsCache(store);
  return listAgencyRequests(store);
}
