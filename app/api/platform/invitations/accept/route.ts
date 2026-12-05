// POST /api/platform/invitations/accept { token, workspaceId } — le client accepte l'invitation de son agence dans un
// de SES workspaces Nexus (propriétaire ou admin, confirmé par Nexus). L'espace du client n'a pas encore accès à Piklo
// (libre-service fermé, aucun lien) : il est admis pour cette seule acceptation, jamais celui de l'agence qui invite.
import { NextResponse } from 'next/server';
import { nexusOperator } from '@/platform/auth/nexus';
import { getStore, nexusConfig } from '@/platform/server';
import { readCookie, sameOrigin, SESSION_COOKIE } from '@/platform/auth/request';
import { setWorkspace } from '@/platform/auth/cookies';
import { acceptInvite, inviteByToken } from '@/platform/core/spaces';
import { fail } from '@/platform/http';

export const dynamic = 'force-dynamic';
const no = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return no(403, 'Origine refusée');
  const nexus = nexusConfig();
  const session = readCookie(request, SESSION_COOKIE);
  if (!nexus || !session) return no(401, 'Connectez-vous d\'abord.');
  const body = await request.json().catch(() => ({})) as { token?: string; workspaceId?: string };
  const token = String(body.token ?? '');
  try {
    const invite = await inviteByToken(getStore(), token);
    if (!invite) return no(404, 'Invitation introuvable');
    const operator = await nexusOperator(session, String(body.workspaceId ?? ''), {
      ...nexus, tierOf: async (ws) => (ws === invite.agencyWorkspaceId ? null : (await nexus.tierOf?.(ws)) ?? 'libre'),
    });
    if (!operator) return no(403, 'Espace inaccessible avec ce compte.');
    const out = await acceptInvite(getStore(), operator, token);
    const response = NextResponse.json({ ok: true, data: out }, { headers: { 'Cache-Control': 'no-store' } });
    setWorkspace(response, request, operator.workspaceId);
    return response;
  } catch (error) { return fail(error); }
}
