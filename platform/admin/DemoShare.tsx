'use client';
// Lien d'une démo à envoyer au prospect : adresse publique (jamais l'aperçu de l'admin, réservé aux connectés), code
// d'accès glissé dans le lien, message prêt à copier ; changer ou retirer le code, prolonger la démo.
import { useState } from 'react';
import { api, btnGhost, btnPrimary, CopyButton, input, label } from './client';
import { demoShareMessage, demoShareUrl } from '../core/demo-link';
import { OFFERS, OFFER_IDS, offerPrice, type Offer } from '../core/offers';

type Demo = { expiresAt: string; expired: boolean; accessCode: boolean; code: string | null; checkout: boolean };

export function DemoShare({ siteId, name, publicUrl, demo, canEdit, isAgency, offer: initialOffer = null }: { siteId: string; name: string; publicUrl: string; demo: Demo; canEdit: boolean; isAgency: boolean; offer?: Offer | null }) {
  const [state, setState] = useState(demo);
  const [offer, setOffer] = useState<Offer | null>(initialOffer);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(demo.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const unreadable = state.accessCode && !state.code;
  const link = demoShareUrl(publicUrl, state.code);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setError('');
    const r = await api<{ expiresAt: string; accessCode: boolean; code: string | null; checkout: boolean }>(`/api/platform/sites/${siteId}`, { method: 'POST', body: { action: 'demo', ...body } });
    setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    setState({ ...state, ...r.data, expired: Date.parse(r.data.expiresAt) <= Date.now() });
    return true;
  };
  return <section className="rounded-lg border border-ugm-violet/40 bg-white p-4 text-sm" aria-labelledby="demo-share">
    <h2 id="demo-share" className="text-base font-semibold">Lien à envoyer au prospect</h2>
    <p className="mt-1 text-neutral-600">Envoyez ce lien, pas les boutons « Aperçu » de l&apos;éditeur : l&apos;aperçu est réservé à votre compte et n&apos;affiche rien à un visiteur.
      {state.expired ? <strong className="text-red-700"> Démo expirée : prolongez-la pour qu&apos;elle s&apos;affiche de nouveau.</strong> : <> Visible jusqu&apos;au {new Date(state.expiresAt).toLocaleDateString('fr-FR')}.</>}</p>
    <p className="mt-3 break-all rounded-md bg-neutral-100 px-3 py-2 font-mono text-xs">{link}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      <CopyButton text={link}>{state.code ? 'Copier le lien (code inclus)' : 'Copier le lien'}</CopyButton>
      <CopyButton text={demoShareMessage({ name, url: publicUrl, code: state.code, expiresAt: state.expiresAt })}>Copier un message prêt à envoyer</CopyButton>
      <a className={btnGhost} href={link} target="_blank" rel="noreferrer">Ouvrir comme le prospect ↗</a>
    </div>
    <p className="mt-3 text-neutral-700">
      {state.code ? <>Code d&apos;accès : <strong className="font-mono">{state.code}</strong> (déjà dans le lien : le prospect n&apos;a rien à saisir).</>
        : unreadable ? <>Un code d&apos;accès protège cette démo, mais il a été créé avant le 17/12/2026 et ne peut pas être relu : définissez-en un nouveau pour l&apos;envoyer.</>
        : <>Aucun code : toute personne qui a le lien voit la maquette (page non indexée par les moteurs de recherche).</>}
    </p>
    {canEdit && <div className="mt-3 space-y-2">
      {editing ? <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ code: draft })) setEditing(false); }}>
        <div><label className={label} htmlFor="demo-code">Nouveau code (3 à 64 caractères)</label>
          <input id="demo-code" className={`${input} w-56`} value={draft} minLength={3} maxLength={64} autoComplete="off" onChange={(e) => setDraft(e.target.value)} /></div>
        <button className={btnPrimary} disabled={busy || draft.trim().length < 3}>Enregistrer le code</button>
        <button type="button" className={btnGhost} onClick={() => setEditing(false)}>Annuler</button>
      </form> : <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} disabled={busy} onClick={() => { setDraft(state.code ?? ''); setEditing(true); }}>{state.accessCode ? 'Changer le code' : 'Protéger par un code'}</button>
        {state.accessCode && <button type="button" className={btnGhost} disabled={busy} onClick={() => void send({ code: null })}>Retirer le code</button>}
        <button type="button" className={btnGhost} disabled={busy} onClick={() => void send({ extendDays: 14 })}>Prolonger de 14 jours</button>
      </div>}
      {isAgency && <label className="flex items-start gap-2 rounded-md bg-neutral-50 p-3">
        <input type="checkbox" className="mt-1" checked={state.checkout} disabled={busy} onChange={(e) => void send({ checkout: e.target.checked })} />
        <span><strong>Paiement en ligne</strong> : la démo affiche « Mettre ce site en ligne ». Le prospect crée son compte, la page passe à son nom (vous gardez l&apos;accès « Modifier et publier »), puis il paie la formule ci-dessous et elle est en ligne, sans action de votre part. Paiement encaissé par Nexus.</span>
      </label>}
      {isAgency && <div className="rounded-md bg-neutral-50 p-3">
        <label className={label} htmlFor="demo-offer">Formule que le client paiera</label>
        <select id="demo-offer" className={`${input} w-full`} value={offer ?? ''} disabled={busy} onChange={async (e) => {
          const next = (e.target.value || null) as Offer | null;
          setBusy(true); setError('');
          const r = await api<{ offer: Offer | null }>(`/api/platform/sites/${siteId}`, { method: 'POST', body: { action: 'offer', offer: next } });
          setBusy(false);
          if (!r.ok) setError(r.error); else setOffer(r.data.offer);
        }}>
          <option value="">Au choix du client : formules Piklo (19, 39 ou 69 €/mois)</option>
          {OFFER_IDS.map((id) => <option key={id} value={id}>{OFFERS[id].label} : {offerPrice(id)}</option>)}
        </select>
        <p className="mt-1 text-xs text-neutral-600">Grille du 17/12/2026. Les offres « dès » (SEO, Ads, CRM, agent IA) et les options restent sur devis : envoyez plutôt le lien d&apos;estimation.</p>
      </div>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>}
  </section>;
}
