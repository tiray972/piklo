'use client';
// Éditeur visuel du brouillon (lot 9), en trois colonnes : pages et sections (arbre, catalogue à glisser), canevas,
// réglages de la section choisie. Le canevas (iframe chargée une seule fois) rend la page dans le navigateur à chaque
// modification ; on y clique une section pour la choisir, on y modifie les textes directement, on y glisse des sections.
// Annuler / rétablir, sections enregistrées et versionnées. Enregistrement automatique du BROUILLON avec révision
// (refus si le brouillon a changé ailleurs), sans recharger l'aperçu ; la publication reste un geste séparé. Le serveur
// revalide tout.
import { sceneDocs } from '../core/scenes';
import { businessSchemas } from '../core/business';
import { galleryLabels } from '../core/gallery';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SECTION_CATEGORIES, SECTION_DEFAULTS, SECTION_DOCS, type SectionType } from '../core/registry';
import { patchStyle, resolveStyle, type SectionStyle } from '../core/style';
import type { LibraryEntry, SiteContent, SectionInstance } from '../core/types';
import { api, btnDanger, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';
import { StylePanel } from './StylePanel';
import { BlocksEditor } from './BlocksEditor';
import { ModelField } from './ModelField';
import { ImageField, MediaSite } from './ImageField';
import { ServicePicker } from './ServicePicker';
import { LibraryPicker, type Pick } from './LibraryPicker';
import { INSERT_TYPE, MOVE_TYPE, type CanvasIn, type CanvasOut } from '../render/canvas-protocol';
import { moveTo, setPath } from '../core/edit-path';

type Cap = 'read' | 'edit' | 'publish';
export interface EditorSite {
  siteId: string; name: string; url: string | null; status: string; publishedVersion: number | null;
  unpublishedChanges: boolean; draft: SiteContent; demo: { expiresAt: string; expired: boolean } | null;
  draftRev: number; library: LibraryEntry[];
  /** Landing en libre-service : brouillon privé tant qu'elle n'est pas débloquée (payée). */
  selfServe?: { unlocked: boolean } | null;
}

const LONG = new Set(['text', 'subtitle', 'a', 'quote', 'features', 'hours', 'zones', 'facts', 'note']);
/** Champs à choix : valeur → libellé. */
const CHOICES: Record<string, Record<string, string>> = {
  shape:{lampe:'Lampe',sculpture:'Sculpture',cube:'Cube illustré',glb:'Importer un objet GLB'},
  stageSize:{small:'Compacte',normal:'Normale',large:'Grande'},
  backdrop:{orbits:'Orbites et halos',glow:'Halos seuls',plain:'Fond uni'},
  fit:{cover:'Remplir le cadre',contain:'Voir l’image entière'},
  variant: { plein: 'Fond de couleur', centre: 'Centré, fond clair', image: 'Photo en fond', split: 'Texte + photo', degrade: 'Dégradé animé' },
  network: { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', pinterest: 'Pinterest', site: 'Site web' },
  style: { plein: 'Fond de couleur', contour: 'Lettres en contour' },
  size: { normale: 'normale', grande: 'grande' },
  imageSide: { right: 'droite', left: 'gauche' },
  height: { moyenne: 'moyenne', grande: 'grande' },
  source: { google: 'Google', planity: 'Planity', treatwell: 'Treatwell', facebook: 'Facebook', tripadvisor: 'Tripadvisor', trustpilot: 'Trustpilot', autre: 'Autre' },
  currency: { EUR: 'Euro (€)', CHF: 'Franc suisse', AED: 'Dirham (AED)', USD: 'Dollar ($)' },
  transaction: { '': 'toutes', rent: 'location', sale: 'vente' },
};
const BOOLEANS = new Set(['map', 'phone', 'highlighted', 'search', 'filters']);
/** Choix propres à un type (même nom de champ, autres valeurs). */
const TYPE_CHOICES: Record<string, Record<string, Record<string, string>>> = {
  'service-menu': { layout: { onglets: 'Un onglet par catégorie', liste: 'Tout à la suite' } },
  gallery: { layout: galleryLabels },
  cards: { layout: { grille: 'Grille', compacte: 'Compacte', vitrine: 'Vitrine (images carrées, ombre douce)', liste: 'Liste (une colonne)' } },
};
/** Libellés propres à un type (même nom de champ, autre sens). */
const TYPE_LABELS: Record<string, Record<string, string>> = {
  'service-menu': { title: 'Titre / prestation', duration: 'Durée (ex. 45 min)', href: 'Lien du bouton (lignes sans agenda)', highlighted: '« Le plus demandé »', price: 'Prix (ex. 45 €, dès 95 €)' },
  'next-slots': { title: 'Titre / prestation', duration: 'Durée (ex. 45 min)' }, recommend: { title: 'Titre / prestation conseillée', label: 'Besoin du visiteur', duration: 'Durée (ex. 45 min)' }, stories: { label: 'Nom sous la pastille' },
  reels: { image: 'Image d’attente (verticale)', href: 'Lien Instagram ou TikTok (sans fichier vidéo)' }, events: { title: 'Titre / événement', date: 'Date (AAAA-MM-JJ, puis masquée)' }, downloads: { href: 'Lien du document (https)', size: 'Format et poids (ex. PDF, 2 Mo)' }, loyalty: { note: 'Conditions' },
  tabs: { label: 'Nom de l’onglet' }, reviews: { rating: 'Note réelle (ex. 4,8)', url: 'Lien vers votre fiche d’avis (https)' },
  offers: { until: 'Fin de l’offre (AAAA-MM-JJ, puis masquée)' }, 'quote-simulator': { title: 'Titre / ligne', note: 'Mention sous le total' },
  'opening-hours': { note: 'Remarque (congés, jours fériés)' }, 'hero-video': { image: 'Image d’attente' }, 'action-bar': { address: 'Adresse (bouton Itinéraire)' },
};
/** Bornes des champs numériques : [minimum, maximum, pas]. */
const NUMBERS: Record<string, [number, number, number]> = { rating: [1, 5, 1], limit: [1, 48, 1], daysAhead: [1, 180, 1], count: [1, 1000000, 1], amount: [0, 100000, 0.01], max: [1, 999, 1], stamps: [3, 12, 1] };
const FONTS: Record<string, string> = {
  'Serif classique': "Georgia, 'Times New Roman', serif", 'Didot (élégant)': "'Didot', Georgia, serif",
  'Sans moderne': "'Helvetica Neue', Arial, sans-serif", 'Avenir': "'Avenir Next', 'Helvetica Neue', Arial, sans-serif", 'Système': 'system-ui, sans-serif',
};
const FIELD_LABELS: Record<string, string> = {
  scrollTrigger:'Faire défiler les projets avec la page', backdrop:'Décor', autoplay:'Défilement automatique', delay:'Durée par image (s)', orbitMotion:'Animer les points',
  backgroundColor:'Fond', inkColor:'Texte', glowOne:'Premier halo', glowTwo:'Second halo', moreLabel:'Bouton général', moreHref:'Lien général',
  pointColor:'Repère actif', objectColor:'Finition', shape:'Objet 3D', duration:'Durée d’un tour (s)', spin:'Rotation automatique',
  x:'Position horizontale (%)', y:'Position verticale (%)', alt:'Description de l’image', fit:'Cadrage',
  numbered:'Numéroter les volets', stageSize:'Hauteur de la scène', showCaptions:'Afficher les légendes',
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
  bookLabel: 'Texte du bouton', category: 'Catégorie (onglet)', facts: 'Arguments (un par ligne)', cardTitle: 'Titre de l’encadré', motifs: 'Motifs (un par ligne)', slots: 'Moments proposés', daysAhead: 'Jours proposés à l’avance',
  videoUrl: 'Vidéo (adresse https d’un fichier .mp4)', note: 'Remarque', timezone: 'Fuseau horaire', specialties: 'Spécialités (séparées par des virgules)', instagram: 'Instagram (https://…)', source: 'Site d’avis', count: 'Nombre d’avis réel',
  cardLabel: 'Texte sur la carte', amounts: 'Montants (séparés par des virgules)', badge: 'Étiquette', oldPrice: 'Ancien prix (réel)', zones: 'Communes (une par ligne)', currency: 'Monnaie', amount: 'Prix unitaire', unit: 'Unité (h, m²…)', max: 'Quantité maximale (1 = case à cocher)',
  time: 'Heure', place: 'Lieu', emptyText: 'Texte quand aucune date n’est annoncée', brand: 'Marque', stamps: 'Nombre de cases', reward: 'Récompense (dernière case)',
  payments: 'Moyens de paiement (séparés par des virgules)', access: 'Accès (séparé par des virgules)', comfort: 'Sur place (séparé par des virgules)', languages: 'Langues parlées', rules: 'Retard et annulation',
  lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi', samedi: 'Samedi', dimanche: 'Dimanche',
  map: 'Afficher la carte', buttonLabel: 'Texte du bouton', linkLabel: 'Texte du lien', height: 'Hauteur', transaction: 'Type', search: 'Recherche', externalUrl: 'Lien d\'agenda externe (https)', externalLabel: 'Texte du lien d\'agenda',
};

/** Retire les champs facultatifs laissés vides (un lien vide serait refusé par la validation). */
function clean(draft: SiteContent): SiteContent {
  return { ...draft, pages: draft.pages.map((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, settings: Object.fromEntries(Object.entries(s.settings).filter(([, v]) => v !== '' && v !== undefined)) })) })) };
}

