// Domaines d'un site : GET liste (+ enregistrements DNS attendus) ; POST { domain } ajoute ; POST { check } vérifie ;
// DELETE ?domaine=<hôte> retire. Ajout auprès de Vercel si PIKLO_VERCEL_TOKEN est configuré, sinon étapes manuelles.
import { appHosts } from '@/platform/core/hosts';
import { addDomain, checkDomain, listDomains, removeDomain, vercelFromEnv, type DomainDeps } from '@/platform/core/domains';
import { getStore, operatorFor, sitesBaseHost } from '@/platform/server';
import { json, fail, denied } from '@/platform/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ siteId: string }> };
const deps = (): DomainDeps => ({ baseHost: sitesBaseHost(), appHosts: appHosts(), vercel: vercelFromEnv() });

export async function GET(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'read');
  if (!auth.ok) return denied(auth);
  try { return json({ auto: Boolean(deps().vercel), domains: await listDomains(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, deps()) }); } catch (error) { return fail(error); }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params;
    const body = await request.json().catch(() => ({})) as { domain?: string; check?: string };
    if (body.check) return json(await checkDomain(getStore(), auth.operator.workspaceId, siteId, body.check, deps()));
    return json({ domains: await addDomain(getStore(), auth.operator.workspaceId, siteId, String(body.domain ?? ''), deps()) });
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await operatorFor(request, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const host = new URL(request.url).searchParams.get('domaine') || '';
    return json({ domains: await removeDomain(getStore(), auth.operator.workspaceId, (await ctx.params).siteId, host, deps()) });
  } catch (error) { return fail(error); }
}
