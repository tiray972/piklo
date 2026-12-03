// Réponses JSON des routes du noyau et traduction des erreurs métier.
import { NextResponse } from 'next/server';
import { PlatformError } from './core/store';
import type { AuthResult } from './auth/request';

export const json = (data: unknown, status = 200) => NextResponse.json({ ok: status < 400, data }, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (error: unknown) => {
  if (error instanceof PlatformError) {
    const status = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID: 400, CONFLICT: 409, EXPIRED: 410 }[error.code];
    return NextResponse.json({ ok: false, error: error.message }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
  console.error('[platform]', error);
  return NextResponse.json({ ok: false, error: 'Erreur interne' }, { status: 500 });
};
export const denied = (auth: Extract<AuthResult, { ok: false }>) =>
  NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
