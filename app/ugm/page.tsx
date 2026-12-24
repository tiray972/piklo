// Page de partenariat : Piklo × UGM Communication, aux couleurs d'UGM (l'accueil principal de Piklo est app/page.tsx,
// en blanc et rose). Seule l'adresse de l'application l'affiche (le middleware sert les sites des clients à part).
import type { Metadata } from 'next';
import { PikloSignature, UgmBande, UgmLogo, marque } from '@/platform/brand/Ugm';

// Page donnée par UGM à ses clients : ni liée depuis l'accueil de Piklo, ni indexée.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'Piklo × UGM Communication — partenariat',
  description: "Sites vitrines par métier, landing pages de prospection personnalisées, édition par sections et assistants IA : la plateforme de sites d'UGM Communication.",
};

const OFFRE = [
  { c: 'bg-ugm-violet', t: 'Un site par métier', d: 'Vitrine, salon, immobilier, restaurant, coach, artisan, santé, agence : un modèle prêt, à vos couleurs, en ligne en quelques minutes.' },
  { c: 'bg-ugm-vert', t: 'Landings de prospection', d: "Une page de démonstration au nom de chaque prospect (ville, services, accroche), prête à glisser dans l'e-mail." },
  { c: 'bg-ugm-cyan', t: 'Édition par sections', d: 'Plus de 60 sections (cartes, avis, tarifs, rendez-vous, contact…), réglages simples ordinateur et mobile, sections enregistrées et réutilisables.' },
  { c: 'bg-ugm-violet', t: 'Assistants IA', d: 'Claude ou ChatGPT modifient le site en brouillon par connecteur MCP ; rien ne part en ligne sans publication.' },
  { c: 'bg-ugm-vert', t: 'Demandes vers le CRM', d: 'Formulaires de contact, newsletter et demandes arrivent directement dans le CRM Nexus du client.' },
  { c: 'bg-ugm-cyan', t: 'Démo puis site actif', d: "Une démo devient le vrai site sans changer d'adresse ni de contenu : on active, c'est en ligne." },
];

const ETAPES = [
  ['Choisir', 'Le métier et les couleurs : le site est généré avec ses pages et ses sections.'],
  ['Ajuster', "Textes, photos, ordre et présentation des sections, depuis l'éditeur ou en demandant à l'IA."],
  ['Publier', "Un clic : le site est en ligne, les demandes arrivent dans le CRM."],
];

const METIERS = ['Vitrine', 'Salon', 'Immobilier', 'Restaurant', 'Coach', 'Artisan', 'Santé', 'Agence'];

function Apercu() {
  // Maquette décorative d'un site (aucune donnée réelle).
  return <div aria-hidden className="relative mx-auto w-full max-w-md">
    <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-tr from-ugm-violet/40 via-ugm-cyan/20 to-ugm-vert/30 blur-2xl" />
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl">
      <div className="flex items-center gap-1.5 border-b border-neutral-100 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-ugm-violet" /><span className="h-2.5 w-2.5 rounded-full bg-ugm-vert" /><span className="h-2.5 w-2.5 rounded-full bg-ugm-cyan" />
        <span className="ml-3 h-4 flex-1 rounded bg-neutral-100" />
      </div>
      <div className="space-y-3 bg-gradient-to-br from-ugm-nuit to-[#2B2160] p-5">
        <div className="h-3 w-1/3 rounded bg-white/30" />
        <div className="h-5 w-3/4 rounded bg-white/90" />
        <div className="h-3 w-2/3 rounded bg-white/40" />
        <div className="flex gap-2 pt-1"><span className="h-7 w-24 rounded-md bg-ugm-violet" /><span className="h-7 w-20 rounded-md border border-white/40" /></div>
      </div>
      <div className="grid grid-cols-3 gap-3 p-4">
        {['bg-ugm-violet/20', 'bg-ugm-vert/20', 'bg-ugm-cyan/20'].map((c) => <div key={c} className="space-y-2 rounded-xl border border-neutral-100 p-2.5 shadow-sm">
          <div className={`aspect-square rounded-lg ${c}`} /><div className="h-2 w-3/4 rounded bg-neutral-200" /><div className="h-2 w-1/2 rounded bg-neutral-100" />
        </div>)}
      </div>
    </div>
  </div>;
}

