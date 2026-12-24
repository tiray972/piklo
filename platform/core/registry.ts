import { businessDefaults, businessDocs, businessSchemas } from './business';
import { sceneSchemas, sceneDefaults, sceneDocs, showcaseFields, showcaseDefaults } from './scenes';
/**
 * Registres : types de sections (schéma de réglages validé côté serveur) et modules (contrat versionné).
 * Un métier = un preset (pages + sections + modules), jamais du code dédié. Aucun code n'est chargé depuis l'admin :
 * seuls les types déclarés ici existent.
 */
import { z } from 'zod';
import { galleryLayouts } from './gallery';

const text = (max: number) => z.string().trim().max(max);
const href = z.string().trim().max(300).regex(/^(\/[^\s]*|https?:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+)$/, 'Lien invalide');
const image = z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Image : chemin local ou https');

export const SECTION_SCHEMAS = {
  hero: z.object({
    variant: z.enum(['plein', 'centre', 'image', 'split', 'degrade']).default('plein'),
    eyebrow: text(60).optional(), title: text(120).min(1), subtitle: text(300).optional(),
    ctaLabel: text(40).optional(), ctaHref: href.optional(),
    secondaryLabel: text(40).optional(), secondaryHref: href.optional(), image: image.optional(),
  }),
  'text-image': z.object({
    title: text(120).min(1), text: text(2000).min(1), image: image.optional(),
    imageSide: z.enum(['left', 'right']).default('right'),
  }),
  features: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({ icon: text(4).optional(), title: text(80).min(1), text: text(400).min(1) })).min(1).max(9),
  }),
  faq: z.object({
    title: text(120).optional(),
    items: z.array(z.object({ q: text(200).min(1), a: text(1200).min(1) })).min(1).max(12),
  }),
  cta: z.object({ title: text(120).min(1), text: text(400).optional(), label: text(40).min(1), href }),
  /** Prise de rendez-vous : une DEMANDE de créneau (motif, date, moment) qui va au CRM ; lien facultatif vers un agenda en ligne. */
  booking: z.object({
    title: text(120).min(1), text: text(400).optional(),
    motifs: z.array(text(80).min(1)).max(8).default([]),
    slots: z.array(z.enum(['matin', 'midi', 'apres-midi', 'soir'])).min(1).max(4).default(['matin', 'apres-midi']),
    daysAhead: z.number().int().min(1).max(180).default(30),
    phone: z.boolean().default(true), buttonLabel: text(30).default('Demander ce créneau'),
    /** Agenda en ligne déjà existant (Nexus Booking, Calendly…) : simple lien https, jamais intégré dans la page. */
    externalUrl: z.string().trim().max(300).regex(/^https:\/\/[^\s]+$/, 'Agenda : adresse https').optional(), externalLabel: text(40).optional(),
    /** Service SimplyMeet du workspace : vrais créneaux et réservation ferme (remplace la demande à confirmer). */
    simplymeetServiceId: z.string().trim().regex(/^([A-Za-z0-9_-]{4,80})?$/, 'Service SimplyMeet invalide').optional(),
  }),
  contact: z.object({ title: text(120).min(1), text: text(400).optional(), phone: z.boolean().default(true), buttonLabel: text(30).default('Envoyer') }),
  banner: z.object({ text: text(160).min(1), linkLabel: text(40).optional(), href: href.optional() }),
  logos: z.object({ title: text(120).optional(), items: z.array(z.object({ name: text(60).min(1), image: image.optional() })).min(1).max(12) }),
  stats: z.object({ title: text(120).optional(), items: z.array(z.object({ value: text(20).min(1), label: text(80).min(1) })).min(1).max(6) }),
  services: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({ icon: text(4).optional(), title: text(80).min(1), text: text(400).optional(), price: text(40).optional(), image: image.optional() })).min(1).max(12),
  }),
  steps: z.object({ title: text(120).optional(), items: z.array(z.object({ title: text(80).min(1), text: text(400).min(1) })).min(1).max(6) }),
  testimonials: z.object({
    title: text(120).optional(),
    items: z.array(z.object({ quote: text(600).min(1), author: text(80).min(1), role: text(80).optional(), rating: z.number().int().min(1).max(5).optional() })).min(1).max(9),
  }),
  pricing: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({
      name: text(60).min(1), price: text(30).min(1), period: text(30).optional(), features: text(1000).optional(),
      ctaLabel: text(40).optional(), ctaHref: href.optional(), highlighted: z.boolean().default(false),
    })).min(1).max(4),
  }),
  team: z.object({ title: text(120).optional(), items: z.array(z.object({ name: text(80).min(1), role: text(80).optional(), image: image.optional() })).min(1).max(12) }),
  ...sceneSchemas,
  ...businessSchemas,
  'vitrine-3d': z.object({
    ...showcaseFields,
    title: text(120).optional(),
    items: z.array(z.object({
      image, caption: text(90).min(1), eyebrow: text(60).optional(), description: text(300).optional(),
      ctaLabel: text(40).optional(), ctaHref: href.optional(),
    })).min(3).max(8),
  }),
  gallery: z.object({ layout: z.enum(galleryLayouts).optional(), title: text(120).optional(), items: z.array(z.object({ image, caption: text(120).optional(), description: text(400).optional() })).min(1).max(24) }),
  quote: z.object({ text: text(500).min(1), author: text(80).optional() }),
  'rich-text': z.object({ title: text(120).optional(), text: text(8000).min(1) }),
  video: z.object({ title: text(120).optional(), url: z.string().trim().max(300).regex(/^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com|player\.vimeo\.com)\/[^\s]+$/, 'Vidéo YouTube ou Vimeo'), text: text(400).optional() }),
  location: z.object({
    title: text(120).optional(), address: text(200).min(1), hours: text(600).optional(),
    phone: text(40).optional(), email: text(200).optional(), map: z.boolean().default(true),
  }),
  newsletter: z.object({ title: text(120).min(1), text: text(300).optional(), buttonLabel: text(30).default('Je m\'inscris') }),
  'image-full': z.object({ image, caption: text(200).optional(), height: z.enum(['moyenne', 'grande']).default('moyenne') }),
  /** Tableau comparatif « nous / ailleurs » : « oui » ou « non » s'affichent en ✓ / ✗. */
  comparison: z.object({
    title: text(120).optional(), subtitle: text(300).optional(), usLabel: text(40).default('Avec nous'), themLabel: text(40).default('Ailleurs'),
    items: z.array(z.object({ point: text(120).min(1), us: text(60).min(1), them: text(60).min(1) })).min(1).max(12),
  }),
  timeline: z.object({ title: text(120).optional(), items: z.array(z.object({ date: text(40).min(1), title: text(80).min(1), text: text(400).optional() })).min(1).max(12) }),
  countdown: z.object({
    title: text(120).min(1), text: text(300).optional(),
    until: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/, 'Date AAAA-MM-JJ ou ISO'),
    ctaLabel: text(40).optional(), ctaHref: href.optional(), endedText: text(160).optional(),
  }),
  'cta-image': z.object({ title: text(120).min(1), text: text(600).optional(), label: text(40).min(1), href, image, imageSide: z.enum(['left', 'right']).default('right') }),
  'contact-cards': z.object({
    title: text(120).optional(), phone: text(40).optional(), email: text(200).optional(),
    whatsapp: z.string().trim().max(30).regex(/^\+?[\d\s.-]{6,}$/, 'Numéro WhatsApp').optional(), address: text(200).optional(), hours: text(200).optional(),
  }),
  social: z.object({
    title: text(120).optional(),
    items: z.array(z.object({ network: z.enum(['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'x', 'pinterest', 'site']), url: z.string().trim().max(300).regex(/^https:\/\/[^\s]+$/, 'Lien https://') })).min(1).max(8),
  }),
  /** Bandeau défilant (une ligne = un élément). */
  marquee: z.object({ text: text(600).min(1), style: z.enum(['plein', 'contour']).default('plein') }),
  'before-after': z.object({ title: text(120).optional(), subtitle: text(300).optional(), items: z.array(z.object({ before: image, after: image, caption: text(120).optional() })).min(1).max(6) }),
  /** Mosaïque de cartes (grandes et petites), avec image ou icône. */
  bento: z.object({
    title: text(120).optional(), subtitle: text(300).optional(),
    items: z.array(z.object({ title: text(80).min(1), text: text(300).optional(), icon: text(4).optional(), image: image.optional(), size: z.enum(['normale', 'grande']).default('normale') })).min(2).max(8),
  }),
  /** Bouton WhatsApp flottant (en bas à droite de chaque écran de la page). */
  whatsapp: z.object({ phone: z.string().trim().max(30).regex(/^\+?[\d\s.-]{6,}$/, 'Numéro WhatsApp'), message: text(200).optional(), label: text(30).default('WhatsApp') }),
  /** Grille de cartes réglable (colonnes, format, coins, ombre… via le style), filtrable par étiquette. */
  cards: z.object({
    layout: z.enum(['grille', 'compacte', 'vitrine', 'liste']).default('grille'),
    title: text(120).optional(), subtitle: text(300).optional(), filters: z.boolean().default(false),
    items: z.array(z.object({
      title: text(80).min(1), text: text(400).optional(), image: image.optional(), icon: text(4).optional(),
      tag: text(30).optional(), linkLabel: text(40).optional(), href: href.optional(),
    })).min(1).max(24),
  }),
  /** Section personnalisée : blocs connus assemblés dans une mise en page (aucun HTML, CSS ou script libre). */
  custom: z.object({
    layout: z.enum(['pile', 'centre', 'deux-colonnes']).default('pile'),
    blocks: z.array(z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('titre'), text: text(160).min(1), size: z.enum(['S', 'M', 'L']).default('M'), col: z.union([z.literal(1), z.literal(2)]).optional() }),
      z.object({ kind: z.literal('texte'), text: text(3000).min(1), col: z.union([z.literal(1), z.literal(2)]).optional() }),
      z.object({ kind: z.literal('image'), src: image, alt: text(160).optional(), col: z.union([z.literal(1), z.literal(2)]).optional() }),
      z.object({ kind: z.literal('bouton'), label: text(40).min(1), href, variant: z.enum(['plein', 'contour', 'lien']).default('plein'), col: z.union([z.literal(1), z.literal(2)]).optional() }),
      z.object({
        kind: z.literal('cartes'), col: z.union([z.literal(1), z.literal(2)]).optional(),
        items: z.array(z.object({ title: text(80).min(1), text: text(400).optional(), image: image.optional(), icon: text(4).optional(), href: href.optional() })).min(1).max(12),
      }),
      z.object({ kind: z.literal('liste'), text: text(1500).min(1), icon: text(4).optional(), col: z.union([z.literal(1), z.literal(2)]).optional() }),
      z.object({ kind: z.literal('separateur'), col: z.union([z.literal(1), z.literal(2)]).optional() }),
    ])).min(1).max(20),
  }),
  /** Fournie par le module « blog ». */
  'blog-list': z.object({ title: text(120).optional(), limit: z.number().int().min(1).max(12).default(3) }),
  /** Fournie par le module « biens » : annonces publiées du site, avec recherche facultative. */
  'property-list': z.object({
    title: text(120).optional(), limit: z.number().int().min(1).max(24).default(6),
    transaction: z.enum(['rent', 'sale']).optional(), search: z.boolean().default(false),
  }),
} as const;

