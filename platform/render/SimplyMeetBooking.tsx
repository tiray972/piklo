'use client';
// Vrais créneaux SimplyMeet d'une section « Prise de rendez-vous » : jour → heure → coordonnées → réservation ferme
// (e-mails de confirmation envoyés par SimplyMeet). Acompte ou paiement : départ vers la page Stripe du prestataire, puis
// retour sur cette page (`PaymentReturn`). Plage libre : bouton vers SimplyMeet.
// Si l'agenda ne répond pas ou n'a aucun créneau, la demande de créneau classique (fallback) s'affiche.
import React, { useEffect, useMemo, useState } from 'react';

type Slot = { id: string; start: string; end: string; time: string; spots: number };
type Avail =
  | { mode: 'slots'; service: { name: string; durationMinutes: number; description?: string; currency: string; timezone: string; payment: { mode: string; total: number; dueNow: number; balance: number } }; days: { date: string; slots: Slot[] }[] }
  | { mode: 'external'; service: { name: string; durationMinutes: number; price: number; currency: string }; url: string; reason: 'paid' | 'flexible' };

const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

const money = (n: number, currency: string) => { try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(n); } catch { return `${n} ${currency}`; } };
/** « heure de Paris » : ville du fuseau, affichée seulement si le visiteur est dans un autre fuseau. */
const cityOf = (tz: string) => (tz.split('/').pop() || tz).replace(/_/g, ' ');

