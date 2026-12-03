// Métadonnées de la ressource protégée (serveur MCP) : où trouver le serveur d'autorisation (RFC 9728).
import { protectedResourceMetadata, requestOrigin } from '@/platform/auth/oauth';
import { oauthJson, preflight } from '@/platform/auth/oauth-http';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => oauthJson(protectedResourceMetadata(requestOrigin(request)));
export const OPTIONS = preflight;