export type SectionType = keyof typeof SECTION_SCHEMAS;
export const isSectionType = (t: string): t is SectionType => t in SECTION_SCHEMAS;

/** Réglages d'une section ajoutée vide (back-office, MCP) : valides tels quels, à personnaliser ensuite. */
export const SECTION_DEFAULTS: Record<SectionType, Record<string, unknown>> = {
  hero: { variant: 'plein', eyebrow: '', title: 'Titre principal', subtitle: 'Une phrase qui dit ce que vous faites et pour qui.', ctaLabel: 'Nous contacter', ctaHref: '/contact', secondaryLabel: '', secondaryHref: '', image: '' },
  'text-image': { title: 'Titre', text: 'Votre texte.', imageSide: 'right' },
  features: { title: 'Nos atouts', subtitle: '', items: [{ icon: '✨', title: 'Atout', text: 'Description courte.' }] },
  banner: { text: 'Nouveau : prenez rendez-vous en ligne.', linkLabel: 'Réserver', href: '/contact' },
  logos: { title: 'Ils nous font confiance', items: [{ name: 'Partenaire', image: '' }] },
  stats: { title: '', items: [{ value: '15 ans', label: 'd\'expérience' }, { value: '1 200', label: 'clients' }, { value: '4,9/5', label: 'note moyenne' }] },
  services: { title: 'Nos services', subtitle: '', items: [{ icon: '✂️', title: 'Service', text: 'Description courte.', price: 'dès 30 €', image: '' }] },
  steps: { title: 'Comment ça marche', items: [{ title: 'Vous nous contactez', text: 'Par téléphone ou par le formulaire.' }, { title: 'Nous faisons le point', text: 'Un échange pour comprendre votre besoin.' }, { title: 'C\'est parti', text: 'Nous nous occupons de tout.' }] },
  testimonials: { title: 'Ils en parlent', items: [{ quote: 'Un accueil et un travail impeccables.', author: 'Camille', role: 'Cliente', rating: 5 }] },
  pricing: { title: 'Tarifs', subtitle: '', items: [{ name: 'Essentiel', price: '49 €', period: '/ mois', features: 'Premier avantage\nDeuxième avantage', ctaLabel: 'Choisir', ctaHref: '/contact', highlighted: false }] },
  team: { title: 'L\'équipe', items: [{ name: 'Prénom Nom', role: 'Fonction', image: '' }] },
  ...sceneDefaults,
  ...businessDefaults,
  'vitrine-3d': { ...showcaseDefaults, title: 'Nos réalisations', items: [
    { image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200', caption: 'Le studio',
      eyebrow: 'Aménagement', description: 'Un espace ouvert où se retrouvent les équipes pour imaginer les prochains projets.', ctaLabel: '', ctaHref: '' },
    { image: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1200', caption: 'Les bureaux',
      eyebrow: 'Architecture', description: 'Des espaces lumineux pour réunir les clients et les collaborateurs.' },
    { image: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=900', caption: 'Les ateliers',
      eyebrow: 'Collaboration', description: 'Une grande table pour passer de la première esquisse au prototype.' },
  ] },
  gallery: { title: 'Galerie', layout: 'deck', items: [
    { image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200', caption: '', description: '' },
    { image: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1200', caption: '' },
    { image: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=1200', caption: '' },
  ] },
  quote: { text: 'Une phrase forte qui résume votre engagement.', author: '' },
  'rich-text': { title: 'Titre', text: 'Votre texte. Les lignes vides séparent les paragraphes ; **gras** possible.' },
  video: { title: 'En vidéo', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', text: '' },
  location: { title: 'Nous trouver', address: '1 rue de l\'Exemple, 75000 Paris', hours: 'Lun–Ven : 9 h – 18 h\nSam : 10 h – 16 h', phone: '', email: '', map: true },
  newsletter: { title: 'Restez informé', text: 'Nos nouveautés, une fois par mois.', buttonLabel: 'Je m\'inscris' },
  'image-full': { image: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1600', caption: '', height: 'moyenne' },
  faq: { title: 'Questions fréquentes', items: [{ q: 'Question ?', a: 'Réponse.' }] },
  cta: { title: 'Un projet ?', text: 'Parlons-en.', label: 'Écrire', href: '/contact' },
  booking: { title: 'Prendre rendez-vous', text: 'Choisissez un jour et un moment : nous confirmons le créneau rapidement.', motifs: ['Premier rendez-vous', 'Estimation', 'Visite'], slots: ['matin', 'apres-midi'], daysAhead: 30, phone: true, buttonLabel: 'Demander ce créneau', externalLabel: 'Réserver en ligne', simplymeetServiceId: '' },
  contact: { title: 'Nous écrire', text: '', phone: true, buttonLabel: 'Envoyer' },
  comparison: { title: 'Pourquoi nous plutôt qu\'ailleurs', subtitle: '', usLabel: 'Avec nous', themLabel: 'Ailleurs', items: [{ point: 'Devis gratuit sous 48 h', us: 'oui', them: 'non' }, { point: 'Interlocuteur unique', us: 'oui', them: 'rarement' }, { point: 'Garantie', us: '2 ans', them: '1 an' }] },
  timeline: { title: 'Notre histoire', items: [{ date: '2012', title: 'Les débuts', text: 'Ouverture du premier atelier.' }, { date: '2018', title: 'Nouvelle adresse', text: 'Un lieu plus grand pour mieux vous accueillir.' }, { date: 'Aujourd\'hui', title: 'Une équipe de 8', text: 'Toujours la même exigence.' }] },
  countdown: { title: 'Offre de lancement', text: 'Profitez de -20 % jusqu\'à la fin du mois.', until: '2027-01-31', ctaLabel: 'J\'en profite', ctaHref: '/contact', endedText: 'L\'offre est terminée, contactez-nous pour la prochaine.' },
  'cta-image': { title: 'Prêt à vous lancer ?', text: 'Un premier échange gratuit, sans engagement.', label: 'Prendre rendez-vous', href: '/contact', image: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=1200', imageSide: 'right' },
  'contact-cards': { title: 'Joignez-nous', phone: '01 23 45 67 89', email: 'contact@exemple.fr', whatsapp: '', address: '', hours: 'Lun–Ven : 9 h – 18 h' },
  social: { title: 'Suivez-nous', items: [{ network: 'instagram', url: 'https://instagram.com/' }, { network: 'facebook', url: 'https://facebook.com/' }] },
  marquee: { text: 'Devis gratuit\nIntervention rapide\nGarantie 2 ans\nPaiement en 3 fois', style: 'plein' },
  'before-after': { title: 'Avant / après', subtitle: 'Faites glisser pour comparer.', items: [{ before: 'https://images.unsplash.com/photo-1484154218962-a197022b5858?w=1200', after: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=1200', caption: 'Rénovation de cuisine' }] },
  bento: { title: 'Ce que nous faisons', subtitle: '', items: [{ title: 'Grande réalisation', text: 'Une carte large pour l\'essentiel.', image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200', size: 'grande' }, { title: 'Atout', text: 'Description courte.', icon: '⚡', size: 'normale' }, { title: 'Autre atout', text: 'Description courte.', icon: '🎯', size: 'normale' }] },
  whatsapp: { phone: '+33 6 12 34 56 78', message: 'Bonjour, je souhaite un renseignement.', label: 'WhatsApp' },
  cards: { layout: 'grille', title: 'Nos services', subtitle: '', filters: false, items: [
    { title: 'Carte 1', text: 'Exemple : une phrase qui décrit ce service.', image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=900', tag: 'Exemple', linkLabel: 'En savoir plus', href: '/contact' },
    { title: 'Carte 2', text: 'Exemple : une phrase qui décrit ce service.', image: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=900', tag: 'Exemple' },
    { title: 'Carte 3', text: 'Exemple : une phrase qui décrit ce service.', image: 'https://images.unsplash.com/photo-1556761175-b413da4baf72?w=900', tag: 'Exemple' },
  ] },
  custom: { layout: 'pile', blocks: [
    { kind: 'titre', text: 'Exemple : section personnalisée', size: 'M' },
    { kind: 'texte', text: 'Assemblez des blocs : titre, texte, image, bouton, cartes, liste, séparateur.' },
    { kind: 'bouton', label: 'Nous contacter', href: '/contact', variant: 'plein' },
  ] },
  'blog-list': { title: 'Actualités', limit: 3 },
  'property-list': { title: 'Nos biens', limit: 6, search: false },
};

/** Description des sections pour les humains et les IA (libellé + champs). */
export const SECTION_DOCS: Record<SectionType, { label: string; fields: string }> = {
  hero: { label: 'Bandeau d\'accueil', fields: 'variant (plein | centre | image : photo en fond | split : texte + photo | degrade : dégradé animé), eyebrow (≤60, petite ligne au-dessus du titre), title (≤120, obligatoire), subtitle (≤300), ctaLabel (≤40), ctaHref (lien /chemin, https://, mailto:, tel:), secondaryLabel / secondaryHref (2e bouton), image (/chemin ou https://)' },
  'text-image': { label: 'Texte et image', fields: 'title (≤120, obligatoire), text (≤2000, obligatoire), image, imageSide (left | right)' },
  features: { label: 'Atouts', fields: 'title (≤120), subtitle (≤300), items : 1 à 9 × { icon (emoji), title (≤80), text (≤400) }' },
  banner: { label: 'Bandeau d\'annonce', fields: 'text (≤160, obligatoire), linkLabel (≤40), href (lien)' },
  logos: { label: 'Logos (clients, partenaires)', fields: 'title (≤120), items : 1 à 12 × { name (≤60), image (logo) }' },
  stats: { label: 'Chiffres clés', fields: 'title (≤120), items : 1 à 6 × { value (≤20, ex. « 15 ans »), label (≤80) }' },
  services: { label: 'Services / prestations (cartes)', fields: 'title (≤120), subtitle (≤300), items : 1 à 12 × { icon (emoji), title (≤80), text (≤400), price (≤40, ex. « dès 30 € »), image }' },
  steps: { label: 'Étapes (comment ça marche)', fields: 'title (≤120), items : 1 à 6 × { title (≤80), text (≤400) } (numérotées)' },
  testimonials: { label: 'Avis clients', fields: 'title (≤120), items : 1 à 9 × { quote (≤600), author (≤80), role (≤80), rating (1 à 5) }' },
  pricing: { label: 'Tarifs / formules', fields: 'title (≤120), subtitle (≤300), items : 1 à 4 × { name, price (ex. « 49 € »), period (ex. « / mois »), features (une ligne par avantage), ctaLabel, ctaHref, highlighted (booléen : formule mise en avant) }' },
  team: { label: 'Équipe', fields: 'title (≤120), items : 1 à 12 × { name (≤80), role (≤80), image (portrait) }' },
  ...sceneDocs,
  ...businessDocs,
  'vitrine-3d': { label: 'Vitrine 3D', fields: 'Fond uni, halos ou orbites. Défilement avec la page (scrollTrigger) ou lecture automatique de 4 à 30 s, lien général facultatif. Choisissez 3 à 8 projets × { image (obligatoire, 16/9 conseillé), caption (titre obligatoire, ≤90), eyebrow (secteur, ≤60), description (≤300), ctaLabel (≤40), ctaHref (lien vers le projet, sinon agrandissement) }' },
  gallery: { label: 'Galerie photos', fields: 'layout (grid, deck = éventail, ribbon = ruban, carousel = carrousel, showcase = scène avec texte, 3 images minimum pour la 3D, grille si absent), title (≤120), items : 1 à 24 × { image (obligatoire), caption (≤120), description (≤400, scène) }' },
  quote: { label: 'Citation', fields: 'text (≤500, obligatoire), author (≤80)' },
  'rich-text': { label: 'Texte libre', fields: 'title (≤120), text (≤8000, obligatoire ; ligne vide = nouveau paragraphe, **gras**, lignes « - » = liste)' },
  video: { label: 'Vidéo', fields: 'title (≤120), url (YouTube ou Vimeo, obligatoire), text (≤400)' },
  location: { label: 'Adresse, horaires et carte', fields: 'title (≤120), address (≤200, obligatoire), hours (≤600, une ligne par jour), phone, email, map (booléen : carte)' },
  newsletter: { label: 'Inscription newsletter (→ CRM)', fields: 'title (≤120, obligatoire), text (≤300), buttonLabel (≤30)' },
  'image-full': { label: 'Grande image', fields: 'image (obligatoire), caption (≤200), height (moyenne | grande)' },
  faq: { label: 'Questions fréquentes', fields: 'title (≤120), items : 1 à 12 × { q (≤200), a (≤1200) }' },
  cta: { label: 'Appel à l\'action', fields: 'title (≤120, obligatoire), text (≤400), label (≤40, obligatoire), href (lien, obligatoire)' },
  booking: { label: 'Prise de rendez-vous (→ CRM)', fields: 'title (obligatoire), text (≤400), motifs : 0 à 8 libellés (ex. « Estimation »), slots : 1 à 4 parmi matin | midi | apres-midi | soir, daysAhead (1–180 : jours proposés), phone (booléen), buttonLabel, externalUrl (https, agenda en ligne existant : lien, jamais intégré), externalLabel, simplymeetServiceId (id d\'un service SimplyMeet du workspace : vrais créneaux et réservation ferme ; service payant ou à plage libre → bouton vers SimplyMeet ; voir list_booking_services). Sans service : demande de créneau à confirmer par l\'équipe (formulaire « rendez-vous » dans le CRM). Démo : formulaire visible, envoi simulé.' },
  contact: { label: 'Formulaire de contact (→ CRM)', fields: 'title (≤120, obligatoire), text (≤400), phone (booléen : champ téléphone), buttonLabel (≤30). Simulé sur une démo ; sur un site actif, la demande va au CRM du workspace.' },
  comparison: { label: 'Comparatif (nous / ailleurs)', fields: 'title, subtitle, usLabel (≤40), themLabel (≤40), items : 1 à 12 × { point (≤120), us (≤60), them (≤60) } — « oui » / « non » deviennent ✓ / ✗' },
  timeline: { label: 'Frise chronologique', fields: 'title, items : 1 à 12 × { date (≤40, ex. « 2018 »), title (≤80), text (≤400) }' },
  countdown: { label: 'Compte à rebours (offre, ouverture, événement)', fields: 'title (obligatoire), text (≤300), until (date AAAA-MM-JJ ou ISO, obligatoire), ctaLabel, ctaHref, endedText (affiché après la date)' },
  'cta-image': { label: 'Appel à l\'action avec photo', fields: 'title (obligatoire), text (≤600), label (obligatoire), href (obligatoire), image (obligatoire), imageSide (left | right)' },
  'contact-cards': { label: 'Cartes de contact (téléphone, e-mail, WhatsApp, adresse)', fields: 'title, phone, email, whatsapp (numéro international), address, hours — seules les cartes remplies s\'affichent' },
  social: { label: 'Réseaux sociaux', fields: 'title, items : 1 à 8 × { network (instagram | facebook | linkedin | tiktok | youtube | x | pinterest | site), url (https://) }' },
  marquee: { label: 'Bandeau défilant', fields: 'text (≤600, une ligne par élément, obligatoire), style (plein | contour)' },
  'before-after': { label: 'Avant / après (curseur)', fields: 'title, subtitle, items : 1 à 6 × { before (image), after (image), caption (≤120) }' },
  bento: { label: 'Mosaïque (bento)', fields: 'title, subtitle, items : 2 à 8 × { title (≤80), text (≤300), icon (emoji), image, size (normale | grande) }' },
  whatsapp: { label: 'Bouton WhatsApp flottant', fields: 'phone (numéro international, obligatoire), message (≤200, pré-rempli), label (≤30)' },
  cards: { label: 'Grille de cartes (réglable)', fields: 'layout (grille | compacte | vitrine : images carrées + ombre douce | liste : une colonne), title, subtitle, filters (booléen : filtres par étiquette), items : 1 à 24 × { title (≤80), text (≤400), image, icon (emoji), tag (≤30, étiquette de filtre), linkLabel, href }. Colonnes, format, coins, bordure, ombre : via le style.' },
  custom: { label: 'Section personnalisée (blocs)', fields: 'layout (pile | centre | deux-colonnes), blocks : 1 à 20 × un bloc { kind: titre { text, size S|M|L } | texte { text } | image { src, alt } | bouton { label, href, variant plein|contour|lien } | cartes { items : 1 à 12 × { title, text, image, icon, href } } | liste { text : une ligne par élément, icon } | separateur ; col 1|2 en deux-colonnes }. Présentation des cartes via le style.' },
  'blog-list': { label: 'Derniers articles (module blog)', fields: 'title (≤120), limit (1 à 12)' },
  'property-list': { label: 'Biens publiés (module biens)', fields: 'title (≤120), limit (1 à 24), transaction (rent | sale, facultatif), search (booléen : champ de recherche)' },
};

/** Familles de la bibliothèque (éditeur et MCP). */
export const SECTION_CATEGORIES: Record<string, SectionType[]> = {
  'Navigation et en-tête': ['hero', 'hero-booking', 'hero-video', 'banner', 'marquee', 'action-bar', 'whatsapp'],
  'Mouvement et 3D': ['vitrine-3d', 'text-object', 'text-carousel', 'image-points', 'image-accordion', 'scroll-story', 'photo-deck', 'photo-ribbon', 'photo-carousel'],
  'Rendez-vous et commerce': ['service-menu', 'next-slots', 'booking', 'recommend', 'opening-hours', 'team-cards', 'offers', 'gift-card', 'loyalty', 'shelf', 'events', 'quote-simulator', 'practical', 'zones'],
  Contenu: ['text-image', 'rich-text', 'tabs', 'image-full', 'video', 'quote', 'timeline', 'gallery', 'lookbook', 'stories', 'reels', 'before-after', 'bento', 'statement', 'downloads', 'custom'],
  Conversion: ['cta', 'cta-image', 'countdown', 'newsletter', 'pricing', 'comparison'],
  Preuves: ['reviews', 'testimonials', 'logos', 'stats', 'team', 'steps', 'features'],
  'Catalogue et offres': ['cards', 'services', 'property-list', 'blog-list', 'faq'],
  Contact: ['contact', 'contact-cards', 'location', 'social'],
};
export const categoryOf = (type: string) => Object.entries(SECTION_CATEGORIES).find(([, list]) => (list as string[]).includes(type))?.[0] ?? 'Contenu';

/** Section → module requis (une section d'un module désactivé n'est pas rendue). */
export const SECTION_MODULE: Partial<Record<SectionType, string>> = { 'blog-list': 'blog', 'property-list': 'property' };

/** Un champ facultatif laissé vide (« ») vaut « absent » : formulaires et réglages par défaut restent valides. */
function dropEmpty(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(dropEmpty);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== '' && x !== undefined && x !== null).map(([k, x]) => [k, dropEmpty(x)]));
  return v;
}

export function validateSection(type: string, settings: unknown): { ok: true; settings: Record<string, unknown> } | { ok: false; error: string } {
  if (!isSectionType(type)) return { ok: false, error: `Type de section inconnu : ${type}` };
  const parsed = SECTION_SCHEMAS[type].safeParse(dropEmpty(settings));
  if (!parsed.success) return { ok: false, error: `${type} : ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}` };
  return { ok: true, settings: parsed.data as Record<string, unknown> };
}

// ─── Modules ────────────────────────────────────────────────────────────────

export interface ModuleDescriptor {
  id: string;
  version: number;
  label: string;
  settingsSchema: z.ZodTypeAny;
  /** Sections fournies. */
  sections: SectionType[];
  /** Routes publiques fournies (motifs de chemin). Désactivé → 404, données conservées. */
  routes: string[];
  capabilities: string[];
  events: string[];
  dependencies: string[];
}

export const MODULES: Record<string, ModuleDescriptor> = {
  blog: {
    id: 'blog', version: 1, label: 'Blog',
    settingsSchema: z.object({
      /**
       * « piklo » : articles écrits dans Piklo (back-office, MCP), rangés sous le site ;
       * « exemple » : articles du site + articles d'exemple stockés avec le site (démos) ;
       * « blog-engine » : API du Blog Engine (sites qui ont déjà un blog ailleurs).
       */
      source: z.enum(['piklo', 'exemple', 'blog-engine']),
      baseUrl: z.string().url().optional(),
      /** Nom de la variable d'environnement qui contient la clé de lecture (la clé n'est jamais stockée ici). */
      keyEnv: z.string().regex(/^[A-Z0-9_]+$/).optional(),
      sample: z.array(z.object({ slug: z.string(), title: z.string(), excerpt: z.string(), body: z.string(), date: z.string() })).max(20).optional(),
    }).superRefine((v, ctx) => {
      if (v.source === 'blog-engine' && (!v.baseUrl || !v.keyEnv)) ctx.addIssue({ code: 'custom', message: 'blog-engine : baseUrl et keyEnv obligatoires' });
    }),
    sections: ['blog-list'], routes: ['blog', 'blog/:slug'],
    capabilities: ['articles:read'], events: [], dependencies: [],
  },
  /**
   * Biens immobiliers (contrat aligné sur Property Engine). Données sous le site : `sites/<siteId>/properties` ;
   * demandes sur un bien → `sites/<siteId>/leads` → CRM Nexus du workspace du site.
   */
  property: {
    id: 'property', version: 1, label: 'Biens (annonces)',
    settingsSchema: z.object({}),
    sections: ['property-list'], routes: ['biens', 'biens/:slug'],
    capabilities: ['properties:read', 'properties:write', 'leads:write'], events: ['property.published', 'lead.received', 'lead.sent'], dependencies: [],
  },
};

export function validateModuleSettings(id: string, settings: unknown) {
  const mod = MODULES[id];
  if (!mod) return { ok: false as const, error: `Module inconnu : ${id}` };
  const parsed = mod.settingsSchema.safeParse(settings);
  return parsed.success ? { ok: true as const, settings: parsed.data as Record<string, unknown> } : { ok: false as const, error: parsed.error.issues.map((i) => i.message).join(' ; ') };
}

// ─── Description des réglages (MCP, documentation) ─────────────────────────

type FieldDoc = { type: string; required: boolean; values?: string[]; max?: number; min?: number; default?: unknown; fields?: Record<string, FieldDoc>; variants?: Record<string, Record<string, FieldDoc>> };

/** Décrit un schéma zod : type, obligatoire, valeurs autorisées, bornes, défaut (dérivé du schéma, jamais recopié). */
export function describeSchema(schema: z.ZodTypeAny): FieldDoc {
  let s: z.ZodTypeAny = schema; let required = true; let def: unknown;
  for (;;) {
    if (s instanceof z.ZodOptional) { required = false; s = s.unwrap(); continue; }
    if (s instanceof z.ZodDefault) { required = false; def = s._def.defaultValue(); s = s._def.innerType; continue; }
    if (s instanceof z.ZodEffects) { s = s.innerType(); continue; }
    break;
  }
  const base = { required, ...(def !== undefined ? { default: def } : {}) };
  if (s instanceof z.ZodEnum) return { type: 'choix', values: [...s.options], ...base };
  if (s instanceof z.ZodLiteral) return { type: 'valeur', values: [String(s.value)], ...base };
  if (s instanceof z.ZodUnion) return { type: 'choix', values: s.options.map((o: z.ZodTypeAny) => (o instanceof z.ZodLiteral ? String(o.value) : 'autre')), ...base };
  if (s instanceof z.ZodString) return { type: 'texte', ...(s.maxLength != null ? { max: s.maxLength } : {}), ...(s.minLength ? { min: s.minLength } : {}), ...base };
  if (s instanceof z.ZodNumber) return { type: 'nombre', ...(s.minValue != null ? { min: s.minValue } : {}), ...(s.maxValue != null ? { max: s.maxValue } : {}), ...base };
  if (s instanceof z.ZodBoolean) return { type: 'booléen', ...base };
  if (s instanceof z.ZodArray) {
    const item = describeSchema(s.element);
    return { type: 'liste', min: s._def.minLength?.value, max: s._def.maxLength?.value, ...(item.fields ? { fields: item.fields } : {}), ...(item.variants ? { variants: item.variants } : {}), ...base };
  }
  if (s instanceof z.ZodDiscriminatedUnion) {
    const du = s as z.ZodDiscriminatedUnion<string, z.ZodObject<z.ZodRawShape>[]>;
    const key = du.discriminator;
    const variants: Record<string, Record<string, FieldDoc>> = {};
    for (const o of du.options) {
      const kind = String((o.shape[key] as z.ZodLiteral<string>).value);
      variants[kind] = Object.fromEntries(Object.entries(o.shape).filter(([k]) => k !== key).map(([k, v]) => [k, describeSchema(v as z.ZodTypeAny)]));
    }
    return { type: `bloc (selon « ${key} »)`, variants, ...base };
  }
  if (s instanceof z.ZodObject) return { type: 'objet', fields: Object.fromEntries(Object.entries(s.shape).map(([k, v]) => [k, describeSchema(v as z.ZodTypeAny)])), ...base };
  return { type: 'valeur', ...base };
}
