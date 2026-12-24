// « Mon agenda » : GET état (prestations, Google Agenda, prochains rendez-vous) ; POST { action: 'ouvrir' | 'google' } →
// { url } à ouvrir. Réservé à l'espace propriétaire du site : une agence invitée n'entre pas dans l'agenda du client.
import { getStore, operatorFor } from '@/platform/server';
import { agendaView, googleAgendaUrl, openAgendaUrl, prepareAgenda } from '@/platform/core/agenda';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';
import type { AuthResult } from '@/platform/auth/request';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

function nexusDeps(auth: Extract<AuthResult, { ok: true }>) {
  const nexusBaseUrl = process.env.NEXUS_API_URL;
  if (!nexusBaseUrl || !auth.nexusToken) throw new PlatformError('INVALID', 'Possible seulement depuis le back-office connecté à Nexus');
  return { nexusBaseUrl, token: auth.nexusToken };
}

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await agendaView(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, nexusDeps(auth))); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const deps = nexusDeps(auth), ws = auth.operator.workspaceId;
    const { action } = await request.json().catch(() => ({})) as { action?: string };
    if (action !== 'ouvrir' && action !== 'google') throw new PlatformError('INVALID', 'Action inconnue');
    const prepared = await prepareAgenda(getStore(), ws, siteId, deps);
    if (action === 'google') {
      const h = request.headers;
      const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
      return json({ url: await googleAgendaUrl(deps, ws, `${origin}/admin/sites/${siteId}/agenda`) });
    }
    return json({ url: await openAgendaUrl(deps, ws), created: prepared.created });
  } catch (error) { return fail(error); }
}
