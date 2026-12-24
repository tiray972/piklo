/**
 * Presets métier : compositions de pages, sections et modules. Ajouter un métier = ajouter un preset, jamais du code
 * de rendu dédié. Les contenus sont des données d'EXEMPLE (démos), remplacées par le client après souscription.
 */
import type { ModuleConfig, SiteContent, ThemeTokens } from '../core/types';

export interface Preset {
  id: string;
  version: number;
  label: string;
  /** Contenu initial (brouillon) pour un site nommé `name`. */
  build(name: string, theme?: Partial<ThemeTokens>): SiteContent;
  /** Modules du preset ; `demo` : sources d'exemple (aucune connexion réelle). */
  modules(demo: boolean): ModuleConfig[];
}

const baseTheme: ThemeTokens = {
  primary: '#1f2a44', background: '#ffffff', text: '#1b1f2a', accent: '#c8553d',
  headingFont: "Georgia, 'Times New Roman', serif", bodyFont: "'Helvetica Neue', Arial, sans-serif", radius: 10,
};

const sampleArticles = [
  { slug: 'bien-choisir', title: 'Bien choisir : nos 5 conseils', excerpt: 'Ce qu\'il faut regarder avant de se décider.', body: 'Article d\'exemple.\n\nRemplacé par vos articles après la mise en ligne.', date: '2026-11-20' },
  { slug: 'coulisses', title: 'Dans les coulisses', excerpt: 'Une journée type, de l\'ouverture à la fermeture.', body: 'Article d\'exemple.', date: '2026-11-10' },
  { slug: 'nouveautes', title: 'Les nouveautés du mois', excerpt: 'Ce qui change ce mois-ci.', body: 'Article d\'exemple.', date: '2026-11-01' },
];

const blogModule = (demo: boolean): ModuleConfig =>
  ({ id: 'blog', version: 1, enabled: true, settings: demo ? { source: 'exemple', sample: sampleArticles } : { source: 'exemple', sample: [] } });

