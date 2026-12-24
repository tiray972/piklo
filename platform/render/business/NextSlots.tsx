'use client';
// Prochaines disponibilités : les premières heures libres de chaque agenda, réservables sans chercher dans un calendrier.
import React, { useEffect, useState } from 'react';
import { BookButton } from './BookButton';

type Item = { title: string; duration?: string; price?: string; serviceId?: string };
type Free = { id: string; date: string; time: string };

const when = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function Line({ item, siteSlug, demo, children }: { item: Item; siteSlug?: string; demo?: boolean; children: React.ReactNode }) {
  const [free, setFree] = useState<Free[] | null>(item.serviceId ? null : []);
  useEffect(() => {
    if (!item.serviceId) return;
    let on = true;
    const q = new URLSearchParams({ service: item.serviceId, ...(siteSlug ? { siteSlug } : {}) });
    void fetch(`/api/platform/booking?${q}`).then((r) => r.json()).then((r) => {
      const days = (r.ok && r.data.mode === 'slots' ? r.data.days : []) as { date: string; slots: { id: string; time: string }[] }[];
      if (on) setFree(days.flatMap((d) => d.slots.map((s) => ({ id: s.id, date: d.date, time: s.time }))).slice(0, 5));
    }).catch(() => { if (on) setFree([]); });
    return () => { on = false; };
  }, [item.serviceId, siteSlug]);
  const days = [...new Set((free || []).map((f) => f.date))];
  return <li><div><h3>{item.title}</h3>{(item.duration || item.price) && <p>{[item.duration, item.price].filter(Boolean).join(' · ')}</p>}</div>
    <div className="t">{free === null ? <p aria-busy="true">Recherche des disponibilités…</p> : free.length === 0 ? children
      : <>{days.map((d) => <div key={d} className="d"><span>{when(d)}</span>{free.filter((f) => f.date === d).map((f) => <BookButton key={f.id} serviceId={item.serviceId!} title={item.title} label={f.time.replace(':', ' h ')} siteSlug={siteSlug} demo={demo} preset={{ date: d, slotId: f.id }} className="pk-chip" />)}</div>)}
        <BookButton serviceId={item.serviceId!} title={item.title} label="Autres dates" siteSlug={siteSlug} demo={demo} className="more" /></>}</div></li>;
}

export const NextSlots = ({ items, siteSlug, demo, children }: { items: Item[]; siteSlug?: string; demo?: boolean; children: React.ReactNode }) =>
  <ul className="pk-next">{items.map((it, i) => <Line key={`${it.serviceId}${i}`} item={it} siteSlug={siteSlug} demo={demo}>{children}</Line>)}</ul>;
