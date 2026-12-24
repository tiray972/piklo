/**
 * Noyau multi-sites : modèle de données (lot 1).
 * Un workspace (Nexus) possède des sites ; un site a des domaines, un thème, des modules activés et des pages faites de
 * sections. Le contenu publié est un instantané versionné : le brouillon n'est jamais servi au public.
 */

import type { SectionStyle } from './style';

export type SiteStatus = 'demo' | 'active' | 'paused' | 'archived';

export interface ThemeTokens {
  /** Couleurs CSS (#rrggbb). */
  primary: string;
  background: string;
  text: string;
  accent: string;
  /** Police de titre et de texte (piles CSS). */
  headingFont: string;
  bodyFont: string;
  /** Arrondi des cartes et boutons, en px. */
  radius: number;
  /** Style par défaut de toutes les sections (premier niveau : thème → variante → instance). */
  style?: SectionStyle;
}

/** Une section de page : type connu du registre + réglages validés par son schéma. */
export interface SectionInstance {
  id: string;
  type: string;
  settings: Record<string, unknown>;
  /** Présentation propre à cette instance (n'affecte aucune autre section). */
  style?: SectionStyle;
  /** Section issue de la bibliothèque du site : modèle et version copiés (la copie ne suit pas le modèle seule). */
  ref?: { id: string; version: number };
}

/** Section enregistrée dans la bibliothèque d'un site : identifiant stable + version. */
export interface LibraryEntry {
  id: string;
  name: string;
  category: string;
  version: number;
  type: string;
  settings: Record<string, unknown>;
  style?: SectionStyle;
  createdAt: string;
  updatedAt: string;
}

export interface PageDef {
  /** Chemin sans barre initiale : '' = accueil, 'contact', 'blog'… */
  path: string;
  title: string;
  description?: string;
  /** Page accessible mais absente du menu (ex. page de remerciement, landing). */
  hideInMenu?: boolean;
  sections: SectionInstance[];
}

export interface SiteContent {
  name: string;
  theme: ThemeTokens;
  pages: PageDef[];
  /** Pied de page, coordonnées publiques. */
  footer?: { text?: string; email?: string; phone?: string };
  /** Logo (en-tête), icône d'onglet, image de partage (réseaux sociaux) : chemin local (/m/…) ou https. */
  brand?: { logo?: string; favicon?: string; shareImage?: string };
  /** Coordonnées et mentions légales (page /mentions-legales générée, données structurées, bouton WhatsApp). */
  business?: { legalName?: string; address?: string; siret?: string; publisher?: string; whatsapp?: string };
  /** Description du site pour les moteurs de recherche (repli des pages sans description). */
  seo?: { description?: string };
}

/** Module activé sur un site, avec ses réglages (validés par le schéma du module). */
export interface ModuleConfig {
  id: string;
  version: number;
  enabled: boolean;
  settings: Record<string, unknown>;
}

export interface Site {
  membership?: import('./studio').Membership;
  /** Offre que le client paiera, fixée par l'agence (sinon : formules Piklo au choix du client). Suit le site au transfert. */
  offer?: import('./offers').Offer | null;
  shop?: boolean;
  catalog?: import('./studio').Product[];
  brief?: string;

  /** Identifiant stable : il ne change pas entre démo et site payant. */
  siteId: string;
  workspaceId: string;
  slug: string;
  preset: { id: string; version: number };
  status: SiteStatus;
  /** Langues : monolingue par défaut ; le multilingue n'est pas actif au lot 1. */
  locale: string;
  modules: ModuleConfig[];
  draft: SiteContent;
  /** Révision du brouillon : +1 à chaque modification (protège des écrasements concurrents). */
  draftRev?: number;
  /** Sections enregistrées du site (réutilisables sur ses pages, jamais partagées avec un autre site). */
  library?: LibraryEntry[];
  published: { version: number; publishedAt: string; content: SiteContent } | null;
  /** Statut avant archivage (pour « Restaurer »). */
  archivedFrom?: SiteStatus;
  /**
   * Landing en libre-service : brouillon privé tant qu'elle n'est pas débloquée par un paiement confirmé par le
   * prestataire (webhook). Absent pour les sites gérés par l'agence.
   */
  selfServe?: SelfServe;
  /** Présence dans l'annuaire public, choisie par le propriétaire (voir directory.ts). */
  directory?: import('./directory-types').DirectoryListing;
  createdAt: string;
  updatedAt: string;
}

