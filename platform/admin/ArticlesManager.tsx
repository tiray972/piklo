'use client';
// Blog natif : liste, écriture (brouillon), publication. Texte simple (paragraphes, **gras**, listes « - ») : pas de HTML.
import React, { useRef, useState } from 'react';
import { ModelField } from './ModelField';
import { MediaSite } from './ImageField';
import { modelPath } from '../core/glb';
import { api, btnDanger, btnGhost, btnPrimary, Erreur, input, label } from './client';

type Article = { id: string; slug: string; title: string; excerpt: string; body: string; image?: string; imageAlt?: string; status: 'draft' | 'published' | 'archived'; updatedAt: string; publishedAt?: string };
const STATUS: Record<Article['status'], string> = { draft: 'Brouillon', published: 'En ligne', archived: 'Archivé' };
const empty = { title: '', excerpt: '', body: '', image: '', imageAlt: '' };

export function ArticlesManager({ siteId, slug, enabled, canPublish, canEdit, articles: initial }: { siteId: string; slug: string; enabled: boolean; canPublish: boolean; canEdit: boolean; articles: Article[] }) {
  const bodyRef=useRef<HTMLTextAreaElement>(null);
  const [model,setModel]=useState('');
  function insert(value:string){
    const area=bodyRef.current;
    const start=area?.selectionStart??form.body.length;
    const snippet='\n\n[[PIKLO:'+value+']]\n\n';
    setForm({...form,body:form.body.slice(0,start)+snippet+form.body.slice(area?.selectionEnd??start)});
    requestAnimationFrame(()=>{area?.focus();area?.setSelectionRange(start+snippet.length,start+snippet.length)});
  }
  const [articles, setArticles] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null); // id, « nouveau » ou null
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = `/api/platform/sites/${siteId}/articles`;
  const reload = async () => { const r = await api<Article[]>(base); if (r.ok) setArticles(r.data); };

  if (!enabled) {
    return <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-sm text-neutral-700">Le blog n&apos;est pas activé sur ce site. L&apos;activer ajoute une page « Actualités » au brouillon (à publier ensuite).</p>
      <Erreur>{error}</Erreur>
      <button className={btnPrimary} disabled={!canPublish || busy} onClick={async () => {
        setBusy(true); const r = await api(`${base}?activer=1`, { method: 'POST', body: {} }); setBusy(false);
        if (r.ok) window.location.reload(); else setError(r.error);
      }}>Activer le blog</button>
      {!canPublish && <p className="text-xs text-neutral-500">Activation réservée aux administrateurs du workspace.</p>}
    </div>;
  }

  const open = (a?: Article) => { setModel(''); setEditing(a ? a.id : 'nouveau'); setForm(a ? { title: a.title, excerpt: a.excerpt, body: a.body, image: a.image || '', imageAlt: a.imageAlt || '' } : empty); setError(''); };
  const save = async () => {
    setBusy(true); setError('');
    const r = editing === 'nouveau' ? await api<Article>(base, { method: 'POST', body: form }) : await api<Article>(`${base}/${editing}`, { method: 'PUT', body: form });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEditing(null); await reload();
  };
  const setStatus = async (id: string, status: Article['status']) => {
    setBusy(true); const r = await api(`${base}/${id}`, { method: 'POST', body: { status } }); setBusy(false);
    if (!r.ok) setError(r.error); else await reload();
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-neutral-600">Les articles publiés apparaissent sur <a className="text-ugm-violet underline" href={`/s/${slug}/blog`} target="_blank" rel="noreferrer">/s/{slug}/blog</a> et dans les sections « Liste d&apos;articles ».</p>
      {canEdit && editing === null && <button className={btnPrimary} onClick={() => open()}>+ Nouvel article</button>}
    </div>
    <Erreur>{error}</Erreur>

    {editing !== null && <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="font-semibold">{editing === 'nouveau' ? 'Nouvel article (brouillon)' : 'Modifier l\'article'}</h2>
      <label className="block"><span className={label}>Titre</span><input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
      <label className="block"><span className={label}>Résumé (facultatif)</span><input className={input} value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} /></label>
      <label className="block"><span className={label}>Texte — ligne vide = nouveau paragraphe, **gras**, « - » pour une liste</span><textarea ref={bodyRef} className={input} rows={12} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
      <details className="space-y-3 rounded-xl border p-3">
        <summary className="cursor-pointer font-semibold">Insérer un objet 3D interactif</summary>
        <p className="text-sm">Placez le curseur entre deux paragraphes. Le lecteur pourra explorer la vue sans modifier votre article. Deux démonstrations maximum par article.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={()=>insert('lampe')}>+ Lampe</button>
          <button type="button" className={btnGhost} onClick={()=>insert('sculpture')}>+ Sculpture</button>
        </div>
        <MediaSite siteId={siteId}><ModelField value={model} onChange={setModel}/></MediaSite>
        <button type="button" className={btnGhost} disabled={!modelPath.test(model)} onClick={()=>insert(model)}>+ Insérer mon modèle</button>
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className={label}>Image (https://…, facultatif)</span><input className={input} value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} /></label>
        <label className="block"><span className={label}>Description de l&apos;image</span><input className={input} value={form.imageAlt} onChange={(e) => setForm({ ...form, imageAlt: e.target.value })} /></label>
      </div>
      <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={save}>Enregistrer</button><button className={btnGhost} onClick={() => setEditing(null)}>Annuler</button></div>
    </div>}

    {articles.length === 0 ? <p className="text-sm text-neutral-500">Aucun article pour le moment.</p> :
      <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
        {articles.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-semibold">{a.title}</p>
            <p className="text-xs text-neutral-500">{STATUS[a.status]} · /blog/{a.slug} · modifié le {new Date(a.updatedAt).toLocaleDateString('fr-FR')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && <button className={btnGhost} onClick={() => open(a)}>Modifier</button>}
            {a.status === 'published' && <a className={btnGhost} href={`/s/${slug}/blog/${a.slug}`} target="_blank" rel="noreferrer">Voir</a>}
            {canPublish && a.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => setStatus(a.id, 'published')}>Publier</button>}
            {canPublish && a.status === 'published' && <button className={btnGhost} disabled={busy} onClick={() => setStatus(a.id, 'draft')}>Retirer</button>}
            {canPublish && a.status !== 'archived' && <button className={btnDanger} disabled={busy} onClick={() => setStatus(a.id, 'archived')}>Archiver</button>}
          </div>
        </li>)}
      </ul>}
  </div>;
}
