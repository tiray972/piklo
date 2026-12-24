'use client';
// Prospection en lot : une ligne par prospect → une landing page de démo personnalisée par ligne, en ligne aussitôt,
// avec la phrase à coller dans l'e-mail. Les e-mails des prospects restent privés (jamais affichés sur les pages).
import React, { useMemo, useState } from 'react';
import { api, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';

type Result = { company: string; ok: boolean; error?: string; liveUrl?: string; emailLine?: string; preset?: string; expiresAt?: string | null; published?: boolean; siteId?: string; sale?: { label: string; price: string; onlinePayment: boolean; note?: string } };
type Row = { company: string; preset?: string; city?: string; email?: string; contactName?: string; phone?: string; services?: string[]; menu?: { title: string; duration?: string; price?: string }[]; address?: string; instagram?: string };

const EXEMPLE = 'Plomberie Durand ; plombier ; Bordeaux ; contact@plomberie-durand.fr ; Marc ; 05 56 00 00 00 ; Dépannage / Chauffe-eau / Salle de bain\nSalon Élise ; coiffure ; Lyon ; elise@salon-elise.fr ; Élise ; 06 00 00 00 00 ; Coupe (45 min, 45 €) / Balayage (2 h, 95 €) ; 3 rue Exemple, 69001 Lyon';

/** « Coupe (45 min, 30 €) » → prestation avec durée et prix ; sans parenthèse, seulement un nom. */
function parseService(raw: string) {
  const m = raw.match(/^(.+?)\s*\(([^()]*)\)$/), parts = m ? m[2].split(',').map((x) => x.trim()) : [];
  const price = parts.find((x) => /€|eur|chf|aed|\$/i.test(x)), duration = parts.find((x) => /^\d+\s*(min|h)/i.test(x));
  return m && (price || duration) ? { title: m[1], ...(duration ? { duration } : {}), ...(price ? { price } : {}) } : { title: raw };
}

/** « Entreprise ; métier ; ville ; e-mail ; contact ; téléphone ; services séparés par / ; adresse ; Instagram » (ou tabulations d'un tableur). */
export function parseLines(text: string): Row[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const c = line.split(line.includes('\t') ? '\t' : ';').map((x) => x.trim());
    const list = c[6] ? c[6].split('/').map((x) => x.trim()).filter(Boolean).map(parseService) : [];
    const priced = list.some((x) => 'price' in x || 'duration' in x);
    return {
      company: c[0] || '', preset: c[1] || undefined, city: c[2] || undefined, email: c[3] || undefined,
      contactName: c[4] || undefined, phone: c[5] || undefined, ...(priced ? { menu: list } : { services: list.length ? list.map((x) => x.title) : undefined }), address: c[7] || undefined, instagram: c[8] || undefined,
    };
  }).filter((r) => r.company);
}

export function ProspectBulk({ canCreate }: { canCreate: boolean }) {
  const [text, setText] = useState('');
  const [days, setDays] = useState(30);
  const [code, setCode] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string; results: Result[]; note?: string; emails: string[] }>({ busy: false, error: '', results: [], emails: [] });
  const rows = useMemo(() => parseLines(text), [text]);
  if (!canCreate) return <p className="text-sm text-neutral-500">Votre rôle permet de consulter les sites, pas d&apos;en créer.</p>;

  async function go() {
    if (rows.length === 0) return;
    if (rows.length > 20) return setState({ ...state, error: '20 prospects au maximum par envoi : découpez la liste.' });
    setState({ ...state, busy: true, error: '' });
    const prospects = rows.map((r) => ({ ...r, expiresInDays: days, accessCode: code || undefined }));
    const res = await api<{ results: Result[]; note?: string }>('/api/platform/prospects', { method: 'POST', body: { prospects } });
    setState(res.ok ? { busy: false, error: '', results: res.data.results, note: res.data.note, emails: rows.map((r) => r.email || '') } : { ...state, busy: false, error: res.error });
  }

  const ok = state.results.filter((r) => r.ok);
  const tsv = ['Entreprise\tE-mail\tPage\tPhrase'].concat(state.results.map((r, i) => (r.ok ? `${r.company}\t${state.emails[i] || ''}\t${r.liveUrl}\t${r.emailLine}` : ''))).filter(Boolean).join('\n');

  return <div className="space-y-6">
    <div className="space-y-2">
      <label className={label} htmlFor="liste">Une ligne par prospect</label>
      <p className="text-sm text-neutral-600">Entreprise ; métier ; ville ; e-mail ; contact ; téléphone ; services (séparés par /, avec durée et prix si vous les avez : « Coupe (45 min, 45 €) ») ; adresse ; Instagram. Seule l&apos;entreprise est obligatoire. Un copier-coller depuis un tableur fonctionne aussi.</p>
      <textarea id="liste" className={`${input} font-mono`} rows={8} placeholder={EXEMPLE} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="text-xs text-neutral-500 underline" onClick={() => setText(EXEMPLE)}>Remplir avec l&apos;exemple</button>
    </div>
    <div className="grid gap-4 sm:grid-cols-3">
      <div><label className={label} htmlFor="jours">Durée des démos (jours)</label><input id="jours" className={input} type="number" min={1} max={90} value={days} onChange={(e) => setDays(Number(e.target.value) || 30)} /></div>
      <div><label className={label} htmlFor="code">Code d&apos;accès commun (facultatif)</label><input id="code" className={input} maxLength={64} value={code} onChange={(e) => setCode(e.target.value)} /></div>
      <div className="flex items-end"><button className={`${btnPrimary} w-full`} disabled={state.busy || rows.length === 0} onClick={go}>{state.busy ? 'Création…' : `Créer ${rows.length || ''} landing page${rows.length > 1 ? 's' : ''}`}</button></div>
    </div>
    <Erreur>{state.error}</Erreur>
    {state.note && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{state.note}</p>}
    {state.results.length > 0 && <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{ok.length} page{ok.length > 1 ? 's' : ''} en ligne</h2>
        <CopyButton text={tsv}>Copier tout (pour le publipostage)</CopyButton>
      </div>
      <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
        {state.results.map((r, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-semibold">{r.company || '(sans nom)'} {r.preset && <span className="text-xs font-normal text-neutral-500">· {r.preset}</span>}</p>
            {r.ok ? <a className="block break-all text-sm text-ugm-violet hover:underline" href={r.liveUrl} target="_blank" rel="noreferrer">{r.liveUrl}{r.sale && <span className="block text-xs text-neutral-600">{r.sale.label} : {r.sale.price}{r.sale.onlinePayment ? ' · paiement en ligne ouvert' : ''}{r.sale.note ? ` · ${r.sale.note}` : ''}</span>}</a> : <p className="text-sm text-red-700">{r.error}</p>}
          </div>
          {r.ok && <div className="flex gap-2"><CopyButton text={r.emailLine || ''}>Copier la phrase</CopyButton><a className={btnGhost} href={`/admin/sites/${r.siteId}`}>Retoucher</a></div>}
        </li>)}
      </ul>
    </section>}
  </div>;
}
