'use client';
// Choix du service SimplyMeet d'une section « Prise de rendez-vous » : vrais créneaux et réservation ferme.
import React, { useEffect, useState } from 'react';
import { api, input, label as labelCls } from './client';
import { useEditedSite } from './ImageField';

const cache = new Map<string, { at: number; call: ReturnType<typeof load> }>();
const load = (siteId: string) => api<{ services: Service[] }>(`/api/platform/sites/${siteId}/booking-services`);
/** Une seule lecture pour toute une carte de prestations (un choix d'agenda par ligne). */
function servicesOf(siteId: string) {
  const hit = cache.get(siteId);
  if (hit && Date.now() - hit.at < 30_000) return hit.call;
  const call = load(siteId);
  cache.set(siteId, { at: Date.now(), call });
  return call;
}

type Service = { id: string; name: string; durationMinutes: number; price: number; currency: string; bookingMode: string; payment?: { mode: string; dueNow: number } };

export function ServicePicker({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const siteId = useEditedSite();
  const [state, setState] = useState<{ services: Service[]; error: string; loaded: boolean }>({ services: [], error: '', loaded: false });
  useEffect(() => {
    if (!siteId) return;
    void servicesOf(siteId).then((r) =>
      setState(r.ok ? { services: r.data.services, error: '', loaded: true } : { services: [], error: r.error, loaded: true }));
  }, [siteId]);
  const current = state.services.find((s) => s.id === value);
  return <div className="space-y-1">
    <label className={labelCls} htmlFor={id}>Agenda SimplyMeet (vrais créneaux)</label>
    <select id={id} className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Aucun : demande de créneau à confirmer</option>
      {value && !current && <option value={value}>{state.loaded ? `Service ${value} (introuvable)` : 'Chargement…'}</option>}
      {state.services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min{s.price > 0 ? ` · ${s.price} ${s.currency}${s.payment?.mode === 'on_site' ? ' (sur place)' : s.payment?.mode === 'deposit' ? ` (acompte ${s.payment.dueNow} ${s.currency})` : ' (payé en ligne)'}` : ' · gratuit'}{s.bookingMode === 'FLEXIBLE_RANGE' ? ' · plage libre (SimplyMeet)' : ''}</option>)}
    </select>
    <p className="text-xs text-neutral-500">{state.error ? state.error
      : state.loaded && state.services.length === 0 ? 'Aucun service dans SimplyMeet pour ce workspace : créez-en un (module Réservations), ou utilisez le pack métier dans les réglages.'
      : 'Créneaux fixes : réservation et paiement (acompte ou total) depuis le site, confirmation par e-mail. Plage libre : bouton vers la page SimplyMeet.'}</p>
  </div>;
}
