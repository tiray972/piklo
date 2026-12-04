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
  createdAt: string;
  updatedAt: string;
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
  | 'site.archived' | 'site.restored' | 'site.deleted' | 'demo.viewed' | 'booking.reserved';
export interface PlatformEvent {
  type: PlatformEventType;
  at: string;
  workspaceId: string;
  siteId: string;
  data: Record<string, string | number | boolean | null>;
}
