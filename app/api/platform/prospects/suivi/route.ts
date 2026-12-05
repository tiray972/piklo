// Suivi des landings de démarchage : GET { status, demos } ; POST relie le suivi au CRM du workspace (clé dédiée) et
// installe les automatisations de relance (admin du workspace dans Nexus) ; DELETE oublie la clé du suivi.
import { getStore, isSelfServeOperator, operatorFor } from '@/platform/server';
import { disconnectFollowUp, followUpStatus, listDemoTracking, setupFollowUp } from '@/platform/core/tracking';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
const AGENCY_ONLY = { ok: false as const, status: 403 as const, error: 'Prospection réservée à l\'agence.' };

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  if (isSelfServeOperator(auth.operator)) return denied(AGENCY_ONLY);
  try {
    const ws = auth.operator.workspaceId;
    const [status, demos] = await Promise.all([followUpStatus(getStore(), ws), listDemoTracking(getStore(), ws)]);
    return json({ status, demos });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  if (isSelfServeOperator(auth.operator)) return denied(AGENCY_ONLY);
  try {
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (!nexusBaseUrl || !auth.nexusToken) throw new PlatformError('INVALID', 'Possible seulement depuis le back-office connecté à Nexus');
    return json(await setupFollowUp(getStore(), auth.operator.workspaceId, { nexusBaseUrl, token: auth.nexusToken, by: auth.operator.label }));
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  if (isSelfServeOperator(auth.operator)) return denied(AGENCY_ONLY);
  try { return json(await disconnectFollowUp(getStore(), auth.operator.workspaceId)); } catch (error) { return fail(error); }
}
