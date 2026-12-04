'use client';
// Éditeur du brouillon : pages, sections (champs générés depuis les réglages), thème, nom et pied de page ; aperçu du
// brouillon à côté ; enregistrement, publication, activation d'une démo, archivage. Le serveur revalide tout.
import React, { useState } from 'react';
import { SECTION_DEFAULTS, SECTION_DOCS, type SectionType } from '../core/registry';
import type { SiteContent, SectionInstance } from '../core/types';
import { api, btnDanger, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';

type Cap = 'read' | 'edit' | 'publish';
export interface EditorSite {
  siteId: string; name: string; url: string | null; status: string; publishedVersion: number | null;
  unpublishedChanges: boolean; draft: SiteContent; demo: { expiresAt: string; expired: boolean } | null;
}

const LONG = new Set(['text', 'subtitle', 'a', 'quote', 'features', 'hours']);
/** Champs à choix : valeur → libellé. */
const CHOICES: Record<string, Record<string, string>> = {
  variant: { plein: 'Fond de couleur', centre: 'Centré, fond clair', image: 'Photo en fond', split: 'Texte + photo', degrade: 'Dégradé animé' },
  network: { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', pinterest: 'Pinterest', site: 'Site web' },
  style: { plein: 'Fond de couleur', contour: 'Lettres en contour' },
  size: { normale: 'normale', grande: 'grande' },
  imageSide: { right: 'droite', left: 'gauche' },
  height: { moyenne: 'moyenne', grande: 'grande' },
  transaction: { '': 'toutes', rent: 'location', sale: 'vente' },
};
const BOOLEANS = new Set(['map', 'phone', 'highlighted', 'search']);
const FONTS: Record<string, string> = {
  'Serif classique': "Georgia, 'Times New Roman', serif", 'Didot (élégant)': "'Didot', Georgia, serif",
  'Sans moderne': "'Helvetica Neue', Arial, sans-serif", 'Avenir': "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", 'Système': 'system-ui, sans-serif',
};
const FIELD_LABELS: Record<string, string> = {
  title: 'Titre', subtitle: 'Sous-titre', ctaLabel: 'Texte du bouton', ctaHref: 'Lien du bouton', image: 'Image (https://…)', text: 'Texte',
  imageSide: 'Image à', items: 'Éléments', q: 'Question', a: 'Réponse', label: 'Texte du bouton', href: 'Lien', limit: 'Nombre maximum',
  variant: 'Style', eyebrow: 'Petite ligne au-dessus du titre', secondaryLabel: 'Texte du 2e bouton', secondaryHref: 'Lien du 2e bouton',
  icon: 'Icône (emoji)', price: 'Prix', name: 'Nom', role: 'Fonction', caption: 'Légende', value: 'Chiffre', quote: 'Avis',
  author: 'Auteur', rating: 'Note (1 à 5)', period: 'Période (ex. / mois)', features: 'Avantages (un par ligne)', highlighted: 'Mettre en avant',
  url: 'Adresse de la vidéo (YouTube, Vimeo)', address: 'Adresse', hours: 'Horaires (une ligne par jour)', phone: 'Téléphone', email: 'E-mail',
  point: 'Point comparé', usLabel: 'Colonne « nous »', themLabel: 'Colonne « ailleurs »', us: 'Chez nous (oui / non / texte)', them: 'Ailleurs (oui / non / texte)',
  date: 'Date', until: 'Date de fin (AAAA-MM-JJ)', endedText: 'Texte après la date', whatsapp: 'WhatsApp (numéro international)',
  network: 'Réseau', style: 'Style', before: 'Image avant', after: 'Image après', size: 'Taille', message: 'Message pré-rempli',
  map: 'Afficher la carte', buttonLabel: 'Texte du bouton', linkLabel: 'Texte du lien', height: 'Hauteur', transaction: 'Type', search: 'Recherche',
};

/** Retire les champs facultatifs laissés vides (un lien vide serait refusé par la validation). */
function clean(draft: SiteContent): SiteContent {
  return { ...draft, pages: draft.pages.map((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, settings: Object.fromEntries(Object.entries(s.settings).filter(([, v]) => v !== '' && v !== undefined)) })) })) };
}

