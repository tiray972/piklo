'use client';
// Adresse d'une landing en libre-service, en trois choix : garder l'adresse Piklo, acheter un domaine chez Piklo
// (facultatif, payé à part ; fermé tant qu'aucun registrar n'est relié), connecter son propre domaine (DNS, vérification,
// HTTPS). L'adresse Piklo reste active tant qu'un domaine n'est pas vérifié.
import React, { useEffect, useState } from 'react';
import { api, btnGhost, btnPrimary, Erreur, input, label } from './client';
import { DomainsPanel, type DomainView } from './DomainsPanel';
import { LiveLink, type BillingView } from './UnlockPanel';

type Choice = 'piklo' | 'acheter' | 'connecter';
interface Quote { name: string; available: boolean; years: number; priceText: string; renewalText: string }

const ORDER_TEXT: Record<string, string> = {
  open: 'paiement en cours', paid: 'payé', canceled: 'paiement annulé (rien n\'a été débité)', expired: 'paiement non terminé',
  failed: 'échec', purchasing: 'paiement confirmé, achat en cours chez le registrar', purchased: 'acheté et connecté à la page', refunded: 'achat impossible : remboursé',
};

const CONTACT: Array<[string, string, string?]> = [
  ['firstName', 'Prénom'], ['lastName', 'Nom'], ['companyName', 'Société (facultatif)'], ['email', 'E-mail', 'email'], ['phone', 'Téléphone (+33…)', 'tel'],
  ['address1', 'Adresse'], ['zip', 'Code postal'], ['city', 'Ville'], ['state', 'Région'], ['country', 'Pays (FR, BE…)'],
];

