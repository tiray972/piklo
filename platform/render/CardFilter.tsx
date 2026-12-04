'use client';
// Filtres d'une grille de cartes : « Tout » + une étiquette par bouton. Le tri se fait par attribut (data-f) : les
// cartes restent rendues côté serveur, le filtre ne fait que les masquer.
import React, { useState } from 'react';

export function CardFilter({ tags, children }: { tags: string[]; children: React.ReactNode }) {
  const [sel, setSel] = useState(-1);
  return <div className="pk-cardsf" data-f={sel < 0 ? undefined : String(sel)}>
    <div className="pk-filters" role="group" aria-label="Filtrer">
      <button type="button" aria-pressed={sel < 0} onClick={() => setSel(-1)}>Tout</button>
      {tags.map((t, i) => <button key={t} type="button" aria-pressed={sel === i} onClick={() => setSel(i)}>{t}</button>)}
    </div>
    {children}
  </div>;
}
