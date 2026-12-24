'use client';
// Simulateur de prix : le visiteur coche ou règle des quantités, voit une estimation, puis envoie sa demande avec le détail
// (formulaire de contact du site → CRM). Les prix sont ceux saisis dans la section.
import React, { useState } from 'react';
import { LeadForm } from '../LeadForm';

type Item = { title: string; text?: string; amount: number; unit?: string; max?: number };

export function QuoteSimulator({ items, currency, note, buttonLabel, siteSlug, demo }: { items: Item[]; currency: string; note?: string; buttonLabel?: string; siteSlug?: string; demo?: boolean }) {
  const [qty, setQty] = useState<number[]>(() => items.map(() => 0));
  const [ask, setAsk] = useState(false);
  const money = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
  const total = Math.round(items.reduce((s, it, i) => s + it.amount * (qty[i] || 0), 0) * 100) / 100;
  const set = (i: number, n: number) => setQty((q) => items.map((it, j) => (j === i ? Math.max(0, Math.min(it.max || 1, Math.round(n) || 0)) : q[j] || 0)));
  const chosen = items.flatMap((it, i) => (qty[i] ? [`- ${it.title}${(it.max || 1) > 1 ? ` : ${qty[i]}${it.unit ? ` ${it.unit}` : ''}` : ''} (${money(it.amount * qty[i])})`] : []));
  return <div className="pk-sim">
    <ul>{items.map((it, i) => {
      const many = (it.max || 1) > 1;
      const label = <span className="t"><strong>{it.title}</strong>{it.text && <small>{it.text}</small>}<small>{money(it.amount)}{it.unit ? ` / ${it.unit}` : ''}</small></span>;
      return <li key={i} className={qty[i] ? 'on' : undefined}>{many
        ? <>{label}<span className="q"><button type="button" aria-label={`Moins : ${it.title}`} disabled={!qty[i]} onClick={() => set(i, qty[i] - 1)}>−</button>
          <input type="number" inputMode="numeric" min={0} max={it.max} aria-label={`Quantité : ${it.title}`} value={qty[i] || 0} onChange={(e) => set(i, Number(e.target.value))} />
          <button type="button" aria-label={`Plus : ${it.title}`} disabled={qty[i] >= (it.max || 1)} onClick={() => set(i, (qty[i] || 0) + 1)}>+</button></span></>
        : <label>{label}<input type="checkbox" checked={!!qty[i]} onChange={(e) => set(i, e.target.checked ? 1 : 0)} /></label>}</li>;
    })}</ul>
    <div className="sum"><span>Estimation</span><strong aria-live="polite">{money(total)}</strong>{note && <small>{note}</small>}
      {!ask && <button type="button" className="pk-btn" disabled={chosen.length === 0} onClick={() => setAsk(true)}>{buttonLabel || 'Recevoir mon devis'}</button>}
      {ask && (demo ? <p data-simule="formulaire" className="pk-note">Demande de démonstration : désactivée sur ce site d&apos;exemple.</p>
        : <LeadForm kind="contact" siteSlug={siteSlug} buttonLabel={buttonLabel} details={`Estimation demandée :\n${chosen.join('\n')}\nTotal estimé : ${money(total)}`} />)}
    </div>
  </div>;
}
