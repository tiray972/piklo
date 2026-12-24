/**
 * Sections pour les commerces et les métiers de service (lot 13) : carte des prestations réservable, horaires avec
 * « ouvert maintenant », équipe, avis, offres, réalisations, simulateur de prix… Même contrat que les autres sections :
 * schéma validé côté serveur, exemple valide tel quel, documentation pour l'éditeur et le MCP.
 *
 * Règle : aucun avis, aucune note ni aucun chiffre inventé. Les textes d'exemple le disent (« Exemple », « à remplacer »).
 */
import { z } from 'zod';
import { DAYS, parseDay } from './hours';
import { href, https, image, phone, service, text } from './fields';
import { commerceDefaults, commerceDocs, commerceSchemas } from './commerce';

const hoursOf = text(80).refine((v) => parseDay(v) !== null, 'Horaires : « 9:00-12:00, 14:00-19:00 » ou « fermé »');

export const REVIEW_SOURCES = ['google', 'planity', 'treatwell', 'facebook', 'tripadvisor', 'trustpilot', 'autre'] as const;

export const businessSchemas = {
  /** Carte des prestations : catégories, durées, prix ; chaque ligne peut ouvrir l'agenda SimplyMeet sur place. */
  'service-menu': z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    layout: z.enum(['onglets', 'liste']).default('onglets'),
    bookLabel: text(30).default('Réserver'), href: href.optional(),
    items: z.array(z.object({
      category: text(40).optional(), title: text(80).min(1), text: text(240).optional(), duration: text(30).optional(), price: text(30).optional(),
      highlighted: z.boolean().default(false), simplymeetServiceId: service.optional(),
    })).min(1).max(60),
  }),
  /** Accueil avec réservation : photo, promesse et agenda visibles sans défiler. */
  'hero-booking': z.object({
    eyebrow: text(60).optional(), title: text(120).min(1), subtitle: text(300).optional(), facts: text(300).optional(), image: image.optional(),
    cardTitle: text(80).default('Prendre rendez-vous'), simplymeetServiceId: service.optional(),
    motifs: z.array(text(80).min(1)).max(8).default([]), buttonLabel: text(30).default('Demander ce créneau'), phone: phone.optional(),
  }),
  /** Accueil sur vidéo muette en boucle (MP4), avec image d'attente. */
  'hero-video': z.object({
    eyebrow: text(60).optional(), title: text(120).min(1), subtitle: text(300).optional(),
    videoUrl: z.string().trim().max(500).regex(/^https:\/\/[^\s]+\.mp4(\?[^\s]*)?$/i, 'Vidéo : adresse https d\'un fichier .mp4').optional(), image,
    ctaLabel: text(40).optional(), ctaHref: href.optional(), secondaryLabel: text(40).optional(), secondaryHref: href.optional(),
  }),
  'opening-hours': z.object({
    title: text(120).optional(), ...Object.fromEntries(DAYS.map((d) => [d, hoursOf.optional()])) as Record<(typeof DAYS)[number], z.ZodOptional<typeof hoursOf>>,
    note: text(300).optional(), phone: phone.optional(), ctaLabel: text(40).optional(), ctaHref: href.optional(),
    timezone: z.string().trim().max(60).regex(/^[A-Za-z]+(\/[A-Za-z_+-]+){1,2}$/, 'Fuseau (Europe/Paris)').default('Europe/Paris'),
  }),
  'team-cards': z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({
      name: text(80).min(1), role: text(80).optional(), image: image.optional(), text: text(300).optional(), specialties: text(200).optional(),
      instagram: https.optional(), ctaLabel: text(40).optional(), ctaHref: href.optional(), simplymeetServiceId: service.optional(),
    })).min(1).max(12),
  }),
  /** Note publique réelle et lien vers les avis : jamais d'avis recopié ni inventé. */
  reviews: z.object({
    title: text(120).optional(), source: z.enum(REVIEW_SOURCES).default('google'),
    rating: z.number().min(1).max(5).optional(), count: z.number().int().min(1).max(1_000_000).optional(),
    url: https, linkLabel: text(40).default('Lire tous les avis'), text: text(300).optional(),
  }),
  tabs: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({ label: text(40).min(1), title: text(120).optional(), text: text(1500).min(1), image: image.optional(), ctaLabel: text(40).optional(), ctaHref: href.optional() })).min(2).max(8),
  }),
  'gift-card': z.object({
    title: text(120).min(1), text: text(400).optional(), cardLabel: text(40).default('Carte cadeau'), amounts: text(120).optional(),
    ctaLabel: text(40).default('Offrir une carte'), ctaHref: href, note: text(200).optional(),
  }),
  offers: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({
      badge: text(30).optional(), title: text(80).min(1), text: text(300).optional(), price: text(30).optional(), oldPrice: text(30).optional(),
      image: image.optional(), until: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date AAAA-MM-JJ').optional(), ctaLabel: text(40).optional(), ctaHref: href.optional(),
    })).min(1).max(6),
  }),
  /** Réalisations en mosaïque : filtres par étiquette, agrandissement au clic. */
  lookbook: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({ image, tag: text(30).optional(), caption: text(120).optional() })).min(2).max(40),
  }),
  zones: z.object({
    title: text(120).min(1), text: text(400).optional(), zones: text(1500).min(1), address: text(200).optional(), map: z.boolean().default(true),
    phone: phone.optional(), ctaLabel: text(40).optional(), ctaHref: href.optional(),
  }),
  /** Estimation de prix par le visiteur, puis demande envoyée au CRM avec le détail. */
  'quote-simulator': z.object({
    title: text(120).min(1), subtitle: text(300).optional(), currency: z.enum(['EUR', 'CHF', 'AED', 'USD']).default('EUR'),
    items: z.array(z.object({ title: text(80).min(1), text: text(160).optional(), amount: z.number().min(0).max(100_000), unit: text(20).optional(), max: z.number().int().min(1).max(999).default(1) })).min(1).max(15),
    note: text(300).default('Estimation indicative, à confirmer par un devis.'), buttonLabel: text(30).default('Recevoir mon devis'),
  }),
  /** Barre d'action fixée en bas de l'écran sur mobile. */
  'action-bar': z.object({
    phone: phone.optional(), whatsapp: phone.optional(), address: text(200).optional(), ctaLabel: text(24).default('Réserver'), ctaHref: href.optional(),
  }),
  ...commerceSchemas,
} as const;

