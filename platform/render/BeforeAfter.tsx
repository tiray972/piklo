'use client';
// Comparaison avant / après : l'image « avant » se découvre au curseur (clavier et tactile compris).
import React, { useState } from 'react';

export function BeforeAfter({ before, after, caption }: { before: string; after: string; caption?: string }) {
  const [pos, setPos] = useState(50);
  return <figure className="pk-ba">
    <div className="pk-ba-box">
      <img src={after} alt={caption ? `${caption} (après)` : 'Après'} loading="lazy" />
      <img src={before} alt={caption ? `${caption} (avant)` : 'Avant'} loading="lazy" className="before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <span className="tag l">Avant</span><span className="tag r">Après</span>
      <span className="bar" style={{ left: `${pos}%` }} aria-hidden="true" />
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Comparer avant et après" />
    </div>
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}
