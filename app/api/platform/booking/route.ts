// Réservation SimplyMeet depuis un site : GET ?service=&siteSlug= → créneaux libres (ou lien SimplyMeet) ; POST
// { service, slotId, name, email, phone?, notes?, siteSlug? } → réservation ferme (site actif ; démo : simulée), puis la
// demande « rendez-vous » part au CRM après la réponse. Le site est retrouvé par l'hôte ou /s/<slug>.
import { after } from 'next/server';
import { getStore } from '@/platform/server';
import { bookingAvailability, reserveSlot } from '@/platform/core/booking';
import { clientIp, limiter, publicSiteOf } from '@/platform/public-request';
import { PlatformError } from '@/platform/core/store';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';
const tooManyReads = limiter(30), tooManyBookings = limiter(4);

const deps = () => {
  const nexusBaseUrl = process.env.NEXUS_API_URL;
  if (!nexusBaseUrl) throw new PlatformError('CONFLICT', 'Agenda indisponible');
  return { nexusBaseUrl };
};

export async function GET(request: Request) {
  try {
    if (tooManyReads(clientIp(request))) return json({ error: 'Trop de demandes, réessayez dans une minute.' }, 429);
    const sp = new URL(request.url).searchParams;
    const site = await publicSiteOf(request, sp.get('siteSlug'));
    if (!site) return json({ error: 'Site introuvable' }, 404);
    return json(await bookingAvailability(getStore(), site.siteId, String(sp.get('service') || ''), deps()));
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
    const r = await reserveSlot(store, site.siteId, { serviceId: body.service, slotId: body.slotId, name: body.name, email: body.email, phone: body.phone, notes: body.notes, page: body.page }, deps());
    if ('deliver' in r && r.deliver) { const deliver = r.deliver; after(() => deliver().catch((e) => console.error('[rdv] envoi CRM', e))); }
    return json({ simulated: r.simulated, date: r.date, time: r.time, service: r.service }, 201);
  } catch (error) { return fail(error); }
}
