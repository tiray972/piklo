/**
 * « Abonnement et modules » : le même écran dans le CRM, SimplyMeet, le Mailer et Piklo.
 *
 * FICHIER COMMUN, À GARDER IDENTIQUE dans les quatre dépôts (référence : CRM, components/settings/SubscriptionPanel.tsx).
 * Il n'a aucune dépendance hors React et ne décide de rien : droits, prix, textes et actions viennent de Nexus Core
 * (/api/billing/*). L'application fournit seulement `api`, qui ajoute la session et rend le champ `data` de la réponse.
 */
import React, { useEffect, useRef, useState } from 'react';

export type PanelApi = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type Key = 'crm' | 'booking' | 'newsletter' | 'site_builder';
interface ModuleRight { key: Key; name: string; label: string; reason: string; state: string; enabled: boolean; covered: boolean; until: string | null; monthly: number | null; trialDays?: number | null; trialEnd?: string | null; actions: string[] }
interface Subscription { id: string; status: string; monthly: number; currency: string; interval: string; until: string | null; cancelAtPeriodEnd: boolean; workspace: boolean; trialEnd?: string | null; alsoInSite?: string[]; modules: { key: Key; name: string; endsAt: string | null }[] }
interface Pack { id: string; name: string; monthly: number; setup: number | null; modules: Key[]; choice: { count: number; from: Key[] } | null }
interface Offer { names: string[]; until: string | null; already: boolean }
interface Overview {
  workspace: { id: string; name: string }; payer: boolean; protected: boolean; salesOpen: boolean; sites: number; hasPayments: boolean; currency: string; interval: string;
  /** Un code gratuit peut servir dans cet espace. */
  codes?: boolean;
  modules: ModuleRight[]; subscriptions: Subscription[]; packs: Pack[]; newWorkspace: { needsQuote: boolean; available: boolean; monthly: number | null };
}
interface Quote {
  id: string; fingerprint: string; name: string | null; lines: { kind: string; ref: string; name: string; amount: number; recurring: boolean; covered?: boolean }[];
  dueNow: number; trial?: { days: number; endsAt: string } | null; recurring: number; currentRecurring: number; newRecurring: number; currency: string; interval: string; terms: string; conditionsUrl?: string | null; state?: string; workspaceId?: string | null;
}
interface Invoice { id: string; number: string | null; date: string; total: number; currency: string; status: string; url: string | null }

export interface SubscriptionPanelProps {
  api: PanelApi;
  /** Espace affiché. Quand il change, l'écran repart de zéro : aucune réponse en retard de l'ancien espace ne s'affiche. */
  workspaceId: string | null;
  /** Adresse d'ouverture de chaque application ; celle où l'on se trouve n'en a pas. `site_builder` sert aussi à voir les formules. */
  links?: Partial<Record<Key, string>>;
  accent?: string;
  /** Un droit a changé : l'application recharge sa session. */
  onChanged?: () => void;
  /** Titre affiché par l'application elle-même. */
  hideTitle?: boolean;
}

