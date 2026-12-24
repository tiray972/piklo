'use client';
// Déblocage d'une landing en libre-service : offre (prix + contenu) avant paiement, départ vers le prestataire,
// attente de la confirmation par le webhook, puis lien public + « Copier le lien ».
import React, { useEffect, useState } from 'react';
import { api, btnGhost, btnPrimary, CopyButton, Erreur } from './client';

export interface BillingView {
  selfServe: boolean; owner: boolean; unlocked: boolean; unlockedAt: string | null; publishedVersion: number | null;
  agencyOffer?: { name: string; price: string } | null;
  offer: { amount: number; currency: string; name: string; includes: string[]; price: string } | null;
  payments: { ready: boolean; test: boolean | null; missing: string[] };
  lastPageOrder: { id: string; status: string; error?: string } | null;
  domainOrders: Array<{ id: string; status: string; domain?: string; amount: number; currency: string; error?: string; updatedAt: string }>;
  registrar: { ready: boolean; missing: string[] };
  publicUrl: string | null;
}

const ORDER_TEXT: Record<string, string> = {
  open: 'Paiement en cours chez le prestataire.', canceled: 'Paiement annulé : la page est restée privée.',
  expired: 'Paiement non terminé : la page est restée privée.', failed: 'Paiement refusé : la page est restée privée.',
};

export function LiveLink({ url }: { url: string }) {
  return <div className="space-y-2 rounded-xl border border-green-300 bg-green-50 p-4">
    <span className="block text-xs font-semibold uppercase tracking-wide text-green-900">Lien public de votre page</span>
    <a className="block break-all text-lg font-semibold text-green-900 underline" href={url} target="_blank" rel="noreferrer">{url}</a>
    <div className="flex flex-wrap gap-2"><CopyButton text={url}>Copier le lien</CopyButton><a className={btnGhost} href={url} target="_blank" rel="noreferrer">Ouvrir ↗</a></div>
  </div>;
}

export function UnlockPanel({ siteId, initial, back, orderId }: { siteId: string; initial: BillingView; back: 'retour' | 'annule' | null; orderId: string | null }) {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [waited, setWaited] = useState(0);
  const base = `/api/platform/sites/${siteId}/billing`;

  // Retour « annulé » : la session est fermée chez le prestataire, la page reste privée.
  useEffect(() => {
    if (back !== 'annule' || !orderId) return;
    void api<{ status: string }>(base, { method: 'POST', body: { action: 'cancel', orderId } }).then(() => api<BillingView>(base)).then((r) => { if (r.ok) setView(r.data); });
  }, [back, orderId, base]);

  // Retour « succès » : on attend la confirmation du serveur (webhook), sans rien débloquer côté navigateur.
  useEffect(() => {
    if (back !== 'retour' || view.unlocked || waited >= 40) return;
    const t = setTimeout(async () => {
      const r = await api<BillingView>(base);
      if (r.ok) setView(r.data);
      setWaited((w) => w + 1);
    }, 2500);
    return () => clearTimeout(t);
  }, [back, view.unlocked, waited, base]);

  async function pay() {
    setBusy(true); setError('');
    const r = await api<{ url: string }>(base, { method: 'POST', body: { action: 'page' } });
    if (!r.ok) { setBusy(false); return setError(r.error); }
    window.location.assign(r.data.url);
  }

  if (view.unlocked) return <div className="space-y-5">
    <p className="text-sm text-neutral-700">✓ Paiement confirmé{view.unlockedAt ? ` le ${new Date(view.unlockedAt).toLocaleDateString('fr-FR')}` : ''}. {view.publishedVersion ? `Votre site est en ligne (version ${view.publishedVersion}).` : 'Vérifiez puis publiez votre brouillon.'}
      Vous pouvez continuer à la modifier : « Publier » dans l&apos;éditeur met vos changements en ligne, sans repayer.</p>
    {view.publicUrl && <LiveLink url={view.publicUrl} />}
    <div className="flex flex-wrap gap-2">
      <a className={btnPrimary} href={`/admin/sites/${siteId}`}>Modifier ma page</a>
      <a className={btnGhost} href={`/admin/sites/${siteId}/reglages`}>Adresse et nom de domaine</a>
    </div>
  </div>;

  const pending = back === 'retour';
  return <div className="space-y-5">
    {pending && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
      {waited < 40 ? '⏳ Paiement transmis. Nous attendons la confirmation du prestataire de paiement pour publier votre page (quelques secondes)…'
        : 'La confirmation du paiement n\'est pas encore arrivée. Rechargez cette page dans un instant ; si vous avez été débité et que rien ne change, contactez-nous.'}</p>}
    {back === 'annule' && <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-800" role="status">Paiement annulé : rien n&apos;a été débité et votre page reste un brouillon privé.</p>}
    {!pending && view.lastPageOrder && ORDER_TEXT[view.lastPageOrder.status] && back !== 'annule' && <p className="text-sm text-neutral-600">Dernière tentative : {ORDER_TEXT[view.lastPageOrder.status]}</p>}

    <p className="text-sm text-neutral-700">{view.owner ? <>Votre page est un <strong>brouillon privé</strong> : vous pouvez la modifier et la prévisualiser, mais personne d&apos;autre ne la voit.</> : <>Cette page est un <strong>brouillon privé</strong> : elle n&apos;est visible que par son propriétaire et les personnes à qui il a donné accès.</>}</p>

    {view.offer ? <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ugm-nuit">{view.offer.name}</h2>
        <p><span className="text-3xl font-bold text-ugm-nuit">{view.offer.price}</span> <span className="text-sm text-neutral-600">paiement unique</span></p>
      </div>
      <div><p className="text-sm font-semibold">Ce que comprend le déblocage :</p>
        <ul className="mt-2 space-y-1 text-sm text-neutral-700">{view.offer.includes.map((t) => <li key={t}>✓ {t}</li>)}</ul></div>
      <p className="text-xs text-neutral-500">Le paiement débloque cette page uniquement. La page est publiée dès que le prestataire confirme le paiement ; s&apos;il échoue ou est annulé, elle reste privée.</p>
      {view.payments.test && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Mode test : aucun vrai paiement (carte de test Stripe 4242 4242 4242 4242).</p>}
      <Erreur>{error}</Erreur>
      {!view.owner ? <p className="text-sm text-neutral-600">Seul le propriétaire de cette page peut la débloquer.</p>
        : view.payments.ready ? <button className={btnPrimary} disabled={busy || pending && waited < 40} onClick={() => void pay()}>{busy ? 'Ouverture du paiement…' : `Payer ${view.offer.price} et publier`}</button>
        : <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Le paiement n&apos;est pas encore ouvert sur Piklo : rien ne peut être débité pour le moment.</p>}
    </section>
      : view.agencyOffer ? <section className="space-y-2 rounded-2xl border border-neutral-200 bg-white p-6"><h2 className="text-lg font-semibold text-ugm-nuit">{view.agencyOffer.name}</h2><p className="text-xl font-bold text-ugm-nuit">{view.agencyOffer.price}</p>
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Le paiement en ligne n&apos;est pas encore ouvert : rien ne peut être débité. Votre agence revient vers vous pour la mise en ligne.</p></section>
      : <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Le tarif des pages n&apos;est pas encore fixé : le déblocage est fermé pour le moment, rien ne peut être débité. Votre brouillon reste enregistré.</p>}
    <a className={btnGhost} href={`/admin/sites/${siteId}/apercu/`} target="_blank" rel="noreferrer">Prévisualiser ma page ↗</a>
  </div>;
}
