// POST /api/platform/session/inscription { name, email, password, invite? } — création de compte d'un client en
// libre-service (ouvert dans les réglages) ou invité par son agence (jeton d'invitation valide) : Nexus crée
// l'utilisateur et son workspace ; la session s'ouvre sur ce workspace.
import { NextResponse } from 'next/server';
import { nexusOperator, nexusRegister, nexusWorkspaces } from '@/platform/auth/nexus';
import { getStore, nexusConfig, selfServeOpen } from '@/platform/server';
import { inviteByToken } from '@/platform/core/spaces';
import { sameOrigin } from '@/platform/auth/request';
import { setSession, setWorkspace } from '@/platform/auth/cookies';

export const dynamic = 'force-dynamic';

const attempts = new Map<string, { start: number; count: number }>();
const no = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return no(403, 'Origine refusée');
  const body = await request.json().catch(() => ({}));
  // Libre-service fermé : seul un client invité par son agence (lien valide) peut créer son compte.
  const invite = body.invite ? await inviteByToken(getStore(), String(body.invite)) : null;
  if (!(await selfServeOpen()) && invite?.status !== 'pending') return no(404, 'Création de compte fermée : Piklo est réservé à l\'agence pour le moment.');
  const nexus = nexusConfig();
  if (!nexus) return no(503, 'Authentification Nexus non configurée (NEXUS_API_URL)');
  const name = String(body.name || '').trim().slice(0, 100);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 200);
  const password = String(body.password || '').slice(0, 200);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8) return no(400, 'Nom, e-mail valide et mot de passe de 8 caractères au moins.');
  // Limite simple par adresse IP (5 comptes / heure et par instance) ; Nexus applique ses propres règles.
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const now = Date.now(), a = attempts.get(ip);
  if (a && now - a.start < 3_600_000 && ++a.count > 5) return no(429, 'Trop de créations de compte, réessayez plus tard.');
  if (!a || now - a.start >= 3_600_000) { if (attempts.size > 5000) attempts.clear(); attempts.set(ip, { start: now, count: 1 }); }

  const reg = await nexusRegister({ name, email, password }, nexus);
  if (!reg.ok) return no(reg.status, reg.error);
  const workspaces = (await nexusWorkspaces(reg.accessToken, nexus)) ?? [];
  const response = NextResponse.json({ ok: true, data: { workspaces } }, { headers: { 'Cache-Control': 'no-store' } });
  setSession(response, request, reg.accessToken);
  if (workspaces.length === 1 && await nexusOperator(reg.accessToken, workspaces[0].id, nexus)) setWorkspace(response, request, workspaces[0].id);
  return response;
}
