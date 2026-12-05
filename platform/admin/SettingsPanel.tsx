'use client';
// Réglages d'un site (effet immédiat, hors brouillon) : adresse /s/<slug>, domaines propres, connexion au CRM.
import React, { useState } from 'react';
import { api, btnDanger, btnGhost, btnPrimary, Erreur, input, label } from './client';
import { DomainsPanel, type DomainView } from './DomainsPanel';

export interface CrmView { connected: boolean; source?: string; keyMasked?: string; connectedAt?: string }

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5"><h2 className="text-lg font-semibold text-ugm-nuit">{title}</h2>{children}</section>;
}

export function SettingsPanel({ siteId, slug: initialSlug, appOrigin, canPublish, crm: initialCrm, domains, domainsAuto, pending, showDomains = true, privateDraft = false }: {
  siteId: string; slug: string; appOrigin: string; canPublish: boolean; crm: CrmView; domains: DomainView[]; domainsAuto: boolean; pending: number;
  /** false : les domaines sont dans le choix d'adresse du libre-service. */
  showDomains?: boolean;
  /** Landing en brouillon privé : l'adresse est réservée, pas encore publique. */
  privateDraft?: boolean;
}) {
  const [slug, setSlug] = useState(initialSlug);
  const [wanted, setWanted] = useState(initialSlug);
  const [crm, setCrm] = useState(initialCrm);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: (d: T) => string) => {
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: done(r.data) } : { ok: false, text: r.error });
  };

  return <div className="space-y-5">
    {msg && (msg.ok ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800" role="status">{msg.text}</p> : <Erreur>{msg.text}</Erreur>)}

    <Card title="Adresse du site">
      <p className="text-sm text-neutral-600">{privateDraft ? 'Adresse réservée, publique après le déblocage : ' : 'En ligne sur '}<a className="break-all text-ugm-violet underline" href={`/s/${slug}`} target="_blank" rel="noreferrer">{appOrigin}/s/{slug}</a>. Changer l&apos;adresse casse les liens déjà envoyés.</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (wanted === slug) return;
        if (!window.confirm(`Passer de /s/${slug} à /s/${wanted} ? Les liens déjà envoyés ne fonctionneront plus.`)) return;
        void run(() => api<{ slug: string }>(`/api/platform/sites/${siteId}`, { method: 'POST', body: { action: 'slug', slug: wanted } }), (d) => { setSlug(d.slug); return `Nouvelle adresse : /s/${d.slug}`; }); }}>
        <label className="min-w-[240px] flex-1"><span className={label}>Adresse (après /s/)</span>
          <input className={input} value={wanted} disabled={!canPublish} maxLength={40} onChange={(e) => setWanted(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} /></label>
        <button className={btnPrimary} disabled={!canPublish || busy || wanted === slug}>Changer l&apos;adresse</button>
      </form>
    </Card>

    {showDomains && <DomainsPanel siteId={siteId} initial={domains} canPublish={canPublish} auto={domainsAuto} />}

    <Card title="Connexion au CRM">
      {crm.connected
        ? <div className="space-y-2 text-sm">
          <p className="text-green-800">✓ Relié au CRM : les demandes du site arrivent dans vos contacts (source <code>{crm.source}</code>, clé {crm.keyMasked}).</p>
          {canPublish && <button className={btnDanger} disabled={busy} onClick={() => { if (!window.confirm('Déconnecter le CRM ? Les nouvelles demandes resteront en attente dans Piklo.')) return;
            void run(() => api<CrmView>(`/api/platform/sites/${siteId}/crm`, { method: 'DELETE' }), () => { setCrm({ connected: false }); return 'CRM déconnecté.'; }); }}>Déconnecter</button>}
        </div>
        : <div className="space-y-3 text-sm">
          <p className="text-neutral-700">Pas encore relié : les demandes restent dans Piklo{pending ? ` (${pending} en attente)` : ''}. Le bouton crée une clé dédiée à ce site dans votre CRM (il faut y être administrateur), puis envoie les demandes en attente.</p>
          {canPublish && <button className={btnPrimary} disabled={busy} onClick={() => void run(() => api<CrmView>(`/api/platform/sites/${siteId}/crm`, { method: 'POST', body: { auto: true } }), (d) => { setCrm(d); return 'Site relié au CRM. Les demandes en attente partent maintenant.'; })}>Relier au CRM en un clic</button>}
          {canPublish && <details><summary className="cursor-pointer text-neutral-600">Ou coller une clé d&apos;entrée existante (nxk_…)</summary>
            <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api<CrmView>(`/api/platform/sites/${siteId}/crm`, { method: 'POST', body: { apiKey: key } }), (d) => { setCrm(d); setKey(''); return 'Clé enregistrée.'; }); }}>
              <input className={`${input} max-w-md`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="nxk_…" />
              <button className={btnGhost} disabled={busy || !key}>Enregistrer</button>
            </form></details>}
        </div>}
    </Card>
  </div>;
}
