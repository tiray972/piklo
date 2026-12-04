'use client';
// Choix du service SimplyMeet d'une section « Prise de rendez-vous » : vrais créneaux et réservation ferme.
import React, { useEffect, useState } from 'react';
import { api, input, label as labelCls } from './client';
import { useEditedSite } from './ImageField';

type Service = { id: string; name: string; durationMinutes: number; price: number; currency: string; bookingMode: string };

export function ServicePicker({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const siteId = useEditedSite();
  const [state, setState] = useState<{ services: Service[]; error: string; loaded: boolean }>({ services: [], error: '', loaded: false });
  useEffect(() => {
    if (!siteId) return;
    void api<{ services: Service[] }>(`/api/platform/sites/${siteId}/booking-services`).then((r) =>
      setState(r.ok ? { services: r.data.services, error: '', loaded: true } : { services: [], error: r.error, loaded: true }));
  }, [siteId]);
  const current = state.services.find((s) => s.id === value);
  return <div className="space-y-1">
    <label className={labelCls} htmlFor={id}>Agenda SimplyMeet (vrais créneaux)</label>
    <select id={id} className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Aucun : demande de créneau à confirmer</option>
      {value && !current && <option value={value}>Service {value} (introuvable)</option>}
      {state.services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min{s.price > 0 ? ` · ${s.price} ${s.currency} (paiement sur SimplyMeet)` : ' · gratuit'}{s.bookingMode === 'FLEXIBLE_RANGE' ? ' · plage libre (SimplyMeet)' : ''}</option>)}
    </select>
    <p className="text-xs text-neutral-500">{state.error ? state.error
      : state.loaded && state.services.length === 0 ? 'Aucun service dans SimplyMeet pour ce workspace : créez-en un (module Réservations), ou utilisez le pack métier dans les réglages.'
      : 'Créneaux fixes et gratuits : réservation directe sur le site, e-mails de confirmation envoyés par SimplyMeet. Payant ou plage libre : bouton vers la page SimplyMeet.'}</p>
  </div>;
}