const CSS = `
.nx-sub{--nx:var(--nx-accent,#4338ca);color:#1f2328;font-size:14px;line-height:1.5;max-width:720px;display:grid;gap:20px;text-align:left}
.nx-sub *{box-sizing:border-box}.nx-sub h2,.nx-sub h3,.nx-sub p,.nx-sub ul,.nx-sub dl,.nx-sub dd{margin:0;padding:0}.nx-sub ul{list-style:none}
.nx-sub h2{font-size:20px;font-weight:700;line-height:1.3}.nx-sub h3{font-size:15px;font-weight:650}
.nx-soft{color:#59636e}.nx-list{border:1px solid #d9dee3;border-radius:10px;background:#fff;overflow:hidden}
.nx-row{padding:14px 16px;border-top:1px solid #e8ebee}.nx-row:first-child{border-top:0}
.nx-head{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}.nx-main{flex:1 1 260px;min-width:0}
.nx-name{font-weight:650}.nx-tag{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:6px;background:#eef1f4;font-size:12.5px;font-weight:550;white-space:nowrap}
.nx-tag[data-on=true]{background:#e2f3e7;color:#14532d}.nx-acts{display:flex;gap:8px;flex-wrap:wrap}
.nx-btn{font:inherit;font-weight:600;min-height:38px;padding:7px 14px;border-radius:8px;border:1px solid #c9d0d6;background:#fff;color:#1f2328;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.nx-btn:hover{background:#f4f6f8}.nx-btn:disabled{opacity:.5;cursor:default}.nx-btn:focus-visible,.nx-in:focus-visible{outline:2px solid var(--nx);outline-offset:2px}
.nx-btn[data-main=true]{background:var(--nx);border-color:var(--nx);color:#fff}.nx-btn[data-main=true]:hover{filter:brightness(.93)}
.nx-link{font:inherit;font-weight:600;border:0;background:none;padding:6px 0;color:var(--nx);cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nx-sub .nx-msg{padding:10px 14px;border-radius:8px;border:1px solid #f0c9c9;background:#fdf1f1;color:#7f1d1d}.nx-sub .nx-msg[data-ok=true]{border-color:#bfe0c9;background:#effaf2;color:#14532d}
.nx-box{margin-top:12px;padding:14px;border-radius:8px;background:#f5f7f9;display:grid;gap:12px}
.nx-sum{display:grid;gap:6px}.nx-sum>div{display:flex;justify-content:space-between;gap:16px}.nx-sum dd{font-variant-numeric:tabular-nums;white-space:nowrap}.nx-total{border-top:1px solid #d9dee3;padding-top:8px;font-weight:650}
.nx-in{font:inherit;width:100%;max-width:340px;min-height:38px;padding:7px 11px;border:1px solid #c9d0d6;border-radius:8px;background:#fff;color:inherit;display:block;margin-top:4px}
@media(max-width:480px){.nx-acts,.nx-acts .nx-btn{width:100%;justify-content:center}}
`;
const money = (cents: number, currency = 'eur') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
const per = (interval: string) => (interval === 'year' ? 'par an' : 'par mois');
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const text = (e: unknown) => (e instanceof Error && e.message ? e.message : 'La demande n\'a pas abouti. Réessayez.');
const INVOICE: Record<string, string> = { paid: 'Payée', open: 'À payer', void: 'Annulée', uncollectible: 'Impayée' };

/** Lien d'un code gratuit (`?offre=CODE`) : gardé dans l'onglet le temps de se connecter ou de créer un compte, puis effacé de l'adresse. */
const OFFER = 'nx_offre';
const store = () => { try { return window.sessionStorage; } catch { return null; } };
if (typeof window !== 'undefined') {
  const url = new URL(window.location.href), code = url.searchParams.get('offre');
  if (code !== null) {
    if (/^[A-Za-z0-9-]{4,40}$/.test(code)) store()?.setItem(OFFER, code.toUpperCase());
    url.searchParams.delete('offre'); window.history.replaceState(window.history.state, '', url.toString());
  }
}
export const pendingOffer = (): string | null => (typeof window === 'undefined' ? null : store()?.getItem(OFFER) ?? null);
/** Rappel affiché sur l'écran de connexion quand on arrive par un lien de code gratuit. */
export function OfferNotice() {
  const [code] = useState(pendingOffer);
  return code ? <p role="status" style={{ margin: '0 0 16px', padding: '10px 14px', borderRadius: 8, border: '1px solid #bfe0c9', background: '#effaf2', color: '#14532d', fontSize: 14, lineHeight: 1.5, textAlign: 'left' }}>Votre code <strong>{code}</strong> est prêt. Connectez-vous ou créez un compte pour l&apos;utiliser. Aucune carte n&apos;est demandée.</p> : null;
}

export function SubscriptionPanel({ workspaceId, ...props }: SubscriptionPanelProps) {
  if (!workspaceId) return <p>Choisissez un espace pour voir son abonnement.</p>;
  return <Panel key={workspaceId} workspaceId={workspaceId} {...props} />;
}

const fetchRights = async (api: PanelApi, id: string) => {
  const next = await api<Overview>(`/api/billing/rights?workspaceId=${encodeURIComponent(id)}`);
  if (next.workspace.id !== id) throw new Error('La réponse ne correspond pas à cet espace. Rechargez la page.');
  return next;
};
interface Message { ok: boolean; text: string }
interface Back { result: string; id: string }
/** L'application peut démonter cet écran quand elle recharge sa session : le retour de paiement et le dernier message n'y sont pas perdus. */
const kept: { back: Back | null; message: (Message & { workspaceId: string; at: number }) | null } = { back: null, message: null };
const recall = (workspaceId: string): Message | null => (kept.message && kept.message.workspaceId === workspaceId && Date.now() - kept.message.at < 15_000 ? kept.message : null);
/** Retour de la page de paiement : ?billing=success|cancelled&quote=… */
function readReturn(): Back | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search), result = q.get('billing'), id = q.get('quote');
  return result && id ? { result, id } : kept.back;
}

