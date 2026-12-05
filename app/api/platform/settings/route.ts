// Réglages de la plateforme (collection piklo_settings) : GET réglages en vigueur + état des secrets ; PUT enregistre.
// Réservé aux admins et propriétaires (rôle Nexus) d'un workspace de l'agence ; jamais par un assistant IA.
import { getStore, operatorFor, settingsNow } from '@/platform/server';
import { canEditSettings, saveSettings } from '@/platform/core/settings';
import { secretsStatus } from '@/platform/core/secrets';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
const refused = () => denied({ ok: false, status: 403, error: 'Réservé aux administrateurs de l\'agence.' });

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  if (!canEditSettings(auth.operator)) return refused();
  return json({ settings: await settingsNow(), secrets: secretsStatus() });
}

export async function PUT(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  if (!canEditSettings(auth.operator)) return refused();
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    return json({ settings: await saveSettings(getStore(), auth.operator, body), secrets: secretsStatus() });
  } catch (error) { return fail(error); }
}
