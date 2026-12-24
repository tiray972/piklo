// Connexion du site au CRM Nexus : GET état (clé masquée) ; POST { auto: true } crée la clé dans Nexus au nom de
// l'opérateur, ou POST { apiKey } enregistre une clé collée ; DELETE déconnecte (et révoque la clé créée par Piklo, elle seule). Les demandes en attente partent ensuite.
import { after } from 'next/server';
import { getStore, operatorFor } from '@/platform/server';
import { autoConnectCrm, connectCrm, crmStatus, deliverLead, disconnectCrm, pendingLeadIds } from '@/platform/core/leads';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await crmStatus(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const op = auth.operator;
    const body = await request.json().catch(() => ({})) as { auto?: boolean; apiKey?: string };
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    let view;
    if (body.auto) {
      if (!nexusBaseUrl || !auth.nexusToken) throw new PlatformError('INVALID', 'Connexion automatique possible seulement depuis le back-office connecté à Nexus');
      view = await autoConnectCrm(getStore(), op.workspaceId, siteId, { nexusBaseUrl, token: auth.nexusToken, by: op.label });
    } else view = await connectCrm(getStore(), op.workspaceId, siteId, { apiKey: String(body.apiKey ?? '') }, op.label);
    if (nexusBaseUrl) after(async () => {
      for (const id of await pendingLeadIds(getStore(), siteId)) await deliverLead(getStore(), siteId, id, { nexusBaseUrl }).catch((e) => console.error('[crm] renvoi', e));
    });
    return json(view);
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try { return json(await disconnectCrm(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, process.env.NEXUS_API_URL ? { nexusBaseUrl: process.env.NEXUS_API_URL } : undefined)); } catch (error) { return fail(error); }
}