// `key` est déclarée : le CRM n'installe pas les types de React.
function Panel({ api, workspaceId, links = {}, accent, onChanged, hideTitle }: SubscriptionPanelProps & { workspaceId: string; key?: string }) {
  const [back] = useState(readReturn);
  const [data, setData] = useState<Overview | null>(null);
  const [quote, setQuote] = useState<{ at: string; value: Quote } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [message, setMessage] = useState<Message | null>(() => (back?.result === 'success' ? { ok: true, text: 'Vérification du paiement…' } : recall(workspaceId)));
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [offer, setOffer] = useState<string | null>(pendingOffer), [linked, setLinked] = useState(() => !!pendingOffer());
  const [picks, setPicks] = useState<Record<string, Key[]>>({});
  const mounted = useRef(false);
  const say = (m: Message | null) => { kept.message = m && { ...m, workspaceId, at: Date.now() }; if (mounted.current) setMessage(m); };
  const load = async (id: string) => { const next = await fetchRights(api, id); if (mounted.current) setData(next); };

  useEffect(() => {
    mounted.current = true;
    let on = true;
    fetchRights(api, workspaceId).then((next) => { if (on) setData(next); }).catch((e) => { if (on) setMessage({ ok: false, text: text(e) }); });
    return () => { on = false; mounted.current = false; };
  }, [api, workspaceId]);

  // Retour de paiement : l'adresse ne prouve rien, on attend la confirmation du serveur.
  useEffect(() => {
    if (!back) return;
    kept.back = back;
    const url = new URL(window.location.href);
    url.searchParams.delete('billing'); url.searchParams.delete('quote'); window.history.replaceState(window.history.state, '', url.toString());
    let on = true;
    const path = `/api/billing/quotes?id=${encodeURIComponent(back.id)}`;
    (async () => {
      if (back.result !== 'success') {
        await api(path, { method: 'DELETE' }).catch(() => undefined);
        kept.back = null;
        if (on) say({ ok: false, text: 'Paiement abandonné. Rien n\'a été prélevé et rien n\'a changé.' });
        return;
      }
      for (let i = 0; i < 6 && on; i++) {
        const q = await api<Quote>(path).catch(() => null);
        if (!on) return;
        if (q?.state === 'paid') {
          kept.back = null;
          say({ ok: true, text: q.name ? `L'espace « ${q.name} » est créé. Vous pouvez le choisir dans la liste de vos espaces.` : q.trial ? `Votre essai a commencé. Rien n'est prélevé avant le ${day(q.trial.endsAt)}.` : 'Paiement confirmé. Vos applications sont ouvertes.' });
          const next = await fetchRights(api, workspaceId).catch(() => null);
          if (on && next) setData(next);
          onChanged?.();
          return;
        }
        await new Promise((ok) => setTimeout(ok, 2000));
      }
      if (!on) return;
      kept.back = null;
      say({ ok: false, text: 'Le paiement est encore en cours de confirmation. Rechargez cette page dans quelques minutes : inutile de payer à nouveau.' });
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois, au retour de Stripe
  }, []);

  /** Exécute une action pour l'espace affiché ; si l'on change d'espace entre-temps, son résultat est ignoré. */
  const run = async (key: string, job: (id: string, still: () => boolean) => Promise<string | void>) => {
    const id = workspaceId, still = () => mounted.current;
    setBusy(key); say(null);
    try { const ok = await job(id, still); if (ok) say({ ok: true, text: ok }); }
    catch (e) { if (still()) say({ ok: false, text: text(e) }); }
    finally { if (still()) setBusy(null); }
  };
  const ask = (at: string, body: Record<string, unknown>) => run(at, async (id, still) => {
    const value = await api<Quote>('/api/billing/quotes', { method: 'POST', body: { ...(body.newWorkspace ? {} : { workspaceId: id }), ...body } });
    if (still()) setQuote({ at, value });
  });
  const confirm = (q: Quote) => run('confirm', async (_id, still) => {
    const { url } = await api<{ url: string }>('/api/billing/quotes/confirm', { method: 'POST', body: { id: q.id, fingerprint: q.fingerprint, returnUrl: window.location.href } });
    if (still()) window.location.assign(url);
  });
  const toggle = (m: ModuleRight, enabled: boolean) => run(m.key, async (id) => {
    await api(`/api/workspace/modules?workspaceId=${encodeURIComponent(id)}`, { method: 'PATCH', body: { modules: { [m.key]: { enabled } } } });
    setAsking(null); await load(id);
    say({ ok: true, text: enabled ? `${m.name} est activé.` : `${m.name} est désactivé. Les données sont conservées.` });
    onChanged?.();
  });
  const manage = (s: Subscription, action: 'end' | 'resume', module?: Key) => run(`${s.id}:${module ?? ''}`, async (id, still) => {
    const next = await api<Overview>('/api/billing/subscription', { method: 'POST', body: { workspaceId: id, subscriptionId: s.id, action, ...(module && { module }) } });
    if (still()) { setData(next); setAsking(null); }
    return action === 'end' && s.trialEnd ? 'C\'est noté. Rien ne sera prélevé, et l\'accès reste ouvert jusqu\'à la fin de l\'essai.' : action === 'end' ? 'C\'est noté. L\'accès reste ouvert jusqu\'à la fin de la période payée.' : 'L\'abonnement continue.';
  });

  const quoteBox = (at: string) => quote?.at === at && (
    <div className="nx-box" role="group" aria-label="Nouveau total">
      <dl className="nx-sum">
        {quote.value.lines.map((l) => <div key={`${l.kind}${l.ref}`}><dt>{l.name}{l.recurring ? '' : ' (une seule fois)'}</dt><dd>{l.covered || !l.amount ? 'Compris' : money(l.amount, quote.value.currency)}</dd></div>)}
        <div className="nx-total"><dt>À payer maintenant</dt><dd>{money(quote.value.dueNow, quote.value.currency)}</dd></div>
        <div><dt>{quote.value.trial ? `À partir du ${day(quote.value.trial.endsAt)}` : 'Ensuite'}</dt><dd>{money(quote.value.recurring, quote.value.currency)} {per(quote.value.interval)}</dd></div>
        {quote.value.currentRecurring > 0 && <div><dt>Nouveau total pour cet espace</dt><dd>{money(quote.value.newRecurring, quote.value.currency)} {per(quote.value.interval)}</dd></div>}
      </dl>
      <p className="nx-soft">{quote.value.terms}{quote.value.conditionsUrl && <> En confirmant, vous acceptez les <a className="nx-link" href={quote.value.conditionsUrl} target="_blank" rel="noreferrer">conditions tarifaires</a>.</>}</p>
      <div className="nx-acts"><button type="button" className="nx-btn" data-main="true" disabled={busy !== null} onClick={() => confirm(quote.value)}>{busy === 'confirm' ? 'Ouverture du paiement…' : quote.value.trial ? `Commencer l'essai de ${quote.value.trial.days} jours` : 'Confirmer et payer'}</button><button type="button" className="nx-btn" disabled={busy !== null} onClick={() => setQuote(null)}>Annuler</button></div>
    </div>
  );
  const redeem = () => run('offer', async (id) => {
    const forget = () => { store()?.removeItem(OFFER); if (mounted.current) { setOffer(null); setLinked(false); } };
    const r = await api<Offer>('/api/billing/codes', { method: 'POST', body: { workspaceId: id, code: offer } });
    forget(); await load(id);
    say({ ok: true, text: `${r.names.join(' et ')} : accès offert${r.until ? ` jusqu'au ${day(r.until)}` : ''}. Aucune carte n'est demandée et rien ne sera prélevé.` });
    onChanged?.();
  });
  const drop = () => { store()?.removeItem(OFFER); setOffer(null); setLinked(false); };
  const offerBox = data?.payer && (offer === null
    ? data.codes && <div><button type="button" className="nx-link" onClick={() => setOffer('')}>J&apos;ai un code</button></div>
    : <form className="nx-box" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); redeem(); }}><label>Code gratuit<input className="nx-in" required maxLength={40} autoCapitalize="characters" autoComplete="off" value={offer} onChange={(e) => setOffer(e.target.value)} /></label>
      <p className="nx-soft">Le code ouvre des applications dans l&apos;espace « {data.workspace.name || 'sans nom'} ». Aucune carte n&apos;est demandée.</p>
      <div className="nx-acts"><button className="nx-btn" data-main="true" disabled={busy !== null || !offer.trim()}>{busy === 'offer' ? 'Vérification…' : 'Utiliser ce code'}</button><button type="button" className="nx-btn" disabled={busy !== null} onClick={drop}>Annuler</button></div></form>);
  const totals = ['month', 'year'].map((i) => { const due = data?.subscriptions.filter((s) => !s.cancelAtPeriodEnd && !s.trialEnd && (s.interval === 'year' ? 'year' : 'month') === i) ?? []; return { i, sum: due.reduce((t, s) => t + s.monthly, 0), currency: due[0]?.currency ?? 'eur' }; }).filter((t) => t.sum > 0);

  return (
    <section className="nx-sub" style={accent ? ({ '--nx-accent': accent } as React.CSSProperties) : undefined} aria-busy={!data && !message}>
      <style>{CSS}</style>
      <header>
        {!hideTitle && <h2>Abonnement et modules</h2>}
        {data && <p className="nx-soft">Espace « {data.workspace.name || 'sans nom'} ». {data.protected && !data.subscriptions.length
          ? 'Cet espace garde ses accès actuels, sans paiement.'
          : data.payer ? (totals.length ? `Vous payez ${totals.map((t) => `${money(t.sum, t.currency)} ${per(t.i)}`).join(' et ')} pour cet espace.` : data.subscriptions.some((s) => s.trialEnd) ? 'Essai en cours : rien n\'est prélevé pour le moment.' : data.sites ? 'L\'abonnement de votre site se gère dans Piklo.' : 'Vous ne payez rien pour cet espace.')
            : 'L\'abonnement est géré par une autre personne de l\'équipe.'}</p>}
      </header>
      {message && <p className="nx-msg" data-ok={message.ok} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
      {!data && !message && <p className="nx-soft">Chargement de l&apos;abonnement…</p>}
      {!data && message && !message.ok && <div><button type="button" className="nx-btn" onClick={() => run('load', (id) => load(id))}>Réessayer</button></div>}

      {linked && offerBox}
      {linked && data && !data.payer && <p className="nx-soft">Votre code {offer} ne peut être utilisé que par la personne qui gère l&apos;abonnement de cet espace. Choisissez un espace que vous gérez, ou transmettez-lui le code. <button type="button" className="nx-link" onClick={drop}>Masquer</button></p>}
      {data && <ul className="nx-list">{data.modules.map((m) => {
        const can = (a: string) => m.actions.includes(a), wait = busy === m.key;
        return (
          <li key={m.key} className="nx-row">
            <div className="nx-head">
              <div className="nx-main"><p><span className="nx-name">{m.name}</span><span className="nx-tag" data-on={m.enabled}>{m.label}</span></p>
                <p className="nx-soft">{m.reason}{m.trialEnd && !m.until && ` Premier paiement le ${day(m.trialEnd)}.`}{m.monthly !== null && ` ${money(m.monthly, data.currency)} ${per(data.interval)}.`}{m.until && (m.state === 'demo' ? ` Jusqu'au ${day(m.until)}. Rien ne sera prélevé à la fin.` : ` Accès ouvert jusqu'au ${day(m.until)}, sauf si vous reprenez l'abonnement.`)}</p></div>
              <div className="nx-acts">
                {can('open') && links[m.key] && <a className="nx-btn" href={links[m.key]} target="_blank" rel="noreferrer">Ouvrir</a>}
                {can('enable') && <button type="button" className="nx-btn" disabled={busy !== null} onClick={() => toggle(m, true)}>{wait ? 'Activation…' : 'Activer'}</button>}
                {can('buy') && quote?.at !== m.key && <button type="button" className="nx-btn" data-main="true" disabled={busy !== null} onClick={() => ask(m.key, { modules: [m.key] })}>{wait ? 'Calcul…' : m.trialDays ? `Essayer ${m.trialDays} jours` : 'Voir le nouveau total'}</button>}
                {can('request') && <button type="button" className="nx-btn" disabled={busy !== null} onClick={() => run(m.key, async (id) => { const r = await api<{ already: boolean }>('/api/billing/requests', { method: 'POST', body: { workspaceId: id, module: m.key } }); return r.already ? 'Votre demande a déjà été envoyée aujourd\'hui.' : 'Votre demande est envoyée à la personne responsable.'; })}>{wait ? 'Envoi…' : 'Demander l\'accès'}</button>}
                {can('see_formulas') && links.site_builder && <a className="nx-btn" href={links.site_builder} target="_blank" rel="noreferrer">Voir les formules</a>}
                {can('disable') && asking !== m.key && <button type="button" className="nx-link" disabled={busy !== null} onClick={() => setAsking(m.key)}>Désactiver</button>}
              </div>
            </div>
            {asking === m.key && <div className="nx-box"><p>{m.name} sera fermé pour toute l&apos;équipe. Les données sont conservées{m.state === 'subscription' ? ' et l\'abonnement continue : pour ne plus payer, retirez-le plus bas' : ', et vous pourrez le réactiver'}.</p><div className="nx-acts"><button type="button" className="nx-btn" disabled={busy !== null} onClick={() => toggle(m, false)}>{wait ? 'Fermeture…' : `Désactiver ${m.name}`}</button><button type="button" className="nx-btn" onClick={() => setAsking(null)}>Garder</button></div></div>}
            {quoteBox(m.key)}
          </li>
        );
      })}</ul>}

      {!linked && offerBox}
      {data && data.packs.length > 0 && <div><h3>Packs</h3><ul className="nx-list" style={{ marginTop: 8 }}>{data.packs.map((p) => {
        const nameOf = (k: Key) => data.modules.find((m) => m.key === k)?.name ?? k, chosen = picks[p.id] ?? [], at = `pack:${p.id}`;
        return <li key={p.id} className="nx-row"><div className="nx-head"><div className="nx-main"><p className="nx-name">{p.name}, {money(p.monthly, data.currency)} {per(data.interval)}</p>
          <p className="nx-soft">{p.modules.length > 0 && `Comprend ${p.modules.map(nameOf).join(', ')}. `}{p.choice && `${p.choice.count} application${p.choice.count > 1 ? 's' : ''} au choix. `}{p.setup ? `Mise en place : ${money(p.setup, data.currency)}, une seule fois.` : ''}</p>
          {p.choice && <div className="nx-acts" style={{ marginTop: 8 }}>{p.choice.from.map((k) => <label key={k}><input type="checkbox" checked={chosen.includes(k)} disabled={!chosen.includes(k) && chosen.length >= p.choice!.count} onChange={(e) => { setQuote(null); setPicks({ ...picks, [p.id]: e.target.checked ? [...chosen, k] : chosen.filter((x) => x !== k) }); }} /> {nameOf(k)}</label>)}</div>}</div>
          <button type="button" className="nx-btn" disabled={busy !== null || (!!p.choice && chosen.length < p.choice.count)} onClick={() => ask(at, { pack: p.id, modules: chosen })}>{busy === at ? 'Calcul…' : 'Voir le nouveau total'}</button></div>{quoteBox(at)}</li>;
      })}</ul></div>}

      {data && data.subscriptions.length > 0 && <div><h3>Ce que vous payez</h3><ul className="nx-list" style={{ marginTop: 8 }}>{data.subscriptions.map((s) => (
        <li key={s.id} className="nx-row">
          <div className="nx-head"><div className="nx-main"><p className="nx-name">{[...(s.workspace ? ['Espace supplémentaire'] : []), ...s.modules.map((m) => m.name)].join(', ')} : {money(s.monthly, s.currency)} {per(s.interval)}</p>
            <p className="nx-soft">{s.cancelAtPeriodEnd ? `S'arrête le ${day(s.until)}. Les données sont conservées.` : s.status === 'past_due' ? 'Le dernier paiement a été refusé. Mettez votre carte à jour pour garder l\'accès.' : s.trialEnd ? `Essai gratuit. Premier paiement le ${day(s.trialEnd)}.` : `Prochain paiement le ${day(s.until)}.`}</p></div>
            {s.cancelAtPeriodEnd ? <button type="button" className="nx-btn" disabled={busy !== null} onClick={() => manage(s, 'resume')}>Reprendre</button> : <button type="button" className="nx-link" disabled={busy !== null} onClick={() => setAsking(s.id)}>Arrêter</button>}</div>
          {!!s.alsoInSite?.length && <p className="nx-soft" style={{ marginTop: 8 }}><strong>Déjà compris dans la formule de votre site : {s.alsoInSite.join(', ')}.</strong> Vous pouvez arrêter ce paiement sans perdre l&apos;accès.</p>}
          {asking === s.id && <div className="nx-box"><p>L&apos;accès reste ouvert jusqu&apos;au {day(s.until)}, puis {s.workspace ? 'les applications de cet espace se ferment' : 'se ferme'}. {s.trialEnd ? 'Rien ne sera prélevé. ' : ''}Aucune donnée n&apos;est supprimée.</p><div className="nx-acts"><button type="button" className="nx-btn" disabled={busy !== null} onClick={() => manage(s, 'end')}>Arrêter l&apos;abonnement</button><button type="button" className="nx-btn" onClick={() => setAsking(null)}>Garder</button></div></div>}
          {!s.cancelAtPeriodEnd && (s.modules.length > 1 || s.modules.some((m) => m.endsAt)) && <ul style={{ marginTop: 8 }}>{s.modules.map((m) => <li key={m.key} className="nx-head"><span>{m.name}{m.endsAt && `, jusqu'au ${day(m.endsAt)}`}</span>{m.endsAt ? <button type="button" className="nx-link" disabled={busy !== null} onClick={() => manage(s, 'resume', m.key)}>Garder {m.name}</button> : !(s.workspace && m.key === 'crm') && <button type="button" className="nx-link" disabled={busy !== null} onClick={() => manage(s, 'end', m.key)}>Retirer à la fin de la période</button>}</li>)}</ul>}
        </li>))}</ul></div>}

      {data?.hasPayments && <div>{invoices === null
        ? <button type="button" className="nx-link" disabled={busy !== null} onClick={() => run('invoices', async (id, still) => { const r = await api<{ invoices: Invoice[] }>(`/api/billing/invoices?workspaceId=${encodeURIComponent(id)}`); if (still()) setInvoices(r.invoices); })}>Voir les factures</button>
        : <><h3>Factures</h3>{invoices.length ? <ul className="nx-list" style={{ marginTop: 8 }}>{invoices.map((i) => <li key={i.id} className="nx-row nx-head"><span>{day(i.date)}{i.number && `, ${i.number}`}</span><span>{money(i.total, i.currency)}, {(INVOICE[i.status] ?? i.status).toLowerCase()} {i.url && <a className="nx-link" href={i.url} target="_blank" rel="noreferrer">Ouvrir</a>}</span></li>)}</ul> : <p className="nx-soft">Aucune facture pour le moment.</p>}</>}
        {' '}<button type="button" className="nx-link" disabled={busy !== null} onClick={() => run('portal', async (id) => { const r = await api<{ url: string }>(`/api/billing/portal?workspaceId=${encodeURIComponent(id)}`, { method: 'POST', body: { returnUrl: window.location.href } }); window.location.assign(r.url); })}>Changer de carte bancaire</button></div>}

      {data?.newWorkspace.needsQuote && <div><h3>Ajouter un espace</h3>{data.newWorkspace.available
        ? <><p className="nx-soft">Un espace supplémentaire a ses propres contacts, son équipe et son abonnement{data.newWorkspace.monthly !== null && ` : ${money(data.newWorkspace.monthly, data.currency)} ${per(data.interval)}`}. Il n&apos;est créé qu&apos;après votre confirmation.</p>
          <form style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); ask('space', { newWorkspace: true, name, modules: [] }); }}><label>Nom du nouvel espace<input className="nx-in" required maxLength={100} value={name} onChange={(e) => { setName(e.target.value); if (quote?.at === 'space') setQuote(null); }} /></label><button className="nx-btn" style={{ marginTop: 10 }} disabled={busy !== null || !name.trim()}>{busy === 'space' ? 'Calcul…' : 'Voir le nouveau total'}</button></form>{quoteBox('space')}</>
        : <p className="nx-soft">Les espaces supplémentaires ne sont pas encore en vente.</p>}</div>}
    </section>
  );
}
