// Écran « Abonnement et modules » : ?chemin=/api/billing/… est relayé à Nexus avec la session de la personne connectée.
// Un assistant IA (OAuth) n'y accède pas : il ne peut ni voir les factures, ni acheter.
import { operatorFor } from '@/platform/server';
import { billingCall } from '@/platform/core/subscription';
import { nexusRequest } from '@/platform/core/nexus-client';
import { PlatformError } from '@/platform/core/store';
import { denied, fail, json } from '@/platform/http';

export const dynamic = 'force-dynamic';

async function relay(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (!nexusBaseUrl || !auth.nexusToken) throw new PlatformError('INVALID', 'Possible seulement depuis le back-office connecté à Nexus');
    const ws = auth.operator.workspaceId, body = request.method === 'GET' || request.method === 'DELETE' ? undefined : await request.json().catch(() => ({}));
    const call = billingCall(ws, request.method, new URL(request.url).searchParams.get('chemin'), body);
    const r = await nexusRequest<{ data?: unknown }>({ nexusBaseUrl, token: auth.nexusToken }, ws, call.path, { method: call.method, body: call.body });
    if (!r.ok) return Response.json({ ok: false, error: r.data?.message || r.data?.error || 'Nexus n\'a pas répondu, réessayez.' }, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
    return json(r.data?.data ?? null);
  } catch (error) { return fail(error); }
}
export { relay as GET, relay as POST, relay as PATCH, relay as DELETE };