function Field({ name, value, onChange }: { name: string; value: unknown; onChange: (v: unknown) => void }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const text = FIELD_LABELS[name] || name;
  if (CHOICES[name]) return <div><label className={label} htmlFor={id}>{text}</label><select id={id} className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>{Object.entries(CHOICES[name]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  if (BOOLEANS.has(name) || typeof value === 'boolean') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{text}</label>;
  if (typeof value === 'number' || name === 'rating') return <div><label className={label} htmlFor={id}>{text}</label><input id={id} className={input} type="number" min={1} max={name === 'rating' ? 5 : 48} value={value === '' || value == null ? '' : Number(value)} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></div>;
  const v = String(value ?? '');
  return <div><label className={label} htmlFor={id}>{text}</label>{LONG.has(name) || v.length > 90
    ? <textarea id={id} className={input} rows={3} value={v} onChange={(e) => onChange(e.target.value)} />
    : <input id={id} className={input} value={v} onChange={(e) => onChange(e.target.value)} />}</div>;
}

function SectionCard({ s, index, count, onChange, onMove, onRemove, canEdit }: { s: SectionInstance; index: number; count: number; onChange: (settings: Record<string, unknown>) => void; onMove: (d: -1 | 1) => void; onRemove: () => void; canEdit: boolean }) {
  const type = s.type as SectionType;
  const keys = [...new Set([...Object.keys(SECTION_DEFAULTS[type] || {}), ...Object.keys(s.settings)])];
  const set = (k: string, v: unknown) => onChange({ ...s.settings, [k]: v });
  return <fieldset disabled={!canEdit} className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <legend className="font-semibold">{SECTION_DOCS[type]?.label || s.type} <span className="text-xs font-normal text-neutral-400">#{s.id}</span></legend>
      <div className="flex gap-1">
        <button type="button" className={btnGhost} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Monter">↑</button>
        <button type="button" className={btnGhost} disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Descendre">↓</button>
        <button type="button" className={btnDanger} onClick={onRemove}>Retirer</button>
      </div>
    </div>
    {keys.map((k) => {
      const value = s.settings[k] ?? (Array.isArray(SECTION_DEFAULTS[type]?.[k]) ? [] : typeof SECTION_DEFAULTS[type]?.[k] === 'number' ? SECTION_DEFAULTS[type][k] : '');
      if (!Array.isArray(value)) return <Field key={k} name={k} value={value} onChange={(v) => set(k, v)} />;
      const template = ((SECTION_DEFAULTS[type]?.[k] as Record<string, unknown>[] | undefined)?.[0]) ?? {};
      return <div key={k} className="space-y-2"><span className={label}>{FIELD_LABELS[k] || k}</span>
        {(value as Record<string, unknown>[]).map((item, i) => <div key={i} className="space-y-2 rounded-md border border-dashed border-neutral-300 p-3">
          {Object.keys({ ...template, ...item }).map((ik) => <Field key={ik} name={ik} value={item[ik] ?? ''} onChange={(v) => set(k, (value as Record<string, unknown>[]).map((x, j) => (j === i ? { ...x, [ik]: v } : x)))} />)}
          <button type="button" className={btnDanger} onClick={() => set(k, (value as unknown[]).filter((_, j) => j !== i))}>Retirer l&apos;élément</button>
        </div>)}
        <button type="button" className={btnGhost} onClick={() => set(k, [...(value as unknown[]), { ...template }])}>+ Ajouter un élément</button>
      </div>;
    })}
  </fieldset>;
}

export function SiteEditor({ site, capabilities }: { site: EditorSite; capabilities: Cap[] }) {
  const canEdit = capabilities.includes('edit'), canPublish = capabilities.includes('publish');
  const [draft, setDraft] = useState<SiteContent>(site.draft);
  const [pagePath, setPagePath] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [status, setStatus] = useState({ version: site.publishedVersion, pending: site.unpublishedChanges, kind: site.status });
  const [previewKey, setPreviewKey] = useState(0);
  const [newType, setNewType] = useState<SectionType>('text-image');
  const [newPage, setNewPage] = useState({ path: '', title: '' });

  const page = draft.pages.find((p) => p.path === pagePath) ?? draft.pages[0];
  const update = (fn: (d: SiteContent) => SiteContent) => { setDraft((d) => fn(JSON.parse(JSON.stringify(d)))); setDirty(true); setMsg(null); };
  const updatePage = (fn: (sections: SectionInstance[]) => SectionInstance[]) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, sections: fn(p.sections) } : p)) }));

  async function save(): Promise<boolean> {
    setBusy(true);
    const res = await api<{ draft: SiteContent }>(`/api/platform/sites/${site.siteId}/draft`, { method: 'PUT', body: clean(draft) });
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return false; }
    setDraft(res.data.draft); setDirty(false); setStatus((s) => ({ ...s, pending: true })); setPreviewKey((k) => k + 1);
    setMsg({ ok: true, text: 'Brouillon enregistré (pas encore en ligne).' });
    return true;
  }
  async function publishNow() {
    if (dirty && !(await save())) return;
    setBusy(true);
    const res = await api<{ version: number }>(`/api/platform/sites/${site.siteId}/publish`, { method: 'POST' });
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.error });
    setStatus((s) => ({ ...s, version: res.data.version, pending: false }));
    setMsg({ ok: true, text: `Publié (version ${res.data.version}) : en ligne maintenant.` });
  }
  async function post(path: string, method: string, confirmText: string, done: (data: any) => void) {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    const res = await api(path, { method });
    setBusy(false);
    if (res.ok) done(res.data); else setMsg({ ok: false, text: res.error });
  }

  return <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="space-y-5">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-neutral-50/95 py-3 backdrop-blur">
        {canEdit && <button className={btnGhost} disabled={busy || !dirty} onClick={save}>Enregistrer le brouillon</button>}
        {canPublish && <button className={btnPrimary} disabled={busy || (!dirty && !status.pending)} onClick={publishNow}>Publier</button>}
        <span className="text-sm text-neutral-600">{dirty ? 'Modifications non enregistrées' : status.pending ? 'Brouillon différent du site en ligne' : `En ligne : version ${status.version ?? '—'}`}</span>
      </div>
      {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}

      <section className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">Identité et thème</h2>
        <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
          <div><label className={label} htmlFor="nom-site">Nom du site</label><input id="nom-site" className={input} value={draft.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value }))} /></div>
          <div><label className={label} htmlFor="pied">Pied de page</label><input id="pied" className={input} value={draft.footer?.text || ''} onChange={(e) => update((d) => ({ ...d, footer: { ...d.footer, text: e.target.value } }))} /></div>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            {(['primary', 'accent', 'background', 'text'] as const).map((k) => <label key={k} className="flex items-center gap-2 text-sm">{{ primary: 'Principale', accent: 'Accent', background: 'Fond', text: 'Texte' }[k]}
              <input type="color" value={draft.theme[k]} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, [k]: e.target.value } }))} /></label>)}
            <label className="flex items-center gap-2 text-sm">Arrondi <input type="range" min={0} max={40} value={draft.theme.radius} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, radius: Number(e.target.value) } }))} /></label>
          </div>
          {(['headingFont', 'bodyFont'] as const).map((k) => <div key={k}><label className={label} htmlFor={k}>{k === 'headingFont' ? 'Police des titres' : 'Police du texte'}</label>
            <select id={k} className={input} value={draft.theme[k]} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, [k]: e.target.value } }))}>
              {!Object.values(FONTS).includes(draft.theme[k]) && <option value={draft.theme[k]}>{draft.theme[k]}</option>}
              {Object.entries(FONTS).map(([n, f]) => <option key={n} value={f}>{n}</option>)}
            </select></div>)}
        </fieldset>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {draft.pages.map((p) => <button key={p.path} className={p.path === page.path ? btnPrimary : btnGhost} onClick={() => setPagePath(p.path)}>{p.path ? `/${p.path}` : 'Accueil'}</button>)}
        </div>
        <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
          <div><label className={label} htmlFor="titre-page">Titre de la page</label><input id="titre-page" className={input} value={page.title} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, title: e.target.value } : p)) }))} /></div>
          <div><label className={label} htmlFor="desc-page">Description (moteurs de recherche)</label><input id="desc-page" className={input} value={page.description || ''} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, description: e.target.value || undefined } : p)) }))} /></div>
        </fieldset>
        {page.sections.map((s, i) => <SectionCard key={s.id} s={s} index={i} count={page.sections.length} canEdit={canEdit}
          onChange={(settings) => updatePage((list) => list.map((x) => (x.id === s.id ? { ...x, settings } : x)))}
          onMove={(dir) => updatePage((list) => { const l = [...list]; const [x] = l.splice(i, 1); l.splice(i + dir, 0, x); return l; })}
          onRemove={() => updatePage((list) => list.filter((x) => x.id !== s.id))} />)}
        {canEdit && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-neutral-300 p-3">
          <select className={`${input} w-auto`} value={newType} onChange={(e) => setNewType(e.target.value as SectionType)} aria-label="Type de section">
            {(Object.keys(SECTION_DEFAULTS) as SectionType[]).map((t) => <option key={t} value={t}>{SECTION_DOCS[t].label}</option>)}
          </select>
          <button className={btnGhost} onClick={() => updatePage((list) => [...list, { id: `${newType.replace(/[^a-z]/g, '').slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`, type: newType, settings: JSON.parse(JSON.stringify(SECTION_DEFAULTS[newType])) }])}>+ Ajouter la section</button>
          {page.path && <button className={btnDanger} onClick={() => { update((d) => ({ ...d, pages: d.pages.filter((p) => p.path !== page.path) })); setPagePath(''); }}>Supprimer la page</button>}
        </div>}
        {canEdit && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          const path = newPage.path.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          if (!path || draft.pages.some((p) => p.path === path)) return setMsg({ ok: false, text: 'Chemin de page vide ou déjà utilisé.' });
          update((d) => ({ ...d, pages: [...d.pages, { path, title: newPage.title || path, sections: [] }] })); setPagePath(path); setNewPage({ path: '', title: '' });
        }}>
          <div><label className={label} htmlFor="np-titre">Nouvelle page</label><input id="np-titre" className={input} placeholder="Titre" value={newPage.title} onChange={(e) => setNewPage({ title: e.target.value, path: newPage.path || '' })} /></div>
          <div><label className={label} htmlFor="np-chemin">Adresse</label><input id="np-chemin" className={input} placeholder="a-propos" value={newPage.path} onChange={(e) => setNewPage({ ...newPage, path: e.target.value })} /></div>
          <button className={btnGhost}>+ Ajouter la page</button>
        </form>}
      </section>

      {canPublish && <section className="flex flex-wrap gap-2 border-t border-neutral-200 pt-4">
        {status.kind === 'demo' && <button className={btnGhost} disabled={busy} onClick={() => post(`/api/platform/sites/${site.siteId}/activate`, 'POST', 'Transformer cette démo en site actif ? Il ne sera plus temporaire et le bandeau de démo disparaîtra.', () => { setStatus((s) => ({ ...s, kind: 'active' })); setPreviewKey((k) => k + 1); setMsg({ ok: true, text: 'La démo est maintenant un site actif.' }); })}>Passer en site actif</button>}
        <button className={btnDanger} disabled={busy} onClick={() => post(`/api/platform/sites/${site.siteId}`, 'DELETE', 'Archiver ce site ? Il ne sera plus accessible en ligne.', () => window.location.assign('/admin'))}>Archiver le site</button>
      </section>}
    </div>

    <div className="space-y-2 lg:sticky lg:top-4 lg:self-start">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-neutral-600">Aperçu du brouillon {dirty && '(enregistrez pour actualiser)'}</span>
        {site.url && <span className="flex gap-2"><a className={btnGhost} href={site.url} target="_blank" rel="noreferrer">Voir en ligne</a><CopyButton text={site.url} /></span>}
      </div>
      <iframe key={previewKey} title="Aperçu du brouillon" src={`/admin/sites/${site.siteId}/apercu/${page.path}`} className="h-[75vh] w-full rounded-lg border border-neutral-300 bg-white" />
    </div>
  </div>;
}
