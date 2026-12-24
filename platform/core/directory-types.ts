/** Métiers et réglage de l'annuaire : sans dépendance serveur, partagé avec le panneau du back-office. */
export const DIRECTORY_CATEGORIES = {
  coiffure: 'Coiffure', barbier: 'Barbier', institut: 'Institut de beauté', ongles: 'Ongles', massage: 'Massage et spa', tatouage: 'Tatouage et piercing',
  'bien-etre': 'Bien-être et coaching', sante: 'Santé', restaurant: 'Restaurant', artisan: 'Artisan', immobilier: 'Immobilier', autre: 'Autre',
} as const;
export type DirectoryCategory = keyof typeof DIRECTORY_CATEGORIES;

/** Réglage gardé sur le site (hors brouillon : effet immédiat). */
export interface DirectoryListing { listed: boolean; category: DirectoryCategory; city: string; text?: string; at: string }
