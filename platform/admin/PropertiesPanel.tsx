'use client';
// Biens d'un site (agences immobilières) : liste, création, modification, publication, disponibilité, archivage.
// Les photos se téléversent comme partout ailleurs (bibliothèque du site).
import React, { useMemo, useState } from 'react';
import { api, btnDanger, btnGhost, btnPrimary, Erreur, input, label } from './client';
import { ImageField, MediaSite } from './ImageField';

export interface PropertyRow {
  id: string; slug: string; reference?: string; status: 'draft' | 'published' | 'archived';
  transaction: 'rent' | 'sale'; rentPeriod?: 'daily' | 'weekly' | 'monthly' | 'yearly'; price: number; currency: 'AED' | 'EUR' | 'USD' | 'GBP'; priceOnRequest?: boolean;
  title: string; summary?: string; description?: string; propertyType: string; bedrooms?: number; bathrooms?: number; size?: number; sizeUnit: 'sqft' | 'm2';
  location: { area?: string; city?: string; country?: string }; images: { url: string; alt?: string }[];
  availability: 'available' | 'reserved' | 'rented' | 'sold'; updatedAt: string;
}

const TYPES: Record<string, string> = { apartment: 'Appartement', studio: 'Studio', villa: 'Villa', townhouse: 'Maison de ville', penthouse: 'Penthouse', duplex: 'Duplex', room: 'Chambre', office: 'Bureau', retail: 'Local commercial', land: 'Terrain', other: 'Autre' };
const AVAIL: Record<string, string> = { available: 'Disponible', reserved: 'Réservé', rented: 'Loué', sold: 'Vendu' };
const STATUS: Record<string, [string, string]> = { draft: ['Brouillon', 'bg-neutral-100 text-neutral-700'], published: ['En ligne', 'bg-green-100 text-green-800'], archived: ['Archivé', 'bg-amber-100 text-amber-900'] };
const PERIOD: Record<string, string> = { daily: '/ jour', weekly: '/ semaine', monthly: '/ mois', yearly: '/ an' };

type Form = Omit<PropertyRow, 'id' | 'slug' | 'status' | 'updatedAt'> & { slug?: string };
const EMPTY: Form = { title: '', transaction: 'sale', price: 0, currency: 'EUR', propertyType: 'apartment', sizeUnit: 'm2', location: {}, images: [], availability: 'available' };

const toForm = (p: PropertyRow): Form => ({
  title: p.title, slug: p.slug, reference: p.reference, transaction: p.transaction, rentPeriod: p.rentPeriod, price: p.price, currency: p.currency, priceOnRequest: p.priceOnRequest,
  summary: p.summary, description: p.description, propertyType: p.propertyType, bedrooms: p.bedrooms, bathrooms: p.bathrooms, size: p.size, sizeUnit: p.sizeUnit,
  location: { ...p.location }, images: p.images.map((i) => ({ ...i })), availability: p.availability,
});
const num = (v: string) => (v === '' ? undefined : Number(v));
const price = (p: PropertyRow) => (p.priceOnRequest ? 'Prix sur demande' : `${p.price.toLocaleString('fr-FR')} ${p.currency}${p.transaction === 'rent' && p.rentPeriod ? ` ${PERIOD[p.rentPeriod]}` : ''}`);

