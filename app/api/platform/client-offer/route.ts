// POST /api/platform/client-offer { siteId, offer } — formule d'une page déjà chez le client, avant son paiement. Agence
// reliée avec « Modifier et publier » seulement ; le client voit le prix et reste seul à payer.
import { getStore, operatorFor } from '@/platform/server';
import { setClientOffer } from '@/platform/core/sale';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({})) as { siteId?: string; offer?: string | null };
    return json(await setClientOffer(getStore(), auth.operator, String(body.siteId ?? ''), body.offer ?? null));
  } catch (error) { return fail(error); }
}
