import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getStore, operatorFor, nexusConfig } from '@/platform/server';
import { json, denied, fail } from '@/platform/http';
import { PlatformError, siteCol } from '@/platform/core/store';
import { siteOf, enableModule } from '@/platform/core/sites';
import { bridge, enabled, live, plan, plans, reserve, product, type Sale } from '@/platform/core/studio';
import { requestOrigin } from '@/platform/auth/oauth';
import { offersFor } from '@/platform/core/offers';
import { generate, fillHome, allowance, configured, type Editorial } from '@/platform/core/editorial';
export const maxDuration = 90;
type Ctx = { params: Promise<{ siteId: string }> };
async function handle(req: Request, ctx: Ctx) {
  const auth = await operatorFor(req, 'publish');
  if (!auth.ok) return denied(auth);
  try {
    const { siteId } = await ctx.params,
      op = auth.operator,
      ws = op.workspaceId,
      store = getStore(),
      site = await siteOf(store, ws, siteId);
    if (!auth.nexusToken || site.selfServe?.ownerUserId !== op.userId || site.status !== 'active')
      return denied({ ok: false, status: 403, error: 'Propriétaire uniquement' });
    const col = siteCol(siteId, 'private'),
      now = new Date(),
      ms = Math.floor(now.getTime() / 1000);
    if (req.method === 'GET') {
      const usage = await store.get<{ count: number }>(col, 'usage-' + now.toISOString().slice(0, 7));
      return json({
        brief: site.brief,
        shop: !!site.shop,
        catalog: site.catalog || [],
        sales: site.shop ? await store.find<Sale>(siteCol(siteId, 'sales'), 'state', 'paid', 50) : [],
        job: await store.get<Editorial>('editorial', siteId),
        ads: await store.get(col, 'ads'),
        quota: allowance(site, now),
        used: usage?.count || 0,
        ai: configured(),
        payments: enabled(),
        live: live(),
        offers: offersFor(site),
        membership: site.membership,
      });
    }
    const b = await req.json();
    if (b.action === 'fill') {
      if (!configured()) throw new PlatformError('CONFLICT', 'Assistant indisponible');
      await fillHome(store, site);
      return json({});
    }
    if (b.action === 'generate') {
      await generate(store, siteId, ws, z.string().trim().min(4).max(240).parse(b.topic));
      return json({});
    }
    if (b.action === 'blog') {
      await enableModule(store, ws, siteId, 'blog');
      return json({});
    }
    if (b.action === 'schedule') {
      const job =
        b.mode === 'off'
          ? null
          : {
              workspace: ws,
              siteId,
              mode: z.enum(['draft', 'publish']).parse(b.mode),
              topics: z.array(z.string().trim().min(4).max(240)).min(1).max(24).parse(b.topics),
              next: 0,
              due: now.toISOString().slice(0, 10),
            };
      if (
        job &&
        (!configured() ||
          !allowance(site, now) ||
          !site.modules.some((m) => m.id === 'blog' && m.enabled && m.settings.source !== 'blog-engine') ||
          (process.env.CRON_SECRET?.length || 0) < 32)
      )
        throw new PlatformError('CONFLICT', 'Activez le blog natif et la planification IA.');
      await store.transaction(async (tx) =>
        job ? tx.set('editorial', siteId, job) : tx.delete('editorial', siteId),
      );
      return json({});
    }
    if (!enabled()) throw new PlatformError('CONFLICT', 'Paiement non configuré');
    if (b.action === 'connect' && site.shop) {
      if (!['owner', 'admin'].includes(op.role))
        throw new PlatformError('FORBIDDEN', 'Administrateur Nexus requis.');
      const origin = new URL(process.env.PIKLO_APP_ORIGIN!).origin,
        returnUrl = origin + '/admin/sites/' + siteId;
      const call = async (path: string, body: object) => {
        const result = await fetch(nexusConfig()!.baseUrl + '/api/connect/' + path, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + auth.nexusToken,
            'x-workspace-id': ws,
            'x-app-id': 'piklo',
            'x-piklo-mode': 'test',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          redirect: 'error',
        });
        if (!result.ok) throw new PlatformError('CONFLICT', 'Connexion Stripe test indisponible');
        return (await result.json()).data;
      };
      const record = await call('account', { displayName: site.draft.name });
      if (record.livemode) throw new PlatformError('CONFLICT', 'Compte test requis');
      if (record.onboardingComplete && record.payoutsEnabled)
        return json({ message: 'Compte déjà associé.' });
      return json({ url: (await call('onboarding', { returnUrl, refreshUrl: returnUrl })).url });
    }
    if (b.action === 'product' && site.shop) {
      await store.transaction(async (tx) => {
        const current = await siteOf(tx, ws, siteId);
        if (current.selfServe?.ownerUserId !== op.userId)
          throw new PlatformError('FORBIDDEN', 'Propriétaire uniquement');
        const catalog = current.catalog || [];
        if (b.remove) current.catalog = catalog.filter((i) => i.id !== b.remove);
        else {
          if (catalog.length >= 50) throw new PlatformError('INVALID', '50 références maximum');
          current.catalog = [...catalog, product.parse({ ...b.item, id: randomUUID() })];
        }
        tx.set('sites', siteId, { ...current });
      });
      return json({});
    }
    if (b.action === 'portal' && site.membership?.subscription)
      return json(
        await bridge({
          action: b.action,
          workspace: ws,
          siteId,
          reference: site.membership.reference,
          subscription: site.membership.subscription,
          origin: requestOrigin(req),
        }),
      );
    if (b.action === 'subscribe') {
      if (b.reviewed !== true) throw new PlatformError('INVALID', 'Vérifiez votre aperçu avant le paiement.');
      const chosen = plan.parse(b.plan);
      if (plans[chosen] > 0 && !configured()) throw new PlatformError('CONFLICT', 'IA non configurée');
      const m = await store.transaction(async (tx) => {
        const current = await siteOf(tx, ws, siteId);
        if (current.selfServe?.ownerUserId !== op.userId)
          throw new PlatformError('FORBIDDEN', 'Propriétaire uniquement');
        // Offre fixée par l'agence : le client ne peut pas en choisir une autre (ni une offre UGM sans l'agence).
        if (!offersFor(current).includes(chosen))
          throw new PlatformError('FORBIDDEN', 'Cette formule n’est pas proposée pour ce site.');
        const open = await tx.find<{ status: string; kind: string }>('orders', 'siteId', siteId, 500);
        if (open.some((o) => o.kind === 'page' && o.status === 'open'))
          throw new PlatformError('CONFLICT', 'Paiement ponctuel encore ouvert');
        const membership = reserve(current, chosen, ms, requestOrigin(req));
        tx.set('sites', siteId, { ...current, membership });
        return membership;
      });
      return json(
        await bridge({
          action: b.action,
          workspace: ws,
          siteId,
          reference: m.reference,
          ...(m.origin ? { origin: m.origin } : {}),
          expires: m.expires,
          plan: m.plan,
          live: live(),
        }),
      );
    }
    throw new PlatformError('INVALID', 'Action indisponible');
  } catch (e) {
    if (e instanceof z.ZodError)
      return fail(new PlatformError('INVALID', 'Vérifiez les champs ou le contenu généré.'));
    return fail(e);
  }
}
export { handle as POST, handle as GET };
