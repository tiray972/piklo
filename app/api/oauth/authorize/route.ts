// POST /api/oauth/authorize — formulaire de consentement de /admin/oauth/authorize : l'opérateur connecté (cookies,
// même origine) accorde les accès cochés → redirection vers le client avec le code (ou une erreur access_denied).
import { NextResponse } from 'next/server';
import { getStore, operatorFor } from '@/platform/server';
import { approveAuthorization, checkAuthorizationRequest, OAuthError, redirectWith, requestOrigin } from '@/platform/auth/oauth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'read');
  const form = await request.formData();
  const params = new URLSearchParams(String(form.get('request') || ''));
  const origin = requestOrigin(request);
  try {
    if (!auth.ok) throw new OAuthError('access_denied', auth.error, auth.status);
    if (auth.operator.via !== 'nexus') throw new OAuthError('access_denied', 'Connexion par session requise.', 403);
    const req = await checkAuthorizationRequest(getStore(), params, origin);
    if (form.get('decision') !== 'accorder') return NextResponse.redirect(redirectWith(req.redirectUri, { error: 'access_denied', state: req.state }, origin), 303);
    const granted = form.getAll('scope').map(String);
    return NextResponse.redirect(await approveAuthorization(getStore(), req, auth.operator, origin, granted), 303);
  } catch (error) {
    const message = error instanceof OAuthError ? error.description : 'Erreur interne';
    if (!(error instanceof OAuthError)) console.error('[piklo:oauth] authorize', error);
    const back = new URL('/admin/oauth/authorize', origin);
    params.forEach((v, k) => back.searchParams.set(k, v));
    back.searchParams.set('erreur', message.slice(0, 200));
    return NextResponse.redirect(back, 303);
  }
}