export type BusinessType = keyof typeof businessSchemas;
export const isBusinessType = (t: string): t is BusinessType => t in businessSchemas;

const photo = (id: string, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const businessDefaults: Record<BusinessType, Record<string, unknown>> = {
  'service-menu': { title: 'La carte', subtitle: 'Exemple à remplacer par vos prestations et vos prix.', layout: 'onglets', bookLabel: 'Réserver', href: '/contact', items: [
    { category: 'Coupe', title: 'Coupe et brushing', text: 'Diagnostic, shampoing, coupe et coiffage.', duration: '45 min', price: '45 €', highlighted: true, simplymeetServiceId: '' },
    { category: 'Coupe', title: 'Coupe courte', text: '', duration: '30 min', price: '28 €', highlighted: false, simplymeetServiceId: '' },
    { category: 'Couleur', title: 'Balayage', text: 'Patine comprise.', duration: '2 h', price: 'dès 95 €', highlighted: false, simplymeetServiceId: '' },
  ] },
  'hero-booking': { eyebrow: 'Sur rendez-vous', title: 'Votre moment, à l\'heure qui vous arrange', subtitle: 'Choisissez un jour et un moment, nous nous occupons du reste.', facts: 'Réservation en ligne\nRéponse rapide', image: photo('photo-1560066984-138dadb4c035', 1600), cardTitle: 'Prendre rendez-vous', simplymeetServiceId: '', motifs: ['Premier rendez-vous', 'Autre'], buttonLabel: 'Demander ce créneau', phone: '' },
  'hero-video': { eyebrow: '', title: 'Titre principal', subtitle: 'Une phrase qui dit ce que vous faites et pour qui.', videoUrl: '', image: photo('photo-1497366811353-6870744d04b2', 1600), ctaLabel: 'Nous contacter', ctaHref: '/contact', secondaryLabel: '', secondaryHref: '' },
  'opening-hours': { title: 'Horaires', lundi: 'fermé', mardi: '9:30-19:00', mercredi: '9:30-19:00', jeudi: '9:30-20:00', vendredi: '9:30-19:00', samedi: '9:00-18:00', dimanche: 'fermé', note: '', phone: '', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact', timezone: 'Europe/Paris' },
  'team-cards': { title: 'L\'équipe', subtitle: '', items: [
    { name: 'Prénom', role: 'Fonction', image: '', text: 'Une phrase de présentation.', specialties: 'Spécialité, Autre spécialité', instagram: '', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact', simplymeetServiceId: '' },
    { name: 'Prénom', role: 'Fonction', image: '', text: 'Une phrase de présentation.', specialties: 'Spécialité', instagram: '', ctaLabel: '', ctaHref: '', simplymeetServiceId: '' },
  ] },
  reviews: { title: 'Vos avis comptent', source: 'google', rating: '', count: '', url: 'https://www.google.com/maps', linkLabel: 'Lire tous les avis', text: 'Exemple : collez le lien de votre fiche, puis votre note et votre nombre d\'avis réels.' },
  tabs: { title: 'En détail', subtitle: '', items: [
    { label: 'Avant', title: 'Préparer votre venue', text: 'Exemple : ce qu\'il faut savoir avant de venir.', image: '', ctaLabel: '', ctaHref: '' },
    { label: 'Pendant', title: 'Le jour même', text: 'Exemple : comment se passe le rendez-vous.', image: '', ctaLabel: '', ctaHref: '' },
    { label: 'Après', title: 'Et ensuite', text: 'Exemple : vos conseils et votre suivi.', image: '', ctaLabel: '', ctaHref: '' },
  ] },
  'gift-card': { title: 'Offrez un moment', text: 'Une carte cadeau du montant de votre choix, à utiliser sur place.', cardLabel: 'Carte cadeau', amounts: '30 €, 50 €, 100 €', ctaLabel: 'Offrir une carte', ctaHref: '/contact', note: '' },
  offers: { title: 'Offres du moment', subtitle: '', items: [
    { badge: 'Exemple', title: 'Nom de l\'offre', text: 'Ce que comprend l\'offre et ses conditions.', price: '', oldPrice: '', image: '', until: '', ctaLabel: 'En profiter', ctaHref: '/contact' },
  ] },
  lookbook: { title: 'Nos réalisations', subtitle: 'Photos d\'exemple, à remplacer par les vôtres.', items: [
    { image: photo('photo-1521590832167-7bcbfaa6381f', 900), tag: 'Coupe', caption: '' }, { image: photo('photo-1562322140-8baeececf3df', 900), tag: 'Couleur', caption: '' },
    { image: photo('photo-1595476108010-b4d1f102b1b1', 900), tag: 'Coiffage', caption: '' }, { image: photo('photo-1560066984-138dadb4c035', 900), tag: 'Le lieu', caption: '' },
  ] },
  zones: { title: 'Où nous intervenons', text: 'Votre commune n\'est pas dans la liste ? Appelez-nous.', zones: 'Commune 1\nCommune 2\nCommune 3', address: '', map: false, phone: '', ctaLabel: 'Demander un passage', ctaHref: '/contact' },
  'quote-simulator': { title: 'Estimez votre prix', subtitle: 'Exemple à remplacer par vos tarifs.', currency: 'EUR', items: [
    { title: 'Déplacement', text: '', amount: 40, unit: '', max: 1 }, { title: 'Main-d\'œuvre', text: 'Prix par heure.', amount: 50, unit: 'h', max: 20 },
  ], note: 'Estimation indicative, à confirmer par un devis.', buttonLabel: 'Recevoir mon devis' },
  'action-bar': { phone: '01 23 45 67 89', whatsapp: '', address: '', ctaLabel: 'Réserver', ctaHref: '/contact' },
  ...commerceDefaults,
};

const SM = 'simplymeetServiceId (id d\'un service SimplyMeet du workspace, voir list_booking_services : réservation et paiement sur le site)';
export const businessDocs: Record<BusinessType, { label: string; fields: string }> = {
  'service-menu': { label: 'Carte des prestations (réservable)', fields: `title, subtitle, layout (onglets | liste), bookLabel (≤30), href (lien du bouton des lignes sans agenda), items : 1 à 60 × { category (≤40, onglet), title (≤80), text (≤240), duration (≤30, ex. « 45 min »), price (≤30), highlighted (booléen : « le plus demandé », seulement si c'est vrai), ${SM} }` },
  'hero-booking': { label: 'Accueil avec réservation', fields: `eyebrow, title (obligatoire), subtitle, facts (une ligne par argument), image, cardTitle, ${SM} ; sinon demande de créneau avec motifs (0 à 8), buttonLabel, phone` },
  'hero-video': { label: 'Accueil sur vidéo', fields: 'eyebrow, title (obligatoire), subtitle, videoUrl (https://….mp4, muette et en boucle), image (obligatoire : attente et repli), ctaLabel, ctaHref, secondaryLabel, secondaryHref' },
  'opening-hours': { label: 'Horaires (ouvert maintenant)', fields: 'title, lundi à dimanche (« 9:00-12:00, 14:00-19:00 » ou « fermé »), note (congés), phone, ctaLabel, ctaHref, timezone (Europe/Paris par défaut)' },
  'team-cards': { label: 'Équipe détaillée', fields: `title, subtitle, items : 1 à 12 × { name, role, image (portrait), text (≤300), specialties (séparées par des virgules), instagram (https), ctaLabel, ctaHref, ${SM} }` },
  reviews: { label: 'Note et lien vers les avis', fields: `title, source (${REVIEW_SOURCES.join(' | ')}), rating (1 à 5, note RÉELLE), count (nombre RÉEL d'avis), url (fiche publique, obligatoire), linkLabel, text. Ne jamais inventer une note.` },
  tabs: { label: 'Onglets', fields: 'title, subtitle, items : 2 à 8 × { label (≤40), title, text (≤1500), image, ctaLabel, ctaHref }' },
  'gift-card': { label: 'Carte cadeau', fields: 'title (obligatoire), text, cardLabel, amounts (montants séparés par des virgules), ctaLabel, ctaHref (obligatoire), note (validité, conditions)' },
  offers: { label: 'Offres du moment', fields: 'title, subtitle, items : 1 à 6 × { badge, title, text, price, oldPrice (ancien prix réel), image, until (AAAA-MM-JJ : l\'offre disparaît après), ctaLabel, ctaHref }' },
  lookbook: { label: 'Réalisations (mosaïque filtrable)', fields: 'title, subtitle, items : 2 à 40 × { image (obligatoire), tag (≤30, filtre), caption (≤120) } ; clic = agrandissement' },
  zones: { label: 'Zone d\'intervention', fields: 'title (obligatoire), text, zones (une commune par ligne, obligatoire), address et map (carte), phone, ctaLabel, ctaHref' },
  'quote-simulator': { label: 'Simulateur de prix (→ CRM)', fields: 'title (obligatoire), subtitle, currency (EUR | CHF | AED | USD), items : 1 à 15 × { title, text, amount (prix unitaire, nombre), unit (ex. « h », « m² »), max (quantité maximale ; 1 = case à cocher) }, note, buttonLabel' },
  'action-bar': { label: 'Barre d\'action mobile', fields: 'phone, whatsapp, address (itinéraire), ctaLabel, ctaHref : boutons fixés en bas de l\'écran sur téléphone (seuls les champs remplis s\'affichent). Une par page.' },
  ...commerceDocs,
};
