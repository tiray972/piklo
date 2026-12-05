'use client';
// Domaines propres d'un site : ajout, enregistrements DNS à créer chez le registraire, vérification, retrait.
import React, { useState } from 'react';
import { api, btnDanger, btnGhost, btnPrimary, Erreur, input, label } from './client';

export interface DnsRecord { type: 'A' | 'CNAME' | 'TXT'; name: string; value: string }
export interface DomainView { hostname: string; status: 'pending' | 'verified'; canonical: boolean; kind: 'plateforme' | 'propre'; redirectTo?: string; records: DnsRecord[] }

export function DomainsPanel({ siteId, initial, canPublish, auto, selfServe = false }: { siteId: string; initial: DomainView[]; canPublish: boolean; auto: boolean; selfServe?: boolean }) {
  const [domains, setDomains] = useState(initial);
  const [wanted, setWanted] = useState('');
  const [missing, setMissing] = useState<Record<string, DnsRecord[]>>({});
  const [https, setHttps] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const base = `/api/platform/sites/${siteId}/domains`;
  const own = domains.filter((d) => d.kind === 'propre');

  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await api<{ domains: DomainView[] }>(base, { method: 'POST', body: { domain: wanted } });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setDomains(r.data.domains); setWanted('');
    setMsg({ ok: true, text: 'Domaine ajouté. Créez les enregistrements DNS ci-dessous chez votre registraire, puis « Vérifier ».' });
  }
  async function check(host: string) {
    setBusy(true); setMsg(null);
    const r = await api<{ verified: boolean; https: boolean; missing: DnsRecord[]; domains: DomainView[] }>(base, { method: 'POST', body: { check: host } });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setDomains(r.data.domains);
    setMissing((m) => ({ ...m, [host]: r.data.missing }));
    if (r.data.verified) setHttps((h) => ({ ...h, [host]: r.data.https }));
    setMsg(r.data.verified
      ? { ok: true, text: r.data.https ? `${host} est connecté et le HTTPS est actif : c'est maintenant l'adresse de la page.` : `${host} est connecté. Le certificat HTTPS est en cours d'émission (quelques minutes) : cliquez de nouveau sur « Vérifier » ensuite.` }
      : { ok: false, text: `${host} n'est pas encore prêt. Les DNS peuvent mettre de quelques minutes à 48 h à se propager ; en attendant, l'adresse Piklo continue de fonctionner.` });
  }
  async function remove(host: string) {
    if (!window.confirm(`Retirer ${host} de ce site ? Le site restera en ligne sur son adresse de la plateforme.`)) return;
    setBusy(true); setMsg(null);
    const r = await api<{ domains: DomainView[] }>(`${base}?domaine=${encodeURIComponent(host)}`, { method: 'DELETE' });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setDomains(r.data.domains); setMsg({ ok: true, text: `${host} retiré.` });
  }

  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Nom de domaine</h2>
    <p className="text-sm text-neutral-600">{selfServe ? 'Votre domaine' : 'Le domaine du client'} (acheté chez OVH, Gandi, IONOS…) affiche ce site, en HTTPS. Saisir <code>salon-iris.fr</code> ajoute <code>www.salon-iris.fr</code> (adresse principale) et le domaine nu, qui y redirige.</p>
    {!auto && selfServe && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">La connexion automatique n&apos;est pas encore active : après votre ajout, l&apos;équipe Piklo active le domaine de son côté (délai possible). Votre adresse Piklo reste en ligne en attendant.</p>}
    {!auto && !selfServe && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Ajout automatique sur Vercel non configuré (<code>PIKLO_VERCEL_TOKEN</code>) : ajoutez aussi le domaine dans Vercel → projet e-com-maker → Domains, puis « Vérifier ».</p>}
    {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800" role="status">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}
    <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
      {domains.map((d) => <li key={d.hostname} className="space-y-2 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">{d.hostname}
            {d.canonical && <span className="ml-2 rounded bg-ugm-violet/20 px-1.5 py-0.5 text-xs text-ugm-violet-fonce">adresse principale</span>}
            {d.kind === 'plateforme' && <span className="ml-2 text-xs font-normal text-neutral-500">adresse de la plateforme</span>}
            {d.redirectTo && <span className="ml-2 text-xs font-normal text-neutral-500">→ redirige vers {d.redirectTo}</span>}
            <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${d.status === 'verified' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>{d.status === 'verified' ? 'actif' : 'en attente'}</span>
            {d.kind === 'propre' && d.status === 'verified' && d.hostname in https && <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${https[d.hostname] ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>{https[d.hostname] ? '🔒 HTTPS actif' : 'HTTPS en cours'}</span>}
          </span>
          {d.kind === 'propre' && canPublish && <span className="flex gap-2">
            {!d.redirectTo && <button className={btnGhost} disabled={busy} onClick={() => void check(d.hostname)}>{d.status === 'pending' ? 'Vérifier' : 'Vérifier le HTTPS'}</button>}
            {!d.redirectTo && <button className={btnDanger} disabled={busy} onClick={() => void remove(d.hostname)}>Retirer</button>}
          </span>}
        </div>
        {d.status === 'pending' && (missing[d.hostname] ?? d.records).length > 0 && <table className="w-full text-left text-xs">
          <thead className="text-neutral-500"><tr><th className="py-1 pr-3">Type</th><th className="py-1 pr-3">Nom</th><th className="py-1">Valeur</th></tr></thead>
          <tbody>{(missing[d.hostname] ?? d.records).map((r) => <tr key={`${r.type}${r.name}${r.value}`} className="font-mono"><td className="py-1 pr-3">{r.type}</td><td className="py-1 pr-3">{r.name}</td><td className="break-all py-1">{r.value}</td></tr>)}</tbody>
        </table>}
      </li>)}
    </ul>
    {canPublish && <form className="flex flex-wrap items-end gap-2" onSubmit={add}>
      <label className="min-w-[240px] flex-1"><span className={label}>Ajouter un domaine</span><input className={input} placeholder="salon-iris.fr" value={wanted} onChange={(e) => setWanted(e.target.value)} /></label>
      <button className={btnPrimary} disabled={busy || !wanted.trim() || own.length >= 6}>Ajouter</button>
    </form>}
  </section>;
}
