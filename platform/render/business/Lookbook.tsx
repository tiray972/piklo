'use client';
// Réalisations en mosaïque : filtres par étiquette et agrandissement (flèches du clavier, Échap pour fermer).
import React, { useRef, useState } from 'react';

type Item = { image: string; tag?: string; caption?: string };

export function Lookbook({ items }: { items: Item[] }) {
  const tags = [...new Set(items.map((i) => i.tag?.trim()).filter((t): t is string => !!t))].slice(0, 12);
  const [tag, setTag] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDialogElement>(null);
  const list = tag ? items.filter((i) => i.tag?.trim() === tag) : items;
  const cur = list[at] ?? list[0];
  const step = (n: number) => setAt((v) => (v + n + list.length) % list.length);
  const name = (i: Item, n: number) => i.caption || i.tag || `Réalisation ${n + 1}`;
  return <>
    {tags.length > 1 && <div className="pk-filters" role="group" aria-label="Filtrer">
      {['', ...tags].map((t) => <button key={t} type="button" aria-pressed={tag === t} onClick={() => { setTag(t); setAt(0); }}>{t || 'Tout'}</button>)}
    </div>}
    <div className="pk-look">{list.map((i, n) => <button key={`${i.image}${n}`} type="button" aria-label={`Agrandir : ${name(i, n)}`} onClick={() => { setAt(n); box.current?.showModal(); }}>
      <img src={i.image} alt={name(i, n)} loading="lazy" />{i.caption && <span>{i.caption}</span>}
    </button>)}</div>
    <dialog ref={box} className="pk-dialog pk-zoom" aria-label="Photo agrandie" onClick={(e) => { if (e.target === box.current) box.current?.close(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
      {cur && <figure><img src={cur.image} alt={name(cur, at)} />{cur.caption && <figcaption>{cur.caption}</figcaption>}</figure>}
      <button type="button" className="x" aria-label="Fermer" onClick={() => box.current?.close()}>✕</button>
      {list.length > 1 && <><button type="button" className="p" aria-label="Photo précédente" onClick={() => step(-1)}>‹</button><button type="button" className="n" aria-label="Photo suivante" onClick={() => step(1)}>›</button></>}
    </dialog>
  </>;
}