export function SimplyMeetBooking({ serviceId, siteSlug, demo, withPhone = true, buttonLabel, preset, fallback }: { serviceId: string; siteSlug?: string; demo?: boolean; withPhone?: boolean; buttonLabel?: string; /** Heure choisie avant d'ouvrir l'agenda (« Prochaines disponibilités »). */ preset?: { date: string; slotId: string }; fallback: React.ReactNode }) {
  const [avail, setAvail] = useState<Avail | null | 'error'>(null);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '', website: '' });
  const [state, setState] = useState<{ busy: boolean; error: string; done: null | { date: string; time: string; service: string; simulated: boolean } }>({ busy: false, error: '', done: null });

  const load = (first = false) => {
    const q = new URLSearchParams({ service: serviceId, ...(siteSlug ? { siteSlug } : {}) });
    void fetch(`/api/platform/booking?${q}`).then((r) => r.json()).then((r) => {
      if (!r.ok) return setAvail('error');
      setAvail(r.data as Avail);
      if (r.data.mode !== 'slots' || !r.data.days[0]) return;
      const wanted = first && preset ? r.data.days.find((d: { date: string }) => d.date === preset.date) : null;
      const chosen = wanted?.slots.find((s: Slot) => s.id === preset?.slotId) ?? null;
      setDay((wanted ?? r.data.days[0]).date);
      if (chosen) setSlot(chosen);
    }).catch(() => setAvail('error'));
  };
  useEffect(() => load(true), [serviceId, siteSlug]); // eslint-disable-line react-hooks/exhaustive-deps
  const [zone, setZone] = useState('');
  useEffect(() => { try { setZone(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { /* ignoré */ } }, []);
  const slots = useMemo(() => (avail && avail !== 'error' && avail.mode === 'slots' ? avail.days.find((d) => d.date === day)?.slots ?? [] : []), [avail, day]);

  if (avail === null) return <p className="pk-note" aria-busy="true">Chargement des disponibilités…</p>;
  if (avail === 'error' || (avail.mode === 'slots' && avail.days.length === 0)) return <>{fallback}</>;
  if (avail.mode === 'external') return <div data-rdv="simplymeet-externe" style={{ textAlign: 'center' }}>
    <p><strong>{avail.service.name}</strong> · {avail.service.durationMinutes} min{avail.reason === 'paid' ? ` · ${avail.service.price} ${avail.service.currency}` : ''}</p>
    <a className="pk-btn" href={avail.url} target="_blank" rel="noopener noreferrer">{avail.reason === 'paid' ? 'Réserver et payer en ligne' : 'Choisir mon créneau'} ↗</a>
  </div>;
  if (state.done) return <div data-rdv="confirme" className="pk-form-done" role="status" style={{ textAlign: 'center' }}>
    {state.done.simulated ? 'Démonstration : réservation simulée pour ' : '✓ Rendez-vous confirmé : '}<strong>{state.done.service}</strong>, le {dayLabel(state.done.date)} à {state.done.time.replace(':', ' h ')}.
    {!state.done.simulated && <><br />Un e-mail de confirmation vous a été envoyé.</>}
  </div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot) return;
    setState({ busy: true, error: '', done: null });
    const res = await fetch('/api/platform/booking', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, service: serviceId, slotId: slot.id, siteSlug, page: (siteSlug ? location.pathname.replace(new RegExp(`^/s/${siteSlug}(?=/|$)`), '') : location.pathname) || '/' }) }).then((r) => r.json()).catch(() => null);
    if (res?.ok && res.data?.checkoutUrl) { window.location.assign(res.data.checkoutUrl); return; }
    if (res?.ok) return setState({ busy: false, error: '', done: res.data });
    setState({ busy: false, error: res?.error || 'Réservation impossible, réessayez.', done: null });
    if (/pris|disponible/.test(res?.error || '')) { setSlot(null); load(); }
  };
  const { payment: pay, currency, timezone } = avail.service;
  return <div data-rdv="simplymeet" style={{ width: '100%', maxWidth: 640 }}>
    <p style={{ marginBottom: 12 }}><strong>{avail.service.name}</strong> · {avail.service.durationMinutes} min{pay.total > 0 ? ` · ${money(pay.total, currency)}` : ''}{zone && zone !== timezone ? ` · heures de ${cityOf(timezone)}` : ''}</p>
    <div role="group" aria-label="Jour" className="pk-chips">
      {avail.days.map((d) => <button key={d.date} type="button" className="pk-chip" aria-pressed={d.date === day} onClick={() => { setDay(d.date); setSlot(null); }}>{dayLabel(d.date)}</button>)}
    </div>
    <div role="group" aria-label="Heure" className="pk-chips" style={{ margin: '12px 0' }}>
      {slots.map((s) => <button key={s.id} type="button" className="pk-chip" aria-pressed={slot?.id === s.id} onClick={() => setSlot(s)}>{s.time.replace(':', ' h ')}</button>)}
    </div>
    {slot && <form className="pk-form" onSubmit={submit}>
      <p style={{ margin: 0 }}>Le {dayLabel(day)} à {slot.time.replace(':', ' h ')}{demo ? ' (démonstration)' : ''}</p>
      {pay.dueNow > 0 && <p style={{ margin: 0 }}>{pay.mode === 'deposit' ? <>Acompte de <strong>{money(pay.dueNow, currency)}</strong> pour réserver, le reste ({money(pay.balance, currency)}) sur place.</> : <>Paiement en ligne : <strong>{money(pay.dueNow, currency)}</strong>.</>}</p>}
      {pay.mode === 'on_site' && <p style={{ margin: 0 }}>{money(pay.total, currency)} à régler sur place.</p>}
      <input className="pk-input" required placeholder="Nom" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input className="pk-input" required type="email" placeholder="E-mail (confirmation)" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      {withPhone && <input className="pk-input" type="tel" placeholder="Téléphone" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
      <textarea className="pk-input" rows={2} placeholder="Précisions (facultatif)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      <input className="pk-trap" tabIndex={-1} aria-hidden="true" autoComplete="off" name="website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
      <button className="pk-btn" disabled={state.busy}>{state.busy ? 'Réservation…' : pay.dueNow > 0 ? `Payer ${money(pay.dueNow, currency)} et réserver` : buttonLabel && buttonLabel !== 'Demander ce créneau' ? buttonLabel : 'Réserver ce créneau'}</button>
      {state.error && <p role="alert" className="pk-form-error">{state.error}</p>}
    </form>}
  </div>;
}
