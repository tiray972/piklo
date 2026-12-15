import {enabled} from '@/platform/core/studio';
// Libre-service d'une landing : GET état (tarif, ce qu'il comprend, déblocage, commandes, adresse publique) ;
// POST { action: 'page' } → paiement de la page (adresse du prestataire) ; { action: 'cancel', orderId } → paiement
// annulé (la page reste privée) ; { action: 'quote', domain } → disponibilité et prix d'un domaine ;
// { action: 'domain', domain, contact } → paiement du domaine (séparé, facultatif). Propriétaire de la page seulement
// (contrôlé par operatorFor pour les écritures, et dans le noyau). Le déblocage vient uniquement du webhook.
import { billingDeps, getStore, operatorFor } from '@/platform/server';
import { billingStatus, cancelCheckout, quoteDomain, startDomainCheckout, startPageCheckout, syncSiteDomainOrders } from '@/platform/core/billing';
import { requestOrigin } from '@/platform/auth/oauth';
import { PlatformError } from '@/platform/core/store';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const deps = await billingDeps(requestOrigin(request));
    await syncSiteDomainOrders(getStore(), siteId, deps).catch(() => undefined);
    return json(await billingStatus(getStore(), auth.operator, siteId, deps));
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const op = auth.operator;
    const body = await request.json().catch(() => ({})) as { action?: string; orderId?: string; domain?: string; contact?: unknown };
    const deps = await billingDeps(requestOrigin(request));
    switch (body.action) {
      case 'page': if(enabled())throw new PlatformError('CONFLICT','Utilisez la formule par abonnement'); return json(await startPageCheckout(getStore(), op, siteId, deps));
      case 'cancel': return json(await cancelCheckout(getStore(), op, siteId, String(body.orderId ?? ''), deps));
      case 'quote': return json(await quoteDomain(getStore(), op, siteId, String(body.domain ?? ''), deps));
      case 'domain': return json(await startDomainCheckout(getStore(), op, siteId, { domain: String(body.domain ?? ''), contact: body.contact }, deps));
      default: throw new PlatformError('INVALID', 'Action inconnue (page, cancel, quote ou domain)');
    }
  } catch (error) { return fail(error); }
}
