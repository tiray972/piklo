'use client';
// Espaces client, agence et plateforme (lot 13) : lien agence ↔ client, invitations et transfert d'une page,
// acceptation par le client, demande de statut agence et validation par la plateforme.
import React, { useState } from 'react';
import { api, btnDanger, btnGhost, btnPrimary, CopyButton, Erreur, input, label } from './client';

type Permission = 'lecture' | 'modification' | 'publication';
export const PERMISSION_LABELS: Record<Permission, string> = { lecture: 'Lecture seule', modification: 'Modifier le brouillon', publication: 'Modifier et publier' };
const PERMISSIONS = Object.keys(PERMISSION_LABELS) as Permission[];

interface Agency { workspaceId: string; name: string }
interface Link { clientWorkspaceId: string; clientName: string; agencyWorkspaceId: string; agencyName: string; permission: Permission; initiatedBy: 'client' | 'agence'; createdAt: string }
interface ClientRow extends Link { pages: number; unpaid: number }
interface InviteRow { id: string; kind: 'client' | 'transfer'; siteId: string | null; siteName: string | null; email: string | null; permission: Permission; createdAt: string; expiresAt: string }
interface AgencyRequest { workspaceId: string; workspaceName: string; name: string; message: string; contactName: string; contactEmail: string | null; status: 'pending' | 'approved' | 'rejected'; createdAt: string }

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const box = 'space-y-3 rounded-xl border border-neutral-200 bg-white p-5';

function PermissionSelect({ value, onChange, disabled, aria }: { value: Permission; onChange: (p: Permission) => void; disabled?: boolean; aria: string }) {
  return <select className={`${input} w-auto`} aria-label={aria} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Permission)}>
    {PERMISSIONS.map((p) => <option key={p} value={p}>{PERMISSION_LABELS[p]}</option>)}
  </select>;
}

/** Lien à envoyer : copie, e-mail prérempli. */
function SendLink({ url, subject, body, email }: { url: string; subject: string; body: string; email?: string | null }) {
  return <div className="space-y-2 rounded-lg bg-ugm-cyan/20 p-3 text-sm">
    <p className="break-all font-mono text-xs">{url}</p>
    <div className="flex flex-wrap gap-2"><CopyButton text={url} />
      <a className={btnGhost} href={`mailto:${encodeURIComponent(email ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${body}\n\n${url}`)}`}>Envoyer par e-mail</a></div>
  </div>;
}

// ─── Côté client ────────────────────────────────────────────────────────────

/** « Mon agence » : choisir l'agence qui gère l'espace, ses droits sur toutes les pages, la retirer. */
export function ClientAgencyPanel({ agencies, initial, canManage }: { agencies: Agency[]; initial: Link[]; canManage: boolean }) {
  const [links, setLinks] = useState(initial);
  const free = agencies.filter((a) => !links.some((l) => l.agencyWorkspaceId === a.workspaceId));
  const [agency, setAgency] = useState(free[0]?.workspaceId ?? '');
  const [permission, setPermission] = useState<Permission>('modification');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => ReturnType<typeof api<Link[]>>) => { setBusy(true); setError(''); const r = await fn(); setBusy(false); if (r.ok) setLinks(r.data); else setError(r.error); };
  const save = (agencyWorkspaceId: string, p: Permission) => run(() => api<Link[]>('/api/platform/links', { method: 'POST', body: { agencyWorkspaceId, permission: p } }));

  if (!links.length && !free.length) return null; // aucune agence à proposer
  return <section className={box}>
    <h2 className="text-lg font-semibold text-ugm-nuit">{links.length ? 'Votre agence' : 'Faire appel à une agence'}</h2>
    <p className="text-sm text-neutral-600">{links.length
      ? 'Votre agence travaille sur toutes vos pages avec les droits choisis ici. Vos pages restent à vous : retirer l\'agence ne les met pas hors ligne. Les paiements et les domaines restent validés par vous seul.'
      : 'Besoin d\'aide ? Confiez votre espace à une agence : elle prépare vos pages, vous validez et payez en un clic. Vous pouvez la retirer à tout moment.'}</p>
    {links.length > 0 && <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{links.map((l) => <li key={l.agencyWorkspaceId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <span><strong>{l.agencyName}</strong> · depuis le {day(l.createdAt)}</span>
      {canManage ? <span className="flex flex-wrap items-center gap-2">
        <PermissionSelect aria={`Droits de ${l.agencyName}`} value={l.permission} disabled={busy} onChange={(p) => void save(l.agencyWorkspaceId, p)} />
        <button className={btnDanger} disabled={busy} onClick={() => { if (window.confirm(`Retirer ${l.agencyName} ? Elle n'aura plus accès à aucune de vos pages ; vos pages restent en ligne.`)) void run(() => api<Link[]>(`/api/platform/links?agence=${encodeURIComponent(l.agencyWorkspaceId)}`, { method: 'DELETE' })); }}>Retirer l&apos;agence</button>
      </span> : <span className="text-neutral-500">{PERMISSION_LABELS[l.permission]}</span>}
    </li>)}</ul>}
    {canManage && free.length > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save(agency, permission); }}>
      <label><span className={label}>Agence</span><select className={`${input} w-auto`} value={agency} onChange={(e) => setAgency(e.target.value)}>
        {free.map((a) => <option key={a.workspaceId} value={a.workspaceId}>{a.name}</option>)}</select></label>
      <label><span className={label}>Ses droits sur vos pages</span><PermissionSelect aria="Droits de l'agence" value={permission} onChange={setPermission} /></label>
      <button className={btnPrimary} disabled={busy || !agency}>{links.length ? 'Ajouter cette agence' : 'Confier mon espace'}</button>
    </form>}
    {!canManage && <p className="text-xs text-neutral-500">Seul le propriétaire ou un admin de l&apos;espace choisit l&apos;agence.</p>}
    <Erreur>{error}</Erreur>
  </section>;
}

