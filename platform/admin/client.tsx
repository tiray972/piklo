'use client';
// Composants clients du back-office : connexion Nexus, choix du workspace, création de site, copie d'adresse,
// assistants IA autorisés. Toutes les écritures passent par /api/platform (cookies httpOnly, même origine).
import React, { useState } from 'react';

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(path, { method: init?.method || 'GET', headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: init?.body !== undefined ? JSON.stringify(init.body) : undefined, credentials: 'same-origin' });
    const json = await res.json().catch(() => ({}));
    return res.ok && json.ok !== false ? { ok: true, data: json.data as T } : { ok: false, error: json.error || `Erreur ${res.status}` };
  } catch {
    return { ok: false, error: 'Réseau indisponible' };
  }
}

export const btn = 'inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition disabled:opacity-50';
export const btnPrimary = `${btn} bg-ugm-violet text-white hover:bg-ugm-violet-fonce focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ugm-cyan`;
export const btnGhost = `${btn} border border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100`;
export const btnDanger = `${btn} border border-red-300 bg-white text-red-700 hover:bg-red-50`;
export const input = 'w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900';
export const label = 'block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1';

export function Erreur({ children }: { children: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p> : null;
}

/** `invitation` : la page suivante (acceptation d'une invitation) choisit elle-même l'espace, même sans accès Piklo. */
export function LoginForm({ next, invitation = false }: { next: string; invitation?: boolean }) {
  const id = React.useId();
  const [form, setForm] = useState({ email: '', password: '' });
  const [state, setState] = useState<{ busy: boolean; error: string; workspaces: Array<{ id: string; name: string }> | null }>({ busy: false, error: '', workspaces: null });
  if (state.workspaces && state.workspaces.length > 1) return <WorkspacePicker workspaces={state.workspaces} next={next} />;
  return <form className="space-y-4" onSubmit={async (e) => {
    e.preventDefault();
    setState({ ...state, busy: true, error: '' });
    const res = await api<{ workspaces: Array<{ id: string; name: string }> }>('/api/platform/session', { method: 'POST', body: form });
    if (!res.ok) return setState({ busy: false, error: res.error, workspaces: null });
    if (res.data.workspaces.length === 1 || invitation) window.location.assign(next);
    // Aucun espace : la page de connexion l'explique (et propose de créer un compte si c'est ouvert).
    else if (!res.data.workspaces.length) window.location.assign(`/admin/connexion?suite=${encodeURIComponent(next)}`);
    else setState({ busy: false, error: '', workspaces: res.data.workspaces });
  }}>
    <div><label className={label} htmlFor={`${id}-email`}>E-mail</label><input id={`${id}-email`} className={input} type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
    <div><label className={label} htmlFor={`${id}-mdp`}>Mot de passe</label><input id={`${id}-mdp`} className={input} type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
    <Erreur>{state.error}</Erreur>
    <button className={`${btnPrimary} w-full`} disabled={state.busy}>{state.busy ? 'Connexion…' : 'Se connecter'}</button>
  </form>;
}

/** Création de compte d'un client en libre-service ou invité par son agence (compte Nexus + workspace créés par Nexus). */
export function SignupForm({ invite, next }: { invite?: string; next?: string } = {}) {
  const id = React.useId();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' });
  return <form className="space-y-4" onSubmit={async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '' });
    const res = await api<{ workspaces: Array<{ id: string; name: string }> }>('/api/platform/session/inscription', { method: 'POST', body: { ...form, ...(invite ? { invite } : {}) } });
    if (!res.ok) return setState({ busy: false, error: res.error });
    window.location.assign(next ?? (res.data.workspaces.length === 1 ? '/admin/nouveau' : '/admin'));
  }}>
    <div><label className={label} htmlFor={`${id}-nom`}>Votre nom</label><input id={`${id}-nom`} className={input} autoComplete="name" required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
    <div><label className={label} htmlFor={`${id}-email`}>E-mail</label><input id={`${id}-email`} className={input} type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
    <div><label className={label} htmlFor={`${id}-mdp`}>Mot de passe (8 caractères au moins)</label><input id={`${id}-mdp`} className={input} type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
    <Erreur>{state.error}</Erreur>
    <button className={`${btnPrimary} w-full`} disabled={state.busy}>{state.busy ? 'Création…' : 'Créer mon compte'}</button>
  </form>;
}

