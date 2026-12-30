'use client';
import React, { useEffect, useState } from 'react';
import { api, btnPrimary, btnGhost, input } from './client';
import type { Membership, Sale, Product } from '../core/studio';
import { OFFERS, offerModules, offerPrice, offerToday, type Offer } from '../core/offers';
import type { Editorial } from '../core/editorial';
type State = {
  payments: boolean;
  live?: boolean;
  offers?: Offer[];
  ai: boolean;
  brief?: string;
  shop: boolean;
  catalog: Product[];
  sales: Sale[];
  membership?: Membership;
  quota: number;
  used: number;
  job?: Editorial;
  ads?: { ads: string[]; title: string };
};
export function StudioPanel({ id, billing = false }: { id: string; billing?: boolean }) {
  const url = '/api/platform/sites/' + id + '/studio';
  const [state, set] = useState<State>(),
    [busy, wait] = useState(false),
    [message, notify] = useState(''),
    [topics, change] = useState('');
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const r = await api<State>(url);
      if (mounted) {
        if (r.ok) {
          set(r.data);
          if (
            billing &&
            location.search.includes('paiement=retour') &&
            r.data.membership?.status === 'active'
          )
            location.replace(location.pathname);
        } else notify(r.error);
      }
    };
    void load();
    const timer =
      billing && location.search.includes('paiement=retour') ? setInterval(load, 3500) : undefined;
    const stop = setTimeout(() => clearInterval(timer), 45000);
    return () => {
      mounted = false;
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [url, billing]);
  async function act(action: string, params: object = {}) {
    wait(true);
    notify('');
    const result = await api<{ url?: string; message?: string }>(url, {
      method: 'POST',
      body: { ...params, action },
    });
    if (!result.ok) {
      notify(result.error);
      wait(false);
      return;
    }
    if (result.data.url) {
      location.assign(result.data.url);
      return;
    }
    if (result.data.message) {
      notify(result.data.message);
      wait(false);
      return;
    }
    location.reload();
  }
  if (!state) return <p>{message || 'Chargement du projet…'}</p>;
  const m = state.membership;
  return (
    <fieldset disabled={busy} className="space-y-4 rounded-2xl border bg-white p-5 text-sm">
      {message && (
        <p role="alert" className="text-red-700">
          {message}
        </p>
      )}
      {busy && <p role="status">Traitement en cours…</p>}
      {billing ? (
        <>
          <h2 className="text-xl font-bold">{(state.offers?.length || 0) > 1 ? 'Choisissez votre formule' : 'Votre formule'}</h2>
          <p>
            Paiement sécurisé par carte. Les frais de mise en place éventuels sont payés une fois avec le premier mois,
            puis la mensualité se renouvelle automatiquement ; résiliation depuis le portail. Les contenus IA sont
            générés en texte seul.
          </p>
          {!state.live && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Mode test : aucun vrai paiement (carte de test Stripe 4242 4242 4242 4242).
            </p>
          )}
          {m?.status === 'pending' &&
            (location.search.includes('paiement=annule') ? (
              <p role="status" className="rounded-md bg-neutral-100 px-3 py-2">
                Vous avez quitté la page de paiement avant de payer. Votre page est gardée : reprenez quand vous voulez.
              </p>
            ) : (
              <p role="status">
                Paiement en attente. Reprenez la même formule ou attendez l’expiration de la session pour
                changer de tarif.
              </p>
            ))}
          <p>Toutes les pages et le blog manuel sont inclus. Nom de domaine et budget publicitaire en supplément.</p>
          {m?.subscription && !['canceled', 'incomplete_expired'].includes(m.status) ? (
            <>
              <p>
                {OFFERS[m.plan]?.label ?? m.plan} · {m.status === 'active' ? 'Abonnement actif' : m.status}
              </p>
              <button className={btnPrimary} onClick={() => act('portal')}>
                Gérer ma formule et mes factures
              </button>
            </>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {(state.offers ?? (['site', 'ia', 'studio'] as Offer[])).map((key) => (
                <button
                  key={key}
                  className="rounded-xl border p-4 text-left hover:border-pink-500 disabled:opacity-50"
                  disabled={!state.payments || (OFFERS[key].articles > 0 && !state.ai)}
                  onClick={() => {
                    if (
                      confirm(
                        'Avez-vous vérifié les textes d’exemple, avis, chiffres, prix, horaires et coordonnées ? La confirmation du paiement publiera cette version.',
                      )
                    )
                      act('subscribe', { plan: key, reviewed: true });
                  }}
                >
                  <b>{OFFERS[key].label}</b>
                  <span className="my-2 block text-xl">{offerPrice(key)}</span>
                  <span className="mb-2 block font-semibold">
                    À payer aujourd’hui : {offerToday(key)}
                    {OFFERS[key].setup > 0 && ' (mise en place et premier mois)'}
                  </span>
                  {OFFERS[key].detail}
                  <span className="mt-2 block text-neutral-600">Applications comprises : {offerModules(key)}</span>
                  {state.live ? 'Payer et publier →' : 'Tester le paiement →'}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <h2 className="text-lg font-bold">Mon studio · {state.shop ? 'Boutique' : 'Vitrine'}</h2>
          {state.brief && (
            <>
              <p>{state.brief}</p>
              {state.ai && (
                <button
                  className={btnGhost}
                  onClick={() => {
                    if (
                      confirm(
                        'Remplacer le titre, le sous-titre et la description SEO du brouillon enregistré ?',
                      )
                    )
                      act('fill');
                  }}
                >
                  Réécrire l’accueil avec l’IA
                </button>
              )}
            </>
          )}
          <p>
            Enregistrez vos modifications avant toute action.{' '}
            <a className="underline" href={'/admin/sites/' + id + '/apercu'}>
              Voir mon aperçu
            </a>
          </p>
          <details>
            <summary className="cursor-pointer font-semibold">Connecter mon assistant</summary>
            <p>
              Ajoutez cette adresse dans les connecteurs MCP de votre assistant puis choisissez votre espace
              Nexus et les autorisations souhaitées.
            </p>
            <code>{typeof window === 'undefined' ? '' : location.origin}/api/mcp</code>
          </details>
          {state.shop && (
            <details open>
              <summary className="cursor-pointer font-semibold">Boutique · vente à l’unité en test</summary>
              {!state.payments ? (
                <p>Stripe Connect de test à configurer.</p>
              ) : (
                <>
                  <button className={btnGhost} onClick={() => act('connect')}>
                    Associer mon compte Stripe Connect test
                  </button>
                  <form
                    className="my-3 grid gap-2 sm:grid-cols-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      act('product', {
                        item: {
                          name: f.get('name'),
                          description: f.get('description'),
                          amount: Math.round(Number(f.get('price')) * 100),
                        },
                      });
                    }}
                  >
                    <input
                      required
                      className={input}
                      name="name"
                      aria-label="Produit"
                      placeholder="Nom du produit"
                      minLength={2}
                      maxLength={100}
                    />
                    <input
                      required
                      className={input}
                      type="number"
                      step=".01"
                      min=".50"
                      name="price"
                      aria-label="Prix en euros"
                      placeholder="Prix en euros"
                    />
                    <input
                      className={input}
                      name="description"
                      placeholder="Description et retrait"
                      maxLength={350}
                    />
                    <button className={btnPrimary}>Ajouter au catalogue public de test</button>
                  </form>
                  {state.catalog.map((p) => (
                    <p key={p.id}>
                      {p.name} · {(p.amount / 100).toFixed(2)} €{' '}
                      <button className="underline" onClick={() => act('product', { remove: p.id })}>
                        Retirer
                      </button>
                    </p>
                  ))}
                  <h3>Commandes payées en test</h3>
                  {state.sales.map((p) => (
                    <p key={p.reference}>
                      {p.name} · {p.email} · {p.amount / 100} €
                    </p>
                  ))}
                </>
              )}
            </details>
          )}
          <details>
            <summary className="cursor-pointer font-semibold">Blog et contenu IA</summary>
            <p>
              Pour les textes IA, le nom, le descriptif et le sujet seront transmis à OpenAI. Vérifiez les
              informations avant publication.
            </p>
            <p>
              <a className="underline" href={'/admin/sites/' + id + '/articles'}>
                Écrire et publier moi-même
              </a>
            </p>
            {state.quota > 0 ? (
              <>
                <p>
                  {state.used} / {state.quota} articles utilisés ce mois-ci · texte et deux variantes
                  publicitaires par sujet.
                </p>
                <button className={btnGhost} onClick={() => act('blog')}>
                  Activer le blog natif dans le brouillon
                </button>
                <textarea
                  className={input}
                  value={topics}
                  onChange={(e) => change(e.target.value)}
                  placeholder="Une question client par ligne, jusqu’à 24 sujets"
                />
                {['now', 'draft', 'publish'].map((mode, i) => (
                  <button
                    className={btnGhost}
                    disabled={!topics.trim()}
                    key={mode}
                    onClick={() => {
                      const lines = topics.trim().split('\n');
                      if (mode === 'now') act('generate', { topic: lines[0] });
                      else if (
                        confirm(
                          mode === 'publish'
                            ? 'Autoriser la publication sans relecture de cette liste et remplacer la file actuelle ?'
                            : 'Planifier ces brouillons et remplacer la file actuelle ?',
                        )
                      )
                        act('schedule', { mode, topics: lines });
                    }}
                  >
                    {
                      ['Rédiger le premier brouillon', 'Planifier en brouillons', 'Publier automatiquement'][
                        i
                      ]
                    }
                  </button>
                ))}
                {state.ads && (
                  <aside>
                    <b>{state.ads.title}</b>
                    {state.ads.ads.map((a, i) => (
                      <p key={i}>{a}</p>
                    ))}
                  </aside>
                )}
              </>
            ) : (
              <a className="underline" href={'/admin/sites/' + id + '/publier'}>
                Voir les offres de rédaction automatique
              </a>
            )}
            {state.job && (
              <p>
                Prochain sujet le {state.job.due} · {state.job.topics[state.job.next]}{' '}
                <button className={btnGhost} onClick={() => act('schedule', { mode: 'off' })}>
                  Arrêter
                </button>
              </p>
            )}
          </details>
        </>
      )}
    </fieldset>
  );
}
