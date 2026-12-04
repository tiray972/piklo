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
  const server = buildMcpServer(op, { store, baseHost: 'piklo.test' });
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
    expect(ro).toEqual(['get_context', 'get_site', 'list_sites']);
  });

  it('créer, modifier le brouillon, publier : le public ne voit la modification qu\'après publication', async () => {
    const { call, store } = await connect(operator(['read', 'edit', 'publish']));
    const ctx = await call('get_context');
    expect(ctx.data.presets.map((p: { id: string }) => p.id)).toContain('salon');
    const created = await call('create_site', { preset: 'salon', name: 'Salon Iris', kind: 'site', colors: { primary: '#223344' } });
    expect(created.data.url).toBe('https://salon-iris.piklo.test');
    const siteId = created.data.siteId;
    const site = await call('get_site', { siteId });
    const hero = site.data.draft.pages[0].sections.find((x: { type: string }) => x.type === 'hero');
    await call('update_section', { siteId, page: '', sectionId: hero.id, settings: { title: 'Bienvenue chez Iris' } });
    const added = await call('add_section', { siteId, page: '', type: 'cta', settings: { title: 'Réserver', label: 'Appeler', href: 'tel:+33100000000' }, position: 1 });
    expect(added.data.sectionId).toBeTruthy();
    expect((await call('update_theme', { siteId, accent: '#aa0000', radius: 4 })).data.theme.accent).toBe('#aa0000');
    let pub = await resolveHost(store, 'salon-iris.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages[0].sections.find((x) => x.type === 'hero')?.settings.title).toBe('Salon Iris');
    expect((await call('publish_site', { siteId })).data.version).toBe(2);
    pub = await resolveHost(store, 'salon-iris.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages[0].sections.find((x) => x.type === 'hero')?.settings.title).toBe('Bienvenue chez Iris');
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
});
