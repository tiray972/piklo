#!/usr/bin/env node
// FAUX Nexus pour le développement local et les recettes de Piklo (aucune donnée réelle). Répond comme nexus-core aux
// appels utilisés par Piklo : POST /api/auth/login, GET /api/auth/me, GET /api/workspaces,
// POST /api/workspace/api-keys (« Relier au CRM ») et POST /api/inbound/leads (demandes des sites).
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
const byToken = (req) => Object.entries(USERS).find(([, u]) => req.headers.authorization === `Bearer ${jwt(u.id)}`);

http.createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/api/auth/login') {
      const { email, password } = JSON.parse(body || '{}');
      const u = USERS[String(email).toLowerCase()];
      return u && password === 'motdepasse-local' ? send(200, { success: true, data: { accessToken: jwt(u.id), user: { id: u.id, email, name: u.name } } }) : send(401, { success: false, message: 'Invalid credentials' });
    }
    // Réception d'une demande d'un site (clé d'entrée créée par « Relier au CRM ») : contact fictif.
    if (req.method === 'POST' && req.url.startsWith('/api/inbound/leads')) {
      return KEYS.has(req.headers['x-nexus-api-key']) ? send(201, { success: true, data: { contactId: `ct_${Date.now().toString(36)}` } }) : send(401, { success: false, message: 'Invalid API key' });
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
    if (req.url === '/api/workspaces') return send(200, { success: true, data: Object.keys(u.roles).map((id) => ({ id, name: WS[id] })) });
    if (req.url === '/api/auth/me') {
      // Comme Nexus : un workspace refusé → repli sur le premier workspace de l'utilisateur
      const asked = req.headers['x-workspace-id'];
      const wsId = u.roles[asked] ? asked : Object.keys(u.roles)[0];
      return send(200, { success: true, data: { user: { id: u.id, email, name: u.name }, workspace: { id: wsId, name: WS[wsId] }, currentUser: { role: u.roles[wsId], appAccess: {} } } });
    }
    send(404, { success: false });
  });
}).listen(port, '127.0.0.1', () => console.log(`faux-nexus prêt sur http://127.0.0.1:${port}`));
