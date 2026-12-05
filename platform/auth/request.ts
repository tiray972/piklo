/**
 * Authentification d'une requête d'opérateur, sans état côté navigateur hormis deux cookies :
 *  - `Authorization: Bearer <JWT Nexus>` + en-tête `x-workspace-id` (outils, scripts, Claude Code) ;
 *  - `Authorization: Bearer pko_at_…` : assistant IA autorisé par OAuth (workspace et portées fixés par l'autorisation) ;
 *  - cookies du back-office : `piklo_session` (JWT Nexus, httpOnly) + `piklo_ws` (workspace choisi). Toute écriture par
 *    cookie exige une origine identique (protection CSRF).
 * Le workspace n'est jamais pris tel quel : Nexus confirme l'appartenance et le rôle.
 */
import { can, nexusOperator, type Capability, type NexusConfig, type Operator } from './nexus';
import { verifyAccessToken } from './oauth';
import type { PlatformStore } from '../core/store';

export const SESSION_COOKIE = 'piklo_session';
export const WORKSPACE_COOKIE = 'piklo_ws';

/** `nexusToken` : jeton Nexus de l'opérateur (serveur uniquement, jamais renvoyé au navigateur) pour appeler Nexus en son nom. */
export type AuthResult = { ok: true; operator: Operator; nexusToken?: string } | { ok: false; status: 400 | 401 | 403 | 404 | 503; error: string };

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

/** Même origine (Origin, sinon Referer) que l'hôte appelé : exigé pour toute écriture authentifiée par cookie. */
export function sameOrigin(request: Request): boolean {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim().toLowerCase();
  const source = request.headers.get('origin') || request.headers.get('referer');
  if (!host || !source) return false;
  try { return new URL(source).host.toLowerCase() === host; } catch { return false; }
}

export interface AuthDeps { store: PlatformStore; nexus: NexusConfig | null }

export async function authenticate(request: Request, need: Capability, deps: AuthDeps, opts: { allowOAuth?: boolean } = {}): Promise<AuthResult> {
  const header = request.headers.get('authorization') || '';
  let operator: Operator | null = null;
  let nexusToken: string | undefined;
  if (header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token.startsWith('pko_at_')) {
      if (!opts.allowOAuth) return { ok: false, status: 401, error: 'Jeton d\'assistant IA accepté seulement sur /api/mcp' };
      operator = await verifyAccessToken(deps.store, token);
    } else {
      if (!deps.nexus) return { ok: false, status: 503, error: 'Authentification Nexus non configurée (NEXUS_API_URL)' };
      const workspaceId = request.headers.get('x-workspace-id') || '';
      if (!workspaceId) return { ok: false, status: 400, error: 'En-tête x-workspace-id obligatoire avec un jeton Nexus' };
      operator = await nexusOperator(token, workspaceId, deps.nexus);
      nexusToken = token;
    }
  } else {
    const token = readCookie(request, SESSION_COOKIE);
    const workspaceId = readCookie(request, WORKSPACE_COOKIE);
    if (token && workspaceId) {
      if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request)) return { ok: false, status: 403, error: 'Origine refusée' };
      if (!deps.nexus) return { ok: false, status: 503, error: 'Authentification Nexus non configurée (NEXUS_API_URL)' };
      operator = await nexusOperator(token, workspaceId, deps.nexus);
      nexusToken = token;
    }
  }
  if (!operator) return { ok: false, status: 401, error: 'Opérateur non autorisé' };
  if (!can(operator, need)) return { ok: false, status: 403, error: `Droit insuffisant (${need}) pour le rôle ${operator.role}` };
  return { ok: true, operator, ...(nexusToken && operator.via === 'nexus' ? { nexusToken } : {}) };
}