export function WorkspacePicker({ workspaces, next }: { workspaces: Array<{ id: string; name: string }>; next: string }) {
  const [error, setError] = useState('');
  return <div className="space-y-3">
    <p className="text-sm text-neutral-600">Choisissez l&apos;espace dans lequel travailler :</p>
    {workspaces.map((w) => <button key={w.id} className={`${btnGhost} w-full justify-start`} onClick={async () => {
      const res = await api('/api/platform/session/workspace', { method: 'POST', body: { workspaceId: w.id } });
      if (res.ok) window.location.assign(next); else setError(res.error);
    }}>{w.name}</button>)}
    <Erreur>{error}</Erreur>
  </div>;
}

export function LogoutButton() {
  return <button className={btnGhost} onClick={async () => { await api('/api/platform/session', { method: 'DELETE' }); window.location.assign('/admin/connexion'); }}>Déconnexion</button>;
}

export function CopyButton({ text, children = 'Copier le lien' }: { text: string; children?: React.ReactNode }) {
  const [done, setDone] = useState(false);
  return <button type="button" className={btnGhost} onClick={async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { window.prompt('Copiez le lien :', text); }
  }}>{done ? 'Copié ✓' : children}</button>;
}

const PALETTES: Record<string, { primary: string; accent: string }> = {
  Nuit: { primary: '#1f2a44', accent: '#c8553d' }, Prune: { primary: '#3d2a3a', accent: '#d4a373' },
  Noir_rose: { primary: '#000000', accent: '#ff66b2' }, Forêt: { primary: '#1e3a2f', accent: '#e9a03b' }, Océan: { primary: '#0b3954', accent: '#00a6a6' },
};

export function CreateSiteForm({ presets, canCreate }: { presets: Array<{ id: string; label: string }>; canCreate: boolean }) {
  const [form, setForm] = useState({ preset: presets[0]?.id || '', name: '', kind: 'demo', primary: '', accent: '', expiresInDays: 14, accessCode: '', prospectRef: '' });
  const [state, setState] = useState<{ busy: boolean; error: string; created: { siteId: string; url: string; expiresAt: string | null } | null }>({ busy: false, error: '', created: null });
  if (!canCreate) return <p className="text-sm text-neutral-500">Votre rôle permet de consulter les sites, pas d&apos;en créer.</p>;
  if (state.created) return <div className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-4">
    <p className="font-semibold text-green-900">Site en ligne :</p>
    <p><a className="break-all text-lg font-bold text-green-900 underline" href={state.created.url} target="_blank" rel="noreferrer">{state.created.url}</a></p>
    {state.created.expiresAt && <p className="text-sm text-green-900">Démo valable jusqu&apos;au {new Date(state.created.expiresAt).toLocaleDateString('fr-FR')}.</p>}
    <div className="flex flex-wrap gap-2"><CopyButton text={state.created.url} /><a className={btnPrimary} href={`/admin/sites/${state.created.siteId}`}>Personnaliser</a><button className={btnGhost} onClick={() => window.location.reload()}>Créer un autre site</button></div>
  </div>;
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
    e.preventDefault();
    setState({ ...state, busy: true, error: '' });
    const body = { preset: form.preset, name: form.name, kind: form.kind, colors: { primary: form.primary || undefined, accent: form.accent || undefined }, expiresInDays: form.expiresInDays, accessCode: form.accessCode || undefined, prospectRef: form.prospectRef || undefined };
    const res = await api<{ siteId: string; url: string; expiresAt: string | null }>('/api/platform/sites', { method: 'POST', body });
    setState(res.ok ? { busy: false, error: '', created: res.data } : { busy: false, error: res.error, created: null });
  }}>
    <div><label className={label} htmlFor="metier">Métier</label><select id="metier" className={input} value={form.preset} onChange={(e) => set('preset', e.target.value)}>{presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
    <div><label className={label} htmlFor="nom">Nom du site</label><input id="nom" className={input} required maxLength={80} placeholder="Ex. Boulangerie Martin" value={form.name} onChange={(e) => set('name', e.target.value)} /></div>
    <div className="sm:col-span-2"><span className={label}>Couleurs</span><div className="flex flex-wrap items-center gap-2">
      {Object.entries(PALETTES).map(([n, p]) => <button type="button" key={n} title={n.replace('_', ' / ')} onClick={() => setForm({ ...form, ...p })} className={`h-8 w-14 rounded-md border-2 ${form.primary === p.primary && form.accent === p.accent ? 'border-ugm-nuit' : 'border-transparent'}`} style={{ background: `linear-gradient(90deg, ${p.primary} 60%, ${p.accent} 60%)` }} />)}
      <label className="ml-2 flex items-center gap-1 text-sm">Principale <input type="color" value={form.primary || '#1f2a44'} onChange={(e) => set('primary', e.target.value)} /></label>
      <label className="flex items-center gap-1 text-sm">Accent <input type="color" value={form.accent || '#c8553d'} onChange={(e) => set('accent', e.target.value)} /></label>
      <span className="text-xs text-neutral-500">(vide = couleurs du métier)</span>
    </div></div>
    <div><span className={label}>Type</span><div className="flex gap-4 text-sm">
      <label className="flex items-center gap-1"><input type="radio" checked={form.kind === 'demo'} onChange={() => set('kind', 'demo')} /> Démo (temporaire, non indexée)</label>
      <label className="flex items-center gap-1"><input type="radio" checked={form.kind === 'site'} onChange={() => set('kind', 'site')} /> Site actif</label>
    </div></div>
    {form.kind === 'demo' && <>
      <div><label className={label} htmlFor="duree">Durée de la démo (jours)</label><input id="duree" className={input} type="number" min={1} max={90} value={form.expiresInDays} onChange={(e) => set('expiresInDays', Number(e.target.value))} /></div>
      <div><label className={label} htmlFor="code">Code d&apos;accès (facultatif)</label><input id="code" className={input} maxLength={64} value={form.accessCode} onChange={(e) => set('accessCode', e.target.value)} /></div>
      <div><label className={label} htmlFor="prospect">Fiche prospect CRM (facultatif, jamais publique)</label><input id="prospect" className={input} maxLength={120} value={form.prospectRef} onChange={(e) => set('prospectRef', e.target.value)} /></div>
    </>}
    <div className="sm:col-span-2 space-y-2"><Erreur>{state.error}</Erreur><button className={btnPrimary} disabled={state.busy}>{state.busy ? 'Création…' : 'Créer et mettre en ligne'}</button></div>
  </form>;
}

