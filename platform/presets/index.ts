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

export const PRESETS: Record<string, Preset> = {
  vitrine: {
    id: 'vitrine', version: 1, label: 'Vitrine (commerce, artisan, profession libérale)',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, ...theme },
      footer: { text: `${name} — site de démonstration` },
      pages: [
        { path: '', title: name, description: `${name} : présentation, services et contact.`, sections: [
          { id: 'hero', type: 'hero', settings: { title: name, subtitle: 'Une phrase qui dit ce que vous faites et pour qui.', ctaLabel: 'Nous contacter', ctaHref: '/contact' } },
          { id: 'atouts', type: 'features', settings: { title: 'Pourquoi nous choisir', items: [
            { title: 'Proximité', text: 'Un interlocuteur unique, joignable.' },
            { title: 'Savoir-faire', text: 'Des années d\'expérience dans le métier.' },
            { title: 'Réactivité', text: 'Une réponse sous 24 h ouvrées.' },
          ] } },
          { id: 'blog', type: 'blog-list', settings: { title: 'Actualités', limit: 3 } },
          { id: 'cta', type: 'cta', settings: { title: 'Un projet ?', text: 'Parlons-en.', label: 'Écrire', href: '/contact' } },
        ] },
        { path: 'contact', title: 'Contact', sections: [{ id: 'contact', type: 'contact', settings: { title: 'Nous écrire', text: 'Réponse sous 24 h ouvrées.' } }] },
        { path: 'blog', title: 'Actualités', sections: [{ id: 'blog-liste', type: 'blog-list', settings: { title: 'Toutes les actualités', limit: 12 } }] },
      ],
    }),
    modules: (demo) => [blogModule(demo)],
  },

  /** Même moteur, autre métier : aucune ligne de code dédiée, seulement des pages et des sections. */
  salon: {
    id: 'salon', version: 1, label: 'Salon (coiffure, esthétique, bien-être)',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#3d2a3a', accent: '#d4a373', headingFont: "'Didot', Georgia, serif", radius: 22, ...theme },
      footer: { text: `${name} — sur rendez-vous` },
      pages: [
        { path: '', title: name, sections: [
          { id: 'hero', type: 'hero', settings: { title: name, subtitle: 'Coupes, couleurs et soins, dans un lieu calme.', ctaLabel: 'Prendre rendez-vous', ctaHref: '/contact' } },
          { id: 'prestations', type: 'features', settings: { title: 'Prestations', items: [
            { title: 'Coupe', text: 'Conseil, shampoing, coupe et coiffage.' },
            { title: 'Couleur', text: 'Coloration, balayage, patine.' },
            { title: 'Soins', text: 'Soins profonds adaptés à vos cheveux.' },
          ] } },
          { id: 'faq', type: 'faq', settings: { title: 'Questions fréquentes', items: [
            { q: 'Faut-il réserver ?', a: 'Oui, de préférence 48 h à l\'avance.' },
            { q: 'Quels moyens de paiement ?', a: 'Carte et espèces.' },
          ] } },
        ] },
        { path: 'contact', title: 'Rendez-vous', sections: [{ id: 'contact', type: 'contact', settings: { title: 'Demander un rendez-vous' } }] },
      ],
    }),
    modules: () => [],
  },

  /** Pilote immobilier Gustave : catalogue de biens (module « biens »), demandes → CRM Nexus, blog. */
  immobilier: {
    id: 'immobilier', version: 2, label: 'Agence immobilière',
    build: (name, theme) => ({
      name, theme: { ...baseTheme, primary: '#000000', background: '#ffffff', accent: '#ff66b2', headingFont: "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", radius: 14, ...theme },
      footer: { text: name },
      pages: [
        { path: '', title: name, sections: [
          { id: 'hero', type: 'hero', settings: { title: name, subtitle: 'Acheter, vendre ou louer, avec un interlocuteur qui connaît le marché.', ctaLabel: 'Nous parler de votre projet', ctaHref: '/contact' } },
          { id: 'biens', type: 'property-list', settings: { title: 'Biens à la une', limit: 3, search: false } },
          { id: 'methode', type: 'text-image', settings: { title: 'Notre méthode', text: 'Écouter le projet, sélectionner les biens, accompagner jusqu\'à la signature.', imageSide: 'right' } },
          { id: 'blog', type: 'blog-list', settings: { title: 'Guides et marché', limit: 3 } },
        ] },
        { path: 'biens', title: 'Biens', sections: [{ id: 'biens-liste', type: 'property-list', settings: { title: 'Tous nos biens', limit: 24, search: true } }] },
        { path: 'contact', title: 'Contact', sections: [{ id: 'contact', type: 'contact', settings: { title: 'Votre projet', text: 'Décrivez votre recherche ou votre bien.' } }] },
        { path: 'blog', title: 'Guides', sections: [{ id: 'blog-liste', type: 'blog-list', settings: { title: 'Guides et marché', limit: 12 } }] },
      ],
    }),
    modules: (demo) => [blogModule(demo), { id: 'property', version: 1, enabled: true, settings: {} }],
  },
};
