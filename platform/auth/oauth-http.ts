// Réponses HTTP communes des points d'accès OAuth / MCP (CORS ouvert : clients publics, aucun cookie utilisé).
import { NextResponse } from 'next/server';
import { OAuthError } from './oauth';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, MCP-Protocol-Version, Mcp-Session-Id, x-workspace-id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

export const oauthJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } });

export function oauthFailure(error: unknown, scope: string) {
  if (error instanceof OAuthError) return oauthJson({ error: error.error, error_description: error.description }, error.status);
  console.error(`[piklo:oauth] ${scope}:`, error);
  return oauthJson({ error: 'server_error', error_description: 'Erreur interne du serveur d\'autorisation.' }, 500);
}

export const preflight = () => new NextResponse(null, { status: 204, headers: CORS_HEADERS });

/** Corps d'une requête OAuth : formulaire (norme) ou JSON (toléré). */
export async function readOAuthBody(request: Request): Promise<URLSearchParams> {
  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  const text = (await request.text()).slice(0, 16_384);
  if (type === 'application/json') {
    const data = JSON.parse(text || '{}') as Record<string, unknown>;
    return new URLSearchParams(Object.entries(data).filter(([, v]) => typeof v === 'string') as [string, string][]);
  }
  return new URLSearchParams(text);
}
