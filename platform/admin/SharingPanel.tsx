'use client';
// Accès des agences à UNE page du client. L'agence choisie dans « Votre agence » (tableau de bord) a des droits sur
// toutes les pages ; ici, une exception pour cette page (autres droits, ou aucun accès). Une agence sans lien peut
// aussi être invitée sur cette seule page.
import React, { useState } from 'react';
import { api, btnDanger, btnPrimary, Erreur, input, label } from './client';

type Permission = 'lecture' | 'modification' | 'publication' | 'aucun';
interface Share { workspaceId: string; workspaceName: string; permission: Permission; grantedAt: string }
interface Link { agencyWorkspaceId: string; agencyName: string; permission: Exclude<Permission, 'aucun'> }
const LABELS: Record<Permission, string> = { lecture: 'Lecture seule', modification: 'Modifier le brouillon', publication: 'Modifier et publier', aucun: 'Aucun accès à cette page' };
const GRANTS: Permission[] = ['lecture', 'modification', 'publication'];

export function SharingPanel({ siteId, agencies, initial, links = [] }: { siteId: string; agencies: Array<{ workspaceId: string; name: string }>; initial: Share[]; links?: Link[] }) {
  const [shares, setShares] = useState(initial);
  const others = agencies.filter((a) => !shares.some((s) => s.workspaceId === a.workspaceId) && !links.some((l) => l.agencyWorkspaceId === a.workspaceId));
  const [agency, setAgency] = useState(others[0]?.workspaceId ?? '');
  const [permission, setPermission] = useState<Permission>('modification');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = `/api/platform/sites/${siteId}/access`;
  const run = async (fn: () => ReturnType<typeof api<Share[]>>) => { setBusy(true); setError(''); const r = await fn(); setBusy(false); if (r.ok) setShares(r.data); else setError(r.error); };
  const grant = (workspaceId: string, p: string) => run(() => api<Share[]>(base, { method: 'POST', body: { workspaceId, permission: p } }));
  const revoke = (workspaceId: string) => run(() => api<Share[]>(`${base}?workspace=${encodeURIComponent(workspaceId)}`, { method: 'DELETE' }));
  const pageOnly = shares.filter((s) => !links.some((l) => l.agencyWorkspaceId === s.workspaceId));

  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="text-lg font-semibold text-ugm-nuit">Accès des agences à cette page</h2>
    <p className="text-sm text-neutral-600">Vous êtes propriétaire de cette page. L&apos;agence choisie sur votre tableau de bord (« Votre agence ») y a accès comme à toutes vos pages ; vous pouvez faire une exception ici. Les paiements et les achats de domaine restent validés par vous seul.</p>
    {links.length > 0 && <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{links.map((l) => {
      const override = shares.find((s) => s.workspaceId === l.agencyWorkspaceId);
      return <li key={l.agencyWorkspaceId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
        <span><strong>{l.agencyName}</strong> · votre agence ({LABELS[l.permission]} sur toutes vos pages)</span>
        <select className={`${input} w-auto`} aria-label={`Accès de ${l.agencyName} à cette page`} disabled={busy} value={override?.permission ?? ''}
          onChange={(e) => void (e.target.value ? grant(l.agencyWorkspaceId, e.target.value) : revoke(l.agencyWorkspaceId))}>
          <option value="">Comme pour toutes mes pages</option>
          {(Object.keys(LABELS) as Permission[]).map((p) => <option key={p} value={p}>Pour cette page : {LABELS[p]}</option>)}
        </select>
      </li>;
    })}</ul>}
    {pageOnly.length > 0 && <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{pageOnly.map((s) => <li key={s.workspaceId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <span><strong>{s.workspaceName}</strong> · cette page seulement, depuis le {new Date(s.grantedAt).toLocaleDateString('fr-FR')}</span>
      <span className="flex flex-wrap items-center gap-2">
        <select className={`${input} w-auto`} aria-label={`Permissions de ${s.workspaceName}`} value={s.permission} disabled={busy} onChange={(e) => void grant(s.workspaceId, e.target.value)}>
          {GRANTS.map((p) => <option key={p} value={p}>{LABELS[p]}</option>)}
        </select>
        <button className={btnDanger} disabled={busy} onClick={() => { if (window.confirm(`Retirer l'accès de ${s.workspaceName} ? Effet immédiat.`)) void revoke(s.workspaceId); }}>Retirer l&apos;accès</button>
      </span>
    </li>)}</ul>}
    {others.length > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void grant(agency, permission); }}>
      <label><span className={label}>Inviter une autre agence sur cette page</span><select className={`${input} w-auto`} value={agency} onChange={(e) => setAgency(e.target.value)}>
        {others.map((a) => <option key={a.workspaceId} value={a.workspaceId}>{a.name}</option>)}</select></label>
      <label><span className={label}>Permissions</span><select className={`${input} w-auto`} value={permission} onChange={(e) => setPermission(e.target.value as Permission)}>
        {GRANTS.map((p) => <option key={p} value={p}>{LABELS[p]}</option>)}</select></label>
      <button className={btnPrimary} disabled={busy || !agency}>Inviter</button>
    </form>}
    {!links.length && !shares.length && !others.length && <p className="text-sm text-neutral-500">Aucune agence n&apos;est disponible pour le moment.</p>}
    <Erreur>{error}</Erreur>
  </section>;
}
