// GET — services SimplyMeet actifs du workspace du site (choix de l'agenda d'une section « Prise de rendez-vous »).
import { getStore, operatorFor } from '@/platform/server';
import { siteOf } from '@/platform/core/sites';
import { listBookingServices } from '@/platform/core/booking';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const site = await siteOf(getStore(), auth.operator.workspaceId, (await ctx.params).siteId);
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (!nexusBaseUrl) throw new PlatformError('INVALID', 'CRM non configuré');
    return json({ services: await listBookingServices(site.workspaceId, { nexusBaseUrl }) });
  } catch (error) { return fail(error); }
}
