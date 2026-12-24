'use client';
// État « ouvert / fermé » en direct, dans le fuseau du commerce. Calculé après l'affichage (la page peut être en cache) et
// mis à jour chaque minute.
import React, { useEffect, useState } from 'react';
import { DAYS, dayText, localMoment, openState, type Range } from '../../core/hours';

export function OpenHours({ week, timezone }: { week: Range[][]; timezone: string }) {
  const [at, setAt] = useState<{ day: number; minute: number } | null>(null);
  useEffect(() => {
    const tick = () => { try { setAt(localMoment(new Date(), timezone)); } catch { setAt(null); } };
    tick(); const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [timezone]);
  const state = at && openState(week, at.day, at.minute);
  return <>
    <p className={`pk-open${state?.open ? ' on' : ''}`} role="status">{state ? state.text : '\u00a0'}</p>
    <table className="pk-hours"><tbody>{DAYS.map((d, i) => <tr key={d} className={at?.day === i ? 'now' : undefined}><th scope="row">{d[0].toUpperCase() + d.slice(1)}</th><td>{dayText(week[i])}</td></tr>)}</tbody></table>
  </>;
}
