'use client';
// Accès de l'agence au projet du client : inviter UGM, choisir ses permissions, les changer, retirer l'accès.
import React, { useState } from 'react';
import { api, btnDanger, btnPrimary, Erreur, input, label } from './client';

type Permission = 'lecture' | 'modification' | 'publication';
interface Share { workspaceId: string; workspaceName: string; permission: Permission; grantedAt: string }
const LABELS: Record<Permission, string> = { lecture: 'Lecture seule', modification: 'Modifier le brouillon', publication: 'Modifier et publier' };

export function SharingPanel({ siteId, agencies, initial }: { siteId: string; agencies: Array<{ workspaceId: string; name: string }>; initial: Share[] }) {
  const [shares, setShares] = useState(initial);
  const [agency, setAgency] = useState(agencies[0]?.workspaceId ?? '');
  const [permission, setPermission] = useState<Permission>('modification');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = `/api/platform/sites/${siteId}/access`;
  const run = async (fn: () => ReturnType<typeof api<Share[]>>) => { setBusy(true); setError(''); const r = await fn(); setBusy(false); if (r.ok) setShares(r.data); else setError(r.error); };

  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Accès de l&apos;agence</h2>
    <p className="text-sm text-neutral-600">Vous êtes propriétaire de ce projet. Invitez l&apos;agence pour qu&apos;elle vous aide, avec les droits que vous choisissez ; vous pouvez les changer ou retirer l&apos;accès à tout moment. Les paiements et les achats de domaine restent validés par vous seul.</p>
    {shares.length > 0 && <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{shares.map((s) => <li key={s.workspaceId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <span><strong>{s.workspaceName}</strong> · depuis le {new Date(s.grantedAt).toLocaleDateString('fr-FR')}</span>
      <span className="flex flex-wrap items-center gap-2">
        <select className={`${input} w-auto`} aria-label={`Permissions de ${s.workspaceName}`} value={s.permission} disabled={busy}
          onChange={(e) => void run(() => api<Share[]>(base, { method: 'POST', body: { workspaceId: s.workspaceId, permission: e.target.value } }))}>
          {(Object.keys(LABELS) as Permission[]).map((p) => <option key={p} value={p}>{LABELS[p]}</option>)}
        </select>
        <button className={btnDanger} disabled={busy} onClick={() => { if (window.confirm(`Retirer l'accès de ${s.workspaceName} ? Effet immédiat.`)) void run(() => api<Share[]>(`${base}?workspace=${encodeURIComponent(s.workspaceId)}`, { method: 'DELETE' })); }}>Retirer l&apos;accès</button>
      </span>
    </li>)}</ul>}
    {agencies.filter((a) => !shares.some((s) => s.workspaceId === a.workspaceId)).length > 0 ? <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api<Share[]>(base, { method: 'POST', body: { workspaceId: agency, permission } })); }}>
      <label><span className={label}>Agence</span><select className={`${input} w-auto`} value={agency} onChange={(e) => setAgency(e.target.value)}>
        {agencies.filter((a) => !shares.some((s) => s.workspaceId === a.workspaceId)).map((a) => <option key={a.workspaceId} value={a.workspaceId}>{a.name}</option>)}</select></label>
      <label><span className={label}>Permissions</span><select className={`${input} w-auto`} value={permission} onChange={(e) => setPermission(e.target.value as Permission)}>
        {(Object.keys(LABELS) as Permission[]).map((p) => <option key={p} value={p}>{LABELS[p]}</option>)}</select></label>
      <button className={btnPrimary} disabled={busy || !agency}>Inviter</button>
    </form> : shares.length === 0 && <p className="text-sm text-neutral-500">Aucune agence n&apos;est disponible pour le moment.</p>}
    <Erreur>{error}</Erreur>
  </section>;
}