const img = (id: string, w = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
type Sec = { id: string; type: string; settings: Record<string, unknown> };
const sec = (id: string, type: string, settings: Record<string, unknown>): Sec => ({ id, type, settings });
const contactPage = (title: string, text: string, address?: string, booking?: Record<string, unknown>) => ({ path: 'contact', title, sections: [
  booking ? sec('rendez-vous', 'booking', { title, text, phone: true, ...booking }) : sec('contact', 'contact', { title, text, phone: true, buttonLabel: 'Envoyer' }),
  ...(address ? [sec('acces', 'location', { title: 'Nous trouver', address, hours: 'Lun–Ven : 9 h – 19 h\nSam : 9 h – 17 h', map: true })] : []),
] });

interface BeautyOptions {
  id: string; version: number; label: string; theme: Partial<ThemeTokens>; eyebrow: string; subtitle: string; image: string; motifs: string[];
  /** [catégorie, prestation, durée, prix, détail] */ menu: string[][]; photos: [string, string][]; faq: [string, string][];
}
/**
 * Métiers de la beauté : réservation dès l'accueil, carte des prestations, réalisations, horaires en direct. Aucun avis ni
 * chiffre inventé ; les prix d'exemple sont signalés comme tels dans la page.
 */
const beauty = (o: BeautyOptions): Preset => ({
  id: o.id, version: o.version, label: o.label,
  build: (name, theme) => ({
    name, theme: { ...baseTheme, ...o.theme, ...theme }, footer: { text: `${name} — sur rendez-vous` },
    pages: [
      { path: '', title: name, sections: [
        sec('annonce', 'banner', { text: 'Réservez en ligne, à toute heure.', linkLabel: 'Prendre rendez-vous', href: '/contact' }),
        sec('hero', 'hero-booking', { eyebrow: o.eyebrow, title: name, subtitle: o.subtitle, facts: 'Réservation en ligne 24 h/24\nConfirmation par e-mail', image: o.image, cardTitle: 'Prendre rendez-vous', motifs: o.motifs, buttonLabel: 'Demander ce créneau' }),
        sec('prestations', 'service-menu', { title: 'Prestations et tarifs', subtitle: 'Exemples de prestations et de prix, à remplacer par les vôtres.', layout: 'onglets', bookLabel: 'Réserver', href: '/contact',
          items: o.menu.map(([category, title, duration, price, text]) => ({ category, title, duration, price, ...(text ? { text } : {}) })) }),
        sec('realisations', 'lookbook', { title: 'Réalisations', items: o.photos.map(([id, tag]) => ({ image: img(id, 900), tag })) }),
        sec('cadeau', 'gift-card', { title: 'Offrez un moment', text: 'Une carte cadeau du montant de votre choix, à utiliser sur place.', cardLabel: 'Carte cadeau', amounts: '30 €, 50 €, 100 €', ctaLabel: 'Offrir une carte', ctaHref: '/contact' }),
        sec('horaires', 'opening-hours', { title: 'Horaires', lundi: 'fermé', mardi: '9:30-19:00', mercredi: '9:30-19:00', jeudi: '9:30-20:00', vendredi: '9:30-19:00', samedi: '9:00-18:00', dimanche: 'fermé', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact' }),
        sec('faq', 'faq', { title: 'Questions fréquentes', items: o.faq.map(([q, a]) => ({ q, a })) }),
        sec('acces', 'location', { title: 'Nous trouver', address: '12 rue des Lilas, 75011 Paris', map: true }),
        sec('whatsapp', 'whatsapp', { phone: '+33 6 00 00 00 00', message: 'Bonjour, je voudrais prendre rendez-vous.', label: 'Écrire sur WhatsApp' }),
        sec('barre', 'action-bar', { phone: '01 23 45 67 89', address: '12 rue des Lilas, 75011 Paris', ctaLabel: 'Réserver', ctaHref: '/contact' }),
      ] },
      { path: 'contact', title: 'Rendez-vous', sections: [sec('rendez-vous', 'booking', { title: 'Prendre rendez-vous', text: 'Choisissez la prestation, le jour et le moment : nous confirmons le créneau rapidement.', motifs: o.motifs, slots: ['matin', 'apres-midi', 'soir'], daysAhead: 30, phone: true, buttonLabel: 'Demander ce créneau' })] },
    ],
  }),
  modules: () => [],
});

export const PRESETS: Record<string, Preset> = {
  vitrine: {
    id: 'vitrine', version: 3, label: 'Vitrine (commerce, profession libérale)',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, ...theme },
      footer: { text: `${name} — à votre service.` },
      pages: [
        { path: '', title: name, description: `${name} : présentation, services et contact.`, sections: [
          sec('hero', 'hero', { variant: 'split', eyebrow: 'Bienvenue', title: name, subtitle: 'Une phrase qui dit ce que vous faites, pour qui, et pourquoi vous.', ctaLabel: 'Nous contacter', ctaHref: '/contact', secondaryLabel: 'Nos services', secondaryHref: '/services', image: img('photo-1497366216548-37526070297c') }),
          sec('defile', 'marquee', { text: 'Devis gratuit\nRéponse sous 24 h\nInterlocuteur unique\nSatisfaction garantie', style: 'plein' }),
          sec('chiffres', 'stats', { items: [{ value: '15 ans', label: 'd\'expérience' }, { value: '1 200', label: 'clients accompagnés' }, { value: '4,9/5', label: 'note moyenne' }] }),
          sec('atouts', 'features', { title: 'Pourquoi nous choisir', subtitle: 'Ce qui fait la différence, concrètement.', items: [
            { icon: '🤝', title: 'Proximité', text: 'Un interlocuteur unique, joignable.' },
            { icon: '🎯', title: 'Savoir-faire', text: 'Des années d\'expérience dans le métier.' },
            { icon: '⚡', title: 'Réactivité', text: 'Une réponse sous 24 h ouvrées.' },
          ] }),
          sec('etapes', 'steps', { title: 'Comment ça marche', items: [
            { title: 'Vous nous contactez', text: 'Par téléphone ou par le formulaire.' },
            { title: 'Nous faisons le point', text: 'Un échange pour comprendre votre besoin.' },
            { title: 'Nous nous occupons de tout', text: 'Vous suivez l\'avancement à chaque étape.' },
          ] }),
          sec('comparatif', 'comparison', { title: 'La différence, point par point', usLabel: 'Avec nous', themLabel: 'Ailleurs', items: [
            { point: 'Premier rendez-vous offert', us: 'oui', them: 'non' }, { point: 'Interlocuteur unique', us: 'oui', them: 'rarement' },
            { point: 'Réponse sous 24 h', us: 'oui', them: 'non' }, { point: 'Prix annoncé à l\'avance', us: 'oui', them: 'variable' },
          ] }),
          sec('avis', 'testimonials', { title: 'Ils nous ont fait confiance', items: [
            { quote: 'Réactifs, clairs et efficaces. Je recommande sans hésiter.', author: 'Julie M.', role: 'Cliente', rating: 5 },
            { quote: 'Un vrai suivi, du premier appel à la livraison.', author: 'Karim B.', role: 'Client', rating: 5 },
            { quote: 'Le meilleur rapport qualité-prix que j\'ai trouvé.', author: 'Sophie L.', role: 'Cliente', rating: 5 },
          ] }),
          sec('blog', 'blog-list', { title: 'Actualités', limit: 3 }),
          sec('cta', 'cta', { title: 'Un projet ?', text: 'Parlons-en : la première consultation est offerte.', label: 'Écrire', href: '/contact' }),
        ] },
        { path: 'services', title: 'Services', sections: [
          sec('services', 'services', { title: 'Nos services', subtitle: 'Des formules claires, adaptées à chaque besoin.', items: [
            { icon: '🧭', title: 'Conseil', text: 'Un diagnostic de votre situation et des recommandations concrètes.', price: 'dès 90 €' },
            { icon: '🛠️', title: 'Réalisation', text: 'Nous prenons en charge le projet de A à Z.', price: 'sur devis' },
            { icon: '🔄', title: 'Suivi', text: 'Un accompagnement dans la durée.', price: 'dès 49 € / mois' },
          ] }),
          sec('faq', 'faq', { title: 'Questions fréquentes', items: [
            { q: 'Quels sont vos délais ?', a: 'Une première réponse sous 24 h ouvrées, un démarrage sous une semaine.' },
            { q: 'Intervenez-vous partout ?', a: 'Oui, sur place dans la région et à distance partout ailleurs.' },
          ] }),
        ] },
        contactPage('Contact', 'Réponse sous 24 h ouvrées.'),
        { path: 'blog', title: 'Actualités', sections: [sec('blog-liste', 'blog-list', { title: 'Toutes les actualités', limit: 12 })] },
      ],
    }),
    modules: (demo) => [blogModule(demo)],
  },

  /** Même moteur, autre métier : aucune ligne de code dédiée, seulement des pages et des sections. */
  salon: beauty({
    id: 'salon', version: 6, label: 'Salon de coiffure', theme: { primary: '#3d2a3a', accent: '#b8763e', headingFont: "'Didot', Georgia, serif", radius: 22 },
    eyebrow: 'Salon de coiffure', subtitle: 'Coupes, couleurs et soins, dans un lieu calme.', image: img('photo-1580618672591-eb180b1a973f'),
    motifs: ['Coupe', 'Couleur', 'Soin', 'Autre'],
    menu: [
      ['Coupe', 'Coupe et brushing', '45 min', '45 €', 'Diagnostic, shampoing, coupe et coiffage.'], ['Coupe', 'Coupe courte', '30 min', '28 €'], ['Coupe', 'Brushing', '30 min', '25 €'],
      ['Couleur', 'Coloration racines', '1 h 15', '48 €'], ['Couleur', 'Balayage', '2 h', 'dès 95 €', 'Patine comprise.'],
      ['Soins', 'Soin profond', '20 min', '25 €'], ['Soins', 'Lissage', '2 h 30', 'dès 150 €'],
    ],
    photos: [['photo-1521590832167-7bcbfaa6381f', 'Le salon'], ['photo-1562322140-8baeececf3df', 'Coiffage'], ['photo-1595476108010-b4d1f102b1b1', 'Coiffage'], ['photo-1522337360788-8b13dee7a37e', 'Couleur']],
    faq: [['Faut-il réserver ?', 'Oui : choisissez votre créneau en ligne, à toute heure.'], ['Comment annuler ou déplacer ?', 'Appelez-nous ou répondez à l\'e-mail de confirmation, si possible la veille.']],
  }),

  barbier: beauty({
    id: 'barbier', version: 1, label: 'Barbier', theme: { primary: '#17130f', accent: '#b0702f', background: '#fbf8f3', headingFont: "'Avenir Next Condensed', 'Arial Narrow', Arial, sans-serif", radius: 6 },
    eyebrow: 'Barbier', subtitle: 'Coupe, dégradé et barbe à l\'ancienne, sur rendez-vous.', image: img('photo-1585747860715-2ba37e788b70'),
    motifs: ['Coupe', 'Barbe', 'Coupe et barbe', 'Autre'],
    menu: [
      ['Cheveux', 'Coupe homme', '30 min', '25 €'], ['Cheveux', 'Dégradé', '40 min', '28 €'], ['Cheveux', 'Coupe enfant', '25 min', '18 €'],
      ['Barbe', 'Taille de barbe', '20 min', '15 €'], ['Barbe', 'Rasage à l\'ancienne', '30 min', '25 €', 'Serviette chaude et soin après-rasage.'],
      ['Formules', 'Coupe et barbe', '50 min', '38 €'],
    ],
    photos: [['photo-1599351431202-1e0f0137899a', 'Dégradé'], ['photo-1503951914875-452162b0f3f1', 'Barbe'], ['photo-1622286342621-4bd786c2447c', 'Coupe'], ['photo-1621605815971-fbc98d665033', 'Le lieu']],
    faq: [['Peut-on venir sans rendez-vous ?', 'Oui s\'il reste une place ; réserver en ligne garantit votre créneau.'], ['Combien de temps prévoir ?', 'La durée de chaque prestation est indiquée dans la carte.']],
  }),

  institut: beauty({
    id: 'institut', version: 1, label: 'Institut de beauté, ongles, massage', theme: { primary: '#4a3b35', accent: '#b0685c', background: '#fdf9f6', headingFont: "'Didot', Georgia, serif", radius: 26 },
    eyebrow: 'Institut & bien-être', subtitle: 'Soins du visage, ongles et massages, sur rendez-vous.', image: img('photo-1544161515-4ab6ce6db874'),
    motifs: ['Soin du visage', 'Ongles', 'Massage', 'Autre'],
    menu: [
      ['Visage', 'Soin éclat', '45 min', '55 €'], ['Visage', 'Soin complet', '1 h 15', '80 €', 'Nettoyage, gommage, masque et modelage.'],
      ['Ongles', 'Manucure', '40 min', '35 €'], ['Ongles', 'Pose semi-permanent', '1 h', '42 €'],
      ['Corps', 'Massage relaxant', '1 h', '70 €'], ['Corps', 'Gommage', '30 min', '40 €'],
    ],
    photos: [['photo-1570172619644-dfd03ed5d881', 'Visage'], ['photo-1610992015732-2449b76344bc', 'Ongles'], ['photo-1604654894610-df63bc536371', 'Ongles'], ['photo-1519823551278-64ac92734fb1', 'Massage'], ['photo-1540555700478-4be289fbecef', 'Le lieu']],
    faq: [['Comment se préparer ?', 'Venez quelques minutes avant ; signalez-nous toute allergie ou grossesse.'], ['Peut-on offrir un soin ?', 'Oui, avec une carte cadeau du montant de votre choix.']],
  }),

  ongles: beauty({
    id: 'ongles', version: 1, label: 'Onglerie, nail artist', theme: { primary: '#4a2437', accent: '#b8476f', background: '#fff9fa', headingFont: "'Didot', Georgia, serif", radius: 26 },
    eyebrow: 'Nail artist', subtitle: 'Manucure, semi-permanent, gel et nail art, sur rendez-vous.', image: img('photo-1604902396830-aca29e19b067'),
    motifs: ['Semi-permanent', 'Pose gel', 'Remplissage', 'Nail art', 'Autre'],
    menu: [
      ['Manucure', 'Manucure simple', '40 min', '30 €', 'Limage, cuticules et soin des mains.'], ['Manucure', 'Semi-permanent mains', '1 h', '38 €'],
      ['Manucure', 'Semi-permanent pieds', '1 h', '42 €'], ['Gel', 'Pose gel, longueur naturelle', '1 h 30', '55 €'],
      ['Gel', 'Extensions', '2 h', '70 €', 'Longueur et forme au choix.'], ['Gel', 'Remplissage', '1 h 15', '45 €'],
      ['Nail art', 'Décor simple, par ongle', '10 min', '3 €'], ['Nail art', 'Décor complet', '30 min', '20 €'], ['Dépose', 'Dépose et soin', '30 min', '15 €'],
    ],
    photos: [['photo-1607779097040-26e80aa78e66', 'Semi-permanent'], ['photo-1612887390768-fb02affea7a6', 'Gel'], ['photo-1571290274554-6a2eaa771e5f', 'Nail art'], ['photo-1632345031435-8727f6897d53', 'Soin des mains'], ['photo-1610992015732-2449b76344bc', 'Naturel'], ['photo-1522337660859-02fbefca4702', 'Semi-permanent']],
    faq: [['Combien de temps tient la pose ?', 'La tenue dépend de la technique et de vos habitudes : nous vous conseillons au premier rendez-vous.'], ['Puis-je venir avec un modèle ?', 'Oui, apportez une photo : nous vous disons ce qui est possible et le temps à prévoir.'], ['Faut-il prévoir une dépose ?', 'Précisez-le en réservant si vous portez déjà une pose, pour réserver le bon créneau.']],
  }),

  /** Pilote immobilier Gustave : catalogue de biens (module « biens »), demandes → CRM Nexus, blog. */
  immobilier: {
    id: 'immobilier', version: 5, label: 'Agence immobilière',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#000000', background: '#ffffff', accent: '#ff66b2', headingFont: "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", radius: 14, ...theme },
      footer: { text: name },
      pages: [
        { path: '', title: name, sections: [
          sec('hero', 'hero', { variant: 'image', eyebrow: 'Achat · Vente · Location', title: name, subtitle: 'Acheter, vendre ou louer, avec un interlocuteur qui connaît le marché.', ctaLabel: 'Voir les biens', ctaHref: '/biens', secondaryLabel: 'Prendre rendez-vous', secondaryHref: '/rendez-vous', image: img('photo-1512453979798-5ea266f8880c') }),
          sec('biens', 'property-list', { title: 'Biens à la une', limit: 3, search: false }),
          sec('chiffres', 'stats', { items: [{ value: '250+', label: 'biens vendus ou loués' }, { value: '48 h', label: 'pour une première sélection' }, { value: '100 %', label: 'accompagnement jusqu\'aux clés' }] }),
          sec('methode', 'steps', { title: 'Notre méthode', items: [
            { title: 'Votre projet', text: 'Budget, quartiers, calendrier : on pose tout à plat.' },
            { title: 'La sélection', text: 'Des biens vérifiés, visités pour vous si besoin.' },
            { title: 'La signature', text: 'Négociation, démarches et remise des clés.' },
          ] }),
          sec('avis', 'testimonials', { title: 'Ils ont trouvé', items: [
            { quote: 'Une sélection pertinente dès la première semaine.', author: 'Thomas et Léa', role: 'Acquéreurs', rating: 5 },
            { quote: 'Vendu au bon prix, sans stress.', author: 'Nadia', role: 'Vendeuse', rating: 5 },
          ] }),
          sec('estimation', 'cta-image', { title: 'Combien vaut votre bien ?', text: 'Une estimation gratuite et argumentée, à partir des ventes récentes du quartier.', label: 'Demander une estimation', href: '/rendez-vous', image: img('photo-1560518883-ce09059eeffa', 1200), imageSide: 'left' }),
          sec('blog', 'blog-list', { title: 'Guides et marché', limit: 3 }),
          sec('cta', 'cta', { title: 'Un projet immobilier ?', text: 'Parlons-en, sans engagement.', label: 'Nous écrire', href: '/contact' }),
        ] },
        { path: 'biens', title: 'Biens', sections: [sec('biens-liste', 'property-list', { title: 'Tous nos biens', limit: 24, search: true })] },
        { path: 'agence', title: 'L\'agence', sections: [
          sec('agence-hero', 'hero', { variant: 'centre', eyebrow: 'L\'agence', title: `${name}, votre agence de quartier`, subtitle: 'Une équipe locale, disponible, qui connaît chaque rue et chaque prix.', ctaLabel: 'Prendre rendez-vous', ctaHref: '/rendez-vous' }),
          sec('agence-histoire', 'text-image', { title: 'Notre histoire', text: `${name} accompagne les propriétaires, acquéreurs et locataires du secteur.\n\nNotre métier : estimer juste, présenter les biens avec soin et suivre chaque dossier jusqu'aux clés.`, image: img('photo-1556761175-b413da4baf72', 1200), imageSide: 'right' }),
          sec('agence-engagements', 'features', { title: 'Nos engagements', items: [
            { icon: '📍', title: 'Expertise locale', text: 'Prix récents, quartiers, écoles, transports : des réponses précises.' },
            { icon: '🤝', title: 'Un interlocuteur unique', text: 'La même personne du premier appel à la signature.' },
            { icon: '📸', title: 'Des annonces soignées', text: 'Photos, descriptions et diffusion sur les bons portails.' },
          ] }),
          sec('agence-equipe', 'team', { title: 'L\'équipe', items: [
            { name: 'Prénom Nom', role: 'Directeur·rice d\'agence', image: img('photo-1560250097-0b93528c311a', 600) },
            { name: 'Prénom Nom', role: 'Conseiller·ère transaction', image: img('photo-1573496359142-b8d87734a5a2', 600) },
            { name: 'Prénom Nom', role: 'Gestion locative', image: img('photo-1519085360753-af0119f7cbe7', 600) },
          ] }),
          sec('agence-joindre', 'contact-cards', { title: 'Nous joindre', phone: '04 00 00 00 00', email: 'contact@agence-exemple.fr', hours: 'Lun–Sam : 9 h – 19 h' }),
          sec('agence-acces', 'location', { title: 'Nous trouver', address: 'Adresse de l\'agence', hours: 'Lun–Sam : 9 h – 19 h', map: true }),
        ] },
        { path: 'rendez-vous', title: 'Rendez-vous', sections: [sec('rendez-vous', 'booking', { title: 'Prendre rendez-vous', text: 'Estimation, visite, projet d\'achat ou de location : choisissez le jour et le moment, nous confirmons rapidement.', motifs: ['Estimation de mon bien', 'Visite d\'un bien', 'Projet d\'achat', 'Mise en location'], slots: ['matin', 'apres-midi', 'soir'], daysAhead: 30, phone: true, buttonLabel: 'Demander ce créneau' })] },
        { path: 'contact', title: 'Contact', sections: [sec('contact', 'contact', { title: 'Votre projet', text: 'Décrivez votre recherche ou votre bien.', phone: true, buttonLabel: 'Envoyer' })] },
        { path: 'blog', title: 'Guides', sections: [sec('blog-liste', 'blog-list', { title: 'Guides et marché', limit: 12 })] },
      ],
    }),
    modules: (demo) => [blogModule(demo), { id: 'property', version: 1, enabled: true, settings: {} }],
  },

  restaurant: {
    id: 'restaurant', version: 3, label: 'Restaurant, café, traiteur',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#2b2118', background: '#fbf7f1', text: '#2b2118', accent: '#b5542c', headingFont: "Georgia, 'Times New Roman', serif", radius: 6, ...theme },
      footer: { text: `${name} — cuisine maison` },
      pages: [
        { path: '', title: name, sections: [
          sec('hero', 'hero', { variant: 'image', eyebrow: 'Cuisine de saison', title: name, subtitle: 'Des produits frais, une carte courte, une adresse où l\'on revient.', ctaLabel: 'Réserver une table', ctaHref: '/contact', secondaryLabel: 'Voir la carte', secondaryHref: '/carte', image: img('photo-1414235077428-338989a2e8c0') }),
          sec('histoire', 'text-image', { title: 'Notre histoire', text: 'Une cuisine simple et généreuse, faite chaque matin avec les producteurs du coin.\n\nLa carte change avec les saisons.', image: img('photo-1556910103-1c02745aae4d', 1200), imageSide: 'right' }),
          sec('plats', 'services', { title: 'Nos incontournables', items: [
            { title: 'Entrée du marché', text: 'Selon l\'arrivage du jour.', price: '9 €', image: img('photo-1546069901-ba9599a7e63c', 800) },
            { title: 'Plat signature', text: 'Cuisson lente, jus maison.', price: '22 €', image: img('photo-1504674900247-0877df9cc836', 800) },
            { title: 'Dessert du chef', text: 'Fait maison, chaque jour.', price: '8 €', image: img('photo-1551024601-bec78aea704b', 800) },
          ] }),
          sec('citation', 'quote', { text: 'Le goût des choses simples, bien faites.', author: 'Le chef' }),
          sec('histoire-dates', 'timeline', { title: 'De 2014 à aujourd\'hui', items: [{ date: '2014', title: 'Ouverture', text: 'Vingt couverts et une carte de cinq plats.' }, { date: '2019', title: 'La terrasse', text: 'Trente places de plus aux beaux jours.' }, { date: 'Aujourd\'hui', title: 'Toujours fait maison', text: 'Les mêmes producteurs, une carte qui suit les saisons.' }] }),
          sec('acces', 'location', { title: 'Infos pratiques', address: '8 place du Marché, 69002 Lyon', hours: 'Mar–Sam : 12 h – 14 h 30, 19 h – 22 h 30\nDim–Lun : fermé', map: true }),
          sec('reseaux', 'social', { title: 'Le plat du jour, chaque midi', items: [{ network: 'instagram', url: 'https://instagram.com/' }, { network: 'facebook', url: 'https://facebook.com/' }] }),
        ] },
        { path: 'carte', title: 'La carte', sections: [
          sec('carte', 'rich-text', { title: 'La carte', text: '**Entrées**\n- Velouté de saison — 8 €\n- Burrata, tomates anciennes — 12 €\n\n**Plats**\n- Volaille fermière, jus corsé — 21 €\n- Poisson du jour — 24 €\n\n**Desserts**\n- Tarte du moment — 8 €\n- Mousse au chocolat — 7 €' }),
        ] },
        { path: 'contact', title: 'Réserver', sections: [sec('reservation', 'booking', { title: 'Réserver une table', text: 'Indiquez le jour et le service, et le nombre de couverts en précision : nous confirmons votre table.', motifs: ['Déjeuner', 'Dîner', 'Groupe / événement'], slots: ['midi', 'soir'], daysAhead: 60, phone: true, buttonLabel: 'Demander une réservation' })] },
      ],
    }),
    modules: () => [],
  },

  coach: {
    id: 'coach', version: 2, label: 'Coach, consultant, formateur',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#13315c', accent: '#2a9d8f', headingFont: "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", radius: 16, ...theme },
      footer: { text: `${name} — accompagnement et formation` },
      pages: [
        { path: '', title: name, sections: [
          sec('hero', 'hero', { variant: 'degrade', eyebrow: 'Coaching & formation', title: 'Avancez plus vite, avec méthode', subtitle: `${name} accompagne les dirigeants et les équipes qui veulent passer un cap.`, ctaLabel: 'Réserver un appel découverte', ctaHref: '/contact', secondaryLabel: 'Voir les offres', secondaryHref: '/offres' }),
          sec('logos', 'logos', { title: 'Ils m\'ont fait confiance', items: [{ name: 'NOVA' }, { name: 'ATLAS' }, { name: 'KAIROS' }, { name: 'ORBIT' }] }),
          sec('approche', 'text-image', { title: 'Mon approche', text: 'Des séances concrètes, des objectifs mesurables et un suivi entre les rendez-vous.\n\n- Un diagnostic de départ\n- Un plan d\'action clair\n- Des points d\'étape réguliers', image: img('photo-1552664730-d307ca884978', 1200), imageSide: 'left' }),
          sec('video', 'video', { title: 'En 2 minutes', url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4', text: 'Ce que vous pouvez attendre d\'un accompagnement.' }),
          sec('avis', 'testimonials', { title: 'Témoignages', items: [
            { quote: 'En trois mois, mon équipe a gagné en clarté et en sérénité.', author: 'Marc D.', role: 'Dirigeant', rating: 5 },
            { quote: 'Des outils simples que j\'utilise encore chaque semaine.', author: 'Amina K.', role: 'Manager', rating: 5 },
          ] }),
          sec('offre', 'countdown', { title: 'Programme de printemps : 5 places', text: 'Inscriptions ouvertes jusqu\'au 31 mars.', until: '2027-03-31', ctaLabel: 'Réserver ma place', ctaHref: '/contact', endedText: 'Inscriptions closes : rejoignez la liste d\'attente.' }),
          sec('newsletter', 'newsletter', { title: 'La lettre du mois', text: 'Un conseil concret par mois, pas plus.', buttonLabel: 'Je m\'inscris' }),
        ] },
        { path: 'offres', title: 'Offres', sections: [
          sec('offres', 'pricing', { title: 'Offres', subtitle: 'Sans engagement de durée.', items: [
            { name: 'Séance', price: '120 €', period: '/ séance', features: '1 h en visio ou en présentiel\nCompte rendu écrit', ctaLabel: 'Réserver', ctaHref: '/contact' },
            { name: 'Programme', price: '1 200 €', period: '/ 3 mois', features: '10 séances\nSuivi entre les séances\nOutils et exercices', ctaLabel: 'Commencer', ctaHref: '/contact', highlighted: true },
            { name: 'Équipe', price: 'Sur devis', features: 'Ateliers collectifs\nFormation sur mesure', ctaLabel: 'En parler', ctaHref: '/contact' },
          ] }),
          sec('faq', 'faq', { title: 'Questions fréquentes', items: [{ q: 'Les séances sont-elles en visio ?', a: 'Au choix : en visio ou en présentiel.' }, { q: 'Est-ce finançable ?', a: 'Selon votre situation, oui : demandez-moi.' }] }),
        ] },
        contactPage('Contact', 'Un appel découverte de 20 minutes, offert.'),
      ],
    }),
    modules: () => [],
  },

  artisan: {
    id: 'artisan', version: 2, label: 'Artisan, bâtiment, dépannage',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#1d3557', accent: '#f4a261', headingFont: "'Helvetica Neue', Arial, sans-serif", radius: 8, ...theme },
      footer: { text: `${name} — devis gratuit` },
      pages: [
        { path: '', title: name, sections: [
          sec('annonce', 'banner', { text: 'Urgence ? Intervention sous 24 h.', linkLabel: 'Nous appeler', href: '/contact' }),
          sec('hero', 'hero', { variant: 'split', eyebrow: 'Artisan certifié', title: name, subtitle: 'Rénovation, installation et dépannage. Devis gratuit, travail soigné, chantier propre.', ctaLabel: 'Demander un devis', ctaHref: '/contact', image: img('photo-1581578731548-c64695cc6952', 1200) }),
          sec('services', 'services', { title: 'Nos interventions', items: [
            { icon: '🔧', title: 'Dépannage', text: 'Intervention rapide, diagnostic clair.' },
            { icon: '🏠', title: 'Rénovation', text: 'Du rafraîchissement à la rénovation complète.' },
            { icon: '⚙️', title: 'Installation', text: 'Équipements neufs, posés dans les règles.' },
          ] }),
          sec('chiffres', 'stats', { items: [{ value: '20 ans', label: 'de métier' }, { value: '24 h', label: 'délai d\'intervention' }, { value: '10 ans', label: 'garantie décennale' }] }),
          sec('avant-apres', 'before-after', { title: 'Avant / après', subtitle: 'Faites glisser pour comparer.', items: [{ before: img('photo-1484154218962-a197022b5858', 1200), after: img('photo-1556911220-bff31c812dba', 1200), caption: 'Rénovation de cuisine' }] }),
          sec('comparatif', 'comparison', { title: 'Pourquoi nous appeler', usLabel: 'Avec nous', themLabel: 'Ailleurs', items: [{ point: 'Devis gratuit sous 48 h', us: 'oui', them: 'non' }, { point: 'Garantie décennale', us: 'oui', them: 'pas toujours' }, { point: 'Chantier laissé propre', us: 'oui', them: 'non' }] }),
          sec('realisations', 'gallery', { title: 'Réalisations', items: [
            { image: img('photo-1503387762-592deb58ef4e', 800) }, { image: img('photo-1484154218962-a197022b5858', 800) }, { image: img('photo-1600585154340-be6161a56a0c', 800) },
          ] }),
          sec('avis', 'testimonials', { title: 'Avis clients', items: [{ quote: 'Ponctuel, soigneux et de bon conseil.', author: 'M. Lefèvre', rating: 5 }] }),
          sec('cta', 'cta', { title: 'Un chantier en vue ?', text: 'Devis gratuit sous 48 h.', label: 'Demander un devis', href: '/contact' }),
          sec('whatsapp', 'whatsapp', { phone: '+33 6 12 34 56 78', message: 'Bonjour, je voudrais un devis.', label: 'Devis sur WhatsApp' }),
        ] },
        contactPage('Devis', 'Décrivez les travaux, nous vous rappelons.', 'Zone d\'intervention : 30 km autour de Bordeaux'),
      ],
    }),
    modules: () => [],
  },

  sante: {
    id: 'sante', version: 3, label: 'Cabinet (santé, paramédical, bien-être)',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#0f4c5c', accent: '#5fa8d3', headingFont: "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", radius: 18, ...theme },
      footer: { text: `${name} — sur rendez-vous` },
      pages: [
        { path: '', title: name, sections: [
          sec('hero', 'hero', { variant: 'centre', eyebrow: 'Cabinet', title: name, subtitle: 'Une prise en charge attentive, sur rendez-vous.', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact' }),
          sec('soins', 'features', { title: 'Consultations', items: [
            { icon: '🩺', title: 'Bilan', text: 'Un premier rendez-vous pour faire le point.' },
            { icon: '💆', title: 'Séances', text: 'Un suivi adapté à votre situation.' },
            { icon: '🏡', title: 'À domicile', text: 'Sur demande, selon le secteur.' },
          ] }),
          sec('equipe', 'team', { title: 'Le cabinet', items: [{ name: 'Dr Prénom Nom', role: 'Praticien' }, { name: 'Prénom Nom', role: 'Assistante' }] }),
          sec('faq', 'faq', { title: 'Informations pratiques', items: [{ q: 'Les séances sont-elles remboursées ?', a: 'Selon votre mutuelle : renseignez-vous auprès d\'elle.' }, { q: 'Comment annuler ?', a: 'Au moins 24 h à l\'avance, par téléphone ou e-mail.' }] }),
          sec('joindre', 'contact-cards', { title: 'Nous joindre', phone: '05 61 00 00 00', email: 'contact@cabinet-exemple.fr', hours: 'Lun–Ven : 8 h 30 – 19 h' }),
          sec('acces', 'location', { title: 'Accès', address: '5 avenue de la Gare, 31000 Toulouse', hours: 'Lun–Ven : 8 h 30 – 19 h', map: true }),
        ] },
        contactPage('Rendez-vous', 'Choisissez le motif, le jour et le moment ; nous confirmons par téléphone.', undefined, { motifs: ['Première consultation', 'Suivi', 'Urgence'], slots: ['matin', 'apres-midi'], daysAhead: 30, buttonLabel: 'Demander ce créneau' }),
      ],
    }),
    modules: () => [],
  },

  agence: {
    id: 'agence', version: 2, label: 'Agence, studio, freelance créatif',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#111111', background: '#ffffff', text: '#111111', accent: '#6d28d9', headingFont: "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", radius: 12, ...theme },
      footer: { text: `${name} — studio` },
      pages: [
        { path: '', title: name, sections: [
          sec('hero', 'hero', { variant: 'degrade', eyebrow: 'Studio', title: 'Des marques qui se remarquent', subtitle: `${name} conçoit sites, identités et contenus qui font vendre.`, ctaLabel: 'Démarrer un projet', ctaHref: '/contact', secondaryLabel: 'Nos réalisations', secondaryHref: '/realisations' }),
          sec('logos', 'logos', { title: 'Clients', items: [{ name: 'LUMEN' }, { name: 'VERTEX' }, { name: 'MAISON 8' }, { name: 'NORD' }, { name: 'OASIS' }] }),
          sec('defile', 'marquee', { text: 'Identité\nSites web\nE-commerce\nVidéo\nRéseaux sociaux\nCampagnes', style: 'contour' }),
          sec('expertises', 'services', { title: 'Expertises', items: [
            { icon: '🎨', title: 'Identité', text: 'Logo, charte, univers de marque.' },
            { icon: '💻', title: 'Sites', text: 'Sites vitrines et e-commerce rapides.' },
            { icon: '📣', title: 'Contenus', text: 'Vidéo, réseaux sociaux, campagnes.' },
          ] }),
          sec('mosaique', 'bento', { title: 'Projets récents', items: [
            { title: 'Refonte Lumen', text: 'Identité et site, +40 % de demandes.', image: img('photo-1561070791-2526d30994b5', 1200), size: 'grande' },
            { title: 'Vertex', text: 'E-commerce livré en 3 semaines.', icon: '⚡' },
            { title: 'Nord', text: 'Campagne vidéo, 1,2 M de vues.', icon: '🎬' },
          ] }),
          sec('chiffres', 'stats', { items: [{ value: '120', label: 'projets livrés' }, { value: '9/10', label: 'clients reviennent' }, { value: '3 sem.', label: 'pour un site' }] }),
          sec('etapes', 'steps', { title: 'Comment on travaille', items: [{ title: 'Atelier', text: 'Objectifs, cibles, inspirations.' }, { title: 'Création', text: 'Maquettes et allers-retours rapides.' }, { title: 'Lancement', text: 'Mise en ligne et suivi des résultats.' }] }),
          sec('avis', 'testimonials', { title: 'Ils en parlent', items: [{ quote: 'Une équipe rapide, créative et à l\'écoute.', author: 'Élodie R.', role: 'Fondatrice', rating: 5 }] }),
          sec('cta', 'cta', { title: 'Un projet en tête ?', text: 'Réponse sous 24 h.', label: 'Parlons-en', href: '/contact' }),
        ] },
        { path: 'realisations', title: 'Réalisations', sections: [
          sec('galerie', 'gallery', { title: 'Réalisations', items: [
            { image: img('photo-1561070791-2526d30994b5', 800), caption: 'Identité — Lumen' }, { image: img('photo-1559028012-481c04fa702d', 800), caption: 'Site — Vertex' },
            { image: img('photo-1542744173-8e7e53415bb0', 800), caption: 'Campagne — Nord' }, { image: img('photo-1558655146-9f40138edfeb', 800), caption: 'Packaging — Oasis' },
          ] }),
        ] },
        contactPage('Contact', 'Parlez-nous de votre projet.'),
      ],
    }),
    modules: () => [],
  },
};
