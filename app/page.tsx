// Accueil principal de Piklo : blanc et rose, dans l'esprit des sites Gustave (fond blanc, rose #FF66B2, titres serif).
// Seule l'adresse de l'application affiche cette page (le middleware sert les sites des clients à part).
// UGM n'y apparaît pas : sa page (/ugm) est l'accueil de sa propre adresse (PIKLO_UGM_HOST).
import type { Metadata } from 'next';
import { serif } from '@/platform/brand/serif';
import { selfServeOpen } from '@/platform/server';
import { EditeurDemo } from '@/platform/brand/EditeurDemo';

export const metadata: Metadata = {
  title: 'Piklo — des sites qui travaillent pour vous',
  description: "Sites vitrines par métier, landing pages de prospection personnalisées, édition par sections et assistants IA, demandes envoyées au CRM.",
};

const OFFRE = [
  { i: '✦', t: 'Un site par métier', d: 'Vitrine, salon, immobilier, restaurant, coach, artisan, santé, agence : un modèle prêt, à vos couleurs, en ligne en quelques minutes.' },
  { i: '✉', t: 'Landings de prospection', d: "Une page de démonstration au nom de chaque prospect (ville, services, accroche), prête à glisser dans l'e-mail." },
  { i: '▦', t: 'Édition par sections', d: 'Plus de 60 sections (carte des prestations, prochaines disponibilités, avis, vidéos, tarifs…), réglages simples ordinateur et mobile, blog intégré.' },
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

export const dynamic = 'force-dynamic';

export default async function Accueil() {
  // Inscription ouverte ou non : réglage de la plateforme (/admin/plateforme). Base injoignable : l'accueil s'affiche quand même.
  const signup = await selfServeOpen().catch(() => false);
  return <div className="min-h-screen bg-white text-piklo-encre">
    <header className="sticky top-0 z-10 border-b border-neutral-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm font-semibold">
          <a href="#offre" className="hidden rounded-full px-3 py-2 text-neutral-600 hover:text-piklo-rose-fonce sm:inline">L&apos;offre</a>
          <a href="#etapes" className="hidden rounded-full px-3 py-2 text-neutral-600 hover:text-piklo-rose-fonce sm:inline">Comment ça marche</a>
          <a href="/annuaire" className="hidden rounded-full px-3 py-2 text-neutral-600 hover:text-piklo-rose-fonce sm:inline">Annuaire</a>
          <a href="/admin" className={signup ? 'rounded-full px-3 py-2 text-piklo-rose-fonce hover:underline' : 'rounded-full bg-piklo-rose px-4 py-2 text-white transition hover:bg-piklo-rose-fonce'}>Se connecter</a>
          {signup && <a href="/admin/inscription" className="rounded-full bg-piklo-rose px-4 py-2 text-white transition hover:bg-piklo-rose-fonce">Créer mon compte</a>}
        </nav>
      </div>
    </header>

    <section className="relative overflow-hidden bg-gradient-to-b from-piklo-rose-pale via-white to-white">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-pink-100" />
      <div className="relative mx-auto max-w-4xl px-4 pb-12 pt-16 text-center sm:pt-24">
        <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-pink-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-piklo-rose-fonce">
          <span className="h-1.5 w-1.5 rounded-full bg-piklo-rose" /> Sites et landing pages
        </p>
        <h1 className={`${serif.className} text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl`}>
          Des sites qui <em className="not-italic text-piklo-rose">travaillent</em> pour vous.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-neutral-600">
          Un site vitrine par métier, une landing page au nom de chaque prospect, une édition simple par sections et des
          assistants IA qui préparent les modifications : vous validez, c&apos;est en ligne.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href={signup ? '/admin/inscription' : '/admin'} className="inline-flex items-center rounded-full bg-piklo-rose px-6 py-3 font-semibold text-white shadow-lg shadow-pink-200 transition hover:bg-piklo-rose-fonce">{signup ? 'Créer mon site' : 'Accéder à mon espace'}</a>
          <a href="#offre" className="inline-flex items-center rounded-full border border-piklo-rose bg-white px-6 py-3 font-semibold text-piklo-rose-fonce transition hover:bg-piklo-rose-pale">Découvrir l&apos;offre</a>
        </div>
      </div>
    </section>

    {/* Maquette de l'éditeur, à cheval entre l'accroche et l'offre */}
    <div className="relative z-[1] -mb-28 px-4 sm:-mb-48"><EditeurDemo /></div>

    <section id="offre" className="scroll-mt-16 bg-piklo-rose-pale/40 pb-20 pt-40 sm:pt-64">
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
        <p className="mx-auto mt-2 max-w-lg text-neutral-600">Un seul compte pour votre site, votre agenda et votre CRM.</p>
        <a href="/admin" className="mt-6 inline-flex items-center rounded-full bg-piklo-rose px-6 py-3 font-semibold text-white transition hover:bg-piklo-rose-fonce">Se connecter</a>
      </div>
    </section>

    <footer className="border-t border-neutral-100">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-neutral-500">
        <Logo />
        <a href="/annuaire" className="hover:text-piklo-rose-fonce">Annuaire des commerces</a>
        <span>© {new Date().getFullYear()} Piklo</span>
      </div>
    </footer>
  </div>;
}
