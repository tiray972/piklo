'use client';
// Agenda du client : un bouton ouvre SimplyMeet déjà connecté, un autre relie Google Agenda ; prochains rendez-vous.
import React, { useEffect, useState } from 'react';
import { api, btnGhost, btnPrimary, Erreur } from './client';
import type { AgendaView } from '../core/agenda';

const RETOUR = {
  ok: 'Google Agenda est relié : vos heures occupées ne sont plus proposées, et vos rendez-vous s\'y ajoutent.',
  droits: 'Une autorisation a été décochée chez Google. Recommencez en laissant toutes les cases cochées.',
  annule: 'La connexion à Google a été annulée. Votre agenda fonctionne sans.',
  erreur: 'Google n\'a pas pu relier votre agenda. Réessayez dans quelques instants.',
};
const quand = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function AgendaPanel({ siteId, title, google = null }: { siteId: string; title?: string; google?: keyof typeof RETOUR | null }) {
  const url = `/api/platform/sites/${siteId}/agenda`;
  const [view, setView] = useState<AgendaView | null>(null);
  const [busy, setBusy] = useState<'' | 'ouvrir' | 'google'>('');
  const [error, setError] = useState('');
  useEffect(() => {
    let on = true;
    void api<AgendaView>(url).then((r) => { if (on) { if (r.ok) setView(r.data); else setError(r.error); } });
    return () => { on = false; };
  }, [url]);
  const go = async (action: 'ouvrir' | 'google') => {
    setBusy(action); setError('');
    const r = await api<{ url: string }>(url, { method: 'POST', body: { action } });
    if (r.ok) return window.location.assign(r.data.url);
    setBusy(''); setError(r.error);
  };
  return <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5" aria-busy={!view && !error}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold text-ugm-nuit">{title ?? 'Rendez-vous'}</h2>
      {view?.included && <button className={btnPrimary} disabled={Boolean(busy)} onClick={() => void go('ouvrir')}>{busy === 'ouvrir' ? 'Ouverture…' : 'Ouvrir mon agenda'}</button>}
    </div>
    {google && (google !== 'ok' || view?.google.connected) && <p role="status" className={`rounded-md px-3 py-2 text-sm ${google === 'ok' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>{RETOUR[google]}</p>}
    {error && <Erreur>{error}</Erreur>}
    {!view && !error && <p className="text-sm text-neutral-500">Chargement de votre agenda…</p>}
    {view && !view.included && <p className="text-sm text-neutral-700">La prise de rendez-vous n&apos;est pas ouverte sur votre abonnement. <a className="font-semibold text-ugm-violet underline" href={`/admin/sites/${siteId}/publier`}>Voir ma formule</a></p>}
    {view?.included && <>
      {view.upcoming.length ? <ul className="divide-y divide-neutral-100 text-sm">{view.upcoming.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-x-4 py-2"><span className="font-medium first-letter:uppercase">{quand(r.start)}</span><span className="text-neutral-600">{r.service}{r.client ? ` · ${r.client}` : ''}</span></li>)}</ul>
        : <p className="text-sm text-neutral-600">{view.services.length ? 'Aucun rendez-vous à venir. Vos horaires et vos prestations se règlent dans votre agenda.' : 'Ouvrez votre agenda : vos prestations y sont préparées, il vous reste à indiquer vos horaires.'}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4 text-sm">
        <p className="text-neutral-700">{view.google.connected ? <>Google Agenda relié{view.google.email ? ` (${view.google.email})` : ''}.</>
          : view.google.needsReconnect ? 'Google Agenda ne répond plus : reliez-le à nouveau.' : 'Google Agenda n\'est pas relié : vos heures occupées peuvent être réservées.'}</p>
        {!view.google.connected && <button className={btnGhost} disabled={Boolean(busy)} onClick={() => void go('google')}>{busy === 'google' ? 'Ouverture…' : 'Relier Google Agenda'}</button>}
      </div>
    </>}
  </section>;
}
