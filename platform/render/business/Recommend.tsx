'use client';
// Aide au choix : le visiteur dit ce qu'il veut, la prestation conseillée s'affiche avec son bouton.
import React, { useState } from 'react';

export function Recommend({ labels, results, label }: { labels: string[]; results: React.ReactNode[]; label: string }) {
  const [sel, setSel] = useState(-1);
  return <div className="pk-reco">
    <div className="pk-chips" role="group" aria-label={label}>{labels.map((l, i) => <button key={i} type="button" className="pk-chip" aria-pressed={sel === i} onClick={() => setSel(i)}>{l}</button>)}</div>
    <div aria-live="polite">{results.map((r, i) => <div key={i} hidden={sel !== i}>{r}</div>)}</div>
  </div>;
}
