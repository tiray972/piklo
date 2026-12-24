'use client';
// Prise de rendez-vous d'un site : motif, jour, moment, coordonnées → demande « rendez-vous » envoyée au CRM du site.
// C'est une DEMANDE de créneau que l'équipe confirme (pas de réservation ferme ni d'agenda partagé).
// Sur une démo, tout est visible et utilisable, mais l'envoi est simulé (rien n'est enregistré).
import React, { useEffect, useState } from 'react';

const SLOTS: Record<string, string> = { matin: 'Matin', midi: 'Midi', 'apres-midi': 'Après-midi', soir: 'Soir' };
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface BookingFormProps {
  siteSlug?: string;
  demo?: boolean;
  motifs?: string[];
  slots?: string[];
  daysAhead?: number;
  withPhone?: boolean;
  buttonLabel?: string;
  /** Version courte (accueil avec réservation) : ni autre date, ni précisions. */
  compact?: boolean;
}

export function BookingForm({ siteSlug, demo, motifs = [], slots = ['matin', 'apres-midi'], daysAhead = 30, withPhone = true, buttonLabel, compact }: BookingFormProps) {
  // Jours calculés dans le navigateur (fuseau du visiteur), après l'hydratation : pas d'écart serveur / client.
  const [days, setDays] = useState<Date[]>([]);
  useEffect(() => {
    const out: Date[] = [];
    const d = new Date(); d.setHours(12, 0, 0, 0);
    for (let i = 1; out.length < 6 && i <= daysAhead; i++) { const x = new Date(d); x.setDate(d.getDate() + i); if (x.getDay() !== 0) out.push(x); }
    setDays(out);
  }, [daysAhead]);
  const min = days[0] ? iso(days[0]) : undefined;
  const max = days[0] ? iso(new Date(days[0].getTime() + (daysAhead - 1) * 86_400_000)) : undefined;
  const [form, setForm] = useState({ motif: motifs[0] || '', date: '', slot: slots[0] || '', name: '', email: '', phone: '', message: '', website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  const label = (v: string) => new Date(`${v}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  if (state === 'done') {
    return <p className="pk-form-done" role="status" data-envoye="rendez-vous">
      {demo ? 'Démonstration : sur votre site, cette demande arrive directement dans votre CRM, avec le jour et le moment choisis.'
        : `Merci, votre demande pour le ${label(form.date)}${form.slot ? ` (${SLOTS[form.slot].toLowerCase()})` : ''} est bien envoyée. Nous vous confirmons le créneau rapidement.`}
    </p>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.date) { setError('Choisissez un jour.'); setState('error'); return; }
    if (demo) { setState('done'); return; }
    setState('sending'); setError('');
    const body = {
      kind: 'rendez-vous', siteSlug, name: form.name, email: form.email, phone: form.phone, message: form.message, website: form.website,
      appointment: { motif: form.motif || undefined, date: form.date, slot: form.slot || undefined },
      page: (siteSlug ? window.location.pathname.replace(new RegExp(`^/s/${siteSlug}(?=/|$)`), '') : window.location.pathname) || '/',
    };
    const res = await fetch('/api/platform/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (res && res.ok) return setState('done');
    const data = res ? await res.json().catch(() => null) : null;
    setError(data?.error || data?.data?.error || 'Envoi impossible pour le moment. Réessayez dans un instant.');
    setState('error');
  }

  return <form className="pk-form pk-booking" onSubmit={submit}>
    <input className="pk-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set('website')} name="website" />
    {motifs.length > 0 && <fieldset className="pk-field"><legend>Motif</legend>
      <div className="pk-chips">{motifs.map((m) => <button key={m} type="button" className="pk-chip" aria-pressed={form.motif === m} onClick={() => setForm({ ...form, motif: m })}>{m}</button>)}</div>
    </fieldset>}
    <fieldset className="pk-field"><legend>Jour</legend>
      <div className="pk-chips">{days.map((d) => { const v = iso(d); return <button key={v} type="button" className="pk-chip" aria-pressed={form.date === v} onClick={() => setForm({ ...form, date: v })}>
        {cap(d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))}</button>; })}</div>
      {!compact && <label className="pk-booking-other"><span>Autre date</span><input className="pk-input" type="date" min={min} max={max} value={form.date} onChange={set('date')} /></label>}
    </fieldset>
    {slots.length > 0 && <fieldset className="pk-field"><legend>Moment</legend>
      <div className="pk-chips">{slots.map((s) => <button key={s} type="button" className="pk-chip" aria-pressed={form.slot === s} onClick={() => setForm({ ...form, slot: s })}>{SLOTS[s] || s}</button>)}</div>
    </fieldset>}
    <div className="pk-form-row">
      <label className="pk-field"><span>Nom</span><input className="pk-input" required value={form.name} onChange={set('name')} autoComplete="name" /></label>
      <label className="pk-field"><span>E-mail</span><input className="pk-input" type="email" required={!withPhone} value={form.email} onChange={set('email')} autoComplete="email" /></label>
    </div>
    {withPhone && <label className="pk-field"><span>Téléphone</span><input className="pk-input" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></label>}
    {!compact && <label className="pk-field"><span>Précisions (facultatif)</span><textarea className="pk-input" rows={3} value={form.message} onChange={set('message')} /></label>}
    {error && <p className="pk-form-error" role="alert">{error}</p>}
    <button className="pk-btn" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : (buttonLabel || 'Demander ce créneau')}</button>
    {demo && <p className="pk-note" data-simule="formulaire" style={{ margin: 0, fontSize: 14 }}>Démonstration : l&apos;envoi est simulé sur ce site d&apos;exemple.</p>}
  </form>;
}
