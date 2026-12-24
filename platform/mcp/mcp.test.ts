import { describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildMcpServer } from './server';
import { memoryStore } from '../core/store';
import { resolveHost } from '../core/sites';
import type { Capability, Operator } from '../auth/nexus';

const operator = (capabilities: Capability[], workspaceId = 'ws_agence'): Operator => ({
  userId: 'u1', name: 'Alice', email: null, workspaceId, workspaceName: null, role: 'admin', capabilities, via: 'oauth', label: 'Alice (test)',
});

async function connect(op: Operator, store = memoryStore()) {
  const server = buildMcpServer(op, { store, baseHost: 'piklo.test', appOrigin: 'https://app.piklo.test' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = await client.callTool({ name, arguments: args }) as { content: Array<{ text: string }>; isError?: boolean };
    return { error: res.isError ? res.content[0].text : null, data: res.isError ? null : JSON.parse(res.content[0].text) };
  };
  return { client, call, store };
}

describe('serveur MCP', () => {
  it('chaque outil déclare readOnlyHint (exigé par ChatGPT), cohérent avec son rôle', async () => {
    const { client } = await connect(operator(['read']));
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThanOrEqual(12);
    for (const t of tools) expect(typeof t.annotations?.readOnlyHint, t.name).toBe('boolean');
    const ro = tools.filter((t) => t.annotations!.readOnlyHint).map((t) => t.name).sort();
    expect(ro).toEqual(['describe_section', 'get_article', 'get_context', 'get_domains', 'get_landing_tracking', 'get_preview_link', 'get_site', 'list_articles', 'list_booking_services', 'list_interests', 'list_leads', 'list_library', 'list_properties', 'list_sections', 'list_sites']);
  });

  it('créer, modifier le brouillon, publier : le public ne voit la modification qu\'après publication', async () => {
    const { call, store } = await connect(operator(['read', 'edit', 'publish']));
    const ctx = await call('get_context');
    expect(ctx.data.presets.map((p: { id: string }) => p.id)).toContain('salon');
    const created = await call('create_site', { preset: 'salon', name: 'Salon Iris', kind: 'site', colors: { primary: '#223344' } });
    expect(created.data.url).toBe('https://salon-iris.piklo.test');
    const siteId = created.data.siteId;
    const site = await call('get_site', { siteId });
    const hero = site.data.draft.pages[0].sections.find((x: { type: string }) => x.type === 'hero-booking');
    await call('update_section', { siteId, page: '', sectionId: hero.id, settings: { title: 'Bienvenue chez Iris' } });
    const added = await call('add_section', { siteId, page: '', type: 'cta', settings: { title: 'Réserver', label: 'Appeler', href: 'tel:+33100000000' }, position: 1 });
    expect(added.data.sectionId).toBeTruthy();
    expect((await call('update_theme', { siteId, accent: '#aa0000', radius: 4 })).data.theme.accent).toBe('#aa0000');
    let pub = await resolveHost(store, 'salon-iris.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages[0].sections.find((x) => x.type === 'hero-booking')?.settings.title).toBe('Salon Iris');
    expect((await call('publish_site', { siteId })).data.version).toBe(2);
    pub = await resolveHost(store, 'salon-iris.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages[0].sections.find((x) => x.type === 'hero-booking')?.settings.title).toBe('Bienvenue chez Iris');
    expect(pub.kind === 'site' && pub.site.content.pages[0].sections[1].type).toBe('cta');
  });

  it('droits : sans publication, publish_site est refusé ; réglage invalide refusé ; autre workspace invisible', async () => {
    const store = memoryStore();
    const { call } = await connect(operator(['read', 'edit']), store);
    const { data } = await call('create_site', { preset: 'vitrine', name: 'Atelier' });
    expect((await call('publish_site', { siteId: data.siteId })).error).toMatch(/publish/);
    const hero = (await call('get_site', { siteId: data.siteId })).data.draft.pages[0].sections[0];
    expect((await call('update_section', { siteId: data.siteId, page: '', sectionId: hero.id, settings: { ctaHref: 'javascript:alert(1)' } })).error).toMatch(/Lien invalide/);
    const lecteur = await connect(operator(['read']), store);
    expect((await lecteur.call('create_site', { preset: 'vitrine', name: 'X' })).error).toMatch(/edit/);
    const autre = await connect(operator(['read', 'edit', 'publish'], 'ws_autre'), store);
    expect((await autre.call('get_site', { siteId: data.siteId })).error).toMatch(/autre workspace/);
    expect((await autre.call('list_sites')).data).toEqual([]);
  });

  it('prospection : une démo personnalisée par prospect, publiée, e-mail jamais affiché', async () => {
    const { call, store } = await connect(operator(['read', 'edit', 'publish']));
    const out = await call('create_prospect_landings', { prospects: [
      { company: 'Plomberie Durand', preset: 'plombier', city: 'Bordeaux', contactName: 'Marc', email: 'marc@durand.example.test', services: ['Dépannage', 'Chauffe-eau'], phone: '05 56 00 00 00', headline: 'Votre plombier à Bordeaux, 7 j/7' },
      { company: 'Salon Élise', preset: 'coiffure', accessCode: 'elise' },
    ] });
    expect(out.error).toBeNull();
    const [a, b] = out.data.results;
    expect(a).toMatchObject({ ok: true, preset: 'artisan', published: true, liveUrl: 'https://app.piklo.test/s/plomberie-durand' });
    expect(a.emailLine).toContain('https://app.piklo.test/s/plomberie-durand');
    expect(b).toMatchObject({ ok: true, preset: 'salon' });
    expect(b.emailLine).toContain('https://app.piklo.test/s/salon-elise?code=elise'); // lien direct, code inclus
    expect(b.emailLine).toContain('code d\'accès si demandé : elise');
    const pub = await resolveHost(store, 'plomberie-durand.piklo.test');
    expect(pub.kind).toBe('site');
    if (pub.kind !== 'site') return;
    expect(pub.site.status).toBe('demo');
    const home = pub.site.content.pages[0].sections;
    expect(home[0]).toMatchObject({ type: 'banner', settings: { text: 'Maquette préparée pour Marc, Plomberie Durand (Bordeaux)' } });
    expect(home.find((x) => x.type === 'hero')?.settings.title).toBe('Votre plombier à Bordeaux, 7 j/7');
    expect((home.find((x) => x.type === 'services')?.settings.items as Array<{ title: string }>).map((i) => i.title)).toEqual(['Dépannage', 'Chauffe-eau']);
    expect(JSON.stringify(pub.site.content)).not.toContain('durand.example.test');
  });

  it('prospection sans droit de publication : personnalisation en brouillon et note explicite', async () => {
    const { call } = await connect(operator(['read', 'edit']));
    const out = await call('create_prospect_landings', { prospects: [{ company: 'Café Nord', preset: 'restaurant' }] });
    expect(out.data.results[0]).toMatchObject({ ok: true, published: false });
    expect(out.data.note).toMatch(/brouillon/);
    const ro = await (await connect(operator(['read']))).call('create_prospect_landings', { prospects: [{ company: 'X' }] });
    expect(ro.error).toMatch(/edit/);
  });

  it('présentation par MCP : seules les clés demandées changent, brouillon d\'abord, puis rendu public identique', async () => {
    const { call, store } = await connect(operator(['read', 'edit', 'publish']));
    const { data: site } = await call('create_site', { preset: 'vitrine', name: 'Atelier Rond', kind: 'site' });
    const desc = await call('describe_section', { type: 'cards' });
    expect(desc.data.settings.layout.values).toEqual(['grille', 'compacte', 'vitrine', 'liste']);
    expect((await call('list_sections', {})).data.style.advanced.shadow.values).toHaveProperty('douce');
    const added = await call('add_section', { siteId: site.siteId, page: 'services', type: 'cards', position: 0 });
    const sid = added.data.sectionId;
    await call('update_section_style', { siteId: site.siteId, page: 'services', sectionId: sid, style: { width: 'large' } });
    // « Sur la page Services, mets les cartes en trois colonnes sur ordinateur et une sur mobile, adoucis les angles et ajoute une ombre légère. »
    const r = await call('update_section_style', { siteId: site.siteId, page: 'services', sectionId: sid, style: { columns: 3, mobile: { columns: 1 }, corners: 'arrondi', shadow: 'douce' } });
    expect(r.error).toBeNull();
    expect(r.data.changes.map((c: { key: string }) => c.key).sort()).toEqual(['columns', 'corners', 'mobile.columns', 'shadow']);
    expect(r.data.style).toEqual({ width: 'large', columns: 3, mobile: { columns: 1 }, corners: 'arrondi', shadow: 'douce' });
    expect(r.data.previewUrl).toBe(`https://app.piklo.test/admin/sites/${site.siteId}/apercu/services#s=${sid}`);
    expect((await call('update_section_style', { siteId: site.siteId, page: 'services', sectionId: sid, style: { shadow: 'géante' } })).error).toBeTruthy();
    // Public inchangé avant publication…
    let pub = await resolveHost(store, 'atelier-rond.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages.find((p) => p.path === 'services')!.sections.some((s) => s.id === sid)).toBe(false);
    await call('publish_site', { siteId: site.siteId });
    pub = await resolveHost(store, 'atelier-rond.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages.find((p) => p.path === 'services')!.sections[0].style).toEqual({ width: 'large', columns: 3, mobile: { columns: 1 }, corners: 'arrondi', shadow: 'douce' });
  });

  it('section personnalisée par MCP + bibliothèque, isolée par workspace', async () => {
    const store = memoryStore();
    const { call } = await connect(operator(['read', 'edit', 'publish'], 'ws_gustave'), store);
    const { data: site } = await call('create_site', { preset: 'vitrine', name: 'Gustave Lib', kind: 'site' });
    const made = await call('create_custom_section', { siteId: site.siteId, page: '', position: 1, layout: 'pile', blocks: [{ kind: 'titre', text: 'Services premium' }, { kind: 'cartes', items: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }], style: { columns: 3, imageRatio: 'carre', corners: 'arrondi', shadow: 'douce' }, saveAs: { name: 'Services premium' } });
    expect(made.error).toBeNull();
    expect(made.data.library).toMatchObject({ name: 'Services premium', version: 1 });
    const lib = await call('list_library', { siteId: site.siteId });
    expect(lib.data[0].instances).toEqual([{ path: '', sectionId: made.data.sectionId, version: 1 }]);
    const ins = await call('insert_library_section', { siteId: site.siteId, page: 'contact', libraryId: made.data.library.id });
    expect(ins.error).toBeNull();
    const dup = await call('duplicate_section', { siteId: site.siteId, page: 'contact', sectionId: ins.data.sectionId });
    expect(dup.data.copiedFrom).toBe(ins.data.sectionId);
    // Salon ABC (autre workspace) : rien de Gustave n'est visible ni modifiable.
    const other = await connect(operator(['read', 'edit', 'publish'], 'ws_salon_abc'), store);
    expect((await other.call('list_library', { siteId: site.siteId })).error).toBeTruthy();
    expect((await other.call('update_section_style', { siteId: site.siteId, page: '', sectionId: made.data.sectionId, style: { shadow: 'marquee' } })).error).toBeTruthy();
    expect((await other.call('apply_library_update', { siteId: site.siteId, libraryId: made.data.library.id })).error).toBeTruthy();
  });
});