export default function PartenariatUgm() {
  return <div data-marque="ugm" className="min-h-screen bg-white text-ugm-nuit">
    <header className="absolute inset-x-0 top-0 z-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <PikloSignature sombre href="/" />
        <a href="/admin" className="rounded-md bg-white/10 px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/20">Se connecter</a>
      </div>
    </header>

    <section className="relative overflow-hidden bg-ugm-nuit pb-20 pt-32 text-white sm:pt-36">
      <div aria-hidden className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-ugm-violet/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-ugm-cyan/20 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-white/80 ring-1 ring-white/15">
            <span className="h-1.5 w-1.5 rounded-full bg-ugm-vert" /> La plateforme de sites d&apos;UGM Communication
          </p>
          <h1 className={`${marque.className} text-4xl font-black leading-[1.05] sm:text-5xl lg:text-6xl`}>
            Des sites qui <span className="text-ugm-violet">travaillent</span> <span className="text-ugm-vert">pour</span> <span className="text-ugm-cyan">vous</span>.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-white/75">
            Site vitrine par métier, landing page de prospection au nom de chaque client, édition par sections et assistants IA :
            UGM Communication conçoit, publie et fait vivre votre présence en ligne.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/admin" className="inline-flex items-center rounded-lg bg-ugm-violet px-5 py-3 font-semibold text-white shadow-lg shadow-ugm-violet/30 transition hover:bg-ugm-violet-fonce">Accéder à mon espace</a>
            <a href="#offre" className="inline-flex items-center rounded-lg px-5 py-3 font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/10">Découvrir l&apos;offre</a>
          </div>
        </div>
        <Apercu />
      </div>
    </section>
    <UgmBande className="h-1.5" />

    <section id="offre" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20">
      <h2 className={`${marque.className} text-3xl font-black sm:text-4xl`}>Tout pour être visible et convertir</h2>
      <p className="mt-3 max-w-2xl text-neutral-600">Un seul outil pour créer, présenter et faire évoluer les sites de nos clients, et pour prospecter avec des démos déjà prêtes.</p>
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {OFFRE.map((o) => <article key={o.t} className="rounded-2xl border border-neutral-200 p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
          <span className={`mb-4 block h-10 w-10 rounded-xl ${o.c}`} aria-hidden />
          <h3 className="text-lg font-bold">{o.t}</h3>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">{o.d}</p>
        </article>)}
      </div>
    </section>

    <section className="bg-neutral-50 py-20">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className={`${marque.className} text-3xl font-black sm:text-4xl`}>En ligne en trois étapes</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {ETAPES.map(([t, d], i) => <li key={t} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-neutral-200">
            <span className={`${marque.className} text-4xl font-black ${['text-ugm-violet', 'text-ugm-vert', 'text-ugm-cyan'][i]}`}>{i + 1}</span>
            <h3 className="mt-2 text-lg font-bold">{t}</h3><p className="mt-1 text-sm text-neutral-600">{d}</p>
          </li>)}
        </ol>
        <div className="mt-10 flex flex-wrap gap-2">
          {METIERS.map((m) => <span key={m} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold ring-1 ring-neutral-200">{m}</span>)}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-4 py-20">
      <div className="relative overflow-hidden rounded-3xl bg-ugm-nuit px-6 py-12 text-center text-white sm:px-12">
        <div aria-hidden className="pointer-events-none absolute -left-10 -top-16 h-56 w-56 rounded-full bg-ugm-violet/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-10 h-56 w-56 rounded-full bg-ugm-vert/25 blur-3xl" />
        <div className="relative">
          <UgmLogo className="text-5xl" />
          <h2 className={`${marque.className} mt-4 text-2xl font-black sm:text-3xl`}>Votre espace UGM Communication</h2>
          <p className="mx-auto mt-2 max-w-lg text-white/70">Un seul compte pour votre site, votre agenda et votre CRM.</p>
          <a href="/admin" className="mt-6 inline-flex items-center rounded-lg bg-ugm-violet px-5 py-3 font-semibold text-white transition hover:bg-ugm-violet-fonce">Se connecter</a>
        </div>
      </div>
    </section>

    <footer className="border-t border-neutral-200">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-neutral-500">
        <PikloSignature href="/" />
        <span>© {new Date().getFullYear()} UGM Communication</span>
      </div>
    </footer>
  </div>;
}
