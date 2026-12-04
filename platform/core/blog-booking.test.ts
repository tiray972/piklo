import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { memoryStore } from './store';
import { createSite, enableModule, getSiteDetail, publish, resolveHost } from './sites';
import { listArticles, publicArticleBySlug, publicArticles, saveArticle, setArticleStatus } from './articles';
import { inboundPayload, parseAppointment, recordLead, type CrmConnection } from './leads';
import { validateSection } from './registry';
import { blogSource } from '../modules/blog';
import { PRESETS } from '../presets';
import { personalize } from '../prospect';
import { SitePage } from '../render/SitePage';
import { buildMcpServer } from '../mcp/server';
import type { Operator } from '../auth/nexus';

const body = 'Premier paragraphe de l\'article.\n\n**Point clé** : un deuxième paragraphe.\n\n- un\n- deux';

async function twoSites() {
  const store = memoryStore();
  const gustave = await createSite(store, { workspaceId: 'ws_gustave', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Gustave Pilote', kind: 'site', baseHost: 'piklo.test' });
  const salon = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u2', preset: PRESETS.salon, name: 'Salon ABC', kind: 'site', baseHost: 'piklo.test' });
  return { store, gustave, salon };
}

describe('blog natif', () => {
  it('brouillon invisible, publié visible sur CE site seulement ; autre workspace refusé', async () => {
    const { store, gustave, salon } = await twoSites();
    const a = await saveArticle(store, 'ws_gustave', gustave.siteId, { title: 'Acheter à Nice en 2027', body }, { by: 'u1' });
    expect(a).toMatchObject({ status: 'draft', slug: 'acheter-a-nice-en-2027' });
    expect(a.excerpt).toMatch(/^Premier paragraphe/);
    expect(await publicArticles(store, gustave.siteId)).toHaveLength(0);
    await setArticleStatus(store, 'ws_gustave', gustave.siteId, a.id, 'published');
    expect((await publicArticles(store, gustave.siteId)).map((x) => x.slug)).toEqual([a.slug]);
    expect(await publicArticleBySlug(store, salon.siteId, a.slug)).toBeNull();
    await expect(listArticles(store, 'ws_ugm', gustave.siteId)).rejects.toThrow(/autre workspace/);
    await expect(setArticleStatus(store, 'ws_ugm', salon.siteId, a.id, 'archived')).rejects.toThrow(/introuvable/);
    // Le module blog lit les articles natifs (et rien d'un autre site)
    const site = { reader: store, siteId: gustave.siteId };
    const blog = (await getSiteDetail(store, 'ws_gustave', gustave.siteId)).modules.find((m) => m.id === 'blog');
    expect(blog?.enabled).toBe(true);
    expect((await blogSource({ source: 'exemple', sample: [] }, fetch, {} as NodeJS.ProcessEnv, site).list(5)).map((x) => x.slug)).toEqual([a.slug]);
    expect(await blogSource({ source: 'piklo' }, fetch, {} as NodeJS.ProcessEnv, { reader: store, siteId: salon.siteId }).get(a.slug)).toBeNull();
  });

  it('module requis : un salon sans blog doit l\'activer (page /blog ajoutée au brouillon) ; HTML refusé au rendu', async () => {
    const { store, salon } = await twoSites();
    await expect(saveArticle(store, 'ws_ugm', salon.siteId, { title: 'Nouveautés', body }, { by: 'u2' })).rejects.toThrow(/Blog/);
    const out = await enableModule(store, 'ws_ugm', salon.siteId, 'blog');
    expect(out.pageAdded).toMatch(/blog/);
    const a = await saveArticle(store, 'ws_ugm', salon.siteId, { title: 'Nouveautés', body: '<script>alert(1)</script> texte assez long' }, { by: 'u2' });
    await setArticleStatus(store, 'ws_ugm', salon.siteId, a.id, 'published');
    const art = await publicArticleBySlug(store, salon.siteId, a.slug);
    expect(art?.body).toContain('<script>'); // stocké tel quel comme TEXTE…
    const { ArticlePage } = await import('../render/SitePage');
    const r = await resolveHost(store, `${(await getSiteDetail(store, 'ws_ugm', salon.siteId)).slug}.piklo.test`);
    if (r.kind !== 'site') throw new Error('site');
    const html = renderToStaticMarkup(ArticlePage({ site: r.site, article: art! }));
    expect(html).not.toContain('<script>alert'); // … et échappé au rendu
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('prise de rendez-vous', () => {
  it('créneau validé, demande « rendez-vous » envoyée au CRM avec jour, moment et motif', async () => {
    const { store, gustave } = await twoSites();
    const now = new Date('2026-12-04T10:00:00Z');
    expect(() => parseAppointment({ date: '2026-12-01' }, now)).toThrow(/hors période/);
    expect(() => parseAppointment({ date: '2026-12-10', slot: 'nuit' }, now)).toThrow(/Créneau/);
    expect(() => parseAppointment({ date: 'demain' }, now)).toThrow(/invalide/);
    const lead = await recordLead(store, gustave.siteId, { name: 'Marie Test', phone: '+33 6 00 00 00 00', kind: 'rendez-vous', appointment: { date: '2026-12-10', slot: 'apres-midi', motif: 'Estimation de mon bien' } }, now);
    expect(lead).toMatchObject({ form: 'rendez-vous', appointment: { date: '2026-12-10', slot: 'apres-midi', motif: 'Estimation de mon bien' }, status: 'pending' });
    const conn: CrmConnection = { workspaceId: 'ws_gustave', source: 'gustave.piklo.test', apiKey: 'x', keyMasked: 'x', connectedAt: '', connectedBy: 'u1' };
    const payload = inboundPayload(lead, conn);
    expect(payload.form).toBe('rendez-vous');
    expect(payload.tags).toContain('form:rendez-vous');
    expect(payload.answers).toMatchObject({ 'Rendez-vous demandé le': '2026-12-10', 'Créneau': 'Après-midi', 'Motif': 'Estimation de mon bien' });
  });

  it('section validée (agenda externe en https seulement) ; démo : formulaire visible, envoi simulé', async () => {
    expect(validateSection('booking', { title: 'RDV', externalUrl: 'javascript:alert(1)' }).ok).toBe(false);
    expect(validateSection('booking', { title: 'RDV', externalUrl: 'https://cal.example.test/agence' }).ok).toBe(true);
    const store = memoryStore();
    const demo = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Agence Test', kind: 'demo', baseHost: 'piklo.test' });
    const r = await resolveHost(store, `${demo.slug}.piklo.test`);
    if (r.kind !== 'site') throw new Error('site');
    const page = r.site.content.pages.find((p) => p.path === 'rendez-vous')!;
    const html = renderToStaticMarkup(SitePage({ site: r.site, page, articles: [] }));
    expect(html).toContain('data-section="booking"');
    expect(html).toContain('Estimation de mon bien');
    expect(html).toContain('envoi est simulé');
  });
});

describe('landing de démarchage agence immobilière', () => {
  it('page « L\'agence » et rendez-vous personnalisés ; image d\'accueil du prospect', async () => {
    const content = PRESETS.immobilier.build('Agence du Port', {});
    const out = personalize(content, { company: 'Agence du Port', city: 'Antibes', phone: '04 93 00 00 00', address: '1 quai du Port, Antibes', heroImage: 'https://images.example.test/port.jpg', about: 'Agence familiale depuis 1998, spécialiste du Vieil Antibes.' });
    const agence = out.pages.find((p) => p.path === 'agence')!;
    expect(agence.sections.find((s) => s.type === 'hero')!.settings.title).toMatch(/Agence du Port/);
    expect(agence.sections.find((s) => s.type === 'text-image')!.settings.text).toBe('Agence familiale depuis 1998, spécialiste du Vieil Antibes.');
    expect(agence.sections.find((s) => s.type === 'location')!.settings.address).toBe('1 quai du Port, Antibes');
    expect(agence.sections.find((s) => s.type === 'contact-cards')!.settings.phone).toBe('04 93 00 00 00');
    expect(out.pages.find((p) => p.path === '')!.sections.find((s) => s.type === 'hero')!.settings.image).toBe('https://images.example.test/port.jpg');
    expect(out.pages.some((p) => p.path === 'rendez-vous' && p.sections.some((s) => s.type === 'booking'))).toBe(true);
    for (const p of out.pages) for (const s of p.sections) expect(validateSection(s.type, s.settings).ok, `${p.path}#${s.id}`).toBe(true);
  });

  it('MCP : enable_blog / save_article / publish_article ; publication refusée sans droit', async () => {
    const store = memoryStore();
    const op = (caps: Operator['capabilities']): Operator => ({ userId: 'u1', name: 'A', email: null, workspaceId: 'ws_ugm', workspaceName: null, role: 'admin', capabilities: caps, via: 'oauth', label: 'test' });
    const connect = async (o: Operator) => {
      const server = buildMcpServer(o, { store, baseHost: 'piklo.test', appOrigin: 'https://app.piklo.test' });
      const [a, b] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 't', version: '1' });
      await Promise.all([server.connect(a), client.connect(b)]);
      return async (name: string, args: Record<string, unknown>) => {
        const res = await client.callTool({ name, arguments: args }) as { content: Array<{ text: string }>; isError?: boolean };
        return res.isError ? { error: res.content[0].text } : { data: JSON.parse(res.content[0].text) };
      };
    };
    const site = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Test', kind: 'site', baseHost: 'piklo.test' });
    const editor = await connect(op(['read', 'edit']));
    expect((await editor('enable_blog', { siteId: site.siteId })).error).toMatch(/publish/);
    const admin = await connect(op(['read', 'edit', 'publish']));
    expect((await admin('enable_blog', { siteId: site.siteId })).data.pageAdded).toMatch(/blog/);
    const saved = await editor('save_article', { siteId: site.siteId, title: 'Nos conseils couleur', body });
    expect(saved.data).toMatchObject({ status: 'draft' });
    expect((await editor('publish_article', { siteId: site.siteId, articleId: saved.data.id })).error).toMatch(/publish/);
    expect(await publicArticles(store, site.siteId)).toHaveLength(0);
    const pub = await admin('publish_article', { siteId: site.siteId, articleId: saved.data.id });
    expect(pub.data).toMatchObject({ status: 'published', liveUrl: expect.stringMatching(/\/blog\/nos-conseils-couleur$/) });
    expect((await admin('list_articles', { siteId: site.siteId })).data[0]).not.toHaveProperty('body');
    await publish(store, 'ws_ugm', site.siteId);
  });
});
