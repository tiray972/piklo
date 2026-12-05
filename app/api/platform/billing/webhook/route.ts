// POST /api/platform/billing/webhook — événements Stripe (Checkout) signés. Seule source du déblocage d'une landing
// payée et du lancement d'un achat de domaine. Signature invalide → 400 ; événement traité ou ignoré → 200 ;
// erreur interne → 500 (Stripe rejoue l'événement ; le traitement est idempotent).
import { billingDeps, getStore } from '@/platform/server';
import { applyPaymentEvent } from '@/platform/core/billing';
import { requestOrigin } from '@/platform/auth/oauth';
import { PlatformError } from '@/platform/core/store';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const deps = await billingDeps(requestOrigin(request));
  if (!deps.provider) return NextResponse.json({ ok: false, error: 'Paiement non configuré' }, { status: 503 });
  const raw = await request.text();
  let event;
  try { event = deps.provider.parseEvent(raw, request.headers.get('stripe-signature')); } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof PlatformError ? error.message : 'Événement illisible' }, { status: 400 });
  }
  try {
    const out = await applyPaymentEvent(getStore(), event, deps);
    console.info('[piklo:webhook]', event.type, event.id, out.result);
    return NextResponse.json({ ok: true, data: out });
  } catch (error) {
    console.error('[piklo:webhook]', event.type, event.id, error);
    return NextResponse.json({ ok: false, error: 'Erreur interne' }, { status: 500 });
  }
}
