import { randomUUID } from 'node:crypto';
import { clientIp, limiter, publicSiteOf } from '@/platform/public-request';
import { bridge, enabled, entitlement, type Sale } from '@/platform/core/studio';
import { getStore } from '@/platform/server';
import { siteCol } from '@/platform/core/store';
import type { Site } from '@/platform/core/types';
import { fail } from '@/platform/http';
const limited = limiter(8);
export async function POST(req: Request) {
  if (!enabled() || limited(clientIp(req))) return new Response(null, { status: 429 });
  try {
    const form = await req.formData(),
      resolved = await publicSiteOf(req, form.get('slug'));
    if (!resolved || resolved.status !== 'active') return new Response(null, { status: 404 });
    const store = getStore(),
      site = await store.get<Site>('sites', resolved.siteId);
    const item = site?.catalog?.find((p) => p.id === form.get('product'));
    if (!site || !item || !site.shop || !entitlement(site)) return new Response(null, { status: 404 });
    const sale: Sale = {
      reference: randomUUID(),
      workspace: site.workspaceId,
      siteId: site.siteId,
      name: item.name,
      amount: item.amount,
      state: 'open',
      created: new Date().toISOString(),
    };
    const { url, account, session } = await bridge({ ...sale, action: 'shop', slug: site.slug });
    await store.transaction(async (tx) =>
      tx.set(siteCol(site.siteId, 'sales'), sale.reference, { ...sale, session, account }),
    );
    return Response.redirect(url, 303);
  } catch (e) {
    return fail(e);
  }
}
