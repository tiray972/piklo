'use client';
// Section personnalisée : mise en page + blocs connus (titre, texte, image, bouton, cartes, liste, séparateur).
// Aucun HTML, CSS ni script : seuls ces blocs et leurs champs existent (le serveur revalide tout).
import React from 'react';
import { ImageField } from './ImageField';
import { btnDanger, btnGhost, input, label } from './client';

type Block = Record<string, any>;
const KINDS: Record<string, { label: string; make: () => Block }> = {
  titre: { label: 'Titre', make: () => ({ kind: 'titre', text: 'Nouveau titre', size: 'M' }) },
  texte: { label: 'Texte', make: () => ({ kind: 'texte', text: 'Votre texte.' }) },
  image: { label: 'Image', make: () => ({ kind: 'image', src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200', alt: '' }) },
  bouton: { label: 'Bouton', make: () => ({ kind: 'bouton', label: 'Nous contacter', href: '/contact', variant: 'plein' }) },
  cartes: { label: 'Grille de cartes', make: () => ({ kind: 'cartes', items: [{ title: 'Carte', text: 'Description courte.' }, { title: 'Carte', text: 'Description courte.' }, { title: 'Carte', text: 'Description courte.' }] }) },
  liste: { label: 'Liste', make: () => ({ kind: 'liste', text: 'Premier point\nDeuxième point', icon: '✓' }) },
  separateur: { label: 'Séparateur', make: () => ({ kind: 'separateur' }) },
};

function Txt({ name, value, onChange, long }: { name: string; value: unknown; onChange: (v: string) => void; long?: boolean }) {
  return <label className="block"><span className={label}>{name}</span>{long
    ? <textarea className={input} rows={3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
    : <input className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />}</label>;
}

function Sel({ name, value, values, onChange }: { name: string; value: unknown; values: Record<string, string>; onChange: (v: string) => void }) {
  return <label className="block"><span className={label}>{name}</span><select className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>{Object.entries(values).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}

export function BlocksEditor({ settings, onChange }: { settings: Record<string, unknown>; onChange: (s: Record<string, unknown>) => void }) {
  const blocks = (settings.blocks as Block[]) || [];
  const two = settings.layout === 'deux-colonnes';
  const set = (list: Block[]) => onChange({ ...settings, blocks: list });
  const patch = (i: number, p: Block) => set(blocks.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const move = (i: number, d: number) => { const l = [...blocks]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x); set(l); };
  return <div className="space-y-3">
    <Sel name="Mise en page" value={settings.layout || 'pile'} values={{ pile: 'Empilée', centre: 'Centrée', 'deux-colonnes': 'Deux colonnes' }} onChange={(v) => onChange({ ...settings, layout: v })} />
    {blocks.map((b, i) => <div key={i} className="space-y-2 rounded-md border border-dashed border-neutral-300 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">{KINDS[b.kind]?.label || b.kind}</strong>
        <div className="flex gap-1">
          {two && <select className={`${input} w-auto py-1 text-xs`} aria-label="Colonne" value={String(b.col || 1)} onChange={(e) => patch(i, { col: Number(e.target.value) })}><option value="1">Colonne 1</option><option value="2">Colonne 2</option></select>}
          <button type="button" className={btnGhost} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter le bloc">↑</button>
          <button type="button" className={btnGhost} disabled={i === blocks.length - 1} onClick={() => move(i, 1)} aria-label="Descendre le bloc">↓</button>
          <button type="button" className={btnDanger} disabled={blocks.length === 1} onClick={() => set(blocks.filter((_, j) => j !== i))}>Retirer</button>
        </div>
      </div>
      {b.kind === 'titre' && <div className="grid gap-2 sm:grid-cols-[1fr_120px]"><Txt name="Texte" value={b.text} onChange={(v) => patch(i, { text: v })} /><Sel name="Taille" value={b.size} values={{ S: 'S', M: 'M', L: 'L' }} onChange={(v) => patch(i, { size: v })} /></div>}
      {b.kind === 'texte' && <Txt long name="Texte (ligne vide = paragraphe, **gras**)" value={b.text} onChange={(v) => patch(i, { text: v })} />}
      {b.kind === 'image' && <div className="grid gap-2 sm:grid-cols-2"><ImageField label="Image" value={b.src || ''} onChange={(v) => patch(i, { src: v })} /><Txt name="Description de l'image" value={b.alt} onChange={(v) => patch(i, { alt: v })} /></div>}
      {b.kind === 'bouton' && <div className="grid gap-2 sm:grid-cols-3"><Txt name="Texte" value={b.label} onChange={(v) => patch(i, { label: v })} /><Txt name="Lien" value={b.href} onChange={(v) => patch(i, { href: v })} /><Sel name="Style" value={b.variant} values={{ plein: 'Plein', contour: 'Contour', lien: 'Lien' }} onChange={(v) => patch(i, { variant: v })} /></div>}
      {b.kind === 'liste' && <div className="grid gap-2 sm:grid-cols-[1fr_100px]"><Txt long name="Une ligne par élément" value={b.text} onChange={(v) => patch(i, { text: v })} /><Txt name="Puce" value={b.icon} onChange={(v) => patch(i, { icon: v })} /></div>}
      {b.kind === 'cartes' && <div className="space-y-2">
        {(b.items as Block[]).map((it, j) => <div key={j} className="grid gap-2 rounded border border-neutral-200 p-2 sm:grid-cols-2">
          <Txt name="Titre" value={it.title} onChange={(v) => patch(i, { items: b.items.map((x: Block, k: number) => (k === j ? { ...x, title: v } : x)) })} />
          <Txt name="Image (https://…)" value={it.image} onChange={(v) => patch(i, { items: b.items.map((x: Block, k: number) => (k === j ? { ...x, image: v } : x)) })} />
          <Txt name="Texte" value={it.text} onChange={(v) => patch(i, { items: b.items.map((x: Block, k: number) => (k === j ? { ...x, text: v } : x)) })} />
          <Txt name="Lien (facultatif)" value={it.href} onChange={(v) => patch(i, { items: b.items.map((x: Block, k: number) => (k === j ? { ...x, href: v } : x)) })} />
          <button type="button" className={`${btnDanger} sm:col-span-2`} disabled={b.items.length === 1} onClick={() => patch(i, { items: b.items.filter((_: Block, k: number) => k !== j) })}>Retirer la carte</button>
        </div>)}
        <button type="button" className={btnGhost} disabled={b.items.length >= 12} onClick={() => patch(i, { items: [...b.items, { title: 'Carte', text: 'Description courte.' }] })}>+ Carte</button>
      </div>}
    </div>)}
    <div className="flex flex-wrap gap-1"><span className="self-center text-xs font-semibold text-neutral-500">Ajouter un bloc :</span>
      {Object.entries(KINDS).map(([k, v]) => <button key={k} type="button" className={btnGhost} disabled={blocks.length >= 20} onClick={() => set([...blocks, v.make()])}>+ {v.label}</button>)}
    </div>
  </div>;
}