/** « Vous êtes une agence ? » : demande de statut, validée par la plateforme. */
export function AgencyRequestPanel({ initial, canManage }: { initial: AgencyRequest | null; canManage: boolean }) {
  const [req, setReq] = useState(initial);
  const [form, setForm] = useState({ name: initial?.name ?? '', message: initial?.message ?? '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (req?.status === 'approved') return null;
  return <details className="rounded-xl border border-neutral-200 bg-white" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
    <summary className="cursor-pointer p-4 text-sm font-semibold text-neutral-700">Vous êtes une agence ? {req?.status === 'pending' ? '— demande envoyée, en attente de validation' : req?.status === 'rejected' ? '— demande refusée' : 'Demandez l\'accès agence'}</summary>
    <div className="space-y-3 border-t border-neutral-200 p-4 text-sm">
      <p className="text-neutral-600">Une agence prépare des démos pour ses prospects, les transfère à ses clients et travaille sur leurs pages avec les droits qu&apos;ils lui donnent. Piklo valide chaque agence.</p>
      {canManage ? <form className="space-y-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError('');
        const r = await api<AgencyRequest>('/api/platform/agency-requests', { method: 'POST', body: form });
        setBusy(false); if (r.ok) setReq(r.data); else setError(r.error);
      }}>
        <label className="block"><span className={label}>Nom de l&apos;agence</span><input className={input} aria-label="Nom de l'agence" required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="block"><span className={label}>Votre activité (facultatif)</span><textarea className={input} aria-label="Votre activité" rows={3} maxLength={1000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
        <button className={btnPrimary} disabled={busy}>{req?.status === 'pending' ? 'Mettre à jour la demande' : 'Envoyer la demande'}</button>
      </form> : <p className="text-xs text-neutral-500">Seul le propriétaire ou un admin de l&apos;espace peut faire la demande.</p>}
      <Erreur>{error}</Erreur>
    </div>
  </details>;
}

// ─── Côté agence ────────────────────────────────────────────────────────────

/** « Vos clients » : inviter un client, ses droits (choisis par lui), invitations en attente, cesser de le suivre. */
export function AgencyClientsPanel({ initialClients, initialInvites, canManage }: { initialClients: ClientRow[]; initialInvites: InviteRow[]; canManage: boolean }) {
  const [clients, setClients] = useState(initialClients);
  const [invites, setInvites] = useState(initialInvites);
  const [permission, setPermission] = useState<Permission>('publication');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<{ url: string; email: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pendingClients = invites.filter((i) => i.kind === 'client');

  return <section className={box}>
    <h2 className="text-lg font-semibold text-ugm-nuit">Vos clients ({clients.length})</h2>
    <p className="text-sm text-neutral-600">Chaque client a son propre espace et possède ses pages ; il choisit vos droits et peut les retirer. Invitez-le avec un lien, ou transférez-lui une démo depuis les réglages du site (« Transférer au client »).</p>
    {clients.length > 0 && <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{clients.map((c) => <li key={c.clientWorkspaceId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <span><strong>{c.clientName}</strong> · {c.pages} page{c.pages > 1 ? 's' : ''}{c.unpaid ? ` dont ${c.unpaid} à payer` : ''} · vos droits : {PERMISSION_LABELS[c.permission]}</span>
      {canManage && <button className={btnGhost} disabled={busy} onClick={async () => {
        if (!window.confirm(`Ne plus suivre ${c.clientName} ? Vous perdez l'accès à ses pages ; elles restent à lui.`)) return;
        setBusy(true); setError(''); const r = await api<ClientRow[]>(`/api/platform/links?client=${encodeURIComponent(c.clientWorkspaceId)}`, { method: 'DELETE' }); setBusy(false);
        if (r.ok) setClients(r.data); else setError(r.error);
      }}>Ne plus suivre</button>}
    </li>)}</ul>}
    {canManage && <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      const r = await api<{ url: string; invites: InviteRow[] }>('/api/platform/invitations', { method: 'POST', body: { kind: 'client', permission, email: email || null } });
      setBusy(false); if (!r.ok) return setError(r.error);
      setLink({ url: r.data.url, email: email || null }); setInvites(r.data.invites); setEmail('');
    }}>
      <label><span className={label}>E-mail du client (rappel)</span><input className={`${input} w-64`} type="email" placeholder="client@exemple.fr" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label><span className={label}>Droits proposés</span><PermissionSelect aria="Droits proposés" value={permission} onChange={setPermission} /></label>
      <button className={btnPrimary} disabled={busy}>Créer un lien d&apos;invitation</button>
    </form>}
    {link && <SendLink url={link.url} email={link.email} subject="Votre espace Piklo" body="Bonjour, voici le lien pour créer votre espace Piklo et nous donner accès à vos pages (valable 14 jours) :" />}
    {pendingClients.length > 0 && <div className="text-sm"><h3 className="font-semibold">Invitations en attente</h3>
      <ul className="mt-1 space-y-1">{pendingClients.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-2"><span>{i.email ?? 'Client'} · créée le {day(i.createdAt)} · expire le {day(i.expiresAt)}</span>
        {canManage && <button className="text-xs text-red-700 underline" onClick={async () => { const r = await api<InviteRow[]>(`/api/platform/invitations?id=${i.id}`, { method: 'DELETE' }); if (r.ok) setInvites(r.data); else setError(r.error); }}>Annuler</button>}</li>)}</ul></div>}
    <Erreur>{error}</Erreur>
  </section>;
}

