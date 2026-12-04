// Pack métier : GET état ; POST { welcomeEmail?, booking? } installe connexion CRM, automatisations du site et agenda
// SimplyMeet (admin du workspace dans Nexus). Rejouable sans doublon.
import { getStore, operatorFor } from '@/platform/server';
import { applyPack, packStatus } from '@/platform/core/pack';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await packStatus(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (!nexusBaseUrl || !auth.nexusToken) throw new PlatformError('INVALID', 'Possible seulement depuis le back-office connecté à Nexus');
    const body = await request.json().catch(() => ({})) as { welcomeEmail?: boolean; booking?: boolean };
    return json(await applyPack(getStore(), auth.operator.workspaceId, (await ctx.params).siteId,
      { nexusBaseUrl, token: auth.nexusToken, by: auth.operator.label }, { welcomeEmail: body.welcomeEmail !== false, booking: body.booking !== false }));
  } catch (error) { return fail(error); }
}
