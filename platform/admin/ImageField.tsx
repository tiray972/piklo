'use client';
// Champ image du back-office : lien https, ou téléversement (compressé dans le navigateur en WebP, 1 600 px au plus),
// ou choix parmi les images déjà téléversées sur le site. Le site courant est fourni par <MediaSite>.
import React, { createContext, useContext, useState } from 'react';
import { api, btnGhost, input, label as labelCls } from './client';

const SiteCtx = createContext<string | null>(null);
/** Site en cours d'édition (pour les champs qui interrogent l'API du site). */
export const useEditedSite = () => useContext(SiteCtx);
export const MediaSite = ({ siteId, children }: { siteId: string; children: React.ReactNode }) => <SiteCtx.Provider value={siteId}>{children}</SiteCtx.Provider>;

type Media = { id: string; url: string; name: string; size: number };
const LIMIT = 650 * 1024;

async function compress(file: File): Promise<{ data: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  for (const [max, quality] of [[1600, 0.82], [1600, 0.7], [1200, 0.7], [900, 0.65]] as const) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', quality));
    if (blob && blob.size <= LIMIT) {
      const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(blob); });
      return { data, width: w, height: h };
    }
  }
  throw new Error('Image trop lourde même compressée');
}

/** Téléverse un fichier image sur le site ; renvoie son adresse /m/…. */
export async function uploadImage(siteId: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('Choisissez une image JPEG, PNG, WebP ou GIF');
  const { data, width, height } = await compress(file);
  const r = await api<Media>(`/api/platform/sites/${siteId}/media`, { method: 'POST', body: { data, name: file.name, width, height } });
  if (!r.ok) throw new Error(r.error);
  return r.data.url;
}

export function ImageField({ value, onChange, label, id }: { value: string; onChange: (v: string) => void; label: string; id?: string }) {
  const siteId = useContext(SiteCtx);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [library, setLibrary] = useState<Media[] | null>(null);
  const fieldId = id || `img-${label.replace(/\W+/g, '-')}`;
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file || !siteId) return;
    setBusy(true); setError('');
    try { onChange(await uploadImage(siteId, file)); setLibrary(null); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const openLibrary = async () => {
    if (!siteId) return;
    if (library) return setLibrary(null);
    const r = await api<Media[]>(`/api/platform/sites/${siteId}/media`);
    if (r.ok) setLibrary(r.data.filter(item=>!item.url.endsWith('.glb'))); else setError(r.error);
  };
  return <div className="space-y-1.5">
    <label className={labelCls} htmlFor={fieldId}>{label}</label>
    <div className="flex items-center gap-2">
      {value && <img src={value} alt="" className="h-10 w-10 shrink-0 rounded border border-neutral-200 object-cover" />}
      <input id={fieldId} className={input} value={value} placeholder="https://… ou téléversez" onChange={(e) => onChange(e.target.value)} />
    </div>
    {siteId && <div className="flex flex-wrap gap-2">
      <label className={`${btnGhost} cursor-pointer !py-1 text-xs`}>{busy ? 'Envoi…' : '⬆ Téléverser'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={busy} onChange={pick} /></label>
      <button type="button" className={`${btnGhost} !py-1 text-xs`} onClick={() => void openLibrary()}>{library ? 'Fermer' : 'Images du site'}</button>
      {value && <button type="button" className={`${btnGhost} !py-1 text-xs`} onClick={() => onChange('')}>Retirer</button>}
    </div>}
    {error && <p className="text-xs text-red-700" role="alert">{error}</p>}
    {library && (library.length === 0 ? <p className="text-xs text-neutral-500">Aucune image téléversée sur ce site.</p> :
      <div className="grid max-h-48 grid-cols-5 gap-1.5 overflow-auto rounded border border-neutral-200 p-1.5">
        {library.map((m) => <button type="button" key={m.id} title={m.name} className={`overflow-hidden rounded border ${value === m.url ? 'border-ugm-violet ring-2 ring-ugm-violet' : 'border-neutral-200'}`} onClick={() => { onChange(m.url); setLibrary(null); }}>
          <img src={m.url} alt={m.name} className="aspect-square w-full object-cover" loading="lazy" /></button>)}
      </div>)}
  </div>;
}
