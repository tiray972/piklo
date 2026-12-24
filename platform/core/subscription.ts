/**
 * « Abonnement et modules » dans Piklo : relais vers Nexus Core, qui décide de tout. Seules les routes de cet écran passent,
 * et l'espace est toujours celui de la session, quoi que demande le navigateur.
 */
import { PlatformError } from './store';

const ROUTES: Record<string, string[]> = {
  '/api/billing/rights': ['GET'], '/api/billing/quotes': ['GET', 'POST', 'DELETE'], '/api/billing/quotes/confirm': ['POST'], '/api/billing/subscription': ['POST'],
  '/api/billing/invoices': ['GET'], '/api/billing/portal': ['POST'], '/api/billing/requests': ['POST'], '/api/billing/codes': ['POST'], '/api/workspace/modules': ['PATCH'],
};
export function billingCall(workspaceId: string, method: string, target: string | null, body: unknown): { path: string; method: string; body?: unknown } {
  let url: URL;
  try { url = new URL(target ?? '', 'http://nexus.invalid'); } catch { throw new PlatformError('INVALID', 'Demande invalide'); }
  if (url.host !== 'nexus.invalid' || !Object.hasOwn(ROUTES, url.pathname) || !ROUTES[url.pathname].includes(method)) throw new PlatformError('INVALID', 'Demande invalide');
  const query = new URLSearchParams({ workspaceId }), id = url.searchParams.get('id');
  if (id) query.set('id', id);
  const sent = body && typeof body === 'object' && !Array.isArray(body) ? { ...(body as Record<string, unknown>), workspaceId } : { workspaceId };
  return { path: `${url.pathname}?${query}`, method, ...(method !== 'GET' && method !== 'DELETE' && { body: sent }) };
}
