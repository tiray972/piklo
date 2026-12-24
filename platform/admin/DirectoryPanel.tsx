'use client';
// Présence du site dans l'annuaire public (/annuaire) : volontaire, retirable à tout moment.
import React, { useState } from 'react';
import { api, btnGhost, btnPrimary, Erreur, input, label } from './client';
import { DIRECTORY_CATEGORIES, type DirectoryListing } from '../core/directory-types';

export function DirectoryPanel({ siteId, initial, canPublish }: { siteId: string; initial: { listing: DirectoryListing | null; block: string | null }; canPublish: boolean }) {
  const [listing, setListing] = useState(initial.listing);
  const [form, setForm] = useState({ category: initial.listing?.category ?? 'coiffure', city: initial.listing?.city ?? '', text: initial.listing?.text ?? '' });
  const [state, setState] = useState({ busy: false, error: '' });
  const save = async (listed: boolean) => {
    setState({ busy: true, error: '' });
    const r = await api<DirectoryListing>(`/api/platform/sites/${siteId}/directory`, { method: 'PUT', body: { ...form, listed } });
    setState({ busy: false, error: r.ok ? '' : r.error });
    if (r.ok) setListing(r.data);
  };
  const on = Boolean(listing?.listed);
  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Annuaire des commerces</h2>
    <p className="text-sm text-neutral-700">{on && !initial.block ? <>Ce site est visible dans <a className="text-ugm-violet underline" href="/annuaire" target="_blank" rel="noreferrer">l&apos;annuaire</a> : les visiteurs le trouvent par métier et par ville, puis réservent chez vous.</> : 'Faites trouver ce site par métier et par ville. Son nom, sa photo d\'accueil, son adresse et trois prestations y seront publics.'}</p>
    {initial.block ? <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">{initial.block}</p>
      : <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(true); }}>
        <label><span className={label}>Métier</span><select className={input} disabled={!canPublish} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as DirectoryListing['category'] })}>{Object.entries(DIRECTORY_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label><span className={label}>Ville</span><input className={input} required maxLength={60} disabled={!canPublish} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
        <label className="sm:col-span-2"><span className={label}>Présentation (facultatif, sinon le sous-titre de l&apos;accueil)</span><input className={input} maxLength={200} disabled={!canPublish} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={btnPrimary} disabled={!canPublish || state.busy}>{on ? 'Enregistrer' : 'Apparaître dans l\'annuaire'}</button>
          {on && <button type="button" className={btnGhost} disabled={!canPublish || state.busy} onClick={() => void save(false)}>Retirer de l&apos;annuaire</button>}</div>
      </form>}
    {state.error && <Erreur>{state.error}</Erreur>}
  </section>;
}