/** « Transférer au client » : la démo (ou le site) de l'agence passe dans l'espace du client, qui paie pour publier. */
export function TransferPanel({ siteId, siteName, initialInvites }: { siteId: string; siteName: string; initialInvites: InviteRow[] }) {
  const [invites, setInvites] = useState(initialInvites);
  const [permission, setPermission] = useState<Permission>('publication');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<{ url: string; email: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = invites.filter((i) => i.kind === 'transfer' && i.siteId === siteId);
  return <section className={box}>
    <h2 className="text-lg font-semibold text-ugm-nuit">Transférer au client</h2>
    <p className="text-sm text-neutral-600">Votre prospect a dit oui ? Envoyez-lui ce lien : il crée son compte en 30 secondes, la page passe dans <strong>son</strong> espace (il en devient propriétaire) et il la publie en payant. Vous gardez les droits choisis ici ; il pourra les changer. La démo est close, la fiche prospect reste chez vous, la connexion à votre CRM est retirée.</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      const r = await api<{ url: string; invites: InviteRow[] }>('/api/platform/invitations', { method: 'POST', body: { kind: 'transfer', siteId, permission, email: email || null } });
      setBusy(false); if (!r.ok) return setError(r.error);
      setLink({ url: r.data.url, email: email || null }); setInvites(r.data.invites); setEmail('');
    }}>
      <label><span className={label}>E-mail du client (rappel)</span><input className={`${input} w-64`} type="email" placeholder="client@exemple.fr" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label><span className={label}>Droits gardés par l&apos;agence</span><PermissionSelect aria="Droits gardés" value={permission} onChange={setPermission} /></label>
      <button className={btnPrimary} disabled={busy}>{pending.length ? 'Créer un nouveau lien' : 'Créer le lien de transfert'}</button>
    </form>
    {link && <SendLink url={link.url} email={link.email} subject={`Votre page « ${siteName} »`} body={`Bonjour, votre page « ${siteName} » est prête. Ce lien crée votre espace, vous la confie et vous permet de la publier (valable 14 jours) :`} />}
    {!link && pending.map((i) => <p key={i.id} className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">Lien envoyé le {day(i.createdAt)}{i.email ? ` à ${i.email}` : ''}, valable jusqu&apos;au {day(i.expiresAt)} (le lien n&apos;est montré qu&apos;une fois : créez-en un nouveau si besoin).
      <button className="text-xs text-red-700 underline" onClick={async () => { const r = await api<InviteRow[]>(`/api/platform/invitations?id=${i.id}`, { method: 'DELETE' }); if (r.ok) setInvites(r.data); else setError(r.error); }}>Annuler le transfert</button></p>)}
    <Erreur>{error}</Erreur>
  </section>;
}

