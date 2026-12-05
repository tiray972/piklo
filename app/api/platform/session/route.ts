// POST /api/platform/session { email, password } — connexion par le compte Nexus (appel serveur à serveur) ;
// cookie httpOnly sur l'hôte de l'application. Un seul workspace : il est choisi d'office.
// DELETE /api/platform/session — déconnexion.
import { NextResponse } from 'next/server';
import { nexusLogin, nexusOperator, nexusWorkspaces } from '@/platform/auth/nexus';
import { nexusConfig } from '@/platform/server';
import { sameOrigin } from '@/platform/auth/request';
import { clearSession, setSession, setWorkspace } from '@/platform/auth/cookies';

export const dynamic = 'force-dynamic';

const attempts = new Map<string, { start: number; count: number }>();

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: 'Origine refusée' }, { status: 403 });
  const nexus = nexusConfig();
  if (!nexus) return NextResponse.json({ ok: false, error: 'Authentification Nexus non configurée (NEXUS_API_URL)' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 200), password = String(body.password || '').slice(0, 200);
  if (!email || !password) return NextResponse.json({ ok: false, error: 'E-mail et mot de passe requis' }, { status: 400 });
  // Limite simple par e-mail (10 essais / 15 min et par instance) ; Nexus applique ses propres règles.
  const now = Date.now(), a = attempts.get(email);
  if (a && now - a.start < 900_000 && ++a.count > 10) return NextResponse.json({ ok: false, error: 'Trop d\'essais, réessayez dans 15 minutes.' }, { status: 429 });
  if (!a || now - a.start >= 900_000) { if (attempts.size > 5000) attempts.clear(); attempts.set(email, { start: now, count: 1 }); }

  const login = await nexusLogin(email, password, nexus);
  if (!login.ok) return NextResponse.json({ ok: false, error: login.error }, { status: login.status });
  attempts.delete(email);
  const workspaces = (await nexusWorkspaces(login.accessToken, nexus)) ?? [];
  const response = NextResponse.json({ ok: true, data: { workspaces } }, { headers: { 'Cache-Control': 'no-store' } });
  setSession(response, request, login.accessToken);
  if (workspaces.length === 1 && await nexusOperator(login.accessToken, workspaces[0].id, nexus)) setWorkspace(response, request, workspaces[0].id);
  return response;
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: 'Origine refusée' }, { status: 403 });
  const response = NextResponse.json({ ok: true, data: null });
  clearSession(response, request);
  return response;
}
