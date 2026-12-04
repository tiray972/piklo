// POST /api/platform/lead — formulaires publics d'un site actif (contact, newsletter, demande sur un bien, rendez-vous).
// Le site est retrouvé par le nom d'hôte (sous-domaine ou domaine propre) ou, sur l'application, par l'adresse
// /s/<slug> : jamais par un identifiant envoyé par le navigateur. La demande est enregistrée sous son site puis envoyée
// au CRM Nexus du workspace du site, après la réponse (le visiteur n'attend pas Nexus).
import { after } from 'next/server';
import { getStore, hostForSlug, resolvePublic } from '@/platform/server';
import { deliverLead, recordLead } from '@/platform/core/leads';
import { appHosts, normalizeHost } from '@/platform/core/hosts';
import { json, fail } from '@/platform/http';

export const dynamic = 'force-dynamic';

// Limite simple par instance : 8 envois par minute et par adresse IP.
const hits = new Map<string, number[]>();
function tooMany(ip: string, now = Date.now()) {
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 8;
}

export async function POST(request: Request) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
    if (tooMany(ip)) return json({ error: 'Trop d\'envois, réessayez dans une minute.' }, 429);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    // Champ piège rempli : robot. On répond comme si tout allait bien, sans rien enregistrer.
    if (typeof body.website === 'string' && body.website.trim()) return json({ ok: true }, 201);

    let host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
    if (appHosts().has(host)) {
      const resolved = await hostForSlug(String(body.siteSlug || ''));
      if (!resolved) return json({ error: 'Site introuvable' }, 404);
      host = resolved;
    }
    const resolution = await resolvePublic(host, null);
    if (resolution.kind !== 'site' || resolution.site.status !== 'active') return json({ error: 'Formulaire indisponible sur ce site' }, 404);
    const siteId = resolution.site.siteId;
    const store = getStore();
    const lead = await recordLead(store, siteId, {
      name: body.name, email: body.email, phone: body.phone, message: body.message,
      propertyId: body.propertyId, page: body.page, utm: body.utm, kind: body.kind, appointment: body.appointment,
    });
    const nexusBaseUrl = process.env.NEXUS_API_URL;
    if (nexusBaseUrl) after(() => deliverLead(store, siteId, lead.id, { nexusBaseUrl }).catch((e) => console.error('[lead] envoi CRM', e)));
    return json({ received: true }, 201);
  } catch (error) { return fail(error); }
}
