// POST /api/platform/demos — créer une démo (opérateur de l'agence). Corps : { preset, name, theme?, prospectRef?,
// expiresInDays?, accessCode? }. Réponse : siteId, URL de la démo, expiration (la référence prospect n'est pas renvoyée).
import { getStore, operatorFrom } from '@/platform/server';
import { createDemo } from '@/platform/core/sites';
import { PRESETS } from '@/platform/presets';
import { json, fail, unauthorized } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const op = operatorFrom(request);
  if (!op) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const preset = PRESETS[String(body.preset || '')];
    if (!preset) return json({ error: `Preset inconnu (disponibles : ${Object.keys(PRESETS).join(', ')})` }, 400);
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name) return json({ error: 'Nom obligatoire' }, 400);
    const result = await createDemo(getStore(), {
      workspaceId: op.workspaceId, createdBy: op.operator, preset, name,
      theme: body.theme && typeof body.theme === 'object' ? body.theme : undefined,
      prospectRef: body.prospectRef ? String(body.prospectRef).slice(0, 120) : null,
      expiresInDays: Number(body.expiresInDays) || 14,
      accessCode: body.accessCode ? String(body.accessCode).slice(0, 64) : null,
      demoBaseHost: process.env.PLATFORM_DEMO_BASE_HOST || 'localhost:3000',
    });
    return json(result, 201);
  } catch (error) { return fail(error); }
}
