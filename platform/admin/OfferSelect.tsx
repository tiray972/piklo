'use client';
// Formule que le client paiera, choisie par l'agence : sur sa démo, ou sur la page d'un client pas encore payée.
import { useState } from 'react';
import { api, Erreur, input, label } from './client';
import { OFFERS, offerPrice, type Offer } from '../core/offers';

export function OfferSelect({ siteId, offers, initial, client = false }: { siteId: string; offers: Offer[]; initial: Offer | null; client?: boolean }) {
  const [offer, setOffer] = useState<Offer | null>(initial), [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <div className="rounded-md bg-neutral-50 p-3">
    <label className={label} htmlFor="demo-offer">Formule que le client paiera</label>
    <select id="demo-offer" className={`${input} w-full`} value={offer ?? ''} disabled={busy} onChange={async (e) => {
      const next = (e.target.value || null) as Offer | null;
      setBusy(true); setError('');
      const r = client ? await api<{ offer: Offer | null }>('/api/platform/client-offer', { method: 'POST', body: { siteId, offer: next } })
        : await api<{ offer: Offer | null }>(`/api/platform/sites/${siteId}`, { method: 'POST', body: { action: 'offer', offer: next } });
      setBusy(false);
      if (!r.ok) setError(r.error); else setOffer(r.data.offer);
    }}>
      <option value="">Au choix du client : formules Piklo (19, 39 ou 69 €/mois)</option>
      {offers.map((id) => <option key={id} value={id}>{OFFERS[id].label} : {offerPrice(id)}</option>)}
    </select>
    <p className="mt-1 text-xs text-neutral-600">Les offres « dès » (SEO, Ads, CRM, agent IA) et les options restent sur devis : envoyez plutôt le lien d&apos;estimation.</p>
    <Erreur>{error}</Erreur>
  </div>;
}
