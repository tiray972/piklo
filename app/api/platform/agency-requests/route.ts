// Statut agence demandé par un espace, validé par la plateforme (platform/core/spaces.ts).
// POST { name, message? } : l'espace (propriétaire ou admin) demande à devenir agence.
// GET : demandes en attente (plateforme) ; PUT { workspaceId, approve } : accepter (ajoutée aux agences) ou refuser.
import { getStore, operatorFor } from '@/platform/server';
import { decideAgencyRequest, listAgencyRequests, requestAgency } from '@/platform/core/spaces';
import { canEditSettings } from '@/platform/core/settings';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  if (!canEditSettings(auth.operator)) return denied({ ok: false, status: 403, error: 'Réservé à la plateforme.' });
  try { return json(await listAgencyRequests(getStore())); } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { name?: string; message?: string };
    return json(await requestAgency(getStore(), auth.operator, { name: String(body.name ?? ''), message: String(body.message ?? '') }));
  } catch (error) { return fail(error); }
}

export async function PUT(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { workspaceId?: string; approve?: boolean };
    return json(await decideAgencyRequest(getStore(), auth.operator, String(body.workspaceId ?? ''), body.approve === true));
  } catch (error) { return fail(error); }
}
