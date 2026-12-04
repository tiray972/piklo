'use client';
/**
 * Canevas de l'éditeur visuel (lot 9) : chargé UNE fois dans l'iframe de l'éditeur, il rend la page du brouillon dans le
 * navigateur avec le vrai rendu public (`SitePage`), sans aller-retour serveur à chaque frappe.
 *
 * Échanges par `postMessage` avec l'éditeur (même origine uniquement) :
 *  - éditeur → canevas : `{ pk: 'state', content, path, selected, scroll? }` à chaque changement du brouillon ;
 *  - canevas → éditeur : `ready`, `select`, `text` (texte modifié dans la page), `move`, `insert`, `action`
 *    (monter, descendre, dupliquer, retirer), `nav` (lien interne cliqué), `undo` / `redo`.
 *
 * Le canevas n'écrit rien : l'éditeur applique la modification à son brouillon (historique, enregistrement) puis renvoie
 * l'état. Pendant la saisie d'un texte, le rendu est gelé (le curseur ne saute pas) ; il reprend quand le texte perd le focus.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SiteContent } from '../core/types';
import type { PublicSite } from '../core/sites';
import type { PublicProperty } from '../core/properties';
import type { ArticleSummary } from '../modules/blog';
import { SECTION_DOCS, type SectionType } from '../core/registry';
import { pageFor } from '../core/view';
import { SitePage } from './SitePage';

import { INSERT_TYPE, MOVE_TYPE, type CanvasIn, type CanvasOut } from './canvas-protocol';

const EDIT_CSS = `
.pk [data-sid]{cursor:pointer}
.pk [data-sid]:hover{outline:2px dashed rgba(37,99,235,.55);outline-offset:-2px}
.pk [data-sid].pk-sel{outline:2px solid #2563eb;outline-offset:-2px}
.pk [data-edit]{cursor:text;border-radius:3px}
.pk [data-edit]:hover{box-shadow:0 0 0 1px rgba(37,99,235,.7)}
.pk [data-edit][contenteditable]{box-shadow:0 0 0 2px #f59e0b;outline:none;cursor:text;background:rgba(245,158,11,.06)}
.pk-ed-bar{position:absolute;z-index:80;display:flex;gap:2px;align-items:center;background:#2563eb;color:#fff;border-radius:6px 6px 0 0;padding:2px 4px;font:600 12px/1.6 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.18)}
.pk-ed-bar span.l{padding:0 6px;white-space:nowrap}
.pk-ed-bar button{all:unset;cursor:pointer;padding:2px 6px;border-radius:4px}.pk-ed-bar button:hover{background:rgba(255,255,255,.2)}
.pk-ed-bar [draggable]{cursor:grab;padding:2px 6px}
.pk-ed-drop{position:absolute;left:0;right:0;height:4px;background:#2563eb;z-index:90;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.8)}
.pk-ed-empty{margin:40px auto;max-width:520px;border:2px dashed #93c5fd;border-radius:12px;padding:40px;text-align:center;font:500 15px/1.5 system-ui,sans-serif;color:#1e3a8a;background:#eff6ff}
`;

const post = (m: CanvasOut) => window.parent.postMessage(m, window.location.origin);

/** Index d'insertion (dans la liste des sections de la page) d'après la position verticale du pointeur. */
function dropIndex(ids: string[], clientY: number): { at: number; y: number } {
  const els = ids.map((id) => document.querySelector(`main [data-sid="${CSS.escape(id)}"]`) as HTMLElement | null);
  let lastBottom = 0;
  for (let i = 0; i < ids.length; i++) {
    const el = els[i]; if (!el) continue;
    const r = el.getBoundingClientRect();
    if (clientY < r.top + r.height / 2) return { at: i, y: r.top + window.scrollY };
    lastBottom = r.bottom + window.scrollY;
  }
  const main = document.querySelector('main');
  return { at: ids.length, y: lastBottom || (main ? main.getBoundingClientRect().top + window.scrollY : 0) };
}

