'use client';
// Vidéos verticales : l'image d'attente seule est chargée, la vidéo part au clic (une à la fois, avec les commandes).
import React, { useState } from 'react';

type Item = { image: string; videoUrl?: string; caption?: string; href?: string };

export function Reels({ items }: { items: Item[] }) {
  const [on, setOn] = useState(-1);
  return <ul className="pk-reels">{items.map((it, i) => {
    const name = it.caption || `Vidéo ${i + 1}`;
    return <li key={i}>{on === i && it.videoUrl ? <video src={it.videoUrl} poster={it.image} controls autoPlay playsInline />
      : it.videoUrl ? <button type="button" aria-label={`Lire : ${name}`} onClick={() => setOn(i)}><img src={it.image} alt="" loading="lazy" /><i aria-hidden="true">▶</i></button>
        : it.href ? <a href={it.href} target="_blank" rel="noreferrer" aria-label={`Voir : ${name}`}><img src={it.image} alt="" loading="lazy" /><i aria-hidden="true">↗</i></a>
          : <img src={it.image} alt={it.caption || ''} loading="lazy" />}{it.caption && <p>{it.caption}</p>}</li>;
  })}</ul>;
}
