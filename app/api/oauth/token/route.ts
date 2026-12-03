// POST /api/oauth/token — code d'autorisation (PKCE) ou jeton de renouvellement → jetons.
import { getStore } from '@/platform/server';
import { exchangeAuthorizationCode, OAuthError, refreshTokens } from '@/platform/auth/oauth';
import { oauthFailure, oauthJson, preflight, readOAuthBody } from '@/platform/auth/oauth-http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const p = await readOAuthBody(request);
    const grant = p.get('grant_type');
    if (grant === 'authorization_code') {
      return oauthJson(await exchangeAuthorizationCode(getStore(), { code: p.get('code') || undefined, codeVerifier: p.get('code_verifier') || undefined, redirectUri: p.get('redirect_uri') || undefined, clientId: p.get('client_id') || undefined }));
    }
    if (grant === 'refresh_token') {
      return oauthJson(await refreshTokens(getStore(), { refreshToken: p.get('refresh_token') || undefined, clientId: p.get('client_id') || undefined }));
    }
    throw new OAuthError('unsupported_grant_type', 'grant_type : authorization_code ou refresh_token.');
  } catch (error) { return oauthFailure(error, 'token'); }
}
export const OPTIONS = preflight;
