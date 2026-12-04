'use client';
// Éditeur du brouillon façon boutique en ligne : bibliothèque de sections (familles, recherche, aperçu), contenu +
// présentation par section (réglages rapides, avancés, mobile), duplication, glisser-déposer et clavier (Alt+↑/↓),
// annuler / rétablir, sections enregistrées et versionnées. Enregistrement automatique du BROUILLON avec révision
// (refus si le brouillon a changé ailleurs) ; la publication reste un geste séparé. Le serveur revalide tout.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SECTION_DEFAULTS, SECTION_DOCS, type SectionType } from '../core/registry';
import { patchStyle, resolveStyle, type SectionStyle } from '../core/style';
import type { LibraryEntry, SiteContent, SectionInstance } from '../core/types';
import { api, btnDanger, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';
import { StylePanel } from './StylePanel';
import { BlocksEditor } from './BlocksEditor';
import { ImageField, MediaSite } from './ImageField';
import { ServicePicker } from './ServicePicker';
import { LibraryPicker, type Pick } from './LibraryPicker';

type Cap = 'read' | 'edit' | 'publish';
export interface EditorSite {
  siteId: string; name: string; url: string | null; status: string; publishedVersion: number | null;
  unpublishedChanges: boolean; draft: SiteContent; demo: { expiresAt: string; expired: boolean } | null;
  draftRev: number; library: LibraryEntry[];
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
const BOOLEANS = new Set(['map', 'phone', 'highlighted', 'search', 'filters']);
/** Choix propres à un type (même nom de champ, autres valeurs). */
const TYPE_CHOICES: Record<string, Record<string, Record<string, string>>> = {
  cards: { layout: { grille: 'Grille', compacte: 'Compacte', vitrine: 'Vitrine (images carrées, ombre douce)', liste: 'Liste (une colonne)' } },
};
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
  filters: 'Filtres par étiquette', tag: 'Étiquette (filtre)', layout: 'Disposition',
  map: 'Afficher la carte', buttonLabel: 'Texte du bouton', linkLabel: 'Texte du lien', height: 'Hauteur', transaction: 'Type', search: 'Recherche', externalUrl: 'Lien d\'agenda externe (https)', externalLabel: 'Texte du lien d\'agenda',
};

/** Retire les champs facultatifs laissés vides (un lien vide serait refusé par la validation). */
function clean(draft: SiteContent): SiteContent {
  return { ...draft, pages: draft.pages.map((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, settings: Object.fromEntries(Object.entries(s.settings).filter(([, v]) => v !== '' && v !== undefined)) })) })) };
}

