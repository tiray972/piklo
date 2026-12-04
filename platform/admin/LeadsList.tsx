'use client';
// Demandes reçues par un site (contact, rendez-vous, bien, newsletter) et leur envoi au CRM.
import React, { useState } from 'react';
import { api, btnGhost, Erreur } from './client';

export interface LeadRow {
  id: string; form: string; createdAt: string; name: string; email?: string; phone?: string; message?: string; page?: string;
  property?: { title: string; reference?: string }; appointment?: { motif?: string; date: string; slot?: string; time?: string; confirmed?: boolean };
  status: 'pending' | 'sent' | 'simulated'; attempts: number; lastError?: string | null;
}
const FORMS: Record<string, string> = { contact: 'Contact', annonce: 'Bien', newsletter: 'Newsletter', 'rendez-vous': 'Rendez-vous' };
const STATUS: Record<LeadRow['status'], [string, string]> = {
  sent: ['Dans le CRM', 'bg-green-50 text-green-800'], pending: ['En attente', 'bg-amber-50 text-amber-900'], simulated: ['Démo (simulée)', 'bg-neutral-100 text-neutral-600'],
};
const SLOTS: Record<string, string> = { matin: 'matin', midi: 'midi', 'apres-midi': 'après-midi', soir: 'soir' };

export function LeadsList({ siteId, leads: initial, canEdit }: { siteId: string; leads: LeadRow[]; canEdit: boolean }) {
  const [leads, setLeads] = useState(initial);
  const [filter, setFilter] = useState('tout');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = `/api/platform/sites/${siteId}/leads`;
  const pending = leads.filter((l) => l.status === 'pending').length;
  const shown = leads.filter((l) => filter === 'tout' || l.form === filter || l.status === filter);
  const retry = async (body: unknown) => {
    setBusy(true); setError('');
    const r = await api(base, { method: 'POST', body });
    if (!r.ok) setError(r.error);
    const list = await api<LeadRow[]>(base);
    if (list.ok) setLeads(list.data);
    setBusy(false);
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {['tout', 'contact', 'rendez-vous', 'annonce', 'newsletter', 'pending'].map((f) => <button key={f} className={`rounded-full px-3 py-1 font-semibold ${filter === f ? 'bg-ugm-nuit text-white' : 'bg-white ring-1 ring-neutral-200'}`} onClick={() => setFilter(f)}>{f === 'tout' ? `Tout (${leads.length})` : f === 'pending' ? `En attente (${pending})` : FORMS[f]}</button>)}
      {canEdit && pending > 0 && <button className={`${btnGhost} ml-auto`} disabled={busy} onClick={() => void retry({ all: true })}>Renvoyer les {pending} au CRM</button>}
    </div>
    <Erreur>{error}</Erreur>
    {shown.length === 0 ? <p className="text-sm text-neutral-500">Aucune demande{filter !== 'tout' ? ' pour ce filtre' : ''}.</p> :
      <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
        {shown.map((l) => <li key={l.id} className="space-y-1 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><strong>{l.name}</strong> <span className="text-neutral-500">· {FORMS[l.form] || l.form} · {new Date(l.createdAt).toLocaleString('fr-FR')}</span></span>
            <span className="flex items-center gap-2"><span className={`rounded px-1.5 py-0.5 text-xs ${STATUS[l.status][1]}`}>{STATUS[l.status][0]}</span>
              {canEdit && l.status === 'pending' && <button className={btnGhost} disabled={busy} onClick={() => void retry({ leadId: l.id })}>Renvoyer</button>}</span>
          </div>
          <p className="text-neutral-700">{[l.email, l.phone].filter(Boolean).join(' · ')}</p>
          {l.appointment && <p>📅 {new Date(`${l.appointment.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{l.appointment.time ? ` à ${l.appointment.time}` : ''}{l.appointment.slot ? `, ${SLOTS[l.appointment.slot] || l.appointment.slot}` : ''}{l.appointment.motif ? ` — ${l.appointment.motif}` : ''}{l.appointment.confirmed ? <span className="ml-2 rounded bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-800">réservé (SimplyMeet)</span> : null}</p>}
          {l.property && <p>🏠 {l.property.title}{l.property.reference ? ` (réf. ${l.property.reference})` : ''}</p>}
          {l.message && <p className="whitespace-pre-line text-neutral-600">{l.message}</p>}
          {l.status === 'pending' && l.lastError && <p className="text-xs text-amber-900">Dernier essai : {l.lastError}</p>}
        </li>)}
      </ul>}
  </div>;
}