const newId = (type: string) => `${type.replace(/[^a-z]/g, '').slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;

const paints:Record<string,string> = {backgroundColor:'#ffffff',inkColor:'#111111',glowOne:'#06b6d4',glowTwo:'#a855f7',pointColor:'#ef4387',objectColor:'#ef4387'};
const ranges:Record<string,[number,number]> = {delay:[4,30],duration:[6,60],x:[0,100],y:[0,100]};
const counts:Record<string,[number,number]> = {
  'vitrine-3d':[3,8], 'text-carousel':[2,12], 'image-points':[1,8], 'image-accordion':[2,8], 'scroll-story':[2,8],
  'service-menu':[1,60], tabs:[2,8], lookbook:[2,40], offers:[1,6], 'team-cards':[1,12], 'quote-simulator':[1,15],
  'next-slots':[1,6], recommend:[2,10], stories:[2,12], reels:[1,10], events:[1,20], shelf:[1,24], downloads:[1,12],
  'photo-deck':[3,16], 'photo-carousel':[3,16], 'photo-ribbon':[3,16],
};

function Field({ type, name, value, onChange }: { type: string; name: string; value: unknown; onChange: (v: unknown) => void }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const vitrineFields: Record<string,string> = {caption:'Titre du projet', eyebrow:'Secteur', description:'Description courte', ctaLabel:'Texte du lien', ctaHref:'Lien vers le projet'};
  const text = TYPE_LABELS[type]?.[name] ? TYPE_LABELS[type][name] : type === 'vitrine-3d' ? vitrineFields[name] || FIELD_LABELS[name] || name : type === 'gallery' && name === 'description' ? 'Description (mode Scène)' : FIELD_LABELS[name] || name;
  const choices = TYPE_CHOICES[type]?.[name] || CHOICES[name];
  if (name==='modelUrl') return <ModelField value={String(value||'')} onChange={onChange}/>;
  if (paints[name]) return <div className="flex items-center gap-2">
    <input id={id} type="color" className="h-8 w-10 cursor-pointer" value={String(value||paints[name])} onChange={e=>onChange(e.target.value)}/>
    <label htmlFor={id} className="flex-1 text-sm">{text}<small className="block text-neutral-500">{String(value||'Du thème')}</small></label>
    {!!value && <button className={btnGhost} type="button" onClick={()=>onChange('')}>Réinitialiser</button>}
  </div>;
  if (ranges[name] && typeof SECTION_DEFAULTS[type as SectionType]?.[name] === 'number') return <div><label className={label} htmlFor={id}>{text} · {String(value)}</label>
    <input id={id} type="range" className="w-full" min={ranges[name][0]} max={ranges[name][1]} value={Number(value)} onChange={e=>onChange(Number(e.target.value))}/></div>;
  if (choices) return <div><label className={label} htmlFor={id}>{text}</label><select id={id} className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>{Object.entries(choices).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  // « phone » est une case (formulaires) ou un numéro (cartes de contact, WhatsApp, barre d'action) selon la section.
  if (typeof value === 'boolean' || (BOOLEANS.has(name) && typeof SECTION_DEFAULTS[type as SectionType]?.[name] !== 'string')) return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{text}</label>;
  const [lo, hi, step] = NUMBERS[name] || [undefined, undefined, 'any'];
  if (typeof value === 'number' || name === 'rating' || (NUMBERS[name] && type in businessSchemas)) return <div><label className={label} htmlFor={id}>{text}</label><input id={id} className={input} type="number" min={lo} max={hi} step={type === 'reviews' && name === 'rating' ? 0.1 : step} value={value === '' || value == null ? '' : Number(value)} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></div>;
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
  const scene = type === 'vitrine-3d' || type in sceneDocs;
  const [min,max] = counts[type] || [0, Infinity];
  const keys = [...new Set([...Object.keys(SECTION_DEFAULTS[type] || {}), ...Object.keys(s.settings)])];
  const set = (k: string, v: unknown) => onChange({ ...s.settings, [k]: v });
  return <div className="space-y-3">
    {type === 'vitrine-3d' && <p className="text-xs text-neutral-500">Sélectionnez 3 à 8 projets. La première image ouvre la vitrine. Sans lien, un clic agrandit la photo.</p>}
    {type === 'vitrine-3d' && s.settings.scrollTrigger===true && <p className="text-xs text-neutral-500">Testez dans l’aperçu. Le scroll remplace le minuteur et libère la page après le dernier projet.</p>}
    {type === 'gallery' && <p className="text-xs text-neutral-500">Les vues 3D utilisent au moins trois images. En dessous, la galerie reste en grille. Privilégiez le format 16/9.</p>}
    {keys.map((k) => {
    if (type==='text-object') {
      const shape=s.settings.shape || 'cube';
      if(k==='shape' && !s.settings.shape) return <Field key={k} type={type} name={k} value="cube" onChange={v=>set(k,v)}/>;
      if(k==='modelUrl' && shape!=='glb') return null;
      if(k==='objectColor' && shape==='glb') return null;
      if(k==='image' && shape!=='glb' && shape!=='cube') return null;
    }
    if (scene) {
      if (s.settings.scrollTrigger && (k==='autoplay' || k==='delay')) return null;
      if (k==='delay' && !s.settings.autoplay) return null;
      if (k==='duration' && s.settings.spin===false) return null;
      if (k==='orbitMotion' && ['plain','glow'].includes(String(s.settings.backdrop))) return null;
      if (['glowOne','glowTwo'].includes(k) && s.settings.backdrop==='plain') return null;
    }
    const value = s.settings[k] ?? (scene && k!=='items' ?
      (['autoplay','orbitMotion','scrollTrigger'].includes(k) ? false :
        typeof SECTION_DEFAULTS[type][k]==='string' && !CHOICES[k] ? '' : SECTION_DEFAULTS[type][k]) : type === 'gallery' && k === 'layout' ? 'grid' : Array.isArray(SECTION_DEFAULTS[type]?.[k]) ? [] : typeof SECTION_DEFAULTS[type]?.[k] === 'number' ? SECTION_DEFAULTS[type][k] : '');
    if (!Array.isArray(value)) return <Field key={k} type={type} name={k} value={value} onChange={(v) => set(k, v)} />;
    // Listes de textes simples : motifs (un par ligne), moments de la journée (cases).
    if (k === 'motifs') return <div key={k}><label className={label} htmlFor={`f-${k}-${s.id}`}>{FIELD_LABELS[k]}</label><textarea id={`f-${k}-${s.id}`} className={input} rows={4} defaultValue={(value as string[]).join('\n')} onChange={(e) => set(k, e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8))} /></div>;
    if (k === 'slots') return <fieldset key={k}><legend className={label}>{FIELD_LABELS[k]}</legend><div className="flex flex-wrap gap-3">{Object.entries({ matin: 'Matin', midi: 'Midi', 'apres-midi': 'Après-midi', soir: 'Soir' }).map(([v, l]) => {
      const on = (value as string[]).includes(v);
      return <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={on} disabled={on && value.length === 1} onChange={() => set(k, on ? (value as string[]).filter((x) => x !== v) : [...(value as string[]), v])} />{l}</label>;
    })}</div></fieldset>;
    const template = ((SECTION_DEFAULTS[type]?.[k] as Record<string, unknown>[] | undefined)?.[0]) ?? {};
    return <div key={k} className="space-y-2"><span className={label}>{FIELD_LABELS[k] || k}</span>
      {(value as Record<string, unknown>[]).map((item, i) => <div key={i} className="space-y-2 rounded-md border border-dashed border-neutral-300 p-3">
        {Object.keys({ ...template, ...item }).filter(ik => type !== 'gallery' || ik !== 'description' || s.settings.layout === 'showcase').map((ik) => <Field key={ik} type={type} name={ik} value={item[ik] ?? ''} onChange={(v) => set(k, (value as Record<string, unknown>[]).map((x, j) => (j === i ? { ...x, [ik]: v } : x)))} />)}
        {value.length > 1 && <div className="flex gap-2">{[-1,1].map(delta=><button type="button" className={btnGhost} key={delta}
          disabled={i+delta<0 || i+delta>=value.length} onClick={()=>{const list=[...value]; list.splice(i+delta,0,...list.splice(i,1)); set(k,list)}}>{delta<0?'↑ Monter':'↓ Descendre'}</button>)}</div>}
        <button type="button" disabled={value.length<=min} className={btnDanger} onClick={() => set(k, (value as unknown[]).filter((_, j) => j !== i))}>Retirer l&apos;élément</button>
      </div>)}
      <button type="button" disabled={value.length>=max} className={btnGhost} onClick={() => set(k, [...(value as unknown[]), JSON.parse(JSON.stringify(template))])}>+ Ajouter un élément</button>
    </div>;
  })}</div>;
}

/** Réglages de la section choisie (colonne de droite) : contenu, présentation, bibliothèque. */
function SectionPanel(p: {
  s: SectionInstance; canEdit: boolean; themeStyle?: SectionStyle; lib?: LibraryEntry;
  onClose: () => void; onChange: (settings: Record<string, unknown>) => void; onStylePatch: (patch: Record<string, unknown> | null) => void;
  onDuplicate: () => void; onRemove: () => void; onSave: (name: string) => void; onLibUpdate: (mode: 'version' | 'copie', name?: string) => void; onLibApply: () => void;
}) {
  const { s, canEdit, lib } = p;
  const [tab, setTab] = useState<'contenu' | 'style'>('contenu');
  const [naming, setNaming] = useState<null | 'save' | 'copie'>(null);
  const [name, setName] = useState('');
  const doc = SECTION_DOCS[s.type as SectionType];
  const inherited = resolveStyle(p.themeStyle, s.type, s.settings, undefined);
  const outdated = lib && s.ref && lib.version > s.ref.version;
  return <div className="space-y-3" data-section-panel={s.id}>
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0"><button type="button" className="text-xs text-neutral-500 hover:underline" onClick={p.onClose}>← Page et site</button>
        <h2 className="text-lg font-bold">{doc?.label || s.type}</h2>
        <p className="text-xs text-neutral-400">#{s.id}
          {lib && <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-violet-800">★ {lib.name} v{s.ref?.version}</span>}
          {outdated && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">v{lib!.version} disponible</span>}</p>
      </div>
      {canEdit && <div className="flex shrink-0 gap-1">
        <button type="button" className={btnGhost} onClick={p.onDuplicate} title="Dupliquer">⧉</button>
        <button type="button" className={btnDanger} onClick={p.onRemove} title="Retirer">✕</button>
      </div>}
    </div>
    <fieldset disabled={!canEdit} className="space-y-3">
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
        <label className="min-w-[180px] flex-1"><span className={label}>{naming === 'save' ? 'Nom de la section réutilisable' : 'Nom de la copie'}</span>
          <input autoFocus className={input} maxLength={80} placeholder="Ex. Services premium" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className={btnPrimary}>Enregistrer</button><button type="button" className={btnGhost} onClick={() => setNaming(null)}>Annuler</button>
      </form>}
    </fieldset>
  </div>;
}

/** Canevas à la vraie largeur (1280 px ordinateur, 390 px mobile), réduit pour tenir dans la colonne, sur toute sa hauteur. */
function CanvasFrame({ src, width, frameRef, onScale }: { src: string; width: number; frameRef: React.RefObject<HTMLIFrameElement>; onScale: (scale: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: width, h: 800 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, size.w / width);
  useEffect(() => { onScale(scale); }, [scale, onScale]);
  return <div ref={box} className="h-[calc(100vh-7.5rem)] min-h-[480px] w-full overflow-hidden rounded-lg border border-neutral-300 bg-neutral-200">
    <iframe ref={frameRef} title="Canevas de la page" src={src} data-canevas
      style={{ width, height: size.h / scale, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block', background: '#fff', marginLeft: width * scale < size.w ? (size.w - width * scale) / 2 : 0 }} />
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
  const [device, setDevice] = useState<'ordinateur' | 'mobile'>('ordinateur');
  const [openId, setOpenId] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [newPage, setNewPage] = useState<{ path: string; title: string } | null>(null);
  const [catalog, setCatalog] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [canvasScale, setCanvasScale] = useState(1);
  const canvasReady = useRef(false);
  const scrollNext = useRef(false);

  const page = draft.pages.find((p) => p.path === pagePath) ?? draft.pages[0];
  const selected = openId ? page.sections.find((s) => s.id === openId) : undefined;

  /**
   * Toute modification passe ici : historique (annuler), brouillon marqué à enregistrer. La saisie au clavier est
   * regroupée (une étape par pause de 700 ms) ; un geste de structure (`merge: false`) a toujours sa propre étape.
   */
  const update = useCallback((fn: (d: SiteContent) => SiteContent, merge = true) => {
    setDraft((d) => {
      const now = Date.now();
      if (!merge || now - lastPush.current > 700) { setPast((h) => [...h.slice(-49), d]); setFuture([]); }
      lastPush.current = now;
      return fn(JSON.parse(JSON.stringify(d)));
    });
    setDirty(true); setMsg(null);
  }, []);
  const updatePage = useCallback((path: string, fn: (sections: SectionInstance[]) => SectionInstance[], merge = true) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === path ? { ...p, sections: fn(p.sections) } : p)) }), merge), [update]);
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
    setRev(res.data.rev); setDirty(false); setStatus((s) => ({ ...s, pending: true }));
    return true;
  }, [site.siteId]);

  // Enregistrement automatique du brouillon (jamais publié automatiquement). L'aperçu ne se recharge pas : le canevas
  // a déjà affiché la modification.
  useEffect(() => {
    if (!dirty || !canEdit || conflict || busy) return;
    const t = setTimeout(() => { void save(draft, rev); }, 900);
    return () => clearTimeout(t);
  }, [draft, dirty, rev, canEdit, conflict, busy, save]);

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

  // État envoyé au canevas à chaque changement (brouillon, page, sélection) : rendu instantané dans le navigateur.
  const sendState = useCallback(() => {
    const win = frame.current?.contentWindow;
    if (!win || !canvasReady.current) return;
    const m: CanvasIn = { pk: 'state', content: draft, path: page.path, selected: openId, scroll: scrollNext.current, canEdit, scale: canvasScale };
    scrollNext.current = false;
    win.postMessage(m, window.location.origin);
  }, [draft, page.path, openId, canEdit, canvasScale]);
  useEffect(() => { sendState(); }, [sendState]);
  // Poignée de main : si le canevas s'est chargé avant l'éditeur, il n'a pas pu être entendu ; on lui redemande.
  useEffect(() => { frame.current?.contentWindow?.postMessage({ pk: 'hello' } satisfies CanvasIn, window.location.origin); }, []);

  /** Choix d'une section depuis l'arbre ou les réglages : le canevas fait défiler jusqu'à elle. */
  const choose = (id: string | null) => { scrollNext.current = Boolean(id); setOpenId(id); };

  function insertType(type: SectionType, at: number) {
    if (!SECTION_DEFAULTS[type]) return;
    const id = newId(type);
    updatePage(page.path, (list) => { const l = [...list]; l.splice(Math.max(0, Math.min(at, l.length)), 0, { id, type, settings: JSON.parse(JSON.stringify(SECTION_DEFAULTS[type])) }); return l; }, false);
    choose(id);
  }
  function duplicate(id: string) {
    const i = page.sections.findIndex((x) => x.id === id); if (i < 0) return;
    const nid = newId(page.sections[i].type);
    updatePage(page.path, (list) => { const l = [...list]; l.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(list[i])), id: nid }); return l; }, false);
    choose(nid);
  }
  function remove(id: string) {
    updatePage(page.path, (list) => list.filter((x) => x.id !== id), false);
    if (openId === id) setOpenId(null);
  }
  const moveSection = (id: string, at: number) => updatePage(page.path, (list) => moveTo(list, list.findIndex((x) => x.id === id), at), false);

  // Messages du canevas (même origine, venant de NOTRE iframe uniquement).
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data as CanvasOut;
      switch (m?.pk) {
        case 'ready': canvasReady.current = true; sendState(); break;
        case 'select': setOpenId(m.id); break;
        case 'text': if (canEdit) updatePage(page.path, (list) => list.map((x) => (x.id === m.id ? { ...x, settings: setPath(x.settings, m.field, m.value) } : x))); break;
        case 'move': if (canEdit) moveSection(m.id, m.to); break;
        case 'insert': if (canEdit && m.type in SECTION_DEFAULTS) insertType(m.type as SectionType, m.at); break;
        case 'action': {
          if (!canEdit) break;
          const i = page.sections.findIndex((x) => x.id === m.id);
          if (m.action === 'up' && i > 0) moveSection(m.id, i - 1);
          if (m.action === 'down' && i >= 0 && i < page.sections.length - 1) moveSection(m.id, i + 2);
          if (m.action === 'dup') duplicate(m.id);
          if (m.action === 'remove') remove(m.id);
          break;
        }
        case 'nav': if (draft.pages.some((p) => p.path === m.path)) { setPagePath(m.path); setOpenId(null); } break;
        case 'undo': undo(); break;
        case 'redo': redo(); break;
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  });

  /** Rechargement après une opération serveur (bibliothèque) : brouillon + révision + bibliothèque. */
  async function reload() {
    const [d, l] = await Promise.all([
      api<{ draft: SiteContent; rev: number }>(`/api/platform/sites/${site.siteId}/draft`),
      api<LibraryEntry[]>(`/api/platform/sites/${site.siteId}/library`),
    ]);
    if (d.ok) { setPast((h) => [...h.slice(-49), draft]); setDraft(d.data.draft); setRev(d.data.rev); setDirty(false); setConflict(false); }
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

  /** Ajout depuis la bibliothèque (fenêtre avec aperçu) : sous la section choisie, sinon en fin de page. */
  function insert(p: Pick) {
    setPicker(false);
    const at = openId ? page.sections.findIndex((x) => x.id === openId) + 1 : page.sections.length;
    if (p.kind === 'type') insertType(p.type, at);
    else void serverOp<{ sectionId: string }>(`/api/platform/sites/${site.siteId}/library/${p.entry.id}`, 'POST', { action: 'insert', path: page.path, position: at }, (d) => { choose(d.sectionId); return `« ${p.entry.name} » insérée (copie de la v${p.entry.version}).`; });
  }

  /** Dépôt sur une ligne de l'arbre (déplacement ou ajout depuis le catalogue), avant la ligne `at`. */
  function dropOnTree(e: React.DragEvent, at: number) {
    e.preventDefault(); setDragOver(null);
    const moved = e.dataTransfer.getData(MOVE_TYPE), type = e.dataTransfer.getData(INSERT_TYPE);
    if (moved) moveSection(moved, at); else if (type && type in SECTION_DEFAULTS) insertType(type as SectionType, at);
  }
  const treeDragOver = (e: React.DragEvent, at: number) => {
    if (!canEdit || !(e.dataTransfer.types.includes(MOVE_TYPE) || e.dataTransfer.types.includes(INSERT_TYPE))) return;
    e.preventDefault(); setDragOver(at);
  };

  const canvasSrc = `/admin/sites/${site.siteId}/canevas${pagePath ? `?p=${encodeURIComponent(pagePath)}` : ''}`;
  const [initialSrc] = useState(canvasSrc); // l'iframe ne se recharge jamais : la page change par message
  const locked = Boolean(site.selfServe && !site.selfServe.unlocked);
  const saveState = conflict ? 'Conflit : rechargez' : busy ? 'Enregistrement…' : dirty ? 'Modifications en cours…' : locked ? 'Brouillon privé enregistré (visible par vous seul)' : status.pending ? 'Brouillon enregistré, pas encore en ligne' : `En ligne : version ${status.version ?? '—'}`;
  const setPage = (path: string) => { setPagePath(path); setOpenId(null); };

  return <MediaSite siteId={site.siteId}><div className="space-y-3">
    {/* Barre d'outils */}
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-neutral-50/95 py-2 backdrop-blur">
      {canEdit && <>
        <button className={btnGhost} disabled={!past.length} onClick={undo} title="Annuler (Ctrl/Cmd + Z)" aria-label="Annuler">↶</button>
        <button className={btnGhost} disabled={!future.length} onClick={redo} title="Rétablir (Ctrl/Cmd + Maj + Z)" aria-label="Rétablir">↷</button>
      </>}
      <label className="flex items-center gap-2 text-sm"><span className="sr-only">Page</span>
        <select className={`${input} w-auto`} value={page.path} onChange={(e) => setPage(e.target.value)} aria-label="Page affichée">
          {draft.pages.map((p) => <option key={p.path} value={p.path}>{p.path ? `${p.title} (/${p.path})` : `${p.title || 'Accueil'} (accueil)`}</option>)}
        </select></label>
      <span className="flex items-center gap-1">
        {(['ordinateur', 'mobile'] as const).map((d) => <button key={d} type="button" aria-pressed={device === d} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${device === d ? 'bg-ugm-nuit text-white' : 'bg-white border border-neutral-300'}`} onClick={() => setDevice(d)}>{d === 'ordinateur' ? '🖥 Ordinateur' : '📱 Mobile'}</button>)}
      </span>
      <span className="text-sm text-neutral-600" role="status">{saveState}</span>
      {conflict && <button className={btnGhost} onClick={() => void reload()}>Recharger le brouillon</button>}
      <span className="ml-auto flex flex-wrap items-center gap-2">
        <a className={btnGhost} href={`/admin/sites/${site.siteId}/apercu/${page.path}`} target="_blank" rel="noreferrer" title="Aperçu du brouillon enregistré, réservé à votre compte : pour un prospect, utilisez « Lien à envoyer au prospect »">Aperçu privé ↗</a>
        {site.url && <><a className={btnGhost} href={site.url} target="_blank" rel="noreferrer">Voir en ligne</a><CopyButton text={site.url} /></>}
        {canPublish && (locked
          ? <a className={btnPrimary} href={`/admin/sites/${site.siteId}/publier`} onClick={async (e) => { if (dirty) { e.preventDefault(); if (await save(draft, rev)) window.location.assign(`/admin/sites/${site.siteId}/publier`); } }}>🔓 Débloquer et publier</a>
          : <button className={btnPrimary} disabled={busy || conflict || (!dirty && !status.pending)} onClick={publishNow}>Publier</button>)}
      </span>
    </div>
    {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}

    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)_340px]">
      {/* Colonne gauche : pages, sections, catalogue */}
      <aside className="space-y-4 lg:sticky lg:top-14 lg:max-h-[calc(100vh-4.5rem)] lg:self-start lg:overflow-y-auto" aria-label="Pages et sections">
        <section className="space-y-1">
          <h2 className={label}>Pages</h2>
          {draft.pages.map((p) => <button key={p.path} type="button" onClick={() => setPage(p.path)} className={`block w-full truncate rounded-md px-2.5 py-1.5 text-left text-sm ${p.path === page.path ? 'bg-ugm-nuit font-semibold text-white' : 'hover:bg-neutral-200'}`}>{p.path ? p.title || `/${p.path}` : `🏠 ${p.title || 'Accueil'}`}</button>)}
          {canEdit && (newPage ? <form className="space-y-2 rounded-md border border-neutral-200 bg-white p-2" onSubmit={(e) => {
            e.preventDefault();
            const path = newPage.path.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            if (!path || draft.pages.some((p) => p.path === path)) return setMsg({ ok: false, text: 'Chemin de page vide ou déjà utilisé.' });
            update((d) => ({ ...d, pages: [...d.pages, { path, title: newPage.title || path, sections: [] }] }), false); setPage(path); setNewPage(null);
          }}>
            <input aria-label="Titre de la nouvelle page" autoFocus className={input} placeholder="Titre" value={newPage.title} onChange={(e) => setNewPage({ ...newPage, title: e.target.value })} />
            <input aria-label="Adresse de la nouvelle page" className={input} placeholder="adresse (ex. a-propos)" value={newPage.path} onChange={(e) => setNewPage({ ...newPage, path: e.target.value })} />
            <div className="flex gap-1"><button className={btnPrimary}>Ajouter</button><button type="button" className={btnGhost} onClick={() => setNewPage(null)}>Annuler</button></div>
          </form> : <button type="button" className="w-full rounded-md px-2.5 py-1.5 text-left text-sm text-neutral-600 hover:bg-neutral-200" onClick={() => setNewPage({ path: '', title: '' })}>+ Nouvelle page</button>)}
        </section>

        <section className="space-y-1">
          <h2 className={label}>Sections de la page</h2>
          <ol className="space-y-0.5" onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null); }}>
            {page.sections.map((s, i) => <li key={s.id} data-section-row={s.id} onDragOver={(e) => treeDragOver(e, i)} onDrop={(e) => dropOnTree(e, i)}
              className={`group flex items-center gap-1 rounded-md border-t-2 ${dragOver === i ? 'border-blue-500' : 'border-transparent'} ${openId === s.id ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-neutral-200'}`}>
              {canEdit && <span draggable onDragStart={(e) => { e.dataTransfer.setData(MOVE_TYPE, s.id); e.dataTransfer.effectAllowed = 'move'; }} className="cursor-grab select-none px-1 text-neutral-400" title="Glisser pour déplacer (ici ou dans la page)">⠿</span>}
              <button type="button" className="min-w-0 flex-1 truncate py-1.5 pr-1 text-left text-sm" onClick={() => choose(openId === s.id ? null : s.id)}
                onKeyDown={(e) => { if (!canEdit || !e.altKey) return; if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); moveSection(s.id, i - 1); } if (e.key === 'ArrowDown' && i < page.sections.length - 1) { e.preventDefault(); moveSection(s.id, i + 2); } }}
                aria-describedby="aide-arbre">
                {SECTION_DOCS[s.type as SectionType]?.label || s.type}{s.ref && <span className="ml-1 text-violet-700">★</span>}
              </button>
            </li>)}
            <li onDragOver={(e) => treeDragOver(e, page.sections.length)} onDrop={(e) => dropOnTree(e, page.sections.length)}
              className={`rounded-md border-t-2 px-2 py-1 text-xs text-neutral-400 ${dragOver === page.sections.length ? 'border-blue-500' : 'border-transparent'}`}>
              {page.sections.length ? 'Fin de page' : 'Page vide : glissez une section ici'}
            </li>
          </ol>
          {canEdit && <p id="aide-arbre" className="text-xs text-neutral-500">Glissez ⠿ pour déplacer ; Alt + ↑ / ↓ au clavier.</p>}
          {canEdit && <button type="button" className={`${btnPrimary} w-full`} onClick={() => setPicker(true)}>+ Ajouter une section{openId ? ' (sous la sélection)' : ''}</button>}
        </section>

        {canEdit && <section className="space-y-1">
          <button type="button" className={`${label} flex w-full items-center justify-between`} aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>Catalogue à glisser <span>{catalog ? '▾' : '▸'}</span></button>
          {catalog && <div className="space-y-2">
            <p className="text-xs text-neutral-500">Glissez une section dans la page ou dans la liste ci-dessus (clic : ajout sous la sélection).</p>
            {Object.entries(SECTION_CATEGORIES).map(([cat, types]) => <div key={cat}>
              <p className="text-xs font-semibold text-neutral-500">{cat}</p>
              <div className="mt-1 flex flex-wrap gap-1">{(types as SectionType[]).map((t) => <button key={t} type="button" draggable data-catalogue={t}
                onDragStart={(e) => { e.dataTransfer.setData(INSERT_TYPE, t); e.dataTransfer.effectAllowed = 'copy'; }}
                onClick={() => insertType(t, openId ? page.sections.findIndex((x) => x.id === openId) + 1 : page.sections.length)}
                className="cursor-grab rounded border border-neutral-300 bg-white px-2 py-1 text-xs hover:border-blue-400">{SECTION_DOCS[t].label}</button>)}</div>
            </div>)}
          </div>}
        </section>}
      </aside>

      {/* Canevas */}
      <div className="min-w-0 lg:sticky lg:top-14 lg:self-start">
        <CanvasFrame src={initialSrc} width={device === 'mobile' ? 390 : 1280} frameRef={frame} onScale={setCanvasScale} />
        <p className="mt-1 text-xs text-neutral-500">Cliquez une section pour la régler, un texte pour le modifier ; glissez la poignée ⠿ pour déplacer. Les liens du menu ouvrent la page dans l&apos;éditeur.</p>
      </div>

      {/* Colonne droite : réglages */}
      <aside className="space-y-4 lg:sticky lg:top-14 lg:max-h-[calc(100vh-4.5rem)] lg:self-start lg:overflow-y-auto" aria-label="Réglages">
        {selected ? <SectionPanel key={selected.id} s={selected} canEdit={canEdit} themeStyle={draft.theme.style} lib={selected.ref ? library.find((e) => e.id === selected.ref!.id) : undefined}
          onClose={() => setOpenId(null)}
          onChange={(settings) => updatePage(page.path, (list) => list.map((x) => (x.id === selected.id ? { ...x, settings } : x)))}
          onStylePatch={(patch) => updatePage(page.path, (list) => list.map((x) => {
            // Appliqué sur l'état courant (pas sur une copie périmée) : plusieurs clics rapides s'additionnent.
            if (x.id !== selected.id) return x;
            const n = { ...x };
            let st: SectionStyle | undefined;
            try { st = patch === null ? undefined : patchStyle(x.style, patch).style; } catch { return x; }
            if (st) n.style = st; else delete n.style;
            return n;
          }))}
          onDuplicate={() => duplicate(selected.id)}
          onRemove={() => remove(selected.id)}
          onSave={(name) => { void serverOp<{ entry: LibraryEntry }>(`/api/platform/sites/${site.siteId}/library`, 'POST', { name, from: { path: page.path, sectionId: selected.id } }, (d) => `« ${d.entry.name} » enregistrée dans la bibliothèque du site (v1).`); }}
          onLibUpdate={(mode, name) => { const e = library.find((x) => x.id === selected.ref?.id); if (!e) return;
            void serverOp<{ entry: LibraryEntry }>(`/api/platform/sites/${site.siteId}/library/${e.id}`, 'POST', { action: 'update', mode, from: { path: page.path, sectionId: selected.id }, name }, (d) => (mode === 'copie' ? `Copie « ${d.entry.name} » créée (v1) ; le modèle d'origine ne change pas.` : `Modèle « ${d.entry.name} » en v${d.entry.version}. Les autres pages gardent leur copie : « Mettre à jour les instances » pour les aligner.`)); }}
          onLibApply={() => { const e = library.find((x) => x.id === selected.ref?.id); if (e) void serverOp<{ updated: unknown[] }>(`/api/platform/sites/${site.siteId}/library/${e.id}`, 'POST', { action: 'apply' }, (d) => `${d.updated.length} instance(s) mises à jour dans le brouillon (en ligne après publication).`); }} />
          : <>
            <section className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
              <h2 className="font-semibold">Page {page.path ? `/${page.path}` : 'd\'accueil'}</h2>
              <fieldset disabled={!canEdit} className="space-y-3">
                <div><label className={label} htmlFor="titre-page">Titre de la page</label><input id="titre-page" className={input} value={page.title} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, title: e.target.value } : p)) }))} /></div>
                <div><label className={label} htmlFor="desc-page">Description (moteurs de recherche)</label><textarea id="desc-page" rows={2} className={input} value={page.description || ''} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, description: e.target.value || undefined } : p)) }))} /></div>
                {page.path && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(page.hideInMenu)} onChange={(e) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.path === page.path ? { ...p, hideInMenu: e.target.checked || undefined } : p)) }))} />Masquer du menu (reste accessible par son lien)</label>}
                {page.path && <button type="button" className={btnDanger} onClick={() => { update((d) => ({ ...d, pages: d.pages.filter((p) => p.path !== page.path) }), false); setPage(''); }}>Supprimer la page</button>}
              </fieldset>
              <p className="text-xs text-neutral-500">Choisissez une section dans la page ou dans la liste pour la régler.</p>
            </section>

            <details className="rounded-lg border border-neutral-200 bg-white p-4">
              <summary className="cursor-pointer font-semibold">Identité et thème</summary>
              <fieldset disabled={!canEdit} className="mt-3 space-y-3">
                <div><label className={label} htmlFor="nom-site">Nom du site</label><input id="nom-site" className={input} value={draft.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value }))} /></div>
                <div><label className={label} htmlFor="pied">Pied de page</label><input id="pied" className={input} value={draft.footer?.text || ''} onChange={(e) => update((d) => ({ ...d, footer: { ...d.footer, text: e.target.value } }))} /></div>
                <ImageField label="Logo (en-tête ; sinon le nom)" value={draft.brand?.logo || ''} onChange={(v) => update((d) => setBrand(d, 'logo', v))} />
                <ImageField label="Icône d'onglet (favicon, carrée)" value={draft.brand?.favicon || ''} onChange={(v) => update((d) => setBrand(d, 'favicon', v))} />
                <ImageField label="Image de partage (réseaux sociaux, 1200×630)" value={draft.brand?.shareImage || ''} onChange={(v) => update((d) => setBrand(d, 'shareImage', v))} />
                <div><label className={label} htmlFor="seo-site">Description du site (moteurs de recherche)</label><textarea id="seo-site" className={input} rows={3} maxLength={300} value={draft.seo?.description || ''} onChange={(e) => update((d) => ({ ...d, seo: e.target.value ? { description: e.target.value } : undefined }))} /></div>
                <div className="flex flex-wrap gap-3">
                  {(['primary', 'accent', 'background', 'text'] as const).map((k) => <label key={k} className="flex items-center gap-2 text-sm">{{ primary: 'Principale', accent: 'Accent', background: 'Fond', text: 'Texte' }[k]}
                    <input type="color" value={draft.theme[k]} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, [k]: e.target.value } }))} /></label>)}
                  <label className="flex items-center gap-2 text-sm">Arrondi <input type="range" min={0} max={40} value={draft.theme.radius} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, radius: Number(e.target.value) } }))} /></label>
                </div>
                {(['headingFont', 'bodyFont'] as const).map((k) => <div key={k}><label className={label} htmlFor={k}>{k === 'headingFont' ? 'Police des titres' : 'Police du texte'}</label>
                  <select id={k} className={input} value={draft.theme[k]} onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, [k]: e.target.value } }))}>
                    {!Object.values(FONTS).includes(draft.theme[k]) && <option value={draft.theme[k]}>{draft.theme[k]}</option>}
                    {Object.entries(FONTS).map(([n, f]) => <option key={n} value={f}>{n}</option>)}
                  </select></div>)}
                <div><span className={label}>Style par défaut de toutes les sections (chaque section peut le remplacer)</span>
                  <StylePanel style={draft.theme.style} onReset={() => update((d) => { const t = { ...d.theme }; delete t.style; return { ...d, theme: t }; })}
                    onPatch={(patch) => update((d) => { try { const st = patchStyle(d.theme.style, patch).style; const t = { ...d.theme }; if (st) t.style = st; else delete t.style; return { ...d, theme: t }; } catch { return d; } })} />
                </div>
              </fieldset>
            </details>

            <details className="rounded-lg border border-neutral-200 bg-white p-4">
              <summary className="cursor-pointer font-semibold">Coordonnées et mentions légales</summary>
              <p className="mt-2 text-xs text-neutral-500">Affichées dans le pied de page, le bouton WhatsApp et les pages « Mentions légales » et « Confidentialité » générées automatiquement (obligatoires en France).</p>
              <fieldset disabled={!canEdit} className="mt-3 space-y-3">
                {([['email', 'E-mail de contact', 'footer'], ['phone', 'Téléphone', 'footer'], ['whatsapp', 'WhatsApp (bouton flottant, +33 6…)', 'business'], ['address', 'Adresse', 'business'],
                  ['legalName', 'Raison sociale (ex. SARL Iris)', 'business'], ['siret', 'SIREN / SIRET', 'business'], ['publisher', 'Directeur de la publication', 'business']] as const).map(([k, t, group]) =>
                  <div key={k}><label className={label} htmlFor={`co-${k}`}>{t}</label><input id={`co-${k}`} className={input} value={(group === 'footer' ? (draft.footer as Record<string, string> | undefined)?.[k] : (draft.business as Record<string, string> | undefined)?.[k]) || ''}
                    onChange={(e) => update((d) => setGroup(d, group, k, e.target.value))} /></div>)}
              </fieldset>
            </details>

            {canPublish && <section className="flex flex-wrap gap-2">
              {status.kind === 'demo' && <button className={btnGhost} disabled={busy} onClick={() => post(`/api/platform/sites/${site.siteId}/activate`, 'POST', 'Transformer cette démo en site actif ? Il ne sera plus temporaire et le bandeau de démo disparaîtra.', () => { setStatus((s) => ({ ...s, kind: 'active' })); frame.current?.contentWindow?.location.reload(); setMsg({ ok: true, text: 'La démo est maintenant un site actif.' }); })}>Passer en site actif</button>}
              <button className={btnDanger} disabled={busy} onClick={() => post(`/api/platform/sites/${site.siteId}`, 'DELETE', 'Archiver ce site ? Il ne sera plus accessible en ligne.', () => window.location.assign('/admin'))}>Archiver le site</button>
            </section>}
          </>}
      </aside>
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