export function AssistantsList({ grants, canRevoke }: { grants: Array<{ id: string; clientName: string; scope: string[]; userName: string; createdAt: string; lastUsedAt: string | null }>; canRevoke: boolean }) {
  const [list, setList] = useState(grants);
  const [error, setError] = useState('');
  if (!list.length) return <p className="text-sm text-neutral-500">Aucun assistant autorisé pour le moment.</p>;
  return <ul className="divide-y divide-neutral-200">
    {list.map((g) => <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span><strong>{g.clientName}</strong> — {g.scope.join(', ')} · accordé par {g.userName} le {new Date(g.createdAt).toLocaleDateString('fr-FR')}{g.lastUsedAt ? ` · utilisé le ${new Date(g.lastUsedAt).toLocaleDateString('fr-FR')}` : ''}</span>
      {canRevoke && <button className={btnDanger} onClick={async () => {
        const res = await api(`/api/platform/assistants?id=${encodeURIComponent(g.id)}`, { method: 'DELETE' });
        if (res.ok) setList(list.filter((x) => x.id !== g.id)); else setError(res.error);
      }}>Révoquer</button>}
    </li>)}
    <Erreur>{error}</Erreur>
  </ul>;
}

/** Mode d'emploi pour brancher Claude ou ChatGPT sur le serveur MCP de Piklo (OAuth : aucune clé à créer). */
export function AiConnect() {
  // Adresse complète calculée après l'hydratation (le serveur ne connaît pas l'origine affichée).
  const [origin, setOrigin] = useState('');
  React.useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/api/mcp`;
  const command = `claude mcp add --transport http --scope user piklo ${url}`;
  const code = 'block w-full break-all rounded-md bg-neutral-100 px-3 py-2 font-mono text-xs text-neutral-900';
  const card = 'space-y-2 rounded-lg border border-neutral-200 p-4 text-sm text-neutral-700';
  return <div className="space-y-4" data-testid="ai-connect">
    <div className="space-y-1">
      <p className="text-sm font-semibold text-neutral-900">Adresse du serveur MCP</p>
      <div className="flex flex-wrap items-center gap-2"><code className={`${code} sm:w-auto sm:flex-1`}>{url}</code><CopyButton text={url}>Copier l&apos;adresse</CopyButton></div>
      <p className="text-xs text-neutral-500">Aucune clé à créer : à la première connexion, l&apos;IA ouvre la page d&apos;autorisation de Piklo. Connectez-vous, cochez les accès (voir, modifier les brouillons, publier), puis « Autoriser ».</p>
    </div>
    <div className="grid gap-3 lg:grid-cols-3">
      <section className={card}>
        <h3 className="font-semibold text-neutral-900">Claude.ai ou Claude Desktop</h3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Paramètres → <strong>Connecteurs</strong> → « Ajouter un connecteur personnalisé ».</li>
          <li>Nom « Piklo », l&apos;adresse ci-dessus, « Ajouter ».</li>
          <li>« Se connecter » : la page d&apos;autorisation de Piklo s&apos;ouvre.</li>
          <li>Dans une conversation, activez Piklo dans le menu des outils.</li>
        </ol>
      </section>
      <section className={card}>
        <h3 className="font-semibold text-neutral-900">ChatGPT</h3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Sur le web : page <strong>Plugins</strong> → « + » → « Ajouter un serveur MCP personnalisé ».</li>
          <li>Nom « Piklo », l&apos;adresse ci-dessus, authentification <strong>OAuth</strong>, puis créer.</li>
          <li>Autorisez les accès sur la page de Piklo.</li>
          <li>Dans une <strong>nouvelle conversation</strong>, tapez <strong>@</strong> et choisissez Piklo.</li>
        </ol>
        <p className="text-xs text-neutral-500">Sans l&apos;option « serveur MCP personnalisé », votre abonnement ou votre rôle ChatGPT ne le permet pas.</p>
      </section>
      <section className={card}>
        <h3 className="font-semibold text-neutral-900">Claude Code</h3>
        <p>Dans le Terminal :</p>
        <code className={code}>{command}</code>
        <CopyButton text={command}>Copier la commande</CopyButton>
        <p>Puis dans Claude Code : <code>/mcp</code> → piklo → « Authenticate » : la page d&apos;autorisation s&apos;ouvre dans le navigateur.</p>
      </section>
    </div>
    <p className="text-xs text-neutral-500">Les IA travaillent en brouillon : rien n&apos;est mis en ligne sans l&apos;accès « publier ». Un accès se retire avec « Révoquer » ci-dessous.</p>
  </div>;
}

/** Actions d'un site depuis le tableau de bord : dupliquer, archiver (réversible), restaurer, supprimer définitivement (nom à taper). */
export function SiteActions({ siteId, name, archived, canPublish = true }: { siteId: string; name: string; archived: boolean; canPublish?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const call = async (method: string, body?: unknown, then?: (data: any) => void) => {
    setBusy(true); setError('');
    const r = await api(`/api/platform/sites/${siteId}`, { method, body });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (then) then(r.data); else window.location.reload();
  };
  const remove = () => {
    const typed = window.prompt(`Supprimer DÉFINITIVEMENT « ${name} » ?\n\nPages, articles, biens, demandes reçues et adresse /s/… seront effacés (les contacts déjà envoyés restent dans le CRM). Impossible à annuler.\n\nTapez le nom du site pour confirmer :`);
    if (typed === null) return;
    void call('POST', { action: 'delete', confirmName: typed });
  };
  const duplicate = () => {
    const copy = window.prompt('Nom de la copie (pages, thème et sections sont copiés ; articles, biens et demandes ne le sont pas) :', `${name} (copie)`);
    if (!copy) return;
    void call('POST', { action: 'duplicate', name: copy, kind: 'demo' }, (d: { siteId: string }) => window.location.assign(`/admin/sites/${d.siteId}`));
  };
  return <span className="flex flex-wrap items-center gap-2">
    {!archived && <button className={btnGhost} disabled={busy} onClick={duplicate}>Dupliquer</button>}
    {canPublish && (archived
      ? <button className={btnGhost} disabled={busy} onClick={() => void call('POST', { action: 'restore' })}>Restaurer</button>
      : <button className={btnGhost} disabled={busy} onClick={() => { if (window.confirm(`Archiver « ${name} » ? Il ne sera plus en ligne ; vous pourrez le restaurer.`)) void call('DELETE'); }}>Archiver</button>)}
    {canPublish && <button className={btnDanger} disabled={busy} onClick={remove}>Supprimer</button>}
    {error && <span className="w-full text-xs text-red-700" role="alert">{error}</span>}
  </span>;
}
