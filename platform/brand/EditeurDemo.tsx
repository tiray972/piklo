'use client';
// Maquette animée de l'éditeur pour l'accueil (décorative, aucune donnée réelle) : un curseur prend une section dans
// la bibliothèque, la dépose dans la page, puis règle sa présentation. Boucle ; immobile si l'utilisateur a demandé
// moins d'animations (prefers-reduced-motion).
import React, { useEffect, useState } from 'react';

const BIBLIO = ['Bandeau d’accueil', 'Cartes', 'Avis clients', 'Tarifs', 'Prise de rendez-vous', 'Articles du blog', 'Contact'];
const PRISE = 4; // index de « Prise de rendez-vous » dans la bibliothèque

// Étapes : position du curseur (en % du cadre) et état de la scène.
const ETAPES = [
  { x: 52, y: 70, duree: 900 },                     // 0 repos dans la page
  { x: 13, y: 63, duree: 900 },                     // 1 survole « Prise de rendez-vous »
  { x: 13, y: 63, duree: 350, prise: true },        // 2 attrape
  { x: 50, y: 74, duree: 1100, prise: true },       // 3 glisse vers la page
  { x: 50, y: 74, duree: 1300, pose: true },        // 4 dépose : la section apparaît
  { x: 88, y: 58, duree: 900, pose: true },         // 5 va aux réglages
  { x: 88, y: 58, duree: 1600, pose: true, regle: true }, // 6 change l'alignement
];

