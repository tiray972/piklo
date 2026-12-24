/**
 * Sections de commerce, suite (24/12/2026) : prochaines disponibilités, aide au choix, stories, vidéos verticales, dates à
 * venir, produits, fidélité, infos pratiques, documents, phrase forte. Mêmes règles que `business.ts`.
 */
import { z } from 'zod';
import { href, https, image, service, text } from './fields';

const cta = { ctaLabel: text(40).optional(), ctaHref: href.optional() };
const head = { title: text(120).optional(), subtitle: text(300).optional() };
const day = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date AAAA-MM-JJ');

export const commerceSchemas = {
  /** Premiers créneaux libres de plusieurs agendas, réservables d'un clic. */
  'next-slots': z.object({
    ...head, items: z.array(z.object({ title: text(80).min(1), duration: text(30).optional(), price: text(30).optional(), simplymeetServiceId: service.optional() })).min(1).max(6),
    ...cta,
  }),
  /** « Que vous faut-il ? » : un besoin choisi, la bonne prestation proposée. */
  recommend: z.object({
    ...head, items: z.array(z.object({
      label: text(60).min(1), title: text(80).min(1), text: text(400).optional(), duration: text(30).optional(), price: text(30).optional(), image: image.optional(),
      simplymeetServiceId: service.optional(), ...cta,
    })).min(2).max(10),
  }),
  stories: z.object({ title: text(120).optional(), items: z.array(z.object({ image, label: text(24).min(1), caption: text(160).optional(), ...cta })).min(2).max(12) }),
  reels: z.object({
    ...head, items: z.array(z.object({
      image, videoUrl: z.string().trim().max(500).regex(/^https:\/\/[^\s]+\.mp4(\?[^\s]*)?$/i, 'Vidéo : adresse https d\'un fichier .mp4').optional(),
      caption: text(120).optional(), href: href.optional(),
    })).min(1).max(10),
  }),
  events: z.object({
    ...head, emptyText: text(200).optional(),
    items: z.array(z.object({
      title: text(80).min(1), date: day.optional(), time: text(40).optional(), place: text(120).optional(), text: text(300).optional(), price: text(30).optional(), image: image.optional(),
      simplymeetServiceId: service.optional(), ...cta,
    })).min(1).max(20),
  }),
  shelf: z.object({ ...head, items: z.array(z.object({ image: image.optional(), brand: text(40).optional(), title: text(80).min(1), text: text(200).optional(), price: text(30).optional(), ...cta })).min(1).max(24) }),
  loyalty: z.object({ title: text(120).min(1), text: text(400).optional(), stamps: z.number().int().min(3).max(12).default(8), reward: text(60).default('Offert'), note: text(200).optional(), ...cta }),
  practical: z.object({ title: text(120).optional(), payments: text(300).optional(), access: text(300).optional(), comfort: text(300).optional(), languages: text(200).optional(), rules: text(600).optional() }),
  downloads: z.object({ ...head, items: z.array(z.object({ title: text(80).min(1), text: text(200).optional(), href: z.union([https, z.string().trim().max(300).regex(/^\/[^\s]*$/)]), size: text(30).optional() })).min(1).max(12) }),
  statement: z.object({ text: text(400).min(1), author: text(80).optional(), ...cta }),
} as const;

