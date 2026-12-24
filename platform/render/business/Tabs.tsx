'use client';
// Onglets accessibles (flèches du clavier). Tous les panneaux restent dans la page (référencement, recherche) ; seul
// l'onglet choisi est affiché.
import React, { useId, useRef, useState } from 'react';

export function Tabs({ labels, panels, label }: { labels: string[]; panels: React.ReactNode[]; label: string }) {
  const [sel, setSel] = useState(0);
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? labels.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const n = (to + labels.length) % labels.length;
    setSel(n); refs.current[n]?.focus();
  };
  return <>
    <div className="pk-tabs" role="tablist" aria-label={label}>
      {labels.map((l, i) => <button key={i} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${id}t${i}`} aria-controls={`${id}p${i}`} aria-selected={sel === i} tabIndex={sel === i ? 0 : -1} onClick={() => setSel(i)} onKeyDown={(e) => move(e, i)}>{l}</button>)}
    </div>
    {panels.map((p, i) => <div key={i} role="tabpanel" id={`${id}p${i}`} aria-labelledby={`${id}t${i}`} hidden={sel !== i}>{p}</div>)}
  </>;
}
