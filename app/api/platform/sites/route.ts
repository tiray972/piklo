// GET /api/platform/sites — sites du workspace de l'opérateur.
// POST /api/platform/sites — créer un site depuis un preset : { preset, name, kind: 'demo'|'site', colors?: {primary,
// accent, background, text}, expiresInDays?, accessCode?, prospectRef? } → { siteId, url, expiresAt }.
import { getStore, operatorFor, sitesBaseHost } from '@/platform/server';
import { createSite, listSites } from '@/platform/core/sites';
import { createInputFrom } from '@/platform/input';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json(await listSites(getStore(), auth.operator.workspaceId)); } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({}));
    return json(await createSite(getStore(), createInputFrom(body, auth.operator, sitesBaseHost())), 201);
  } catch (error) { return fail(error); }
}