export type CommerceType = keyof typeof commerceSchemas;
const photo = (id: string, w = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
const none = { ctaLabel: '', ctaHref: '' };

export const commerceDefaults: Record<CommerceType, Record<string, unknown>> = {
  'next-slots': { title: 'Prochaines disponibilités', subtitle: 'Choisissez une heure, votre rendez-vous est confirmé tout de suite.', items: [{ title: 'Nom de la prestation', duration: '45 min', price: '', simplymeetServiceId: '' }], ctaLabel: 'Demander un rendez-vous', ctaHref: '/contact' },
  recommend: { title: 'Quelle prestation pour vous ?', subtitle: 'Exemple à remplacer par vos conseils.', items: [
    { label: 'Raviver ma couleur', title: 'Gloss et brillance', text: 'Exemple : pour redonner de l\'éclat entre deux couleurs.', duration: '45 min', price: '', image: '', simplymeetServiceId: '', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact' },
    { label: 'Changer de tête', title: 'Coupe et diagnostic', text: 'Exemple : on prend le temps de choisir ensemble.', duration: '1 h', price: '', image: '', simplymeetServiceId: '', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact' },
  ] },
  stories: { title: '', items: [
    { image: photo('photo-1562322140-8baeececf3df'), label: 'Couleur', caption: 'Photo d\'exemple, à remplacer.', ...none }, { image: photo('photo-1521590832167-7bcbfaa6381f'), label: 'Coupe', caption: 'Photo d\'exemple, à remplacer.', ...none },
    { image: photo('photo-1560066984-138dadb4c035'), label: 'Le lieu', caption: 'Photo d\'exemple, à remplacer.', ...none },
  ] },
  reels: { title: 'En vidéo', subtitle: 'Images d\'exemple, à remplacer par vos vidéos verticales.', items: [
    { image: photo('photo-1595476108010-b4d1f102b1b1'), videoUrl: '', caption: '', href: '' }, { image: photo('photo-1562322140-8baeececf3df'), videoUrl: '', caption: '', href: '' }, { image: photo('photo-1521590832167-7bcbfaa6381f'), videoUrl: '', caption: '', href: '' },
  ] },
  events: { title: 'Prochaines dates', subtitle: '', emptyText: 'Aucune date annoncée pour le moment.', items: [
    { title: 'Nom de l\'atelier', date: '', time: '', place: '', text: 'Exemple : ce qu\'on y fait et pour qui.', price: '', image: '', simplymeetServiceId: '', ctaLabel: 'M\'inscrire', ctaHref: '/contact' },
  ] },
  shelf: { title: 'Nos produits', subtitle: 'Exemple à remplacer par vos produits en vente sur place.', items: [
    { image: '', brand: 'Marque', title: 'Nom du produit', text: 'À quoi il sert.', price: '', ...none }, { image: '', brand: 'Marque', title: 'Nom du produit', text: 'À quoi il sert.', price: '', ...none }, { image: '', brand: 'Marque', title: 'Nom du produit', text: 'À quoi il sert.', price: '', ...none },
  ] },
  loyalty: { title: 'Votre fidélité récompensée', text: 'Exemple : un tampon à chaque visite, la carte pleine donne droit à une récompense.', stamps: 8, reward: 'Offert', note: '', ...none },
  practical: { title: 'Infos pratiques', payments: 'Carte bancaire, Espèces', access: 'Métro ou bus le plus proche, Parking à proximité', comfort: 'Wi-Fi', languages: 'Français', rules: 'Exemple : merci de prévenir 24 h à l\'avance en cas d\'empêchement.' },
  downloads: { title: 'À télécharger', subtitle: '', items: [{ title: 'Nom du document', text: 'Ce qu\'il contient.', href: '/contact', size: 'PDF' }] },
  statement: { text: 'Une phrase forte, qui dit pourquoi vous faites ce métier.', author: '', ...none },
};

const SM = 'simplymeetServiceId (id d\'un service SimplyMeet, voir list_booking_services)';
export const commerceDocs: Record<CommerceType, { label: string; fields: string }> = {
  'next-slots': { label: 'Prochaines disponibilités', fields: `title, subtitle, items : 1 à 6 × { title (obligatoire), duration, price, ${SM} } : les premières heures libres de chaque agenda s'affichent et se réservent d'un clic ; ctaLabel, ctaHref (si aucun créneau)` },
  recommend: { label: 'Aide au choix (« que vous faut-il ? »)', fields: `title, subtitle, items : 2 à 10 × { label (besoin du visiteur, ≤60), title (prestation conseillée), text, duration, price, image, ${SM}, ctaLabel, ctaHref }` },
  stories: { label: 'Stories (plein écran)', fields: 'title, items : 2 à 12 × { image (verticale), label (≤24), caption, ctaLabel, ctaHref }' },
  reels: { label: 'Vidéos verticales', fields: 'title, subtitle, items : 1 à 10 × { image (attente, obligatoire), videoUrl (https://….mp4, lue au clic), caption, href (lien Instagram ou TikTok si pas de fichier) }' },
  events: { label: 'Prochaines dates (ateliers, cours, soirées)', fields: `title, subtitle, emptyText, items : 1 à 20 × { title, date (AAAA-MM-JJ : masquée une fois passée), time, place, text, price, image, ${SM}, ctaLabel, ctaHref }` },
  shelf: { label: 'Produits en vitrine', fields: 'title, subtitle, items : 1 à 24 × { image, brand, title, text, price, ctaLabel, ctaHref } (présentation seulement : pour vendre en ligne, utiliser la boutique)' },
  loyalty: { label: 'Carte de fidélité', fields: 'title (obligatoire), text, stamps (3 à 12 cases), reward (dernière case, ≤60), note (conditions), ctaLabel, ctaHref (présentation du programme : le site ne compte pas les tampons)' },
  practical: { label: 'Infos pratiques', fields: 'title, payments, access, comfort, languages (éléments séparés par des virgules), rules (retard, annulation)' },
  downloads: { label: 'Documents à télécharger', fields: 'title, subtitle, items : 1 à 12 × { title, text, href (https ou chemin), size (ex. « PDF, 2 Mo ») }' },
  statement: { label: 'Phrase forte', fields: 'text (obligatoire, ≤400), author, ctaLabel, ctaHref' },
};
