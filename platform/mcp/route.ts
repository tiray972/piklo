// Gestionnaire de /api/mcp (Streamable HTTP, sans état) :
//  - jeton OAuth (ChatGPT, Claude.ai…) : URL seule, découverte par la réponse 401 (WWW-Authenticate) ;
//  - jeton Nexus + en-tête x-workspace-id (Claude Code, scripts).
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { authenticate, type AuthDeps } from '../auth/request';
import { requestOrigin, resourceMetadataUrl } from '../auth/oauth';
import { CORS_HEADERS } from '../auth/oauth-http';
import { buildMcpServer } from './server';

export async function handleMcp(request: Request, deps: AuthDeps & { baseHost: string }): Promise<Response> {
  const auth = await authenticate(request, 'read', deps, { allowOAuth: true });
  if (!auth.ok) {
    const headers: Record<string, string> = { ...CORS_HEADERS, 'Content-Type': 'application/json' };
    if (auth.status === 401) {
      const hasToken = (request.headers.get('authorization') || '').startsWith('Bearer ');
      headers['WWW-Authenticate'] = `Bearer resource_metadata="${resourceMetadataUrl(requestOrigin(request))}"${hasToken ? ', error="invalid_token"' : ''}`;
    }
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status, headers });
  }
  const server = buildMcpServer(auth.operator, { store: deps.store, baseHost: deps.baseHost, appOrigin: requestOrigin(request), nexusBaseUrl: process.env.NEXUS_API_URL });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  } finally {
    await server.close();
  }
}
