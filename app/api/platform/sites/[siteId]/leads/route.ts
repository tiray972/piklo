// Demandes reçues par un site : GET liste ; POST { leadId } renvoie une demande en attente au CRM, POST { all: true }
// renvoie toutes les demandes en attente.
import { getStore, operatorFor } from '@/platform/server';
import { listLeads, pendingLeadIds, retryLead } from '@/platform/core/leads';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listLeads(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (!nexusBaseUrl) throw new PlatformError('INVALID', 'CRM non configuré sur ce serveur (NEXUS_API_URL)');
    const body = await request.json().catch(() => ({})) as { leadId?: string; all?: boolean };
    const ids = body.all ? await pendingLeadIds(getStore(), siteId) : [String(body.leadId ?? '')];
    const results = [];
    for (const id of ids.slice(0, 50)) results.push({ id, ...(await retryLead(getStore(), auth.operator.workspaceId, siteId, id, { nexusBaseUrl })) });
    return json({ results });
  } catch (error) { return fail(error); }
}
