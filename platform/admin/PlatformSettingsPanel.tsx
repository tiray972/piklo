'use client';
// Réglages de la plateforme (agence, libre-service, tarif, marge sur les domaines) + état des secrets de Vercel.
import React, { useState } from 'react';
import { api, btnDanger, btnGhost, btnPrimary, Erreur, input, label } from './client';

interface Agency { workspaceId: string; name: string }
interface Settings {
  selfServe: boolean; agencies: Agency[];
  page: { priceCents: number | null; currency: string; productName: string; includes: string[] };
  domainMarginCents: number; updatedAt: string | null; updatedBy: string | null;
}
interface Secret { key: string; label: string; ok: boolean; detail: string }

const toUnits = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));
const toCents = (v: string) => { const t = v.trim().replace(/\s/g, '').replace(',', '.'); if (!t) return null; const n = Math.round(Number(t) * 100); return Number.isFinite(n) ? n : NaN; };

export function PlatformSettingsPanel({ initial, secrets: initialSecrets, payments, myWorkspaces, locked, currencies, currentWorkspace }: {
  initial: Settings; secrets: Secret[]; payments: Secret[]; myWorkspaces: Array<{ id: string; name: string }>; locked: string[]; currencies: string[]; currentWorkspace: string;
}) {
  const [saved, setSaved] = useState(initial);
  const [secrets, setSecrets] = useState(initialSecrets);
  const [selfServe, setSelfServe] = useState(initial.selfServe);
  const [agencies, setAgencies] = useState<Agency[]>(initial.agencies);
  const [price, setPrice] = useState(toUnits(initial.page.priceCents));
  const [currency, setCurrency] = useState(initial.page.currency);
  const [productName, setProductName] = useState(initial.page.productName);
  const [includes, setIncludes] = useState(initial.page.includes.join('\n'));
  const [margin, setMargin] = useState(toUnits(initial.domainMarginCents));
  const [newWs, setNewWs] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const addable = myWorkspaces.filter((w) => !agencies.some((a) => a.workspaceId === w.id));
  const add = (workspaceId: string, name: string) => {
    const id = workspaceId.trim();
    if (!id || agencies.some((a) => a.workspaceId === id)) return;
    setAgencies([...agencies, { workspaceId: id, name: name.trim() || 'Agence' }]); setNewWs(''); setNewName('');
  };

  const save = async () => {
    setError(''); setDone('');
    const priceCents = toCents(price); const marginCents = toCents(margin) ?? 0;
    if (Number.isNaN(priceCents) || Number.isNaN(marginCents)) { setError('Montant illisible : écrivez par exemple 49 ou 49,90.'); return; }
    if (selfServe && !saved.selfServe && !window.confirm('Ouvrir le libre-service ? Toute personne avec un compte Nexus pourra créer ses landings (brouillon privé, publication payante).')) return;
    setBusy(true);
    const r = await api<{ settings: Settings; secrets: Secret[] }>('/api/platform/settings', { method: 'PUT', body: {
      selfServe, agencies, domainMarginCents: marginCents,
      page: { priceCents, currency, productName, includes: includes.split('\n').map((x) => x.trim()).filter(Boolean) },
    } });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setSaved(r.data.settings); setSecrets(r.data.secrets); setAgencies(r.data.settings.agencies);
    setIncludes(r.data.settings.page.includes.join('\n')); setDone('Réglages enregistrés : effet immédiat.');
  };

  return <div className="space-y-6">
    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-ugm-nuit">Paiements en ligne</h2>
      <p className="text-sm text-neutral-600">Les sites se paient avec le Stripe de Nexus Core. Les réglages se posent dans Vercel, puis un redéploiement ; rechargez ensuite cette page.</p>
      <StatusList rows={payments} />
    </section>

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-ugm-nuit">Agences</h2>
      <p className="text-sm text-neutral-600">Workspaces Nexus des agences : toutes les fonctions (démos, prospection, sites actifs, transfert aux clients), et choisies par les clients pour gérer leur espace. Ceux « fixés dans Vercel » sont la plateforme : eux seuls ouvrent cette page. Les autres workspaces Nexus sont des clients (libre-service ouvert, ou reliés à une agence) ou refusés.</p>
      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{agencies.map((a, i) => <li key={a.workspaceId} className="flex flex-wrap items-center gap-2 p-3 text-sm">
        <input className={`${input} w-56`} aria-label={`Nom de l'agence ${a.workspaceId}`} value={a.name} onChange={(e) => setAgencies(agencies.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
        <code className="text-xs text-neutral-500">{a.workspaceId}</code>
        {a.workspaceId === currentWorkspace && <span className="rounded bg-ugm-cyan/20 px-2 py-0.5 text-xs">votre workspace</span>}
        {locked.includes(a.workspaceId)
          ? <span className="ml-auto text-xs text-neutral-500">fixé dans Vercel (PIKLO_ALLOWED_WORKSPACES)</span>
          : a.workspaceId !== currentWorkspace && <button className={`${btnDanger} ml-auto`} onClick={() => setAgencies(agencies.filter((x) => x.workspaceId !== a.workspaceId))}>Retirer</button>}
      </li>)}
      {agencies.length === 0 && <li className="p-3 text-sm text-neutral-500">Aucune agence déclarée : tous les workspaces Nexus ont accès à tout (installation ouverte).</li>}</ul>
      {addable.length > 0 && <div className="flex flex-wrap items-end gap-2">
        <span className="w-full text-sm text-neutral-600">Ajouter un de vos workspaces Nexus :</span>
        {addable.map((w) => <button key={w.id} className={btnGhost} onClick={() => add(w.id, w.name)}>+ {w.name}</button>)}
      </div>}
      <details className="text-sm"><summary className="cursor-pointer text-neutral-600">Ajouter un autre workspace par son identifiant Nexus</summary>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label><span className={label}>Identifiant</span><input className={`${input} w-56`} value={newWs} onChange={(e) => setNewWs(e.target.value)} placeholder="ws_…" /></label>
          <label><span className={label}>Nom affiché aux clients</span><input className={`${input} w-56`} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="UGM Communication" /></label>
          <button className={btnGhost} onClick={() => add(newWs, newName)} disabled={!newWs.trim()}>Ajouter</button>
        </div></details>
    </section>

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-ugm-nuit">Libre-service</h2>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={selfServe} onChange={(e) => setSelfServe(e.target.checked)} />
        <span><strong>Ouvrir l&apos;inscription aux clients</strong><br /><span className="text-neutral-600">Bouton « Créer mon compte » sur l&apos;accueil (/admin/inscription) : le client crée son compte Nexus, puis sa landing en brouillon privé, et ne paie que pour la publier. Fermé : seules les agences entrent.</span></span></label>
    </section>

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-ugm-nuit">Tarif d&apos;une landing</h2>
      <div className="flex flex-wrap gap-3">
        <label><span className={label}>Prix (paiement unique, TTC)</span><input className={`${input} w-32`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="49,00" /></label>
        <label><span className={label}>Devise</span><select className={`${input} w-auto`} value={currency} onChange={(e) => setCurrency(e.target.value)}>{currencies.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select></label>
        <label className="grow"><span className={label}>Nom sur le reçu Stripe</span><input className={input} value={productName} onChange={(e) => setProductName(e.target.value)} /></label>
      </div>
      {!price.trim() && <p className="text-sm text-amber-700">Sans prix, le bouton de paiement reste fermé pour les clients.</p>}
      <label className="block"><span className={label}>Ce que comprend le déblocage (une ligne par point, affiché avant le paiement)</span>
        <textarea className={`${input} min-h-32`} value={includes} onChange={(e) => setIncludes(e.target.value)} /></label>
      <label><span className={label}>Marge sur les domaines achetés (ajoutée au prix du registrar)</span><input className={`${input} w-32`} inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} placeholder="0" /></label>
    </section>

    <div className="flex flex-wrap items-center gap-3">
      <button className={btnPrimary} disabled={busy} onClick={() => void save()}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      {done && <span className="text-sm text-green-700">{done}</span>}
      {saved.updatedAt && <span className="text-xs text-neutral-500">Dernière modification le {new Date(saved.updatedAt).toLocaleString('fr-FR')}{saved.updatedBy ? ` par ${saved.updatedBy}` : ''}</span>}
      {!saved.updatedAt && <span className="text-xs text-neutral-500">Jamais enregistrés : valeurs reprises des variables Vercel.</span>}
    </div>
    <Erreur>{error}</Erreur>

    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-ugm-nuit">Secrets (restent dans Vercel)</h2>
      <p className="text-sm text-neutral-600">Les clés ne vont jamais en base : elles se posent dans Vercel → projet de Piklo → Settings → Environment Variables, puis un redéploiement. Leur valeur n&apos;est jamais affichée ici.</p>
      <StatusList rows={secrets} />
    </section>
  </div>;
}

function StatusList({ rows }: { rows: Secret[] }) {
  return <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{rows.map((s) => <li key={s.key} className="flex flex-wrap items-center gap-2 p-3 text-sm">
    <span role="img" aria-label={s.ok ? 'Bon' : 'À faire'}>{s.ok ? '✅' : '⚪'}</span><strong>{s.label}</strong><code className="text-xs text-neutral-500">{s.key}</code><span className="ml-auto text-neutral-600">{s.detail}</span>
  </li>)}</ul>;
}