const newId = (type: string) => `${type.replace(/[^a-z]/g, '').slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;

function Field({ type, name, value, onChange }: { type: string; name: string; value: unknown; onChange: (v: unknown) => void }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const text = FIELD_LABELS[name] || name;
  const choices = TYPE_CHOICES[type]?.[name] || CHOICES[name];
  if (choices) return <div><label className={label} htmlFor={id}>{text}</label><select id={id} className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>{Object.entries(choices).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  if (BOOLEANS.has(name) || typeof value === 'boolean') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{text}</label>;
  if (typeof value === 'number' || name === 'rating') return <div><label className={label} htmlFor={id}>{text}</label><input id={id} className={input} type="number" min={1} max={name === 'rating' ? 5 : 48} value={value === '' || value == null ? '' : Number(value)} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></div>;
  const v = String(value ?? '');
  if (name === 'image' || name === 'src') return <ImageField id={id} label={text} value={v} onChange={onChange} />;
  if (name === 'simplymeetServiceId') return <ServicePicker id={id} value={v} onChange={onChange} />;
  return <div><label className={label} htmlFor={id}>{text}</label>{LONG.has(name) || v.length > 90
    ? <textarea id={id} className={input} rows={3} value={v} onChange={(e) => onChange(e.target.value)} />
    : <input id={id} className={input} value={v} onChange={(e) => onChange(e.target.value)} />}</div>;
}

function ContentFields({ s, onChange }: { s: SectionInstance; onChange: (settings: Record<string, unknown>) => void }) {
  const type = s.type as SectionType;
  if (type === 'custom') return <BlocksEditor settings={s.settings} onChange={onChange} />;
  const keys = [...new Set([...Object.keys(SECTION_DEFAULTS[type] || {}), ...Object.keys(s.settings)])];
  const set = (k: string, v: unknown) => onChange({ ...s.settings, [k]: v });
  return <div className="space-y-3">{keys.map((k) => {
    const value = s.settings[k] ?? (Array.isArray(SECTION_DEFAULTS[type]?.[k]) ? [] : typeof SECTION_DEFAULTS[type]?.[k] === 'number' ? SECTION_DEFAULTS[type][k] : '');
    if (!Array.isArray(value)) return <Field key={k} type={type} name={k} value={value} onChange={(v) => set(k, v)} />;
    const template = ((SECTION_DEFAULTS[type]?.[k] as Record<string, unknown>[] | undefined)?.[0]) ?? {};
    return <div key={k} className="space-y-2"><span className={label}>{FIELD_LABELS[k] || k}</span>
      {(value as Record<string, unknown>[]).map((item, i) => <div key={i} className="space-y-2 rounded-md border border-dashed border-neutral-300 p-3">
        {Object.keys({ ...template, ...item }).map((ik) => <Field key={ik} type={type} name={ik} value={item[ik] ?? ''} onChange={(v) => set(k, (value as Record<string, unknown>[]).map((x, j) => (j === i ? { ...x, [ik]: v } : x)))} />)}
        <button type="button" className={btnDanger} onClick={() => set(k, (value as unknown[]).filter((_, j) => j !== i))}>Retirer l&apos;élément</button>
      </div>)}
      <button type="button" className={btnGhost} onClick={() => set(k, [...(value as unknown[]), JSON.parse(JSON.stringify(template))])}>+ Ajouter un élément</button>
    </div>;
  })}</div>;
}

interface CardProps {
  s: SectionInstance; index: number; count: number; open: boolean; canEdit: boolean; themeStyle?: SectionStyle; lib?: LibraryEntry;
  onToggle: () => void; onChange: (settings: Record<string, unknown>) => void; onStylePatch: (patch: Record<string, unknown> | null) => void;
  onMove: (to: number) => void; onDuplicate: () => void; onRemove: () => void; onSave: (name: string) => void; onLibUpdate: (mode: 'version' | 'copie', name?: string) => void; onLibApply: () => void;
  drag: { onDragStart: () => void; onDragOver: (e: React.DragEvent) => void; onDrop: () => void; over: boolean };
}

function SectionCard(p: CardProps) {
  const { s, index, count, open, canEdit, lib } = p;
  const [tab, setTab] = useState<'contenu' | 'style'>('contenu');
  const [naming, setNaming] = useState<null | 'save' | 'copie'>(null);
  const [name, setName] = useState('');
  const label2 = SECTION_DOCS[s.type as SectionType]?.label || s.type;
  const inherited = resolveStyle(p.themeStyle, s.type, s.settings, undefined);
  const outdated = lib && s.ref && lib.version > s.ref.version;
  return <div className={`rounded-lg border bg-white ${p.drag.over ? 'border-blue-500 ring-2 ring-blue-200' : 'border-neutral-200'}`} onDragOver={p.drag.onDragOver} onDrop={p.drag.onDrop} data-section-card={s.id}>
    <div className="flex flex-wrap items-center gap-2 p-3">
      {canEdit && <span draggable onDragStart={p.drag.onDragStart} className="cursor-grab select-none px-1 text-neutral-400" title="Glisser pour déplacer" aria-hidden="true">⠿</span>}
      <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={open} onClick={p.onToggle}
        onKeyDown={(e) => { if (!canEdit || !e.altKey) return; if (e.key === 'ArrowUp' && index > 0) { e.preventDefault(); p.onMove(index - 1); } if (e.key === 'ArrowDown' && index < count - 1) { e.preventDefault(); p.onMove(index + 1); } }}
        title="Alt + ↑ / ↓ pour déplacer">
        <span className="font-semibold">{open ? '▾' : '▸'} {label2}</span> <span className="text-xs text-neutral-400">#{s.id}</span>
        {s.style && Object.keys(s.style).length > 0 && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-800">style personnalisé</span>}
        {lib && <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-800">★ {lib.name} v{s.ref?.version}</span>}
        {outdated && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">v{lib!.version} disponible</span>}
      </button>
      {canEdit && <div className="flex flex-wrap gap-1">
        <button type="button" className={btnGhost} disabled={index === 0} onClick={() => p.onMove(index - 1)} aria-label="Monter">↑</button>
        <button type="button" className={btnGhost} disabled={index === count - 1} onClick={() => p.onMove(index + 1)} aria-label="Descendre">↓</button>
        <button type="button" className={btnGhost} onClick={p.onDuplicate}>Dupliquer</button>
        <button type="button" className={btnDanger} onClick={p.onRemove}>Retirer</button>
      </div>}
    </div>
    {open && <fieldset disabled={!canEdit} className="space-y-3 border-t border-neutral-100 p-4">
      <div className="flex gap-1" role="tablist">
        {(['contenu', 'style'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === t ? 'bg-ugm-nuit text-white' : 'bg-neutral-100 text-neutral-700'}`}>{t === 'contenu' ? 'Contenu' : 'Présentation'}</button>)}
      </div>
      {tab === 'contenu' ? <ContentFields s={s} onChange={p.onChange} />
        : <StylePanel style={s.style} inherited={inherited} onReset={() => p.onStylePatch(null)} onPatch={(patch) => p.onStylePatch(patch)} />}
      <div className="flex flex-wrap gap-2 border-t border-neutral-100 pt-3">
        <button type="button" className={btnGhost} onClick={() => { setNaming('save'); setName(''); }}>★ Enregistrer comme section réutilisable</button>
        {lib && <>
          <button type="button" className={btnGhost} onClick={() => p.onLibUpdate('version')} title="Le modèle passe à la version suivante ; les autres pages gardent leur copie jusqu'à « mettre à jour les instances »">Mettre à jour le modèle (v{lib.version + 1})</button>
          <button type="button" className={btnGhost} onClick={() => { setNaming('copie'); setName(`${lib.name} (copie)`); }}>Créer une copie du modèle</button>
          {outdated && <button type="button" className={btnPrimary} onClick={p.onLibApply}>Mettre à jour les instances (v{lib.version})</button>}
        </>}
      </div>
      {naming && <form className="flex flex-wrap items-end gap-2 rounded-md bg-neutral-50 p-3" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return; if (naming === 'save') p.onSave(n); else p.onLibUpdate('copie', n); setNaming(null); }}>
        <label className="min-w-[220px] flex-1"><span className={label}>{naming === 'save' ? 'Nom de la section réutilisable' : 'Nom de la copie'}</span>
          <input autoFocus className={input} maxLength={80} placeholder="Ex. Services premium" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className={btnPrimary}>Enregistrer</button><button type="button" className={btnGhost} onClick={() => setNaming(null)}>Annuler</button>
      </form>}
    </fieldset>}
  </div>;
}

