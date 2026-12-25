#!/usr/bin/env node
// FAUX Nexus pour le développement local et les recettes de Piklo (aucune donnée réelle). Répond comme nexus-core aux
// appels utilisés par Piklo : POST /api/auth/login, GET /api/auth/me, GET /api/workspaces,
// POST /api/auth/register (libre-service : nouvel utilisateur fictif + son workspace),
// POST /api/workspace/api-keys (« Relier au CRM »), POST /api/inbound/leads (demandes des sites), automatisations
// (GET/POST /api/automations), réservations SimplyMeet (services, créneaux fictifs des 5 prochains jours, réservation).
// « Mon agenda » : module Réservations fermé pour un nouveau compte, GET /__payer-abonnement?ws=<id> l'ouvre (comme le
// paiement) ; entrée directe dans SimplyMeet (/api/auth/handoff, FAUX_SIMPLYMEET_URL) et état Google Agenda fictif.
// GET /__recus : ce que le faux CRM a reçu (demandes, automatisations, réservations) pour les vérifications.
// Comptes fictifs : admin@exemple.invalid / lecteur@exemple.invalid, mot de passe « motdepasse-local ».
// Usage : node scripts/dev/faux-nexus.mjs [port=4555] puis NEXUS_API_URL=http://127.0.0.1:4555
import http from 'node:http';

if (process.env.NODE_ENV === 'production' || process.env.VERCEL) { console.error('faux-nexus : développement uniquement.'); process.exit(1); }
const port = Number(process.argv[2] || 4555);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (uid) => `${b64({ alg: 'none' })}.${b64({ uid })}.faux`;
const USERS = {
  'admin@exemple.invalid': { id: 'u_admin', name: 'Admin Fictif', roles: { ws_ugm_demo: 'admin', ws_gustave_pilote: 'owner' } },
  'lecteur@exemple.invalid': { id: 'u_lecteur', name: 'Lecteur Fictif', roles: { ws_ugm_demo: 'viewer' } },
};
const WS = { ws_ugm_demo: 'UGM (démo)', ws_gustave_pilote: 'Gustave pilote' };
const KEYS = new Set();
const FERMES = new Set(), CODES = new Map(), CRENEAUX = [];
const RECUS = { leads: [], automations: [], reservations: [] };
// Paiements fictifs : session → { reservationId, slotId, back, paid }. La « page de paiement » est servie ici, sans Stripe.
const SESSIONS = {};
// Services à créneaux fixes : gratuit, à régler sur place, avec acompte, payé en ligne ; dans le workspace de démo (créneaux 9 h, 10 h, 14 h heure de Paris ≈ UTC+1).
const SERVICES = [{ id: 'svc_demo_coupe', name: 'Coupe et brushing', description: 'Service fictif', durationMinutes: 45, price: 0, currency: 'EUR', bookingMode: 'FIXED_SLOTS', workspaceId: 'ws_ugm_demo', isActive: true },
  ...[['svc_demo_place', 'Coupe à régler sur place', 45, { mode: 'on_site', total: 45, dueNow: 0, balance: 45 }],
    ['svc_demo_acompte', 'Balayage avec acompte', 95, { mode: 'deposit', depositPercent: 30, total: 95, dueNow: 28.5, balance: 66.5 }],
    ['svc_demo_total', 'Soin payé en ligne', 25, { mode: 'full', total: 25, dueNow: 25, balance: 0 }]].map(([id, name, price, payment]) => (
    { id, name, description: 'Service fictif', durationMinutes: 45, price, currency: 'EUR', bookingMode: 'FIXED_SLOTS', workspaceId: 'ws_ugm_demo', isActive: true, payment, timezone: 'Europe/Paris' }))];
