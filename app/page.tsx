// Accueil principal de Piklo : blanc et rose, dans l'esprit des sites Gustave (fond blanc, rose #FF66B2, titres serif).
// Seule l'adresse de l'application affiche cette page (le middleware sert les sites des clients à part).
// Le partenariat UGM Communication a sa propre page : /ugm.
import type { Metadata } from 'next';
import { Fraunces } from 'next/font/google';

const serif = Fraunces({ subsets: ['latin'], weight: ['600', '700'], display: 'swap' });

export const metadata: Metadata = {
  title: 'Piklo — des sites qui travaillent pour vous',
  description: "Sites vitrines par métier, landing pages de prospection personnalisées, édition par sections et assistants IA, demandes envoyées au CRM.",
};

const OFFRE = [
  { i: '✦', t: 'Un site par métier', d: 'Vitrine, salon, immobilier, restaurant, coach, artisan, santé, agence : un modèle prêt, à vos couleurs, en ligne en quelques minutes.' },
  { i: '✉', t: 'Landings de prospection', d: "Une page de démonstration au nom de chaque prospect (ville, services, accroche), prête à glisser dans l'e-mail." },
  { i: '▦', t: 'Édition par sections', d: '35 sections (cartes, avis, tarifs, FAQ, contact…), réglages simples ordinateur et mobile, sections enregistrées et réutilisables.' },
  { i: '✧', t: 'Assistants IA', d: 'Claude ou ChatGPT modifient le site en brouillon par connecteur MCP ; rien ne part en ligne sans publication.' },
  { i: '↗', t: 'Demandes vers le CRM', d: 'Formulaires de contact, newsletter et demandes arrivent directement dans le CRM Nexus.' },
  { i: '◎', t: 'Démo puis site actif', d: "Une démo devient le vrai site sans changer d'adresse ni de contenu : on active, c'est en ligne." },
];

const ETAPES = [
  ['Choisir', 'Le métier et les couleurs : le site est généré avec ses pages et ses sections.'],
  ['Ajuster', "Textes, photos, ordre et présentation des sections, depuis l'éditeur ou en demandant à l'IA."],
  ['Publier', 'Un clic : le site est en ligne, les demandes arrivent dans le CRM.'],
];

const METIERS = ['Vitrine', 'Salon', 'Immobilier', 'Restaurant', 'Coach', 'Artisan', 'Santé', 'Agence'];

function Logo() {
  return <a href="/" className={`${serif.className} text-2xl font-bold tracking-tight text-piklo-encre`} aria-label="Piklo, accueil">
    Piklo<span className="text-piklo-rose">.</span>
  </a>;
}

function Apercu() {
  // Maquette décorative d'un site (aucune donnée réelle).
  return <div aria-hidden className="relative mx-auto w-full max-w-md">
    <div className="absolute -inset-5 rounded-[32px] bg-piklo-rose-pale" />
    <div className="relative overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-xl shadow-pink-200/50">
      <div className="flex items-center gap-1.5 border-b border-neutral-100 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-piklo-rose" />
        <span className="ml-3 h-4 flex-1 rounded bg-neutral-100" />
      </div>
      <div className="space-y-3 p-5">
        <div className="h-3 w-1/4 rounded bg-piklo-rose/40" />
        <div className="h-5 w-3/4 rounded bg-piklo-encre" />
        <div className="h-3 w-2/3 rounded bg-neutral-200" />
        <div className="flex gap-2 pt-1"><span className="h-7 w-24 rounded-full bg-piklo-rose" /><span className="h-7 w-20 rounded-full border border-piklo-rose/60" /></div>
      </div>
      <div className="grid grid-cols-3 gap-3 border-t border-neutral-100 bg-piklo-rose-pale/60 p-4">
        {[0, 1, 2].map((k) => <div key={k} className="space-y-2 rounded-xl bg-white p-2.5 shadow-sm">
          <div className={`aspect-square rounded-lg ${k === 1 ? 'bg-piklo-rose/30' : 'bg-pink-100'}`} /><div className="h-2 w-3/4 rounded bg-neutral-200" /><div className="h-2 w-1/2 rounded bg-neutral-100" />
        </div>)}
      </div>
    </div>
  </div>;
}

