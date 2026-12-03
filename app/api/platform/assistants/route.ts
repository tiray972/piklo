// GET /api/platform/assistants — assistants IA autorisés (OAuth) sur le workspace ; DELETE ?id=grant_… — révoquer.
import { NextResponse } from 'next/server';
import { getStore, operatorFor } from '@/platform/server';
import { listGrants, OAuthError, revokeGrantForWorkspace } from '@/platform/auth/oauth';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listGrants(getStore(), auth.operator.workspaceId)); } catch (error) { return fail(error); }
}

export async function DELETE(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    await revokeGrantForWorkspace(getStore(), auth.operator.workspaceId, new URL(request.url).searchParams.get('id') || '', auth.operator.label);
    return json({ revoked: true });
  } catch (error) {
    if (error instanceof OAuthError) return NextResponse.json({ ok: false, error: error.description }, { status: error.status });
    return fail(error);
  }
}
