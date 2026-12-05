// GET /api/platform/sites — sites du workspace de l'opérateur, puis pages de ses clients (lien « espace » ou partage
// d'une page).
// POST /api/platform/sites — créer un site depuis un preset : { preset, name, kind: 'demo'|'site', colors?: {primary,
// accent, background, text}, expiresInDays?, accessCode?, prospectRef? } → { siteId, url, expiresAt }.
import { getStore, operatorFor, sitesBaseHost } from '@/platform/server';
import { createSite, listSites } from '@/platform/core/sites';
import { sharedWith } from '@/platform/core/access';
import { createInputFrom } from '@/platform/input';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try {
    const ws = auth.operator.workspaceId;
    // Ses sites + les projets que des clients ont partagés avec ce workspace (et seulement ceux-là).
    const [own, shared] = await Promise.all([listSites(getStore(), ws), sharedWith(getStore(), ws)]);
    return json([...own, ...shared.map(({ share, site }) => ({ siteId: site.siteId, name: site.draft.name, slug: site.slug, status: site.status, shared: { owner: share.ownerWorkspaceId, client: share.clientName ?? null, permission: share.permission, via: share.via ?? 'page' }, unlocked: Boolean(site.selfServe?.unlockedAt) }))]);
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const auth = await operatorFor(request, 'edit');
  if (!auth.ok) return denied(auth);
  try {
    const body = await request.json().catch(() => ({}));
    return json(await createSite(getStore(), createInputFrom(body, auth.operator, sitesBaseHost())), 201);
  } catch (error) { return fail(error); }
}
