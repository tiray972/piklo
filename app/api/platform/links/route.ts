// Lien agence ↔ client (toutes les pages du client), voir platform/core/spaces.ts.
// GET : côté client, ses agences et l'annuaire des agences ; côté agence, ses clients et ses invitations en attente.
// POST { agencyWorkspaceId, permission } : le client confie son espace à une agence (ou change la permission).
// DELETE ?agence=<ws> : le client retire l'agence ; ?client=<ws> : l'agence cesse de suivre ce client.
// Propriétaire ou admin du workspace (Nexus) seulement ; jamais un assistant IA.
import { getStore, operatorFor, settingsNow } from '@/platform/server';
import { agenciesOfClient, clientsOfAgency, dropClient, linkAgency, pendingInvites, unlinkAgency } from '@/platform/core/spaces';
import { visibleAgencies } from '@/platform/core/partner';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  const { operator: op } = auth;
  try {
    const store = getStore();
    const mine = await agenciesOfClient(store, op.workspaceId);
    const agencies = visibleAgencies((await settingsNow()).agencies, mine.map((l) => l.agencyWorkspaceId)).filter((a) => a.workspaceId !== op.workspaceId);
    return json({
      agencies, mine,
      ...(op.tier === 'agence' ? { clients: await clientsOfAgency(store, op.workspaceId), invites: await pendingInvites(store, op.workspaceId) } : {}),
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { agencyWorkspaceId?: string; permission?: string };
    const linked = (await agenciesOfClient(getStore(), auth.operator.workspaceId)).map((l) => l.agencyWorkspaceId);
    return json(await linkAgency(getStore(), auth.operator, { agencyWorkspaceId: String(body.agencyWorkspaceId ?? ''), permission: String(body.permission ?? '') }, visibleAgencies((await settingsNow()).agencies, linked)));
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const q = new URL(request.url).searchParams;
    if (q.get('client')) return json(await dropClient(getStore(), auth.operator, String(q.get('client'))));
    return json(await unlinkAgency(getStore(), auth.operator, String(q.get('agence') ?? '')));
  } catch (error) { return fail(error); }
}
