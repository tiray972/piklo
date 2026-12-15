import { getStore } from '@/platform/server';
import { generate, configured, type Editorial } from '@/platform/core/editorial';
export const maxDuration = 120;
export async function GET(req: Request) {
  if (!configured() || !process.env.CRON_SECRET) return new Response(null, { status: 204 });
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    req.headers.get('authorization') !== 'Bearer ' + secret ||
    !configured()
  )
    return new Response(null, { status: 403 });
  const store = getStore(),
    today = new Date().toISOString().slice(0, 10);
  const jobs = store.dueJobs
    ? await store.dueJobs<Editorial>(today, 5)
    : await store.find<Editorial>('editorial', 'due', today, 5);
  const results = await Promise.allSettled(
    jobs.map(async (job) => {
      try {
        await generate(store, job.siteId, job.workspace, job.topics[job.next], new Date(), job);
      } catch {
        await store.transaction(async (tx) => {
          const latest = await tx.get<Editorial>('editorial', job.siteId);
          if (latest && latest.due === job.due && latest.next === job.next)
            tx.set('editorial', job.siteId, {
              ...latest,
              due: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            });
        });
        throw Error('Report');
      }
    }),
  );
  return Response.json({
    processed: results.length,
    deferred: results.filter((x) => x.status === 'rejected').length,
  });
}