export function EditeurDemo() {
  const [etape, setEtape] = useState(6);
  const [anime, setAnime] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setAnime(true);
    setEtape(0);
  }, []);
  useEffect(() => {
    if (!anime) return;
    const t = setTimeout(() => setEtape((e) => (e + 1) % ETAPES.length), ETAPES[etape].duree);
    return () => clearTimeout(t);
  }, [etape, anime]);

  const e = ETAPES[etape] as (typeof ETAPES)[number] & { prise?: boolean; pose?: boolean; regle?: boolean };

  return <div aria-hidden className="relative mx-auto aspect-[4/3] w-full max-w-5xl select-none overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-2xl shadow-pink-200/60 md:aspect-[16/9]">
    {/* Barre de fenêtre */}
    <div className="flex h-10 items-center gap-3 border-b border-neutral-100 px-4">
      <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><i className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><i className="h-2.5 w-2.5 rounded-full bg-piklo-rose" /></span>
      <span className="mx-auto hidden items-center gap-1 text-[11px] font-semibold sm:flex">
        <span className="rounded-md bg-piklo-encre px-2 py-0.5 text-white">Ordinateur</span><span className="rounded-md px-2 py-0.5 text-neutral-500">Mobile</span>
      </span>
      <span className="ml-auto rounded-full bg-piklo-rose px-3 py-1 text-[11px] font-bold text-white sm:ml-0">Publier</span>
    </div>

    <div className="flex h-[calc(100%-2.5rem)]">
      {/* Bibliothèque de sections */}
      <div className="hidden w-[24%] shrink-0 space-y-1.5 border-r border-neutral-100 p-3 md:block">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-neutral-400">Sections</p>
        {BIBLIO.map((b, i) => <div key={b} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[12px] font-semibold transition ${i === PRISE && (e.prise || etape === 1) ? 'border-piklo-rose bg-piklo-rose-pale text-piklo-rose-fonce' : 'border-neutral-100 text-neutral-600'}`}>
          <span className="grid h-5 w-5 place-items-center rounded bg-neutral-100 text-[10px] text-neutral-400">⋮⋮</span>{b}
        </div>)}
      </div>

      {/* Page en cours d'édition */}
      <div className="relative flex-1 overflow-hidden bg-piklo-rose-pale/40 p-3 sm:p-4">
        <div className="mx-auto h-full max-w-xl space-y-2.5 overflow-hidden rounded-xl bg-white p-3 shadow-sm sm:p-4">
          <div className="rounded-lg bg-gradient-to-br from-piklo-rose/30 to-pink-100 p-3 sm:p-4">
            <div className="h-2 w-1/4 rounded bg-piklo-rose/60" />
            <div className="mt-2 h-3.5 w-3/4 rounded bg-piklo-encre" />
            <div className="mt-2 h-2 w-1/2 rounded bg-white/80" />
            <div className="mt-3 h-5 w-20 rounded-full bg-piklo-rose" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((k) => <div key={k} className="space-y-1.5 rounded-lg border border-neutral-100 p-2"><div className="aspect-[4/3] rounded bg-pink-100" /><div className="h-1.5 w-3/4 rounded bg-neutral-200" /></div>)}
          </div>
          {/* Section déposée */}
          <div className={`overflow-hidden rounded-lg border-2 transition-all duration-500 ${e.pose ? 'max-h-40 border-piklo-rose opacity-100' : 'max-h-0 border-transparent opacity-0'}`}>
            <div className={`space-y-2 p-3 ${e.regle ? 'text-center' : ''}`}>
              <div className={`h-2.5 w-1/3 rounded bg-piklo-encre ${e.regle ? 'mx-auto' : ''}`} />
              <div className={`flex gap-1.5 ${e.regle ? 'justify-center' : ''}`}>{['Lun 7', 'Mar 8', 'Mer 9'].map((j, k) => <span key={j} className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${k === 1 ? 'border-piklo-rose bg-piklo-rose text-white' : 'border-pink-200 text-piklo-rose-fonce'}`}>{j}</span>)}</div>
              <div className={`h-4 w-24 rounded-full bg-piklo-rose/80 ${e.regle ? 'mx-auto' : ''}`} />
            </div>
          </div>
          {!e.pose && <div className={`grid h-12 place-items-center rounded-lg border-2 border-dashed text-[11px] font-semibold transition ${e.prise ? 'border-piklo-rose bg-piklo-rose-pale text-piklo-rose-fonce' : 'border-neutral-200 text-neutral-400'}`}>Déposez une section ici</div>}
        </div>
      </div>

      {/* Réglages de présentation */}
      <div className="hidden w-[22%] shrink-0 space-y-3 border-l border-neutral-100 p-3 lg:block">
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Présentation</p>
        <div><p className="mb-1 text-[11px] text-neutral-500">Fond</p><div className="flex gap-1.5">{['bg-white', 'bg-piklo-rose-pale', 'bg-piklo-encre'].map((c, k) => <span key={c} className={`h-6 flex-1 rounded-md border ${c} ${k === 1 ? 'border-piklo-rose' : 'border-neutral-200'}`} />)}</div></div>
        <div><p className="mb-1 text-[11px] text-neutral-500">Espacement</p><div className="h-1.5 rounded-full bg-neutral-100"><div className="h-1.5 w-2/3 rounded-full bg-piklo-rose" /></div></div>
        <div><p className="mb-1 text-[11px] text-neutral-500">Alignement</p><div className="grid grid-cols-3 gap-1.5">{[0, 1, 2].map((k) => <span key={k} className={`h-6 rounded-md border transition ${(e.regle ? k === 1 : k === 0) ? 'border-piklo-rose bg-piklo-rose-pale' : 'border-neutral-200'}`} />)}</div></div>
      </div>
    </div>

    {anime && <Curseur x={e.x} y={e.y} presse={Boolean(e.prise) || etape === 6} bulle={e.prise ? 'Prise de rendez-vous' : etape === 6 ? 'Centré' : ''} />}
  </div>;
}

function Curseur({ x, y, presse, bulle }: { x: number; y: number; presse: boolean; bulle: string }) {
  return <div className="pointer-events-none absolute inset-0 hidden md:block">
    <div className="absolute transition-all duration-1000 ease-[cubic-bezier(.22,1,.36,1)]" style={{ left: `${x}%`, top: `${y}%` }}>
      <svg width="22" height="22" viewBox="0 0 24 24" className={`drop-shadow transition-transform duration-200 ${presse ? 'scale-90' : ''}`}><path d="M4 3l7 17 2.5-7L21 10.5z" fill="#FF66B2" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      {bulle && <span className="absolute left-4 top-4 whitespace-nowrap rounded-md bg-piklo-encre px-2 py-1 text-[10px] font-semibold text-white shadow">{bulle}</span>}
    </div>
  </div>;
}
