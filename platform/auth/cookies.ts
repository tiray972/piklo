// Cookies du back-office : hôte de l'application seulement (aucun attribut Domain : jamais envoyés aux sites).
import type { NextResponse } from 'next/server';
import { SESSION_COOKIE, WORKSPACE_COOKIE } from './request';

const secure = (request: Request) =>
  (request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '')).split(',')[0].trim() === 'https'
  || process.env.NODE_ENV === 'production' && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(request.url).host);

const base = (request: Request) => ({ httpOnly: true, sameSite: 'lax' as const, secure: secure(request), path: '/', maxAge: 7 * 86_400 });

export function setSession(response: NextResponse, request: Request, token: string) { response.cookies.set(SESSION_COOKIE, token, base(request)); }
export function setWorkspace(response: NextResponse, request: Request, workspaceId: string) { response.cookies.set(WORKSPACE_COOKIE, workspaceId, base(request)); }
export function clearSession(response: NextResponse, request: Request) {
  response.cookies.set(SESSION_COOKIE, '', { ...base(request), maxAge: 0 });
  response.cookies.set(WORKSPACE_COOKIE, '', { ...base(request), maxAge: 0 });
}
