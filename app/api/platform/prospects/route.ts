// POST /api/platform/prospects — landing pages de prospection en lot : { prospects: [{ company, preset?, city?,
// contactName?, email?, headline?, subtitle?, services?, phone?, address?, colors?, menu?, hours?, whatsapp?, instagram?, reviews?, photos?, accessCode?, expiresInDays? }],
// publish?: boolean } → { results: [{ company, ok, liveUrl, emailLine… }] }. 20 prospects au maximum par envoi.
import { getStore, isSelfServeOperator, operatorFor, sitesBaseHost } from '@/platform/server';
import { createProspectLandings } from '@/platform/prospect';
import { requestOrigin } from '@/platform/auth/oauth';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
const AGENCY_ONLY = { ok: false as const, status: 403 as const, error: 'Prospection réservée à l\'agence.' };

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  if (isSelfServeOperator(auth.operator)) return denied(AGENCY_ONLY);
  try {
    const body = await request.json().catch(() => ({}));
    const out = await createProspectLandings(
      { store: getStore(), operator: auth.operator, baseHost: sitesBaseHost(), appOrigin: requestOrigin(request) },
      Array.isArray(body.prospects) ? body.prospects : [], { publish: body.publish !== false, ...(body.offer !== undefined ? { offer: body.offer } : {}), ...(typeof body.onlinePayment === 'boolean' ? { onlinePayment: body.onlinePayment } : {}) },
    );
    return json(out, 201);
  } catch (error) { return fail(error); }
}
