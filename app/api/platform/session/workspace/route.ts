// POST /api/platform/session/workspace { workspaceId } — choisir le workspace de travail (Nexus confirme l'appartenance).
import { NextResponse } from 'next/server';
import { nexusOperator } from '@/platform/auth/nexus';
import { nexusConfig } from '@/platform/server';
import { readCookie, sameOrigin, SESSION_COOKIE } from '@/platform/auth/request';
import { setWorkspace } from '@/platform/auth/cookies';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: 'Origine refusée' }, { status: 403 });
  const nexus = nexusConfig();
  const token = readCookie(request, SESSION_COOKIE);
  if (!nexus || !token) return NextResponse.json({ ok: false, error: 'Non connecté' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const operator = await nexusOperator(token, String(body.workspaceId || ''), nexus);
  if (!operator) return NextResponse.json({ ok: false, error: 'Workspace inaccessible avec ce compte' }, { status: 403 });
  const response = NextResponse.json({ ok: true, data: { workspaceId: operator.workspaceId, role: operator.role } });
  setWorkspace(response, request, operator.workspaceId);
  return response;
}
