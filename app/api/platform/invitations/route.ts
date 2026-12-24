// Invitations de l'agence (platform/core/spaces.ts).
// POST { kind: 'client' | 'transfer', siteId?, permission, email? } → { url } : lien à usage unique (14 jours) que
// l'agence envoie à son client ; « transfer » fait passer la page (démo ou site de l'agence) dans l'espace du client.
// DELETE ?id=inv_… : annule une invitation en attente. Agence, propriétaire ou admin seulement.
import { getStore, operatorFor, settingsNow } from '@/platform/server';
import { cancelInvite, createInvite } from '@/platform/core/spaces';
import { linkOrigin } from '@/platform/core/partner';
import { requestOrigin } from '@/platform/auth/oauth';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const out = await createInvite(getStore(), auth.operator, {
      kind: String(body.kind ?? ''), siteId: body.siteId ? String(body.siteId) : null, permission: String(body.permission ?? ''), email: body.email ? String(body.email) : null,
    }, (await settingsNow()).agencies);
    return json({ url: `${linkOrigin(auth.operator.workspaceId, requestOrigin(request))}${out.path}`, invites: out.invites });
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try { return json(await cancelInvite(getStore(), auth.operator, new URL(request.url).searchParams.get('id') || '')); } catch (error) { return fail(error); }
}
