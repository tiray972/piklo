// POST /api/platform/sites/<siteId>/activate — la démo devient un site actif (même adresse, plus d'expiration).
import { getStore, isSelfServeOperator, operatorFor } from '@/platform/server';
import { activateSite } from '@/platform/core/sites';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ siteId: string }> }) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  if (isSelfServeOperator(auth.operator)) return denied({ ok: false, status: 403, error: 'Réservé à l\'agence : une landing en libre-service se publie avec « Débloquer et publier ».' });
  try { return json(await activateSite(getStore(), auth.operator.workspaceId, (await ctx.params).siteId)); } catch (error) { return fail(error); }
}