export interface SelfServe {
  /** Seul cet utilisateur Nexus modifie la page, la paie et lui connecte un domaine. */
  ownerUserId: string;
  /** Date du déblocage (paiement confirmé) ; null = brouillon privé, jamais servi au public. */
  unlockedAt: string | null;
  /** Commande qui a débloqué la page. */
  orderId?: string;
}

export type OrderKind = 'page' | 'domain';
/**
 * open : paiement demandé ; paid : confirmé par le webhook ; canceled / expired / failed : rien n'est débloqué ;
 * purchasing → purchased : achat du domaine chez le registrar (commande « domain ») ; refunded : remboursé.
 */
export type OrderStatus = 'open' | 'paid' | 'canceled' | 'expired' | 'failed' | 'purchasing' | 'purchased' | 'refunded';

/** Commande (Firestore `piklo_orders`) : jamais servie au public, montants en centimes. */
export interface Order {
  id: string;
  kind: OrderKind;
  siteId: string;
  workspaceId: string;
  userId: string;
  status: OrderStatus;
  amount: number;
  currency: string;
  provider: 'stripe';
  checkoutId?: string;
  paymentIntentId?: string;
  livemode?: boolean;
  /** Achat de domaine : nom, durée, prix du registrar (centimes) et coordonnées du titulaire. */
  domain?: {
    name: string; years: number; registrarPrice: number; renewalPrice: number;
    contact: Record<string, string>; registrarOrderId?: string;
  };
  error?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
}

export type DomainStatus = 'pending' | 'verified';

export interface Domain {
  /** Nom d'hôte normalisé (minuscules, sans port par défaut, sans point final). */
  hostname: string;
  siteId: string;
  status: DomainStatus;
  /** Domaine canonique du site : les autres redirigent vers lui une fois vérifié. */
  canonical: boolean;
}

/** Démo commerciale : temporaire, non indexée, formulaires métier simulés. */
export interface Demo {
  siteId: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  /** Référence de la fiche prospect UGM (CRM). Serveur uniquement : jamais servie au public. */
  prospectRef: string | null;
  /** Mot de passe d'aperçu (haché) ; null = lien public non indexé. */
  accessCodeHash: string | null;
  /** Le même code en clair, pour l'agence seulement (à recopier dans le message au prospect). Serveur uniquement :
   *  jamais servi au public. Absent pour les démos créées avant le 17/12/2026 (seul le hachage existait). */
  accessCode?: string | null;
  /** Paiement en ligne depuis la démo (17/12/2026) : le prospect crée son compte, la page passe à son nom (transfert
   *  au nom de l'agence, avec la permission indiquée) puis il paie. `by` = opérateur de l'agence qui l'a ouvert. */
  checkout?: { enabled: boolean; by: string; byName: string; permission: 'lecture' | 'modification' | 'publication'; at: string } | null;
  archivedAt: string | null;
  /** Coordonnées du prospect (landing de démarchage). Serveur uniquement. */
  prospect?: ProspectContact;
  /** Suivi des visites (signal du navigateur, une fois par session ; opérateur connecté exclu). */
  views?: number;
  firstViewedAt?: string;
  lastViewedAt?: string;
  /** Dernier envoi « maquette ouverte » au CRM (au plus toutes les 12 h). */
  lastNotifiedAt?: string;
}

export interface ProspectContact { company: string; contactName?: string; email?: string; phone?: string; city?: string }

/** Intérêt exprimé depuis une démo (« Je veux ce site ») : enregistré côté UGM, sans donnée de démonstration. */
export interface DemoInterest {
  id: string;
  siteId: string;
  at: string;
  name: string;
  email: string;
  message?: string;
}

/** Événements du noyau (alignés sur les conventions d'événements Nexus « objet.action »). */
export type PlatformEventType = 'demo.created' | 'content.published' | 'demo.interest' | 'site.activated'
  | 'property.published' | 'article.published' | 'lead.received' | 'lead.sent' | 'crm.connected'
  | 'site.archived' | 'site.restored' | 'site.deleted' | 'demo.viewed' | 'booking.reserved'
  | 'page.unlocked' | 'payment.canceled' | 'payment.failed' | 'domain.ordered' | 'domain.purchased' | 'payment.refunded';
export interface PlatformEvent {
  type: PlatformEventType;
  at: string;
  workspaceId: string;
  siteId: string;
  data: Record<string, string | number | boolean | null>;
}
