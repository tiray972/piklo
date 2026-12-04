'use client';
// Pack métier en un clic : CRM relié, automatisations du site (répondre, relancer, remercier) et agenda SimplyMeet.
import React, { useState } from 'react';
import { api, btnPrimary, Erreur } from './client';

type Step = { step: string; status: 'fait' | 'déjà en place' | 'ignoré' | 'à faire'; detail: string };
export interface PackState { record: { appliedAt: string; automations: { name: string; isActive: boolean }[]; serviceId?: string } | null; crmConnected: boolean; hasBooking: boolean; needsAgenda: boolean }
const BADGE: Record<Step['status'], string> = { fait: 'bg-green-100 text-green-800', 'déjà en place': 'bg-neutral-100 text-neutral-700', ignoré: 'bg-neutral-100 text-neutral-500', 'à faire': 'bg-amber-100 text-amber-900' };

export function PackPanel({ siteId, initial, canPublish, active }: { siteId: string; initial: PackState; canPublish: boolean; active: boolean }) {
  const [state, setState] = useState(initial);
  const [welcome, setWelcome] = useState(true);
  const [booking, setBooking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [error, setError] = useState('');
  const run = async () => {
    setBusy(true); setError(''); setSteps(null);
    const r = await api<{ steps: Step[]; record: PackState['record'] }>(`/api/platform/sites/${siteId}/pack`, { method: 'POST', body: { welcomeEmail: welcome, booking } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSteps(r.data.steps);
    setState({ ...state, record: r.data.record, crmConnected: true, needsAgenda: state.needsAgenda && !r.data.record?.serviceId });
  };
  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Pack métier</h2>
    <p className="text-sm text-neutral-700">En un clic, la suite autour du site dans votre CRM :</p>
    <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
      <li>le site relié au CRM {state.crmConnected && <span className="text-green-700">(déjà fait)</span>} ;</li>
      <li>à chaque demande : une tâche « Répondre » et une notification à l&apos;agent ; une relance à J+3 si personne ne l&apos;a contacté ;</li>
      <li>un e-mail de remerciement au client ;</li>
      {state.hasBooking && <li>un agenda SimplyMeet (rendez-vous de 30 min) relié à la section rendez-vous : vous posez vos créneaux dans SimplyMeet, le client réserve sur le site.</li>}
    </ul>
    {state.record && <p className="text-xs text-neutral-500">Installé le {new Date(state.record.appliedAt).toLocaleString('fr-FR')} · {state.record.automations.length} automatisations{state.record.serviceId ? ' · agenda SimplyMeet relié' : ''}. Relancer ne crée pas de doublon.</p>}
    {!active ? <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">Disponible quand le site est actif (une démo n&apos;envoie rien au CRM).</p>
      : canPublish && <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={welcome} onChange={(e) => setWelcome(e.target.checked)} /> Activer tout de suite l&apos;e-mail de remerciement (sinon créé en pause, à relire dans le CRM)</label>
        {state.hasBooking && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={booking} onChange={(e) => setBooking(e.target.checked)} /> Créer l&apos;agenda SimplyMeet (module Réservations du CRM)</label>}
        <button className={btnPrimary} disabled={busy} onClick={() => void run()}>{busy ? 'Installation…' : state.record ? 'Réinstaller le pack' : 'Installer le pack métier'}</button>
        <p className="text-xs text-neutral-500">Il faut être administrateur du workspace dans le CRM.</p>
      </div>}
    {error && <Erreur>{error}</Erreur>}
    {steps && <ul className="space-y-1.5 text-sm" role="status">{steps.map((s) => <li key={s.step}><span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-semibold ${BADGE[s.status]}`}>{s.status}</span><strong>{s.step}</strong> : {s.detail}</li>)}</ul>}
  </section>;
}
