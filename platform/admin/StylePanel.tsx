'use client';
// Réglages de présentation d'UNE section : rapides (visibles) puis avancés et mobile (repliés). Choix fermés,
// « Auto » = valeur héritée (thème du site → variante de la section). Aperçu : le brouillon est enregistré tout seul.
import React from 'react';
import { ADVANCED_KEYS, QUICK_KEYS, STYLE_DOCS, type SectionStyle, type StyleKey } from '../core/style';

function Segmented({ name, value, values, onChange, inherited }: { name: string; value: unknown; values: Record<string, string>; onChange: (v: unknown) => void; inherited?: unknown }) {
  // « Auto » = hériter (thème → variante) ; la valeur « auto » d'un format se confond avec lui et n'est pas répétée.
  const opts: Array<[string, string]> = [['', inherited !== undefined ? `Auto (${values[String(inherited)] ?? inherited})` : 'Auto'], ...Object.entries(values).filter(([v]) => v !== 'auto')];
  return <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-1">
    {opts.map(([v, l]) => {
      const on = String(value ?? '') === v;
      return <button key={v || '__herite'} type="button" role="radio" aria-checked={on} onClick={() => onChange(v === '' ? null : name === 'columns' || name === 'mobile.columns' ? Number(v) : v)}
        className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500'}`}>{l}</button>;
    })}
  </div>;
}

function Row({ k, style, inherited, onPatch }: { k: StyleKey; style: SectionStyle; inherited: SectionStyle; onPatch: (p: Record<string, unknown>) => void }) {
  return <div className="space-y-1">
    <div className="text-xs font-semibold text-neutral-600">{STYLE_DOCS[k].label}</div>
    <Segmented name={k} value={style[k]} values={STYLE_DOCS[k].values} inherited={inherited[k]} onChange={(v) => onPatch({ [k]: v })} />
  </div>;
}

export function StylePanel({ style = {}, inherited = {}, onPatch, onReset }: { style?: SectionStyle; inherited?: SectionStyle; onPatch: (p: Record<string, unknown>) => void; onReset: () => void }) {
  const m = style.mobile || {};
  const count = Object.keys(style).length;
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">{QUICK_KEYS.map((k) => <Row key={k} k={k} style={style} inherited={inherited} onPatch={onPatch} />)}</div>
    <details className="rounded-md border border-neutral-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Réglages avancés</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{ADVANCED_KEYS.map((k) => <Row key={k} k={k} style={style} inherited={inherited} onPatch={onPatch} />)}</div>
    </details>
    <details className="rounded-md border border-neutral-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Sur mobile <span className="font-normal text-neutral-500">(sinon adaptation automatique)</span></summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1"><div className="text-xs font-semibold text-neutral-600">Colonnes</div><Segmented name="mobile.columns" value={m.columns} values={{ 1: '1', 2: '2' }} onChange={(v) => onPatch({ mobile: { columns: v } })} /></div>
        <div className="space-y-1"><div className="text-xs font-semibold text-neutral-600">Alignement</div><Segmented name="mobile.align" value={m.align} values={STYLE_DOCS.align.values} onChange={(v) => onPatch({ mobile: { align: v } })} /></div>
        <div className="space-y-1"><div className="text-xs font-semibold text-neutral-600">Espacement</div><Segmented name="mobile.spacing" value={m.spacing} values={STYLE_DOCS.spacing.values} onChange={(v) => onPatch({ mobile: { spacing: v } })} /></div>
      </div>
    </details>
    <button type="button" className="text-xs font-semibold text-neutral-600 underline disabled:opacity-40" disabled={count === 0} onClick={onReset}>Revenir au style par défaut{count ? ` (${count} réglage${count > 1 ? 's' : ''})` : ''}</button>
  </div>;
}