export function PropertiesPanel({ siteId, initial, canEdit, canPublish, publicBase }: { siteId: string; initial: PropertyRow[]; canEdit: boolean; canPublish: boolean; publicBase: string | null }) {
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState<'tous' | PropertyRow['status']>('tous');
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = useMemo(() => rows.filter((r) => (filter === 'tous' ? r.status !== 'archived' : r.status === filter)), [rows, filter]);
  const upsert = (p: PropertyRow) => setRows((list) => [p, ...list.filter((x) => x.id !== p.id)]);

  const save = async (publishAfter: boolean) => {
    if (!editing) return;
    setBusy(true); setError('');
    const body = { ...editing.form, slug: editing.form.slug || undefined, rentPeriod: editing.form.transaction === 'rent' ? editing.form.rentPeriod || 'monthly' : undefined, images: editing.form.images.filter((i) => i.url) };
    const r = editing.id
      ? await api<PropertyRow>(`/api/platform/sites/${siteId}/properties/${editing.id}`, { method: 'PUT', body })
      : await api<PropertyRow>(`/api/platform/sites/${siteId}/properties`, { method: 'POST', body });
    if (!r.ok) { setBusy(false); return setError(r.error); }
    upsert(r.data);
    if (publishAfter) await setStatus(r.data, 'published');
    setBusy(false); setEditing(null);
  };
  const setStatus = async (p: PropertyRow, status: PropertyRow['status']) => {
    setError('');
    const r = await api<{ status: PropertyRow['status'] }>(`/api/platform/sites/${siteId}/properties/${p.id}`, { method: 'POST', body: { status } });
    if (!r.ok) return setError(r.error);
    upsert({ ...p, status: r.data.status, updatedAt: new Date().toISOString() });
  };
  const setAvailability = async (p: PropertyRow, availability: PropertyRow['availability']) => {
    setError('');
    const r = await api<PropertyRow>(`/api/platform/sites/${siteId}/properties/${p.id}`, { method: 'PUT', body: { ...toForm(p), availability } });
    if (!r.ok) return setError(r.error);
    upsert(r.data);
  };

  if (editing) {
    const f = editing.form;
    const set = (patch: Partial<Form>) => setEditing({ ...editing, form: { ...f, ...patch } });
    const field = (lbl: string, el: React.ReactNode, cls = '') => <label className={cls}><span className={label}>{lbl}</span>{el}</label>;
    return <MediaSite siteId={siteId}><form className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5" onSubmit={(e) => { e.preventDefault(); void save(false); }}>
      <h2 className="text-lg font-semibold">{editing.id ? 'Modifier le bien' : 'Nouveau bien'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {field('Titre', <input className={input} required minLength={3} maxLength={140} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Appartement 3 pièces avec terrasse" />, 'sm:col-span-2')}
        {field('Transaction', <select className={input} value={f.transaction} onChange={(e) => set({ transaction: e.target.value as Form['transaction'] })}><option value="sale">Vente</option><option value="rent">Location</option></select>)}
        {f.transaction === 'rent' && field('Loyer par', <select className={input} value={f.rentPeriod || 'monthly'} onChange={(e) => set({ rentPeriod: e.target.value as Form['rentPeriod'] })}>{Object.entries(PERIOD).map(([k, v]) => <option key={k} value={k}>{v.replace('/ ', '')}</option>)}</select>)}
        {field('Prix', <input className={input} type="number" min={0} step={1} value={f.price} onChange={(e) => set({ price: Math.round(Number(e.target.value) || 0) })} />)}
        {field('Devise', <select className={input} value={f.currency} onChange={(e) => set({ currency: e.target.value as Form['currency'] })}>{['EUR', 'AED', 'USD', 'GBP'].map((c) => <option key={c}>{c}</option>)}</select>)}
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={Boolean(f.priceOnRequest)} onChange={(e) => set({ priceOnRequest: e.target.checked })} /> Prix sur demande (le prix n&apos;est pas affiché)</label>
        {field('Type', <select className={input} value={f.propertyType} onChange={(e) => set({ propertyType: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
        {field('Disponibilité', <select className={input} value={f.availability} onChange={(e) => set({ availability: e.target.value as Form['availability'] })}>{Object.entries(AVAIL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
        {field('Chambres', <input className={input} type="number" min={0} max={50} value={f.bedrooms ?? ''} onChange={(e) => set({ bedrooms: num(e.target.value) })} />)}
        {field('Salles de bain', <input className={input} type="number" min={0} max={50} value={f.bathrooms ?? ''} onChange={(e) => set({ bathrooms: num(e.target.value) })} />)}
        {field('Surface', <input className={input} type="number" min={0} value={f.size ?? ''} onChange={(e) => set({ size: num(e.target.value) })} />)}
        {field('Unité', <select className={input} value={f.sizeUnit} onChange={(e) => set({ sizeUnit: e.target.value as Form['sizeUnit'] })}><option value="m2">m²</option><option value="sqft">sq ft</option></select>)}
        {field('Quartier', <input className={input} maxLength={80} value={f.location.area || ''} onChange={(e) => set({ location: { ...f.location, area: e.target.value } })} />)}
        {field('Ville', <input className={input} maxLength={80} value={f.location.city || ''} onChange={(e) => set({ location: { ...f.location, city: e.target.value } })} />)}
        {field('Pays', <input className={input} maxLength={80} value={f.location.country || ''} onChange={(e) => set({ location: { ...f.location, country: e.target.value } })} />)}
        {field('Référence', <input className={input} maxLength={40} pattern="[A-Za-z0-9._-]*" value={f.reference || ''} onChange={(e) => set({ reference: e.target.value })} placeholder="APT-012" />)}
        {field('Résumé (liste des biens)', <input className={input} maxLength={300} value={f.summary || ''} onChange={(e) => set({ summary: e.target.value })} />, 'sm:col-span-2')}
        {field('Description', <textarea className={`${input} min-h-[140px]`} maxLength={6000} value={f.description || ''} onChange={(e) => set({ description: e.target.value })} />, 'sm:col-span-2')}
      </div>
      <fieldset className="space-y-3"><legend className={label}>Photos (20 au plus ; la première est la photo principale)</legend>
        {f.images.map((img, i) => <div key={i} className="grid items-end gap-2 rounded-md border border-neutral-200 p-3 sm:grid-cols-[1fr_1fr_auto]">
          <ImageField label={`Photo ${i + 1}`} value={img.url} onChange={(url) => set({ images: f.images.map((x, j) => (j === i ? { ...x, url } : x)) })} />
          <label><span className={label}>Texte alternatif</span><input className={input} maxLength={160} value={img.alt || ''} onChange={(e) => set({ images: f.images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) })} /></label>
          <button type="button" className={btnGhost} onClick={() => set({ images: f.images.filter((_, j) => j !== i) })}>Retirer</button>
        </div>)}
        {f.images.length < 20 && <button type="button" className={btnGhost} onClick={() => set({ images: [...f.images, { url: '' }] })}>+ Ajouter une photo</button>}
      </fieldset>
      {error && <Erreur>{error}</Erreur>}
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        {canPublish && <button type="button" className={btnGhost} disabled={busy} onClick={() => void save(true)}>Enregistrer et mettre en ligne</button>}
        <button type="button" className={btnGhost} disabled={busy} onClick={() => { setEditing(null); setError(''); }}>Annuler</button>
      </div>
    </form></MediaSite>;
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1.5">{(['tous', 'published', 'draft', 'archived'] as const).map((k) =>
        <button key={k} type="button" className={`rounded-full border px-3 py-1 text-sm ${filter === k ? 'border-ugm-violet bg-ugm-violet text-white' : 'border-neutral-300 bg-white'}`} onClick={() => setFilter(k)}>
          {k === 'tous' ? 'Tous' : STATUS[k][0]} ({k === 'tous' ? rows.filter((r) => r.status !== 'archived').length : rows.filter((r) => r.status === k).length})</button>)}</div>
      {canEdit && <button className={btnPrimary} onClick={() => setEditing({ id: null, form: { ...EMPTY, location: {}, images: [] } })}>+ Nouveau bien</button>}
    </div>
    {error && <Erreur>{error}</Erreur>}
    {shown.length === 0 ? <p className="text-sm text-neutral-500">Aucun bien ici.</p> :
      <ul className="space-y-2">{shown.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3">
        {p.images[0]?.url ? <img src={p.images[0].url} alt="" className="h-16 w-24 shrink-0 rounded object-cover" /> : <div className="h-16 w-24 shrink-0 rounded bg-neutral-100" />}
        <div className="min-w-[200px] flex-1">
          <p className="font-semibold">{p.title} {p.reference && <span className="text-xs font-normal text-neutral-500">· {p.reference}</span>}</p>
          <p className="text-sm text-neutral-600">{TYPES[p.propertyType] || p.propertyType} · {p.transaction === 'rent' ? 'Location' : 'Vente'} · {price(p)}{p.location.city ? ` · ${p.location.city}` : ''}</p>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs"><span className={`rounded px-2 py-0.5 font-semibold ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
            {p.status === 'published' && publicBase && <a className="text-ugm-violet hover:underline" href={`${publicBase}/biens/${p.slug}`} target="_blank" rel="noreferrer">voir en ligne ↗</a>}</p>
        </div>
        {canEdit && <select aria-label="Disponibilité" className="rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm" value={p.availability} onChange={(e) => void setAvailability(p, e.target.value as PropertyRow['availability'])}>{Object.entries(AVAIL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        <div className="flex flex-wrap gap-1.5">
          {canEdit && <button className={btnGhost} onClick={() => setEditing({ id: p.id, form: toForm(p) })}>Modifier</button>}
          {canPublish && p.status !== 'published' && <button className={btnPrimary} onClick={() => void setStatus(p, 'published')}>Mettre en ligne</button>}
          {canPublish && p.status === 'published' && <button className={btnGhost} onClick={() => void setStatus(p, 'draft')}>Retirer</button>}
          {canPublish && p.status !== 'archived' && <button className={btnDanger} onClick={() => void setStatus(p, 'archived')}>Archiver</button>}
        </div>
      </li>)}</ul>}
  </div>;
}