function BuyDomain({ siteId, view, canAct, returned, canceledOrder }: { siteId: string; view: BillingView; canAct: boolean; returned: boolean; canceledOrder: string | null }) {
  const [orders, setOrders] = useState(view.domainOrders);
  const [wanted, setWanted] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [contact, setContact] = useState<Record<string, string>>({ country: 'FR' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [polls, setPolls] = useState(0);
  const base = `/api/platform/sites/${siteId}/billing`;

  // Retour « annulé » : la session de paiement est fermée, rien n'est acheté.
  useEffect(() => {
    if (!canceledOrder) return;
    void api(base, { method: 'POST', body: { action: 'cancel', orderId: canceledOrder } }).then(() => api<BillingView>(base)).then((r) => { if (r.ok) setOrders(r.data.domainOrders); });
  }, [canceledOrder, base]);

  // Retour du paiement : l'achat part quand le prestataire confirme (webhook) ; on suit l'état.
  useEffect(() => {
    if (!returned || polls >= 24 || orders.some((o) => ['purchased', 'refunded', 'failed'].includes(o.status) && Date.now() - Date.parse(o.updatedAt) < 600_000)) return;
    const t = setTimeout(async () => { const r = await api<BillingView>(base); if (r.ok) setOrders(r.data.domainOrders); setPolls((p) => p + 1); }, 5000);
    return () => clearTimeout(t);
  }, [returned, polls, orders, base]);

  if (!view.registrar.ready) return <div className="space-y-2 rounded-lg bg-neutral-50 p-4 text-sm text-neutral-700">
    <p className="font-semibold text-neutral-900">Pas encore disponible</p>
    <p>L&apos;achat de domaines n&apos;est pas encore relié à un registrar : aucun domaine ne peut être acheté ici, et rien ne vous sera débité.</p>
    <p>En attendant, achetez votre domaine chez un registraire (OVH, Gandi, IONOS…), puis choisissez « Connecter mon domaine ».</p>
  </div>;

  async function search(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setQuote(null);
    const r = await api<Quote>(base, { method: 'POST', body: { action: 'quote', domain: wanted } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setQuote(r.data);
  }
  async function buy(e: React.FormEvent) {
    e.preventDefault(); if (!quote) return;
    setBusy(true); setError('');
    const r = await api<{ url: string }>(base, { method: 'POST', body: { action: 'domain', domain: quote.name, contact } });
    if (!r.ok) { setBusy(false); return setError(r.error); }
    window.location.assign(r.data.url);
  }

  return <div className="space-y-4">
    {orders.length > 0 && <ul className="space-y-1 text-sm">{orders.map((o) => <li key={o.id}><strong>{o.domain}</strong> : {ORDER_TEXT[o.status] ?? o.status}{o.error ? ` — ${o.error}` : ''}</li>)}</ul>}
    {canAct && <form className="flex flex-wrap items-end gap-2" onSubmit={search}>
      <label className="min-w-[240px] flex-1"><span className={label}>Nom de domaine souhaité</span><input className={input} placeholder="mon-atelier.fr" value={wanted} onChange={(e) => setWanted(e.target.value)} /></label>
      <button className={btnGhost} disabled={busy || !wanted.trim()}>Vérifier la disponibilité</button>
    </form>}
    <Erreur>{error}</Erreur>
    {quote && (quote.available ? <form className="space-y-3 rounded-lg border border-neutral-200 p-4" onSubmit={buy}>
      <p className="text-sm"><strong>{quote.name}</strong> est disponible.</p>
      <p className="text-sm">Achat ({quote.years} an{quote.years > 1 ? 's' : ''}) : <strong>{quote.priceText}</strong> · Renouvellement : <strong>{quote.renewalText}</strong> par an ensuite.</p>
      <p className="text-xs text-neutral-500">Paiement séparé de celui de la page. Le domaine est acheté seulement après la confirmation du paiement, puis connecté à votre page ; si l&apos;achat échoue, vous êtes remboursé. Les coordonnées du titulaire sont exigées par les registres.</p>
      <div className="grid gap-2 sm:grid-cols-2">{CONTACT.map(([k, t, type]) => <label key={k}><span className={label}>{t}</span>
        <input className={input} type={type ?? 'text'} required={k !== 'companyName'} value={contact[k] ?? ''} onChange={(e) => setContact({ ...contact, [k]: e.target.value })} /></label>)}</div>
      <button className={btnPrimary} disabled={busy}>{busy ? 'Ouverture du paiement…' : `Payer ${quote.priceText} et acheter`}</button>
    </form> : <p className="text-sm text-neutral-700">{quote.name} n&apos;est pas disponible : essayez une autre extension ou un autre nom.</p>)}
  </div>;
}

export function AddressChoice({ siteId, view, domains, domainsAuto, canAct, returned, canceledOrder = null }: {
  siteId: string; view: BillingView; domains: DomainView[]; domainsAuto: boolean; canAct: boolean; returned: boolean; canceledOrder?: string | null;
}) {
  const own = domains.some((d) => d.kind === 'propre');
  const [choice, setChoice] = useState<Choice>(returned || canceledOrder || view.domainOrders.some((o) => o.status === 'purchasing') ? 'acheter' : own ? 'connecter' : 'piklo');
  if (!view.unlocked) return <section className="space-y-2 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Adresse de votre page</h2>
    <p className="text-sm text-neutral-600">Votre page est encore un brouillon privé. Débloquez-la pour la mettre en ligne sur son adresse Piklo ; vous pourrez ensuite lui connecter un nom de domaine.</p>
    <a className={btnPrimary} href={`/admin/sites/${siteId}/publier`}>🔓 Débloquer et publier</a>
  </section>;
  const options: Array<[Choice, string, string]> = [
    ['piklo', 'Garder mon adresse Piklo', 'Gratuit, déjà en ligne.'],
    ['acheter', 'Acheter un domaine chez Piklo', view.registrar.ready ? 'Recherche, prix, paiement séparé.' : 'Bientôt disponible.'],
    ['connecter', 'Connecter mon domaine', 'Un domaine que vous avez déjà.'],
  ];
  return <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Adresse de votre page</h2>
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Adresse de la page">
      {options.map(([k, t, d]) => <button key={k} type="button" role="radio" aria-checked={choice === k} onClick={() => setChoice(k)}
        className={`rounded-xl border-2 p-3 text-left ${choice === k ? 'border-ugm-nuit' : 'border-neutral-200'}`}>
        <span className="block font-semibold">{t}</span><span className="text-xs text-neutral-600">{d}</span></button>)}
    </div>
    {choice === 'piklo' && <div className="space-y-2">
      {view.publicUrl && <LiveLink url={view.publicUrl} />}
      <p className="text-sm text-neutral-600">Rien d&apos;autre à faire : cette adresse reste active. Même si vous connectez un domaine plus tard, elle continue de fonctionner pendant la vérification.</p>
    </div>}
    {choice === 'acheter' && <BuyDomain siteId={siteId} view={view} canAct={canAct} returned={returned} canceledOrder={canceledOrder} />}
    {choice === 'connecter' && <DomainsPanel siteId={siteId} initial={domains} canPublish={canAct} auto={domainsAuto} selfServe />}
  </section>;
}
