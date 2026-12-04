'use client';
// Suivi des landings de démarchage : visites et « Je veux ce site » de chaque démo, et liaison au CRM (notification,
// push et tâche « Relancer » dans Nexus quand un prospect ouvre sa maquette).
import React, { useState } from 'react';
import { api, btnGhost, btnPrimary, Erreur } from './client';

export interface FollowUpView { connected: boolean; keyMasked: string | null; connectedAt: string | null; automations: { count: number; installedAt: string } | null }
export interface DemoRow { siteId: string; name: string; slug: string; createdAt: string; expiresAt: string; expired: boolean; views: number; firstViewedAt: string | null; lastViewedAt: string | null; interests: number; reachable: boolean }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export function FollowUpPanel({ initialStatus, demos, canPublish }: { initialStatus: FollowUpView; demos: DemoRow[]; canPublish: boolean }) {
  const [status, setStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const setup = async () => {
    setBusy(true); setMsg(null);
    const r = await api<FollowUpView & { created: string[] }>('/api/platform/prospects/suivi', { method: 'POST' });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setStatus(r.data);
    setMsg({ ok: true, text: r.data.created.length ? `Suivi relié. Automatisations créées dans le CRM : ${r.data.created.join(' ; ')}.` : 'Suivi relié ; les automatisations existaient déjà.' });
  };
  const opened = demos.filter((d) => d.views > 0).length;
  return <section className="mt-10 space-y-4">
    <h2 className="text-2xl font-bold">Suivi des landings</h2>
    <div className="space-y-2 rounded-xl border border-neutral-200 bg-white p-5 text-sm">
      {status.connected
        ? <p className="text-green-800">✓ Relié au CRM (clé {status.keyMasked}){status.automations ? ` · ${status.automations.count} automatisations de relance` : ''}. Quand un prospect ouvre sa maquette ou clique « Je veux ce site », vous recevez une notification et une tâche « Relancer » dans le CRM.</p>
        : <p className="text-neutral-700">Pas encore relié : les visites restent visibles ici seulement. Le bouton crée une clé dédiée et deux automatisations dans votre CRM (notification, push, tâche « Relancer »). Il faut y être administrateur.</p>}
      <p className="text-neutral-500">Le CRM est prévenu à la première ouverture, puis au plus une fois par 12 h, et à chaque « Je veux ce site ». Il faut l&apos;e-mail ou le téléphone du prospect (colonne « joignable »). Vos propres visites, connecté au back-office, ne comptent pas.</p>
      {canPublish && <button className={status.connected ? btnGhost : btnPrimary} disabled={busy} onClick={() => void setup()}>{busy ? 'Connexion…' : status.connected ? 'Réinstaller les automatisations' : 'Relier le suivi au CRM'}</button>}
      {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-green-800" role="status">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}
    </div>
    {demos.length === 0 ? <p className="text-sm text-neutral-500">Aucune démo pour l&apos;instant.</p> : <>
      <p className="text-sm text-neutral-600">{opened} landing{opened > 1 ? 's' : ''} ouverte{opened > 1 ? 's' : ''} sur {demos.length}.</p>
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase text-neutral-500"><tr><th className="p-3">Prospect</th><th className="p-3">Visites</th><th className="p-3">Dernière visite</th><th className="p-3">« Je veux »</th><th className="p-3">Joignable</th><th className="p-3">Démo</th></tr></thead>
          <tbody>{demos.map((d) => <tr key={d.siteId} className="border-t border-neutral-100">
            <td className="p-3"><a className="font-medium text-ugm-violet hover:underline" href={`/admin/sites/${d.siteId}`}>{d.name}</a><br /><a className="text-xs text-neutral-500 hover:underline" href={`/s/${d.slug}`} target="_blank" rel="noreferrer">/s/{d.slug}</a></td>
            <td className="p-3">{d.views ? <strong>{d.views}</strong> : <span className="text-neutral-400">jamais ouverte</span>}</td>
            <td className="p-3">{when(d.lastViewedAt)}</td>
            <td className="p-3">{d.interests ? <span className="rounded bg-pink-100 px-2 py-0.5 font-semibold text-pink-800">🔥 {d.interests}</span> : '—'}</td>
            <td className="p-3">{d.reachable ? 'oui' : <span className="text-amber-700" title="Ni e-mail ni téléphone sur la fiche de prospection">non</span>}</td>
            <td className="p-3 text-xs text-neutral-500">{d.expired ? 'expirée' : `jusqu'au ${new Date(d.expiresAt).toLocaleDateString('fr-FR')}`}</td>
          </tr>)}</tbody>
        </table>
      </div></>}
  </section>;
}