/** Aperçu à la vraie largeur (1280 px ordinateur, 390 px mobile), réduit pour tenir dans la colonne. */
function ScaledFrame({ src, width }: { src: string; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / width));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  const height = 780;
  return <div ref={box} className="w-full overflow-hidden rounded-lg border border-neutral-300 bg-white" style={{ height: height * scale }}>
    <iframe title="Aperçu du brouillon" src={src} style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block', margin: width < 600 ? '0 auto' : undefined }} />
  </div>;
}

export function SiteEditor({ site, capabilities }: { site: EditorSite; capabilities: Cap[] }) {
  const canEdit = capabilities.includes('edit'), canPublish = capabilities.includes('publish');
  const [draft, setDraft] = useState<SiteContent>(site.draft);
  const [rev, setRev] = useState(site.draftRev);
  const [library, setLibrary] = useState<LibraryEntry[]>(site.library);
  const [past, setPast] = useState<SiteContent[]>([]);
  const [future, setFuture] = useState<SiteContent[]>([]);
  const lastPush = useRef(0);
  const [pagePath, setPagePath] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [status, setStatus] = useState({ version: site.publishedVersion, pending: site.unpublishedChanges, kind: site.status });
  const [previewKey, setPreviewKey] = useState(0);
  const [device, setDevice] = useState<'ordinateur' | 'mobile'>('ordinateur');
  const [openId, setOpenId] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [newPage, setNewPage] = useState({ path: '', title: '' });

  const page = draft.pages.find((p) => p.path === pagePath) ?? draft.pages[0];

  /** Toute modification passe ici : historique (annuler), brouillon marqué à enregistrer. */
  const update = useCallback((fn: (d: SiteContent) => SiteContent) => {
    setDraft((d) => {
      const now = Date.now();
      if (now - lastPush.current > 700) { setPast((h) => [...h.slice(-49), d]); setFuture([]); }
      lastPush.current = now;
      return fn(JSON.parse(JSON.stringify(d)));
    });
    setDirty(true); setMsg(null);
  }, []);
  const updatePage = (fn: (sections: SectionInstance[]) => SectionInstance[]) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, sections: fn(p.sections) } : p)) }));
  const undo = () => { if (!past.length) return; setFuture((f) => [draft, ...f]); setDraft(past[past.length - 1]); setPast((h) => h.slice(0, -1)); setDirty(true); };
  const redo = () => { if (!future.length) return; setPast((h) => [...h, draft]); setDraft(future[0]); setFuture((f) => f.slice(1)); setDirty(true); };

  const save = useCallback(async (content: SiteContent, revision: number): Promise<boolean> => {
    setBusy(true);
    const res = await api<{ draft: SiteContent; rev: number }>(`/api/platform/sites/${site.siteId}/draft`, { method: 'PUT', body: { ...clean(content), rev: revision } });
    setBusy(false);
    if (!res.ok) {
      if (/modifié ailleurs/.test(res.error)) setConflict(true);
      setMsg({ ok: false, text: res.error }); return false;
    }
    setRev(res.data.rev); setDirty(false); setStatus((s) => ({ ...s, pending: true })); setPreviewKey((k) => k + 1);
    return true;
  }, [site.siteId]);

  // Enregistrement automatique du brouillon (jamais publié automatiquement).
  useEffect(() => {
    if (!dirty || !canEdit || conflict) return;
    const t = setTimeout(() => { void save(draft, rev); }, 900);
    return () => clearTimeout(t);
  }, [draft, dirty, rev, canEdit, conflict, save]);

  // Annuler / rétablir au clavier (hors champs de saisie, qui gardent leur propre annulation).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault(); if (e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Rechargement après une opération serveur (bibliothèque) : brouillon + révision + bibliothèque. */
  async function reload() {
    const [d, l] = await Promise.all([
      api<{ draft: SiteContent; rev: number }>(`/api/platform/sites/${site.siteId}/draft`),
      api<LibraryEntry[]>(`/api/platform/sites/${site.siteId}/library`),
    ]);
    if (d.ok) { setPast((h) => [...h.slice(-49), draft]); setDraft(d.data.draft); setRev(d.data.rev); setDirty(false); setConflict(false); setPreviewKey((k) => k + 1); }
    if (l.ok) setLibrary(l.data);
  }
  /** Opération serveur : le brouillon local est d'abord enregistré, puis rechargé. */
  async function serverOp<T>(path: string, method: string, body: unknown, done: (data: T) => string): Promise<T | null> {
    if (dirty && !(await save(draft, rev))) return null;
    setBusy(true);
    const res = await api<T>(path, { method, body });
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return null; }
    await reload();
    setMsg({ ok: true, text: done(res.data) });
    return res.data;
  }

  async function publishNow() {
    if (dirty && !(await save(draft, rev))) return;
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

  function insert(p: Pick) {
    setPicker(false);
    const at = openId ? page.sections.findIndex((x) => x.id === openId) + 1 : page.sections.length;
    if (p.kind === 'type') {
      const id = newId(p.type);
      updatePage((list) => { const l = [...list]; l.splice(at, 0, { id, type: p.type, settings: JSON.parse(JSON.stringify(SECTION_DEFAULTS[p.type])) }); return l; });
      setOpenId(id);
    } else {
      void serverOp<{ sectionId: string }>(`/api/platform/sites/${site.siteId}/library/${p.entry.id}`, 'POST', { action: 'insert', path: page.path, position: at }, (d) => { setOpenId(d.sectionId); return `« ${p.entry.name} » insérée (copie de la v${p.entry.version}).`; });
    }
  }
  const move = (from: number, to: number) => updatePage((list) => { const l = [...list]; const [x] = l.splice(from, 1); l.splice(to, 0, x); return l; });

  const previewSrc = `/admin/sites/${site.siteId}/apercu/${page.path}${openId ? `#s=${openId}` : ''}`;
  const saveState = conflict ? 'Conflit : rechargez' : busy ? 'Enregistrement…' : dirty ? 'Modifications en cours…' : status.pending ? 'Brouillon enregistré, pas encore en ligne' : `En ligne : version ${status.version ?? '—'}`;

  return <MediaSite siteId={site.siteId}><div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="space-y-5">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-neutral-50/95 py-3 backdrop-blur">
        {canEdit && <>
          <button className={btnGhost} disabled={!past.length} onClick={undo} title="Ctrl/Cmd + Z">↶ Annuler</button>
          <button className={btnGhost} disabled={!future.length} onClick={redo} title="Ctrl/Cmd + Maj + Z">↷ Rétablir</button>
        </>}
        {canPublish && <button className={btnPrimary} disabled={busy || conflict || (!dirty && !status.pending)} onClick={publishNow}>Publier</button>}
        <span className="text-sm text-neutral-600" role="status">{saveState}</span>
        {conflict && <button className={btnGhost} onClick={() => void reload()}>Recharger le brouillon</button>}
      </div>
      {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}

      <details className="rounded-lg border border-neutral-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold">Identité et thème</summary>
        <fieldset disabled={!canEdit} className="mt-3 grid gap-3 sm:grid-cols-2">
          <div><label className={label} htmlFor="nom-site">Nom du site</label><input id="nom-site" className={input} value={draft.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value }))} /></div>
          <div><label className={label} htmlFor="pied">Pied de page</label><input id="pied" className={input} value={draft.footer?.text || ''} onChange={(e) => update((d) => ({ ...d, footer: { ...d.footer, text: e.target.value } }))} /></div>
          <ImageField label="Logo (en-tête ; sinon le nom)" value={draft.brand?.logo || ''} onChange={(v) => update((d) => setBrand(d, 'logo', v))} />
          <ImageField label="Icône d'onglet (favicon, carrée)" value={draft.brand?.favicon || ''} onChange={(v) => update((d) => setBrand(d, 'favicon', v))} />
          <ImageField label="Image de partage (réseaux sociaux, 1200×630)" value={draft.brand?.shareImage || ''} onChange={(v) => update((d) => setBrand(d, 'shareImage', v))} />
          <div><label className={label} htmlFor="seo-site">Description du site (moteurs de recherche)</label><textarea id="seo-site" className={input} rows={3} maxLength={300} value={draft.seo?.description || ''} onChange={(e) => update((d) => ({ ...d, seo: e.target.value ? { description: e.target.value } : undefined }))} /></div>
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
          <div className="sm:col-span-2"><span className={label}>Style par défaut de toutes les sections (chaque section peut le remplacer)</span>
            <StylePanel style={draft.theme.style} onReset={() => update((d) => { const t = { ...d.theme }; delete t.style; return { ...d, theme: t }; })}
              onPatch={(patch) => update((d) => { try { const st = patchStyle(d.theme.style, patch).style; const t = { ...d.theme }; if (st) t.style = st; else delete t.style; return { ...d, theme: t }; } catch { return d; } })} />
          </div>
        </fieldset>
      </details>

      <details className="rounded-lg border border-neutral-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold">Coordonnées et mentions légales</summary>
        <p className="mt-2 text-xs text-neutral-500">Affichées dans le pied de page, le bouton WhatsApp et les pages « Mentions légales » et « Confidentialité » générées automatiquement (obligatoires en France).</p>
        <fieldset disabled={!canEdit} className="mt-3 grid gap-3 sm:grid-cols-2">
          {([['email', 'E-mail de contact', 'footer'], ['phone', 'Téléphone', 'footer'], ['whatsapp', 'WhatsApp (bouton flottant, +33 6…)', 'business'], ['address', 'Adresse', 'business'],
            ['legalName', 'Raison sociale (ex. SARL Iris)', 'business'], ['siret', 'SIREN / SIRET', 'business'], ['publisher', 'Directeur de la publication', 'business']] as const).map(([k, t, group]) =>
            <div key={k}><label className={label} htmlFor={`co-${k}`}>{t}</label><input id={`co-${k}`} className={input} value={(group === 'footer' ? (draft.footer as Record<string, string> | undefined)?.[k] : (draft.business as Record<string, string> | undefined)?.[k]) || ''}
              onChange={(e) => update((d) => setGroup(d, group, k, e.target.value))} /></div>)}
        </fieldset>
      </details>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {draft.pages.map((p) => <button key={p.path} className={p.path === page.path ? btnPrimary : btnGhost} onClick={() => { setPagePath(p.path); setOpenId(null); }}>{p.path ? `/${p.path}` : 'Accueil'}</button>)}
        </div>
        <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
          <div><label className={label} htmlFor="titre-page">Titre de la page</label><input id="titre-page" className={input} value={page.title} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, title: e.target.value } : p)) }))} /></div>
          <div><label className={label} htmlFor="desc-page">Description (moteurs de recherche)</label><input id="desc-page" className={input} value={page.description || ''} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, description: e.target.value || undefined } : p)) }))} /></div>
          {page.path && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(page.hideInMenu)} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, hideInMenu: e.target.checked || undefined } : p)) }))} />Masquer cette page du menu (elle reste accessible par son lien)</label>}
        </fieldset>
        {page.sections.map((s, i) => <SectionCard key={s.id} s={s} index={i} count={page.sections.length} canEdit={canEdit} open={openId === s.id}
          themeStyle={draft.theme.style} lib={s.ref ? library.find((e) => e.id === s.ref!.id) : undefined}
          onToggle={() => setOpenId(openId === s.id ? null : s.id)}
          onChange={(settings) => updatePage((list) => list.map((x) => (x.id === s.id ? { ...x, settings } : x)))}
          onStylePatch={(patch) => updatePage((list) => list.map((x) => {
            // Appliqué sur l'état courant (pas sur une copie périmée) : plusieurs clics rapides s'additionnent.
            if (x.id !== s.id) return x;
            const n = { ...x };
            let st: SectionStyle | undefined;
            try { st = patch === null ? undefined : patchStyle(x.style, patch).style; } catch { return x; }
            if (st) n.style = st; else delete n.style;
            return n;
          }))}
          onMove={(to) => move(i, to)}
          onDuplicate={() => { const id = newId(s.type); updatePage((list) => { const l = [...list]; l.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(s)), id }); return l; }); setOpenId(id); }}
          onRemove={() => updatePage((list) => list.filter((x) => x.id !== s.id))}
          onSave={(name) => { void serverOp<{ entry: LibraryEntry }>(`/api/platform/sites/${site.siteId}/library`, 'POST', { name, from: { path: page.path, sectionId: s.id } }, (d) => `« ${d.entry.name} » enregistrée dans la bibliothèque du site (v1).`); }}
          onLibUpdate={(mode, name) => { const e = library.find((x) => x.id === s.ref?.id); if (!e) return;
            void serverOp<{ entry: LibraryEntry }>(`/api/platform/sites/${site.siteId}/library/${e.id}`, 'POST', { action: 'update', mode, from: { path: page.path, sectionId: s.id }, name }, (d) => (mode === 'copie' ? `Copie « ${d.entry.name} » créée (v1) ; le modèle d'origine ne change pas.` : `Modèle « ${d.entry.name} » en v${d.entry.version}. Les autres pages gardent leur copie : « Mettre à jour les instances » pour les aligner.`)); }}
          onLibApply={() => { const e = library.find((x) => x.id === s.ref?.id); if (e) void serverOp<{ updated: unknown[] }>(`/api/platform/sites/${site.siteId}/library/${e.id}`, 'POST', { action: 'apply' }, (d) => `${d.updated.length} instance(s) mises à jour dans le brouillon (en ligne après publication).`); }}
          drag={{ over: dragOver === i, onDragStart: () => setDragFrom(i), onDragOver: (e) => { if (dragFrom === null) return; e.preventDefault(); setDragOver(i); }, onDrop: () => { if (dragFrom !== null && dragFrom !== i) move(dragFrom, i); setDragFrom(null); setDragOver(null); } }} />)}
        {canEdit && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-neutral-300 p-3">
          <button className={btnPrimary} onClick={() => setPicker(true)}>+ Ajouter une section{openId ? ' (sous la section ouverte)' : ''}</button>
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
        <span className="flex items-center gap-1">
          {(['ordinateur', 'mobile'] as const).map((d) => <button key={d} type="button" className={`rounded-md px-2.5 py-1 text-xs font-semibold ${device === d ? 'bg-ugm-nuit text-white' : 'bg-neutral-100'}`} onClick={() => setDevice(d)}>{d === 'ordinateur' ? '🖥 Ordinateur' : '📱 Mobile'}</button>)}
          <span className="ml-2 text-neutral-500">Aperçu du brouillon</span>
        </span>
        {site.url && <span className="flex gap-2"><a className={btnGhost} href={site.url} target="_blank" rel="noreferrer">Voir en ligne</a><CopyButton text={site.url} /></span>}
      </div>
      <ScaledFrame key={`${previewKey}-${page.path}-${openId}`} src={previewSrc} width={device === 'mobile' ? 390 : 1280} />
    </div>
    {picker && <LibraryPicker siteId={site.siteId} library={library} onClose={() => setPicker(false)} onInsert={insert} />}
  </div></MediaSite>;
}

/** Met à jour un champ d'identité (vide = retiré). */
function setBrand(d: SiteContent, k: 'logo' | 'favicon' | 'shareImage', v: string): SiteContent {
  const brand = { ...d.brand, [k]: v || undefined };
  return { ...d, brand: Object.values(brand).some(Boolean) ? brand : undefined };
}
function setGroup(d: SiteContent, group: 'footer' | 'business', k: string, v: string): SiteContent {
  const next = { ...(d[group] as Record<string, string> | undefined), [k]: v || undefined };
  return { ...d, [group]: Object.values(next).some(Boolean) ? next : undefined };
}
