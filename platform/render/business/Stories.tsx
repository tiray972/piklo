'use client';
// Stories : pastilles rondes, puis lecture plein écran. Le visiteur avance lui-même (clic, flèches) : rien ne défile seul.
import React, { useRef, useState } from 'react';

type Item = { image: string; label: string; caption?: string; ctaLabel?: string; ctaHref?: string };

export function Stories({ items }: { items: Item[] }) {
  const box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const cur = items[Math.min(at, items.length - 1)];
  const step = (n: number) => { const to = at + n; if (to >= items.length) box.current?.close(); else setAt(Math.max(0, to)); };
  return <>
    <ul className="pk-stories">{items.map((it, i) => <li key={i}><button type="button" onClick={() => { setAt(i); box.current?.showModal(); }}><img src={it.image} alt="" loading="lazy" /><span>{it.label}</span></button></li>)}</ul>
    <dialog ref={box} className="pk-dialog pk-story" aria-label={cur.label} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
      <div className="bars" aria-hidden="true">{items.map((_, i) => <i key={i} className={i <= at ? 'on' : undefined} />)}</div>
      <img src={cur.image} alt={cur.caption || cur.label} />
      <button type="button" className="p" aria-label="Précédente" onClick={() => step(-1)} /><button type="button" className="n" aria-label="Suivante" onClick={() => step(1)} />
      <div className="cap" aria-live="polite"><strong>{cur.label}</strong>{cur.caption && <p>{cur.caption}</p>}{cur.ctaLabel && cur.ctaHref && <a className="pk-btn sm" href={cur.ctaHref}>{cur.ctaLabel}</a>}</div>
      <button type="button" className="x" aria-label="Fermer" onClick={() => box.current?.close()}>✕</button>
    </dialog>
  </>;
}