// ─── Acceptation d'une invitation (client) ──────────────────────────────────

export function AcceptInvite({ token, workspaces, transfer }: { token: string; workspaces: Array<{ id: string; name: string }>; transfer: boolean }) {
  const [ws, setWs] = useState(workspaces[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <form className="space-y-3" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    const r = await api<{ next: string }>('/api/platform/invitations/accept', { method: 'POST', body: { token, workspaceId: ws } });
    if (r.ok) window.location.assign(r.data.next); else { setBusy(false); setError(r.error); }
  }}>
    {workspaces.length > 1 && <fieldset className="space-y-1"><legend className={label}>Dans quel espace ?</legend>
      {workspaces.map((w) => <label key={w.id} className="flex items-center gap-2 text-sm"><input type="radio" name="ws" value={w.id} checked={ws === w.id} onChange={() => setWs(w.id)} />{w.name}</label>)}</fieldset>}
    <button className={`${btnPrimary} w-full`} disabled={busy || !ws}>{busy ? 'Un instant…' : transfer ? 'Accepter et récupérer ma page' : 'Accepter l\'invitation'}</button>
    <Erreur>{error}</Erreur>
  </form>;
}

// ─── Côté plateforme ────────────────────────────────────────────────────────

export function AgencyRequestsPanel({ initial }: { initial: AgencyRequest[] }) {
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const decide = async (workspaceId: string, approve: boolean) => {
    setBusy(true); setError('');
    const r = await api<AgencyRequest[]>('/api/platform/agency-requests', { method: 'PUT', body: { workspaceId, approve } });
    setBusy(false); if (r.ok) { setRows(r.data); if (approve) window.location.reload(); } else setError(r.error);
  };
  return <section className={box}>
    <h2 className="text-lg font-semibold text-ugm-nuit">Demandes de statut agence ({rows.length})</h2>
    <p className="text-sm text-neutral-600">Une agence acceptée rejoint la liste des agences ci-dessous : démos, prospection, transfert aux clients. Elle n&apos;a pas accès à ces réglages.</p>
    {rows.length === 0 ? <p className="text-sm text-neutral-500">Aucune demande en attente.</p> :
      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">{rows.map((r) => <li key={r.workspaceId} className="space-y-2 p-3 text-sm">
        <p><strong>{r.name}</strong> · espace « {r.workspaceName} » · {r.contactName}{r.contactEmail ? ` <${r.contactEmail}>` : ''} · le {day(r.createdAt)}</p>
        {r.message && <p className="whitespace-pre-line text-neutral-600">{r.message}</p>}
        <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={() => void decide(r.workspaceId, true)}>Accepter comme agence</button>
          <button className={btnDanger} disabled={busy} onClick={() => void decide(r.workspaceId, false)}>Refuser</button></div>
      </li>)}</ul>}
    <Erreur>{error}</Erreur>
  </section>;
}
