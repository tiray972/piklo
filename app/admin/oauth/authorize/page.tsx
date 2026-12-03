// Consentement OAuth : un assistant IA (ChatGPT, Claude…) demande l'accès au serveur MCP de Piklo. L'opérateur connecté
// par Nexus coche les accès qu'il accorde, pour SON workspace actuel, dans la limite de son rôle.
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore } from '@/platform/server';
import { checkAuthorizationRequest, grantableScopes, OAUTH_SCOPES, OAuthError, RedirectableOAuthError, redirectWith } from '@/platform/auth/oauth';
import { btnGhost, btnPrimary } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

export default async function Authorize(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await props.searchParams;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && k !== 'erreur') params.set(k, v);
  const self = `/admin/oauth/authorize?${params.toString()}`;
  const session = await adminSession();
  if (!session.operator) redirect(`/admin/connexion?suite=${encodeURIComponent(self)}`);
  const h = await headers();
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
  const proto = (h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')).split(',')[0].trim();
  const origin = `${proto}://${host}`;
  let request;
  try {
    request = await checkAuthorizationRequest(getStore(), params, origin);
  } catch (error) {
    if (error instanceof RedirectableOAuthError) redirect(redirectWith(error.redirectUri, { error: error.error, error_description: error.description, state: error.state }, origin));
    return <main className="mx-auto max-w-md px-4 py-16"><h1 className="text-xl font-bold">Demande refusée</h1><p className="text-sm text-neutral-700">{error instanceof OAuthError ? error.description : 'Erreur interne'}</p></main>;
  }
  const op = session.operator;
  const allowed = grantableScopes(op.role);
  const erreur = typeof raw.erreur === 'string' ? raw.erreur : '';
  return <main className="mx-auto max-w-lg space-y-6 px-4 py-12">
    <div>
      <h1 className="text-2xl font-bold">Autoriser « {request.client.client_name} »</h1>
      <p className="text-sm text-neutral-600">Cet assistant demande à gérer les sites Piklo du workspace <strong>{op.workspaceName || op.workspaceId}</strong> en votre nom ({op.name}, {op.role}). Vous pourrez révoquer cet accès à tout moment depuis le tableau de bord.</p>
      <p className="mt-2 text-xs text-neutral-500">Retour vers : {new URL(request.redirectUri).host}</p>
    </div>
    {erreur && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
    <form method="post" action="/api/oauth/authorize" className="space-y-4">
      <input type="hidden" name="request" value={params.toString()} />
      <fieldset className="space-y-2">
        {request.scope.map((s) => <label key={s} className={`flex items-start gap-2 rounded-md border p-3 text-sm ${allowed.includes(s) ? 'border-neutral-300 bg-white' : 'border-neutral-200 bg-neutral-100 text-neutral-400'}`}>
          <input type="checkbox" name="scope" value={s} defaultChecked={allowed.includes(s) && !OAUTH_SCOPES[s].sensible} disabled={!allowed.includes(s)} className="mt-1" />
          <span><strong>{s}</strong> — {OAUTH_SCOPES[s].label}{!allowed.includes(s) && ' (non permis par votre rôle)'}</span>
        </label>)}
      </fieldset>
      <div className="flex gap-2">
        <button className={btnPrimary} name="decision" value="accorder">Autoriser</button>
        <button className={btnGhost} name="decision" value="refuser">Refuser</button>
      </div>
    </form>
  </main>;
}