const TAKEN = new Set();
function slotsOf(serviceId) {
  const days = [];
  for (let i = 1; i <= 5; i++) {
    const d = new Date(); d.setUTCDate(d.getUTCDate() + i);
    const date = d.toISOString().slice(0, 10);
    const slots = [8, 9, 13].map((h) => ({ id: `${serviceId}_${date}_${h}`, startTime: `${date}T${String(h).padStart(2, '0')}:00:00.000Z`, endTime: `${date}T${String(h).padStart(2, '0')}:45:00.000Z`, capacity: 1 }))
      .map((x) => ({ ...x, availableSpots: TAKEN.has(x.id) ? 0 : 1 }));
    days.push({ date, slots });
  }
  return days;
}
const byToken = (req) => Object.entries(USERS).find(([, u]) => req.headers.authorization === `Bearer ${jwt(u.id)}`);

http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': req.headers.origin || '*', 'Access-Control-Allow-Headers': 'content-type, authorization, x-workspace-id, x-app-id', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', ...cors }); res.end(JSON.stringify(body)); };
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/api/auth/login') {
      const { email, password } = JSON.parse(body || '{}');
      const u = USERS[String(email).toLowerCase()];
      return u && password === (u.password ?? 'motdepasse-local') ? send(200, { success: true, data: { accessToken: jwt(u.id), user: { id: u.id, email, name: u.name } } }) : send(401, { success: false, message: 'Invalid credentials' });
    }
    // Création de compte (libre-service) : utilisateur fictif + workspace propre, comme Nexus (aucun module avant l'abonnement).
    if (req.method === 'POST' && req.url === '/api/auth/register') {
      const { email, password, name } = JSON.parse(body || '{}');
      const key = String(email || '').toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(key) || !name || String(password || '').length < 6) return send(400, { success: false, status: 'ERROR', error: 'Validation error' });
      if (USERS[key]) return send(409, { success: false, status: 'ACCOUNT_EXISTS', shouldLogin: true });
      const n = Object.keys(USERS).length + 1;
      const wsId = `ws_client_${n}`;
      USERS[key] = { id: `u_client_${n}`, name, roles: { [wsId]: 'owner' }, password };
      WS[wsId] = `Espace de ${name}`;
      FERMES.add(wsId);
      return send(201, { success: true, status: 'NEW_USER', data: { accessToken: jwt(USERS[key].id), user: { id: USERS[key].id, email: key, name } } });
    }
    // Réception d'une demande d'un site (clé d'entrée créée par « Relier au CRM ») : contact fictif.
    if (req.method === 'POST' && req.url.startsWith('/api/inbound/leads')) {
      if (!KEYS.has(req.headers['x-nexus-api-key'])) return send(401, { success: false, message: 'Invalid API key' });
      RECUS.leads.push({ url: req.url, ...JSON.parse(body || '{}') });
      return send(201, { success: true, data: { contactId: `ct_${Date.now().toString(36)}` } });
    }
    if (req.method === 'GET' && req.url === '/__recus') return send(200, RECUS);
    const path = req.url.split('?')[0];
    const q = new URL(req.url, 'http://x').searchParams;
    // Contrôle des paiements (réglages de la plateforme) : Stripe de test, deux événements oubliés.
    if (req.method === 'POST' && path === '/api/piklo/checkout' && JSON.parse(body || '{}').action === 'status') {
      return send(200, { mode: 'test', live: false, open: true, webhook: { found: true, missing: ['invoice.paid', 'invoice.payment_failed'] }, prices: ['Piklo Site'] });
    }
    if (req.method === 'GET' && path === '/api/booking/public/services') return send(200, { success: true, data: SERVICES.filter((x) => !q.get('workspaceId') || x.workspaceId === q.get('workspaceId')) });
    const svcMatch = path.match(/^\/api\/booking\/public\/services\/([^/]+)(\/availability)?$/);
    if (req.method === 'GET' && svcMatch) {
      const svc = SERVICES.find((x) => x.id === svcMatch[1]);
      if (!svc) return send(404, { success: false });
      return svcMatch[2] ? send(200, { success: true, bookingMode: svc.bookingMode, availability: slotsOf(svc.id) }) : send(200, { success: true, data: svc });
    }
    if (req.method === 'POST' && path === '/api/booking/public/reserve') {
      const r = JSON.parse(body || '{}');
      if (TAKEN.has(r.slotId)) return send(409, { success: false, code: 'SLOT_BUSY' });
      TAKEN.add(r.slotId);
      const reservationId = `res_${RECUS.reservations.length + 1}`;
      RECUS.reservations.push({ reservationId, ...r });
      return send(201, { success: true, reservationId });
    }
    // Acompte ou paiement : créneau retenu, page de paiement FICTIVE (deux liens), statut après « paiement ».
    if (req.method === 'POST' && path === '/api/booking/public/checkout') {
      const r = JSON.parse(body || '{}');
      if (TAKEN.has(r.slotId)) return send(409, { success: false, code: 'SLOT_BUSY' });
      TAKEN.add(r.slotId);
      const id = `cs_test_fictif${String(Object.keys(SESSIONS).length + 1).padStart(8, '0')}`;
      SESSIONS[id] = { ...r, reservationId: `res_paye_${Object.keys(SESSIONS).length + 1}`, paid: false };
      // Piklo n'accepte qu'une adresse https : relais https local (scripts de recette) ou domaine réservé .test.
      return send(201, { success: true, data: { url: `${process.env.FAUX_PAIEMENT_ORIGIN || 'https://paiement.exemple.test'}/__payer/${id}`, checkoutSessionId: id, reservationId: SESSIONS[id].reservationId } });
    }
    const pay = path.match(/^\/__payer\/(cs_test_fictif\d+)(\/ok)?$/);
    if (pay && SESSIONS[pay[1]]) {
      const x = SESSIONS[pay[1]];
      const back = (base, params) => { const u = new URL(base); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v); return u.toString(); };
      if (pay[2]) { x.paid = true; RECUS.reservations.push({ reservationId: x.reservationId, paid: true, slotId: x.slotId, clientEmail: x.clientEmail }); res.writeHead(302, { Location: back(x.successUrl, { payment: 'success', session_id: pay[1] }) }); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<h1>Page de paiement fictive</h1><p><a href="/__payer/${pay[1]}/ok">Simuler un paiement réussi</a></p><p><a href="${back(x.cancelUrl, { payment: 'cancelled' }).replace(/"/g, '')}">Abandonner</a></p>`);
    }
    if (req.method === 'GET' && path === '/api/booking/public/checkout/status') {
      const x = SESSIONS[q.get('sessionId')];
      return x ? send(200, { success: true, data: { confirmed: x.paid, paymentStatus: x.paid ? 'paid' : 'unpaid', reservationStatus: x.paid ? 'confirmed' : 'pending_payment', reservationId: x.reservationId } }) : send(404, { success: false });
    }
    if (req.method === 'GET' && path === '/__payer-abonnement') { FERMES.delete(q.get('ws')); return send(200, { ouvert: q.get('ws') }); }
    if (req.method === 'POST' && path === '/api/auth/handoff/exchange') {
      const { code } = JSON.parse(body || '{}'), h = CODES.get(code);
      CODES.delete(code);
      return h ? send(200, { success: true, data: { accessToken: jwt(h.uid), workspaceId: h.ws } }) : send(401, { success: false, message: 'Ce lien a expiré ou a déjà servi. Rouvrez votre agenda depuis votre site.' });
    }
    const found = byToken(req);
    if (!found) return send(401, { success: false, message: 'Unauthorized' });
    const [email, u] = found;
    if (req.method === 'POST' && req.url === '/api/workspace/api-keys') {
      if (u.roles[req.headers['x-workspace-id']] !== 'admin' && u.roles[req.headers['x-workspace-id']] !== 'owner') return send(403, { success: false, error: 'Admin role required' });
      const key = `nxk_${[...Array(48)].map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;
      KEYS.add(key);
      return send(200, { success: true, apiKey: key, data: { id: `key_${KEYS.size}`, apiKey: key } });
    }
    const admin = ['admin', 'owner'].includes(u.roles[req.headers['x-workspace-id']]);
    if (path === '/api/automations') {
      if (!admin) return send(403, { success: false, message: 'Admin role required' });
      if (req.method === 'GET') return send(200, { success: true, data: RECUS.automations.filter((a) => a.workspaceId === req.headers['x-workspace-id']) });
      const a = { id: `auto_${RECUS.automations.length + 1}`, workspaceId: req.headers['x-workspace-id'], ...JSON.parse(body || '{}') };
      RECUS.automations.push(a);
      return send(201, { success: true, data: { id: a.id } });
    }
    const ws = req.headers['x-workspace-id'];
    if (path.startsWith('/api/booking/') && FERMES.has(ws)) return send(423, { success: false, message: 'Module "booking" is disabled for this workspace' });
    if (req.method === 'GET' && path === '/api/booking/services') return send(200, { success: true, data: SERVICES.filter((x) => x.workspaceId === ws) });
    if (req.method === 'POST' && path === '/api/booking/slots/batch') { CRENEAUX.push(JSON.parse(body)); return send(201, { success: true, data: { slotsCreated: 1 } }); }
    if (req.method === 'GET' && path === '/api/booking/reservations') return send(200, { success: true, data: RECUS.reservations.flatMap((r) => { const v = SERVICES.find((x) => x.id === r.serviceId && x.workspaceId === ws); const at = /_(\d{4}-\d\d-\d\d)_(\d+)$/.exec(r.slotId || ''); return v && at ? [{ id: r.reservationId, serviceId: v.id, status: 'confirmed', startTime: `${at[1]}T${at[2].padStart(2, '0')}:00:00.000Z`, customer: { name: r.clientName || 'Client fictif' } }] : []; }) });
    if (path === '/api/integrations/google/status') return send(200, { connected: false });
    if (req.method === 'POST' && path === '/api/integrations/google/auth') return send(200, { success: true, data: { url: `https://accounts.google.com/o/oauth2/v2/auth?fictif=${encodeURIComponent(JSON.parse(body).returnTo)}` } });
    if (req.method === 'POST' && path === '/api/auth/handoff') {
      if (FERMES.has(JSON.parse(body).workspaceId)) return send(402, { success: false, code: 'MODULE_NOT_INCLUDED' });
      const code = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
      CODES.set(code, { uid: u.id, ws: JSON.parse(body).workspaceId });
      return send(200, { success: true, data: { url: `${process.env.FAUX_SIMPLYMEET_URL || 'https://simplymeet.exemple.test'}/#entree=${code}` } });
    }
    if (path === '/api/workspaces/active') return send(200, { success: true });
    if (path.startsWith('/api/connect/')) return send(200, { success: true, data: { configured: false } });
    if (req.method === 'POST' && path === '/api/booking/services') {
      if (!admin) return send(403, { success: false, error: 'Booking module access denied' });
      const r = JSON.parse(body || '{}');
      const svc = { id: `svc_${SERVICES.length + 1}`, ...r, workspaceId: req.headers['x-workspace-id'], isActive: true };
      SERVICES.push(svc);
      return send(201, { success: true, data: { id: svc.id, service: svc } });
    }
    if (req.url === '/api/workspaces') return send(200, { success: true, data: Object.keys(u.roles).map((id) => ({ id, name: WS[id] })) });
    if (req.url === '/api/auth/me') {
      // Comme Nexus : un workspace refusé → repli sur le premier workspace de l'utilisateur
      const asked = req.headers['x-workspace-id'];
      const wsId = u.roles[asked] ? asked : Object.keys(u.roles)[0];
      return send(200, { success: true, data: { user: { id: u.id, email, name: u.name }, workspace: { id: wsId, name: WS[wsId], modules: { booking: { enabled: !FERMES.has(wsId) } } }, currentUser: { role: u.roles[wsId], appAccess: { booking: !FERMES.has(wsId) } } } });
    }
    send(404, { success: false });
  });
}).listen(port, '127.0.0.1', () => console.log(`faux-nexus prêt sur http://127.0.0.1:${port}`));
