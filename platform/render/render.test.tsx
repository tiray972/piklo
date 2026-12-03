import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SitePage } from './SitePage';
import { resolveHost, pageFor } from '../core/sites';
import { buildFixtures } from '../fixtures';
import { blogSource } from '../modules/blog';
import { memoryStore } from '../core/store';
import { createDemo } from '../core/sites';
import { PRESETS } from '../presets';

const NOW = new Date('2026-12-03T10:00:00Z');

async function render(host: string, path = '', state?: Awaited<ReturnType<typeof buildFixtures>>) {
  const s = state ?? await buildFixtures(NOW);
  const res = resolveHost(s, host, { now: NOW });
  if (res.kind !== 'site') throw new Error(res.kind);
  const page = pageFor(res.site, path)!;
  const blog = res.site.modules.find((m) => m.id === 'blog');
  const articles = blog ? await blogSource(blog.settings).list(12) : [];
  return renderToStaticMarkup(<SitePage site={res.site} page={page} articles={articles} />);
}

describe('rendu', () => {
  it('rend la démo vitrine avec bandeau démo et formulaires simulés', async () => {
    const html = await render('vitrine.localhost:3000', 'contact');
    expect(html).toContain('data-bandeau="demo"');
    expect(html).toContain('data-simule="formulaire"');
  });
  it('rend le pilote Gustave (site actif) sans bandeau démo, avec ses articles', async () => {
    const html = await render('gustave.localhost:3000');
    expect(html).not.toContain('data-bandeau="demo"');
    expect(html).toContain('Acheter à Dubaï : les étapes');
    expect(html).not.toContain('Bien choisir'); // articles d'exemple de l'autre site : isolés
  });
  it('un autre métier (salon) se rend sans code dédié', async () => {
    const store = memoryStore();
    await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.salon, name: 'Salon Lumière', demoBaseHost: 'demo.test' }, NOW);
    const html = await render('salon-lumiere.demo.test', '', await store.read());
    expect(html).toContain('Prestations');
    expect(html).toContain('data-section="faq"');
  });
});
