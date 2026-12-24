// Réservation SimplyMeet depuis un site : GET ?service=&siteSlug= → créneaux libres (ou lien SimplyMeet) ; POST
// { service, slotId, name, email, phone?, notes?, siteSlug? } → réservation ferme (site actif ; démo : simulée), puis la
// demande « rendez-vous » part au CRM après la réponse. Acompte ou paiement : la réponse contient `checkoutUrl` (page Stripe),
// et GET ?session= vérifie le paiement au retour. Le site est retrouvé par l'hôte ou /s/<slug>.
import { after } from 'next/server';
import { getStore } from '@/platform/server';
import { bookingAvailability, paidBookingStatus, reserveSlot } from '@/platform/core/booking';
import { clientIp, landingUrl, limiter, publicSiteOf } from '@/platform/public-request';
import { PlatformError } from '@/platform/core/store';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';
const tooManyReads = limiter(30), tooManyBookings = limiter(4);

const deps = (request: Request) => {
  const nexusBaseUrl = process.env.NEXUS_API_URL;
  if (!nexusBaseUrl) throw new PlatformError('CONFLICT', 'Agenda indisponible');
  const bridgeSecret = process.env.PIKLO_BRIDGE_SECRET;
  return { nexusBaseUrl, visitor: clientIp(request), ...(bridgeSecret && bridgeSecret.length >= 32 ? { bridgeSecret } : {}) };
};

export async function GET(request: Request) {
  try {
    if (tooManyReads(clientIp(request))) return json({ error: 'Trop de demandes, réessayez dans une minute.' }, 429);
    const sp = new URL(request.url).searchParams;
    const site = await publicSiteOf(request, sp.get('siteSlug'));
    if (!site) return json({ error: 'Site introuvable' }, 404);
    const session = sp.get('session');
    if (session) {
      const r = await paidBookingStatus(getStore(), site.siteId, session, deps(request));
      const { deliver, ...view } = r as typeof r & { deliver?: () => Promise<unknown> };
      if (deliver) after(() => deliver().catch((e) => console.error('[rdv] envoi CRM', e)));
      return json(view);
    }
    return json(await bookingAvailability(getStore(), site.siteId, String(sp.get('service') || ''), deps(request)));
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    if (tooManyBookings(clientIp(request))) return json({ error: 'Trop de réservations, réessayez dans une minute.' }, 429);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    if (typeof body.website === 'string' && body.website.trim()) return json({ simulated: true }, 201);
    const site = await publicSiteOf(request, body.siteSlug);
    if (!site) return json({ error: 'Site introuvable' }, 404);
    const store = getStore();
    const r = await reserveSlot(store, site.siteId, { serviceId: body.service, slotId: body.slotId, name: body.name, email: body.email, phone: body.phone, notes: body.notes, page: body.page, returnBase: await landingUrl(request, site.siteId) }, deps(request));
    if ('deliver' in r && r.deliver) { const deliver = r.deliver; after(() => deliver().catch((e) => console.error('[rdv] envoi CRM', e))); }
    return json({ simulated: r.simulated, date: r.date, time: r.time, service: r.service, ...('checkoutUrl' in r ? { checkoutUrl: r.checkoutUrl } : {}) }, 201);
  } catch (error) { return fail(error); }
}
