// Serveur MCP de Piklo (voir platform/mcp). Hôte de l'application uniquement (le middleware ferme /api sur les sites).
import { authDeps, sitesBaseHost } from '@/platform/server';
import { handleMcp } from '@/platform/mcp/route';
import { preflight } from '@/platform/auth/oauth-http';

export const dynamic = 'force-dynamic';

const handle = (request: Request) => handleMcp(request, { ...authDeps(), baseHost: sitesBaseHost() });
export { handle as GET, handle as POST, handle as DELETE };
export const OPTIONS = preflight;