export default function Accueil() {
  return <div className="min-h-screen bg-white text-piklo-encre">
    <header className="sticky top-0 z-10 border-b border-neutral-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm font-semibold">
          <a href="#offre" className="hidden rounded-full px-3 py-2 text-neutral-600 hover:text-piklo-rose-fonce sm:inline">L&apos;offre</a>
          <a href="#etapes" className="hidden rounded-full px-3 py-2 text-neutral-600 hover:text-piklo-rose-fonce sm:inline">Comment ça marche</a>
          <a href="/admin" className="rounded-full bg-piklo-rose px-4 py-2 text-white transition hover:bg-piklo-rose-fonce">Se connecter</a>
        </nav>
      </div>
    </header>

    <section className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-piklo-rose-pale" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:py-24 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-pink-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-piklo-rose-fonce">
            <span className="h-1.5 w-1.5 rounded-full bg-piklo-rose" /> Sites et landing pages
          </p>
          <h1 className={`${serif.className} text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl`}>
            Des sites qui <em className="not-italic text-piklo-rose">travaillent</em> pour vous.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-neutral-600">
            Un site vitrine par métier, une landing page au nom de chaque prospect, une édition simple par sections et des
            assistants IA qui préparent les modifications : vous validez, c&apos;est en ligne.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/admin" className="inline-flex items-center rounded-full bg-piklo-rose px-6 py-3 font-semibold text-white shadow-lg shadow-pink-200 transition hover:bg-piklo-rose-fonce">Accéder à mon espace</a>
            <a href="#offre" className="inline-flex items-center rounded-full border border-piklo-rose px-6 py-3 font-semibold text-piklo-rose-fonce transition hover:bg-piklo-rose-pale">Découvrir l&apos;offre</a>
          </div>
        </div>
        <Apercu />
      </div>
    </section>

    <section id="offre" className="scroll-mt-16 border-t border-neutral-100 py-20">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className={`${serif.className} text-3xl font-bold sm:text-4xl`}>Tout pour être visible et convertir</h2>
        <p className="mt-3 max-w-2xl text-neutral-600">Un seul outil pour créer, présenter et faire évoluer des sites, et pour prospecter avec des démos déjà prêtes.</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {OFFRE.map((o) => <article key={o.t} className="rounded-2xl border border-pink-100 bg-white p-6 transition hover:-translate-y-0.5 hover:border-piklo-rose/60 hover:shadow-lg hover:shadow-pink-100">
            <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-piklo-rose-pale text-lg text-piklo-rose-fonce" aria-hidden>{o.i}</span>
            <h3 className="text-lg font-bold">{o.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">{o.d}</p>
          </article>)}
        </div>
      </div>
    </section>

    <section id="etapes" className="scroll-mt-16 bg-piklo-rose-pale py-20">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className={`${serif.className} text-3xl font-bold sm:text-4xl`}>En ligne en trois étapes</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {ETAPES.map(([t, d], i) => <li key={t} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-pink-100">
            <span className={`${serif.className} text-4xl font-bold text-piklo-rose`}>{i + 1}</span>
            <h3 className="mt-2 text-lg font-bold">{t}</h3><p className="mt-1 text-sm text-neutral-600">{d}</p>
          </li>)}
        </ol>
        <div className="mt-10 flex flex-wrap gap-2">
          {METIERS.map((m) => <span key={m} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-piklo-rose-fonce ring-1 ring-pink-200">{m}</span>)}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-4 py-20">
      <div className="rounded-3xl border-2 border-piklo-rose bg-white px-6 py-12 text-center sm:px-12">
        <h2 className={`${serif.className} text-2xl font-bold sm:text-3xl`}>Votre espace Piklo</h2>
        <p className="mx-auto mt-2 max-w-lg text-neutral-600">Connexion avec votre compte Nexus, le même que pour le CRM.</p>
        <a href="/admin" className="mt-6 inline-flex items-center rounded-full bg-piklo-rose px-6 py-3 font-semibold text-white transition hover:bg-piklo-rose-fonce">Se connecter</a>
      </div>
    </section>

    <footer className="border-t border-neutral-100">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-neutral-500">
        <Logo />
        <a href="/ugm" className="hover:text-piklo-rose-fonce">En partenariat avec UGM Communication</a>
        <span>© {new Date().getFullYear()} Piklo</span>
      </div>
    </footer>
  </div>;
}
