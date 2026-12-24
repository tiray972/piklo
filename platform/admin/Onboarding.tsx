'use client';
// Création d'un site en trois étapes, façon boutique en ligne : métier → identité → mise en ligne. Le site est en
// ligne dès la fin, à l'adresse /s/<slug> de l'application (et sur son sous-domaine dès que le domaine est branché).
import React, { useState } from 'react';
import { api, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';

const METIERS: Record<string, { emoji: string; text: string }> = {
  vitrine: { emoji: '🏪', text: 'Commerce, profession libérale : services, avis, étapes, contact.' },
  salon: { emoji: '💇', text: 'Coiffure, esthétique : prestations, tarifs, galerie, rendez-vous.' },
  immobilier: { emoji: '🏠', text: 'Agence : biens avec recherche, demandes de visite vers le CRM.' },
  restaurant: { emoji: '🍽️', text: 'Restaurant, café : carte, plats, horaires, réservation.' },
  coach: { emoji: '🎯', text: 'Coach, consultant : offres, vidéo, témoignages, newsletter.' },
  artisan: { emoji: '🔧', text: 'Bâtiment, dépannage : interventions, réalisations, devis.' },
  sante: { emoji: '🩺', text: 'Cabinet : consultations, équipe, accès, rendez-vous.' },
  agence: { emoji: '✨', text: 'Agence, studio : expertises, réalisations, clients.' },
};

const PALETTES: Array<{ name: string; primary: string; accent: string }> = [
  { name: 'Du métier', primary: '', accent: '' },
  { name: 'Nuit', primary: '#1f2a44', accent: '#c8553d' }, { name: 'Prune', primary: '#3d2a3a', accent: '#d4a373' },
  { name: 'Noir & rose', primary: '#000000', accent: '#ff66b2' }, { name: 'Forêt', primary: '#1e3a2f', accent: '#e9a03b' },
  { name: 'Océan', primary: '#0b3954', accent: '#00a6a6' }, { name: 'Ardoise', primary: '#22223b', accent: '#9a8c98' },
  { name: 'Terre', primary: '#5c3d2e', accent: '#e07a5f' }, { name: 'Violet', primary: '#2e1065', accent: '#8b5cf6' },
];

type Created = { warning?:string; siteId: string; slug: string; url: string; expiresAt: string | null };

function Steps({ step }: { step: number }) {
  const names = ['Métier', 'Identité', 'Mise en ligne'];
  return <ol className="mb-6 flex gap-2 text-sm">{names.map((n, i) => <li key={n} className={`flex-1 rounded-full px-3 py-1.5 text-center font-semibold ${i === step ? 'bg-ugm-nuit text-white' : i < step ? 'bg-neutral-200 text-neutral-700' : 'bg-neutral-100 text-neutral-400'}`}>{i + 1}. {n}</li>)}</ol>;
}

export function Onboarding({ presets, canCreate, domainReady, linkOrigin = '', selfServe = false }: { presets: Array<{ id: string; label: string }>; canCreate: boolean; domainReady: boolean; linkOrigin?: string; selfServe?: boolean }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ preset: '', shop:false, brief:'', generate:false, name: '', palette: 0, kind: 'site' as 'site' | 'demo', expiresInDays: 14, accessCode: '', prospectRef: '' });
  const [state, setState] = useState<{ busy: boolean; error: string; created: Created | null }>({ busy: false, error: '', created: null });
  if (!canCreate) return <p className="text-sm text-neutral-500">Votre rôle permet de consulter les sites, pas d&apos;en créer.</p>;

  if (state.created && selfServe) {
    return <div className="space-y-4 rounded-2xl border border-ugm-violet/30 bg-white p-6">
      <p className="text-xl font-bold text-ugm-nuit">✏️ Votre landing « {form.name} » est prête à personnaliser</p>
      <p className="text-sm text-neutral-700">C&apos;est un <strong>brouillon privé</strong> : vous seul la voyez. Modifiez-la et prévisualisez-la autant que vous voulez ;
        quand elle vous plaît, « Débloquer et publier » affiche le prix et la met en ligne après le paiement.</p>
      <div className="flex flex-wrap gap-2">
        <a className={btnGhost} href={`/admin/sites/${state.created.siteId}/apercu`}>Voir le résultat</a>{form.generate && !state.created.warning && <p role="status">Accueil composé. Relisez les textes, les photos et les autres pages avant de publier.</p>}{state.created.warning&&<p role="status">{state.created.warning}</p>}
        <a className={btnPrimary} href={`/admin/sites/${state.created.siteId}`}>Personnaliser mon site</a>
        <a className={btnGhost} href="/admin">Retour au tableau de bord</a>
      </div>
    </div>;
  }
  if (state.created) {
    const live = `${linkOrigin || window.location.origin}/s/${state.created.slug}`;
    return <div className="space-y-4 rounded-2xl border border-green-300 bg-green-50 p-6">
      <p className="text-xl font-bold text-green-900">🎉 {form.name} est en ligne</p>
      <div className="space-y-1"><span className={label}>Adresse disponible tout de suite</span>
        <a className="block break-all text-lg font-semibold text-green-900 underline" href={live} target="_blank" rel="noreferrer">{live}</a></div>
      <div className="space-y-1"><span className={label}>Sous-domaine du site</span>
        <p className="break-all text-sm text-green-900">{state.created.url}{domainReady ? '' : ' (actif dès que le domaine des sites est branché)'}</p></div>
      {state.created.expiresAt && <p className="text-sm text-green-900">Démo valable jusqu&apos;au {new Date(state.created.expiresAt).toLocaleDateString('fr-FR')}.</p>}
      <div className="flex flex-wrap gap-2">
        <a className={btnPrimary} href={`/admin/sites/${state.created.siteId}`}>Personnaliser le site</a>
        <CopyButton text={live} />
        <a className={btnGhost} href="/admin">Retour au tableau de bord</a>
      </div>
    </div>;
  }

  async function create() {
    setState({ ...state, busy: true, error: '' });
    if(form.generate && form.brief.trim().length<12) {
      setStep(1); setState({busy:false,error:'Décrivez votre activité en 12 caractères minimum.',created:null}); return;
    }
    const p = PALETTES[form.palette];
    const body = {
      preset: form.preset, shop:form.shop, brief:form.brief, generate:form.generate, name: form.name.trim(), kind: form.kind,
      colors: { primary: p.primary || undefined, accent: p.accent || undefined },
      expiresInDays: form.expiresInDays, accessCode: form.accessCode || undefined, prospectRef: form.prospectRef || undefined,
    };
    const res = await api<Created>('/api/platform/sites', { method: 'POST', body });
    setState(res.ok ? { busy: false, error: '', created: res.data } : { busy: false, error: res.error, created: null });
  }

  return <div>
    <Steps step={step} />
    {step === 0 && <div className="grid gap-3 sm:grid-cols-2">
      {presets.map((p) => <button key={p.id} type="button" onClick={() => { setForm({ ...form, preset: p.id }); setStep(1); }}
        className={`rounded-xl border-2 p-4 text-left transition hover:border-ugm-nuit ${form.preset === p.id ? 'border-ugm-nuit' : 'border-neutral-200'}`}>
        <div className="text-3xl">{METIERS[p.id]?.emoji || '🌐'}</div>
        <div className="mt-2 font-semibold">{p.label}</div>
        <p className="mt-1 text-sm text-neutral-600">{METIERS[p.id]?.text || ''}</p>
      </button>)}
    </div>}

    {step === 1 && <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (form.name.trim()) setStep(2); }}>
      <div><label className={label} htmlFor="nom">Nom du site</label>
        <input id="nom" autoFocus className={`${input} text-lg`} required maxLength={80} placeholder="Ex. Boulangerie Martin" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
       {selfServe&&<section className="space-y-3 rounded-xl border p-4">
        <h2 className={label}>Que souhaitez-vous faire ?</h2>
        <div className="grid gap-3 sm:grid-cols-2">{['Présenter mon activité','Vendre en ligne · test'].map((title,i)=><button type="button" className="rounded-lg border p-3 aria-pressed:bg-pink-100" key={title} aria-pressed={form.shop===!!i} onClick={()=>setForm({...form,shop:!!i})}>{title}</button>)}</div>
        <label className={label}>Activité, ville, services et clientèle
          <textarea className={input} required={form.generate} minLength={form.generate?12:undefined} value={form.brief} maxLength={1200} onChange={e=>setForm({...form,brief:e.target.value})} placeholder="Atelier de réparation de vélos à Antibes. Révisions et freins sur rendez-vous."/></label>
        <label className="block text-sm"><input type="checkbox" checked={form.generate} onChange={e=>setForm({...form,generate:e.target.checked})}/> <strong>Composer mon accueil avec Piklo IA</strong></label>
        <p className="text-sm text-neutral-600">Piklo prépare la présentation, les offres, les questions fréquentes et le référencement. Les photos et les autres pages du modèle restent à vérifier.</p>
        <p className="text-xs text-neutral-500">Si vous activez cette option, OpenAI reçoit le nom, votre description et le choix vitrine ou boutique. Ne saisissez aucune donnée confidentielle.</p>
      </section>}
      <div><span className={label}>Couleurs</span><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {PALETTES.map((p, i) => <button type="button" key={p.name} onClick={() => setForm({ ...form, palette: i })}
          className={`rounded-lg border-2 p-2 text-xs font-semibold ${form.palette === i ? 'border-ugm-nuit' : 'border-neutral-200'}`}>
          <div className="mb-1 h-8 rounded-md" style={{ background: p.primary ? `linear-gradient(90deg, ${p.primary} 65%, ${p.accent} 65%)` : 'repeating-linear-gradient(45deg,#eee 0 6px,#fff 6px 12px)' }} />{p.name}
        </button>)}
      </div></div>
      <div className="flex gap-2"><button type="button" className={btnGhost} onClick={() => setStep(0)}>← Métier</button><button className={btnPrimary}>Continuer →</button></div>
    </form>}

    {step === 2 && <div className="space-y-5">
      {selfServe ? <div className="rounded-xl border-2 border-ugm-nuit p-4">
        <div className="font-semibold">🔒 Brouillon privé</div>
        <p className="mt-1 text-sm text-neutral-600">Personne d&apos;autre que vous ne voit la page tant qu&apos;elle n&apos;est pas débloquée. Le prix s&apos;affiche avant tout paiement, au moment de « Débloquer et publier ».</p>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        {([['site', '🚀 Mettre en ligne maintenant', 'Site actif : formulaires reliés au CRM, publication immédiate.'], ['demo', '👀 Démo pour un prospect', 'Temporaire, non indexée, formulaires désactivés, code d\'accès possible.']] as const).map(([k, t, d]) =>
          <button key={k} type="button" onClick={() => setForm({ ...form, kind: k })} className={`rounded-xl border-2 p-4 text-left ${form.kind === k ? 'border-ugm-nuit' : 'border-neutral-200'}`}>
            <div className="font-semibold">{t}</div><p className="mt-1 text-sm text-neutral-600">{d}</p></button>)}
      </div>}
      {!selfServe && form.kind === 'demo' && <div className="grid gap-4 sm:grid-cols-3">
        <div><label className={label} htmlFor="duree">Durée (jours)</label><input id="duree" className={input} type="number" min={1} max={90} value={form.expiresInDays} onChange={(e) => setForm({ ...form, expiresInDays: Number(e.target.value) })} /></div>
        <div><label className={label} htmlFor="code">Code d&apos;accès (facultatif)</label><input id="code" className={input} maxLength={64} value={form.accessCode} onChange={(e) => setForm({ ...form, accessCode: e.target.value })} /></div>
        <div><label className={label} htmlFor="prospect">Fiche prospect CRM (privée)</label><input id="prospect" className={input} maxLength={120} value={form.prospectRef} onChange={(e) => setForm({ ...form, prospectRef: e.target.value })} /></div>
      </div>}
      <p className="text-sm text-neutral-600">Récapitulatif : <strong>{form.name}</strong> · {presets.find((p) => p.id === form.preset)?.label} · couleurs « {PALETTES[form.palette].name} ».</p>
      <Erreur>{state.error}</Erreur>
      <div className="flex gap-2"><button type="button" className={btnGhost} onClick={() => setStep(1)}>← Identité</button>
        <button className={btnPrimary} disabled={state.busy} onClick={create}>{state.busy ? form.generate ? 'Piklo IA compose votre accueil…' : 'Création…' : selfServe ? 'Créer mon brouillon' : form.kind === 'site' ? 'Créer et mettre en ligne' : 'Créer la démo'}</button></div>
    </div>}
  </div>;
}
