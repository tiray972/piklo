export const galleryLayouts = ['grid','deck','ribbon','carousel','showcase'] as const;
export type GalleryLayout = (typeof galleryLayouts)[number];
export const galleryLabels: Record<GalleryLayout,string> = {
  grid: 'Grille', deck: 'Éventail 3D', ribbon: 'Ruban 3D', carousel: 'Carrousel 3D', showcase: 'Scène 3D avec texte',
};
