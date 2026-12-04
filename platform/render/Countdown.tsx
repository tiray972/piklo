'use client';
// Compte à rebours d'une section « countdown » : jours, heures, minutes, secondes jusqu'à la date ; message de fin ensuite.
import React, { useEffect, useState } from 'react';

function left(until: number, now: number) {
  const ms = Math.max(0, until - now);
  return { done: ms === 0, d: Math.floor(ms / 86_400_000), h: Math.floor(ms / 3_600_000) % 24, m: Math.floor(ms / 60_000) % 60, s: Math.floor(ms / 1000) % 60 };
}

export function Countdown({ until, endedText }: { until: string; endedText?: string }) {
  const target = Date.parse(/T/.test(until) ? until : `${until}T23:59:59`);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!Number.isFinite(target)) return null;
  const v = left(target, now ?? target - 1);
  if (now !== null && v.done) return <p className="pk-count-end">{endedText || 'C\'est terminé.'}</p>;
  const cell = (n: number, l: string) => <div><strong>{now === null ? '–' : String(n).padStart(2, '0')}</strong><span>{l}</span></div>;
  return <div className="pk-count" role="timer" aria-live="off">{cell(v.d, 'jours')}{cell(v.h, 'heures')}{cell(v.m, 'minutes')}{cell(v.s, 'secondes')}</div>;
}
