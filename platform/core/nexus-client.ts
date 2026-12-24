/**
 * Appels de serveur à serveur vers Nexus au nom de l'opérateur (son jeton, son workspace) : création de clés d'entrée,
 * d'automatisations, de services de réservation. Les erreurs deviennent des PlatformError lisibles dans le back-office.
 */
import { PlatformError } from './store';

export interface NexusDeps { nexusBaseUrl: string; token: string; fetcher?: typeof fetch }

export async function nexusRequest<T = unknown>(deps: NexusDeps, workspaceId: string, path: string, init: { method?: string; body?: unknown; appId?: string } = {}) {
  const base = deps.nexusBaseUrl.replace(/\/$/, '');
  let res: Response;
  try {
    res = await (deps.fetcher ?? fetch)(`${base}${path}`, {
      method: init.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${deps.token}`, 'x-workspace-id': workspaceId, 'x-app-id': init.appId ?? 'piklo' },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new PlatformError('CONFLICT', `CRM injoignable : ${(error as Error).message}`.slice(0, 200));
  }
  const data = await res.json().catch(() => null) as (T & { data?: unknown; error?: string; message?: string }) | null;
  return { status: res.status, ok: res.ok, data };
}

const reason = (d: { error?: string; message?: string } | null) => (d?.error || d?.message ? ` : ${d.error || d.message}` : '');

/** Crée une clé d'entrée `inbound.leads` dans le workspace (rôle admin requis côté Nexus) ; renvoie la clé brute. */
export async function createInboundKey(deps: NexusDeps, workspaceId: string, name: string) {
  const r = await nexusRequest<{ apiKey?: string }>(deps, workspaceId, '/api/workspace/api-keys', { method: 'POST', body: { name: name.slice(0, 80), scopes: ['inbound.leads'] } });
  if (r.status === 403) throw new PlatformError('FORBIDDEN', 'Il faut être administrateur de ce workspace dans le CRM pour le relier');
  const apiKey = r.data?.apiKey || (r.data?.data as { apiKey?: string } | undefined)?.apiKey;
  if (!r.ok || !apiKey) throw new PlatformError('CONFLICT', `Le CRM a refusé la création de la clé (${r.status}${reason(r.data)})`);
  return apiKey;
}

/** Révoque dans le CRM la clé d'un site qui se déconnecte, et elle seule. Sans réponse, la déconnexion a quand même lieu : la clé reste à révoquer dans le CRM. */
export async function revokeInboundKey(deps: { nexusBaseUrl: string; fetcher?: typeof fetch }, c: { workspaceId: string; apiKey: string; source: string }) {
  try {
    const res = await (deps.fetcher ?? fetch)(`${deps.nexusBaseUrl.replace(/\/$/, '')}/api/integrations/sites/status?source=${encodeURIComponent(c.source)}`, { method: 'DELETE', headers: { 'x-nexus-workspace-id': c.workspaceId, 'x-nexus-api-key': c.apiKey }, signal: AbortSignal.timeout(8_000) });
    return res.ok || res.status === 401; // 401 : déjà révoquée
  } catch { return false; }
}

export interface AutomationDef { name: string; isActive: boolean; trigger: { type: string; conditions?: { field: string; operator: string; value: unknown }[] }; actions: { type: string; params: Record<string, unknown> }[] }

/**
 * Crée les automatisations absentes (repérées par leur nom : relancer ne crée pas de doublon). Renvoie, pour chacune,
 * son id et si elle vient d'être créée. Nexus exige le rôle admin (« manage_settings »).
 */
export async function ensureAutomations(deps: NexusDeps, workspaceId: string, defs: AutomationDef[]) {
  const list = await nexusRequest<{ data?: { id: string; name: string }[] }>(deps, workspaceId, '/api/automations');
  if (list.status === 403) throw new PlatformError('FORBIDDEN', 'Il faut être administrateur de ce workspace dans le CRM pour créer les automatisations');
  if (list.status === 423) throw new PlatformError('FORBIDDEN', 'Le CRM n\'est pas compris dans votre formule : les demandes restent dans « Demandes reçues ».');
  if (!list.ok) throw new PlatformError('CONFLICT', `Lecture des automatisations impossible (${list.status}${reason(list.data)})`);
  const existing = new Map(((list.data?.data as { id: string; name: string }[]) || []).map((a) => [a.name, a.id]));
  const out: { name: string; id: string; created: boolean; isActive: boolean }[] = [];
  for (const def of defs) {
    const id = existing.get(def.name);
    if (id) { out.push({ name: def.name, id, created: false, isActive: def.isActive }); continue; }
    const r = await nexusRequest(deps, workspaceId, '/api/automations', { method: 'POST', body: def });
    if (r.status === 403) throw new PlatformError('FORBIDDEN', 'Il faut être administrateur de ce workspace dans le CRM pour créer les automatisations');
    const newId = (r.data?.data as { id?: string } | undefined)?.id;
    if (!r.ok || !newId) throw new PlatformError('CONFLICT', `Automatisation « ${def.name} » refusée (${r.status}${reason(r.data)})`);
    out.push({ name: def.name, id: newId, created: true, isActive: def.isActive });
  }
  return out;
}
