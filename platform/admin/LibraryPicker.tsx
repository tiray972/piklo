'use client';
// Bibliothèque de sections : familles, recherche, aperçu de l'exemple (rendu réel, thème du site) avant insertion.
// « Mes sections » = sections enregistrées du site (versionnées).
import React, { useMemo, useState } from 'react';
import { SECTION_CATEGORIES, SECTION_DOCS, type SectionType } from '../core/registry';
import type { LibraryEntry } from '../core/types';
import { btnGhost, btnPrimary, input } from './client';

export type Pick = { kind: 'type'; type: SectionType } | { kind: 'lib'; entry: LibraryEntry };

export function LibraryPicker({ siteId, library, onInsert, onClose }: { siteId: string; library: LibraryEntry[]; onInsert: (p: Pick) => void; onClose: () => void }) {
  const cats = useMemo(() => [...(library.length ? ['Mes sections'] : []), ...Object.keys(SECTION_CATEGORIES)], [library.length]);
  const [cat, setCat] = useState<string>('Tout');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Pick | null>(null);
  const norm = (v: string) => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const needle = norm(q.trim());
  const types = Object.entries(SECTION_CATEGORIES).flatMap(([c, list]) => list.map((t) => ({ c, t })))
    .filter(({ c, t }) => (cat === 'Tout' || cat === c) && (!needle || norm(`${SECTION_DOCS[t].label} ${t} ${c}`).includes(needle)));
  const mine = library.filter((e) => (cat === 'Tout' || cat === 'Mes sections') && (!needle || norm(`${e.name} ${e.category} ${e.type}`).includes(needle)));
  const src = sel ? `/admin/sites/${siteId}/section?${sel.kind === 'lib' ? `lib=${sel.entry.id}` : `type=${sel.type}`}` : '';

  return <div role="dialog" aria-modal="true" aria-label="Ajouter une section" className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-4" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
    <div className="flex w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 p-3">
        <input autoFocus className={`${input} max-w-xs`} placeholder="Rechercher : avis, tarifs, cartes…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une section" />
        <div className="flex flex-wrap gap-1">{['Tout', ...cats].map((c) => <button key={c} type="button" onClick={() => setCat(c)} className={`rounded-full px-3 py-1 text-xs font-semibold ${cat === c ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}>{c}</button>)}</div>
        <button type="button" className={`${btnGhost} ml-auto`} onClick={onClose}>Fermer</button>
      </div>
      <div className="grid min-h-0 flex-1 md:grid-cols-[300px_1fr]">
        <ul className="max-h-[70vh] overflow-y-auto border-r border-neutral-200 p-2 md:max-h-none">
          {mine.map((e) => <li key={e.id}><button type="button" onClick={() => setSel({ kind: 'lib', entry: e })} className={`w-full rounded-md px-3 py-2 text-left text-sm ${sel?.kind === 'lib' && sel.entry.id === e.id ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-100'}`}>
            <span className="font-semibold">★ {e.name}</span><span className="block text-xs opacity-70">{e.category} · {SECTION_DOCS[e.type as SectionType]?.label || e.type} · v{e.version}</span></button></li>)}
          {types.map(({ c, t }) => <li key={t}><button type="button" onClick={() => setSel({ kind: 'type', type: t })} className={`w-full rounded-md px-3 py-2 text-left text-sm ${sel?.kind === 'type' && sel.type === t ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-100'}`}>
            <span className="font-semibold">{SECTION_DOCS[t].label}</span><span className="block text-xs opacity-70">{c}</span></button></li>)}
          {types.length + mine.length === 0 && <li className="p-3 text-sm text-neutral-500">Aucune section ne correspond.</li>}
        </ul>
        <div className="flex min-h-[50vh] flex-col bg-neutral-50">
          {sel ? <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-white p-3 text-sm">
              <span><strong>{sel.kind === 'lib' ? sel.entry.name : SECTION_DOCS[sel.type].label}</strong> <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">{sel.kind === 'lib' ? `Section enregistrée v${sel.entry.version}` : 'Exemple'}</span></span>
              <button type="button" className={btnPrimary} onClick={() => onInsert(sel)}>Insérer sur la page</button>
            </div>
            <iframe key={src} title="Aperçu de la section" src={src} className="min-h-0 w-full flex-1 bg-white" />
            {sel.kind === 'type' && <p className="border-t border-neutral-200 bg-white p-3 text-xs text-neutral-600">{SECTION_DOCS[sel.type].fields}</p>}
          </> : <p className="m-auto p-6 text-sm text-neutral-500">Choisissez une section pour voir son aperçu avec les couleurs du site.</p>}
        </div>
      </div>
    </div>
  </div>;
}