export function EditCanvas({ base, initial, articles, properties }: { base: PublicSite; initial: { content: SiteContent; path: string }; articles: ArticleSummary[]; properties: PublicProperty[] }) {
  const [state, setState] = useState<{ content: SiteContent; path: string; selected: string | null; canEdit: boolean; scale: number }>({ ...initial, selected: null, canEdit: false, scale: 1 });
  const [bar, setBar] = useState<{ top: number; left: number; width: number } | null>(null);
  const [drop, setDrop] = useState<number | null>(null);
  const editing = useRef<HTMLElement | null>(null);
  const pending = useRef<Extract<CanvasIn, { pk: 'state' }> | null>(null);
  const scrollTo = useRef<string | null>(null);
  const stateRef = useRef(state); stateRef.current = state;

  const site: PublicSite = { ...base, content: state.content };
  const page = pageFor(site, state.path) ?? pageFor(site, '');
  const ids = page?.sections.map((s) => s.id) ?? [];
  const idsRef = useRef(ids); idsRef.current = ids;

  const apply = useCallback((m: Extract<CanvasIn, { pk: 'state' }>) => {
    if (m.scroll && m.selected) scrollTo.current = m.selected;
    setState({ content: m.content, path: m.path, selected: m.selected, canEdit: m.canEdit, scale: m.scale && m.scale > 0.2 ? m.scale : 1 });
  }, []);

  // Messages de l'éditeur. Pendant la saisie d'un texte, l'état est mis de côté (le DOM édité ne doit pas bouger).
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data as CanvasIn;
      if (m?.pk === 'hello') { post({ pk: 'ready' }); return; }
      if (!m || m.pk !== 'state') return;
      if (editing.current) pending.current = m; else apply(m);
    };
    window.addEventListener('message', onMsg);
    post({ pk: 'ready' });
    return () => window.removeEventListener('message', onMsg);
  }, [apply]);

  /**
   * Fin de saisie : le texte est déjà envoyé ; on reprend le dernier état. Chaque texte modifiable est l'unique enfant
   * de son élément : React remet alors son contenu d'un bloc (textContent), même si la saisie a modifié le DOM.
   */
  const stopEditing = useCallback(() => {
    const el = editing.current; if (!el) return;
    el.removeAttribute('contenteditable');
    editing.current = null;
    if (pending.current) { apply(pending.current); pending.current = null; }
  }, [apply]);

  // Contour de la section sélectionnée + barre d'outils ; défilement demandé par l'éditeur (clic dans l'arbre).
  useLayoutEffect(() => {
    document.querySelectorAll('.pk-sel').forEach((el) => el.classList.remove('pk-sel'));
    const id = state.selected;
    const el = id ? document.querySelector(`main [data-sid="${CSS.escape(id)}"]`) as HTMLElement | null : null;
    if (!el) { setBar(null); return; }
    el.classList.add('pk-sel');
    const place = () => { const r = el.getBoundingClientRect(); setBar({ top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width }); };
    place();
    if (scrollTo.current === id) { scrollTo.current = null; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    const ro = new ResizeObserver(place); ro.observe(el); ro.observe(document.body);
    return () => ro.disconnect();
  }, [state]);

  // Clics, saisie, clavier et glisser-déposer, écoutés sur le document (le rendu public reste intact).
  useEffect(() => {
    const sidOf = (t: EventTarget | null) => (t instanceof Element ? t.closest('main [data-sid]')?.getAttribute('data-sid') ?? null : null);

    const onClick = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest('.pk-ed-bar')) return;
      const link = t.closest('a[href]') as HTMLAnchorElement | null;
      const inForm = t.closest('form, button, input, select, textarea, summary, details');
      if (link || (inForm && !t.closest('[data-edit]'))) e.preventDefault();
      const field = t.closest('[data-edit]') as HTMLElement | null;
      const id = sidOf(t);
      if (field && id && stateRef.current.canEdit) {
        e.preventDefault();
        if (editing.current !== field) startEditing(field);
        if (document.activeElement !== field) field.focus();
        if (stateRef.current.selected !== id) post({ pk: 'select', id });
        return;
      }
      if (id) { post({ pk: 'select', id }); return; }
      // Lien du menu ou du pied de page : ouvre la page correspondante dans l'éditeur.
      const href = link?.getAttribute('href') || '';
      if (href.startsWith('/')) post({ pk: 'nav', path: href.replace(/^\/+|\/+$/g, '').split(/[?#]/)[0] });
    };
    /** Rend le texte modifiable dès l'appui : le clic place alors le curseur là où l'on a cliqué. */
    const startEditing = (field: HTMLElement) => {
      if (editing.current && editing.current !== field) { const el = editing.current; stopEditing(); el.blur(); }
      try { field.contentEditable = 'plaintext-only'; } catch { /* navigateur sans « plaintext-only » */ }
      if (field.contentEditable !== 'plaintext-only') field.contentEditable = 'true';
      editing.current = field;
    };
    const onPointerDown = (e: PointerEvent) => {
      // Appui hors du texte en cours : la saisie se termine (sans attendre la perte du focus).
      if (editing.current && !editing.current.contains(e.target as Node)) { const el = editing.current; stopEditing(); el.blur(); }
      const field = (e.target as Element).closest?.('[data-edit]') as HTMLElement | null;
      if (field && field !== editing.current && sidOf(field) && stateRef.current.canEdit) startEditing(field);
    };
    const onSubmit = (e: Event) => e.preventDefault();
    const onInput = (e: Event) => {
      const el = e.target as HTMLElement;
      if (el !== editing.current) return;
      const id = sidOf(el), field = el.getAttribute('data-edit');
      if (!id || !field) return;
      post({ pk: 'text', id, field, value: el.innerText.replace(/\s*\n\s*/g, ' ').replace(/ /g, ' ') });
    };
    const onFocusOut = (e: FocusEvent) => { if (e.target === editing.current) stopEditing(); };
    const onKey = (e: KeyboardEvent) => {
      if (editing.current) {
        if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); const el = editing.current; stopEditing(); el.blur(); }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); post({ pk: e.shiftKey ? 'redo' : 'undo' }); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!editing.current || editing.current.contentEditable === 'plaintext-only') return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') || '');
    };
    const accepts = (e: DragEvent) => !!e.dataTransfer && (e.dataTransfer.types.includes(MOVE_TYPE) || e.dataTransfer.types.includes(INSERT_TYPE));
    const onDragOver = (e: DragEvent) => {
      if (!accepts(e) || !stateRef.current.canEdit) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = e.dataTransfer!.types.includes(MOVE_TYPE) ? 'move' : 'copy';
      setDrop(dropIndex(idsRef.current, e.clientY).y);
    };
    const onDragLeave = (e: DragEvent) => { if (!e.relatedTarget) setDrop(null); };
    const onDrop = (e: DragEvent) => {
      if (!accepts(e) || !stateRef.current.canEdit) return;
      e.preventDefault(); setDrop(null);
      const { at } = dropIndex(idsRef.current, e.clientY);
      const moved = e.dataTransfer!.getData(MOVE_TYPE), type = e.dataTransfer!.getData(INSERT_TYPE);
      if (moved) post({ pk: 'move', id: moved, to: at });
      else if (type) post({ pk: 'insert', type, at });
    };
    const onDragEnd = () => setDrop(null);

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('dragleave', onDragLeave);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', onDragEnd);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('dragleave', onDragLeave);
      document.removeEventListener('drop', onDrop);
      document.removeEventListener('dragend', onDragEnd);
    };
  }, [stopEditing]);

  const sel = state.selected ? page?.sections.find((s) => s.id === state.selected) : undefined;
  const idx = sel ? ids.indexOf(sel.id) : -1;

  return <>
    <style dangerouslySetInnerHTML={{ __html: EDIT_CSS }} />
    {page
      ? <SitePage site={site} page={page} articles={articles} properties={properties} ctx={{ preview: true, edit: true }} />
      : <p className="pk-ed-empty">Page introuvable.</p>}
    {page && page.sections.length === 0 && <div className="pk-ed-empty" style={{ position: 'absolute', top: 160, left: 0, right: 0 }}>Page vide : glissez une section ici depuis la colonne de gauche.</div>}
    {sel && bar && state.canEdit && <div className="pk-ed-bar" style={{ top: bar.top, left: bar.left + 8, transform: `scale(${1 / state.scale}) translateY(${bar.top > 40 ? '-100%' : '0'})`, transformOrigin: '0 0' }}>
      <span draggable title="Glisser pour déplacer" onDragStart={(e) => { e.dataTransfer.setData(MOVE_TYPE, sel.id); e.dataTransfer.effectAllowed = 'move'; }}>⠿</span>
      <span className="l">{SECTION_DOCS[sel.type as SectionType]?.label || sel.type}</span>
      <button type="button" title="Monter" disabled={idx <= 0} onClick={() => post({ pk: 'action', id: sel.id, action: 'up' })}>↑</button>
      <button type="button" title="Descendre" disabled={idx >= ids.length - 1} onClick={() => post({ pk: 'action', id: sel.id, action: 'down' })}>↓</button>
      <button type="button" title="Dupliquer" onClick={() => post({ pk: 'action', id: sel.id, action: 'dup' })}>⧉</button>
      <button type="button" title="Retirer" onClick={() => post({ pk: 'action', id: sel.id, action: 'remove' })}>✕</button>
    </div>}
    {drop !== null && <div className="pk-ed-drop" style={{ top: drop - 2 / state.scale, height: 4 / state.scale }} />}
  </>;
}
