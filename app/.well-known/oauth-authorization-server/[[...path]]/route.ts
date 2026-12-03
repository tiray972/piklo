// Métadonnées du serveur d'autorisation (RFC 8414).
import { authorizationServerMetadata, requestOrigin } from '@/platform/auth/oauth';
import { oauthJson, preflight } from '@/platform/auth/oauth-http';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => oauthJson(authorizationServerMetadata(requestOrigin(request)));
export const OPTIONS = preflight;
