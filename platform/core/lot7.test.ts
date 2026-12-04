import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { memoryStore } from './store';
import { changeSlug, createSite, duplicateSite, getSiteDetail, listSites, publish, resolveHost, saveDraft, toPublicSite } from './sites';
import { addDomain, checkDomain, cleanDomain, listDomains, removeDomain, type DomainDeps, type VercelDomains } from './domains';
import { listMedia, publicMedia, removeMedia, saveMedia, sniff } from './media';
import { autoConnectCrm, crmStatus } from './leads';
import { PRESETS } from '../presets';
import { LegalPage, SitePage } from '../render/SitePage';
import type { Site } from './types';

const BASE = 'piklo.test';
async function setup() {
  const store = memoryStore();
  const a = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Iris', kind: 'site', baseHost: BASE });
  const b = await createSite(store, { workspaceId: 'ws_autre', createdBy: 'u2', preset: PRESETS.salon, name: 'Salon Autre', kind: 'site', baseHost: BASE });
  return { store, a, b };
}
const deps = (over: Partial<DomainDeps> = {}): DomainDeps => ({ baseHost: BASE, appHosts: new Set(['app.piklo.test']), vercel: null, dns: async () => false, ...over });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3f1e3a80000000049454e44ae426082', 'hex');

describe('dupliquer et changer d\'adresse', () => {
  it('la copie reprend le contenu, devient une démo du même workspace ; autre workspace refusé', async () => {
    const { store, a } = await setup();
    const copy = await duplicateSite(store, 'ws_ugm', a.siteId, { name: 'Salon Iris Nice', kind: 'demo', by: 'u1', baseHost: BASE });
    expect(copy).toMatchObject({ slug: 'salon-iris-nice', status: 'demo' });
    const [src, dst] = await Promise.all([getSiteDetail(store, 'ws_ugm', a.siteId), getSiteDetail(store, 'ws_ugm', copy.siteId)]);
    expect(dst.draft.name).toBe('Salon Iris Nice');
    expect(dst.draft.pages.some((p) => p.title === 'Salon Iris')).toBe(false);
    expect(dst.draft.pages.map((p) => p.path)).toEqual(src.draft.pages.map((p) => p.path));
    expect((await resolveHost(store, `salon-iris-nice.${BASE}`)).kind).toBe('site');
    await expect(duplicateSite(store, 'ws_autre', a.siteId, { name: 'Vol', kind: 'site', by: 'u2', baseHost: BASE })).rejects.toThrow(/autre workspace/);
    expect((await listSites(store, 'ws_ugm')).length).toBe(2);
  });

  it('changer l\'adresse déplace le sous-domaine ; adresse prise ou invalide refusée', async () => {
    const { store, a, b } = await setup();
    await expect(changeSlug(store, 'ws_ugm', a.siteId, b.slug, BASE)).rejects.toThrow(/déjà prise/);
    await expect(changeSlug(store, 'ws_ugm', a.siteId, '-mauvais', BASE)).rejects.toThrow(/Adresse/);
    expect(await changeSlug(store, 'ws_ugm', a.siteId, 'iris-coiffure', BASE)).toMatchObject({ slug: 'iris-coiffure' });
    expect((await resolveHost(store, `iris-coiffure.${BASE}`)).kind).toBe('site');
    expect((await resolveHost(store, `${a.slug}.${BASE}`)).kind).toBe('not_found');
  });
});

describe('domaines propres', () => {
  it('nettoie la saisie et refuse les domaines interdits', () => {
    expect(cleanDomain(' https://WWW.Salon-Iris.fr/contact?x ')).toBe('www.salon-iris.fr');
    expect(() => cleanDomain('pas un domaine')).toThrow();
    expect(() => cleanDomain('localhost')).toThrow();
  });

  it('ajout en paire www + nu, vérification → adresse principale, retrait → retour à la plateforme', async () => {
    const { store, a, b } = await setup();
    await expect(addDomain(store, 'ws_ugm', a.siteId, 'gustave-immo.com', deps())).rejects.toThrow(/réservé/);
    await expect(addDomain(store, 'ws_ugm', a.siteId, `x.${BASE}`, deps())).rejects.toThrow(/plateforme/);
    await expect(addDomain(store, 'ws_ugm', a.siteId, 'app.piklo.test', deps())).rejects.toThrow();
    const list = await addDomain(store, 'ws_ugm', a.siteId, 'salon-iris.fr', deps());
    expect(list.filter((d) => d.kind === 'propre').map((d) => [d.hostname, d.status])).toEqual([['salon-iris.fr', 'pending'], ['www.salon-iris.fr', 'pending']]);
    expect(list.find((d) => d.hostname === 'salon-iris.fr')?.records[0]).toMatchObject({ type: 'A', value: '76.76.21.21' });
    expect(list.find((d) => d.hostname === 'www.salon-iris.fr')?.records[0]).toMatchObject({ type: 'CNAME', name: 'www' });
    // Un autre site ne peut pas prendre ce domaine ; tant que ce n'est pas vérifié, le domaine ne sert rien
    await expect(addDomain(store, 'ws_autre', b.siteId, 'www.salon-iris.fr', deps())).rejects.toThrow(/autre site/);
    expect((await resolveHost(store, 'www.salon-iris.fr')).kind).toBe('not_found');
    expect((await checkDomain(store, 'ws_ugm', a.siteId, 'www.salon-iris.fr', deps())).verified).toBe(false);
    const ok = await checkDomain(store, 'ws_ugm', a.siteId, 'www.salon-iris.fr', deps({ dns: async () => true }));
    expect(ok.verified).toBe(true);
    expect(ok.domains.find((d) => d.canonical)?.hostname).toBe('www.salon-iris.fr');
    expect((await resolveHost(store, 'www.salon-iris.fr')).kind).toBe('site');
    expect(await resolveHost(store, `${a.slug}.${BASE}`)).toEqual({ kind: 'redirect', to: 'www.salon-iris.fr' });
    const after = await removeDomain(store, 'ws_ugm', a.siteId, 'salon-iris.fr', deps());
    expect(after.map((d) => [d.hostname, d.canonical])).toEqual([[`${a.slug}.${BASE}`, true]]);
    expect((await resolveHost(store, `${a.slug}.${BASE}`)).kind).toBe('site');
  });

  it('avec l\'API Vercel : ajout (nu redirigé vers www), état et enregistrements attendus', async () => {
    const { store, a } = await setup();
    const calls: string[] = [];
    const vercel: VercelDomains = {
      async add(n, r) { calls.push(`add ${n}${r ? ` → ${r}` : ''}`); },
      async remove(n) { calls.push(`remove ${n}`); },
      async status() { return { verified: false, configured: false, records: [{ type: 'TXT', name: '_vercel.salon-iris.fr', value: 'vc-domain-verify=abc' }] }; },
    };
    await addDomain(store, 'ws_ugm', a.siteId, 'www.salon-iris.fr', deps({ vercel }));
    expect(calls).toEqual(['add www.salon-iris.fr', 'add salon-iris.fr → www.salon-iris.fr']);
    const r = await checkDomain(store, 'ws_ugm', a.siteId, 'www.salon-iris.fr', deps({ vercel }));
    expect(r).toMatchObject({ verified: false, missing: [{ type: 'TXT' }] });
    await expect(listDomains(store, 'ws_autre', a.siteId, deps())).rejects.toThrow();
  });
});

describe('images téléversées', () => {
  it('signature vérifiée, SVG refusé, lecture publique par adresse, cloisonnées par site', async () => {
    const { store, a, b } = await setup();
    expect(sniff(PNG)).toBe('image/png');
    expect(sniff(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    await expect(saveMedia(store, 'ws_ugm', a.siteId, { data: Buffer.from('<svg/>').toString('base64') }, 'u1')).rejects.toThrow(/Format/);
    await expect(saveMedia(store, 'ws_ugm', a.siteId, { data: Buffer.alloc(700 * 1024, 1).toString('base64') }, 'u1')).rejects.toThrow(/trop lourde/);
    await expect(saveMedia(store, 'ws_autre', a.siteId, { data: PNG.toString('base64') }, 'u2')).rejects.toThrow(/autre workspace/);
    const m = await saveMedia(store, 'ws_ugm', a.siteId, { data: `data:image/png;base64,${PNG.toString('base64')}`, name: 'logo<script>.png' }, 'u1');
    expect(m.url).toMatch(new RegExp(`^/m/${a.siteId}/med_[a-z0-9]{16}\\.png$`));
    expect(m.name).toBe('logoscript.png');
    expect('data' in m).toBe(false);
    const file = m.url.split('/').pop()!;
    expect((await publicMedia(store, a.siteId, file))?.bytes.equals(PNG)).toBe(true);
    expect(await publicMedia(store, b.siteId, file)).toBeNull();
    expect(await publicMedia(store, a.siteId, file.replace('.png', '.jpg'))).toBeNull();
    expect((await listMedia(store, 'ws_ugm', a.siteId)).map((x) => x.id)).toEqual([m.id]);
    await removeMedia(store, 'ws_ugm', a.siteId, m.id);
    expect(await publicMedia(store, a.siteId, file)).toBeNull();
    // L'image sert de logo : chemin local accepté par la validation du contenu
    const d = await getSiteDetail(store, 'ws_ugm', a.siteId);
    await saveDraft(store, 'ws_ugm', a.siteId, { ...d.draft, brand: { logo: m.url } });
  });
});

describe('identité, pages légales, WhatsApp', () => {
  it('logo, coordonnées et mentions validés et rendus ; page légale générée ; HTML échappé', async () => {
    const { store, a } = await setup();
    const d = await getSiteDetail(store, 'ws_ugm', a.siteId);
    await expect(saveDraft(store, 'ws_ugm', a.siteId, { ...d.draft, brand: { logo: 'javascript:alert(1)' } })).rejects.toThrow(/Identité/);
    await expect(saveDraft(store, 'ws_ugm', a.siteId, { ...d.draft, business: { siret: 'abc' } })).rejects.toThrow(/SIRET/);
    const pages = d.draft.pages.map((p) => (p.path === 'contact' ? { ...p, hideInMenu: true } : p));
    await saveDraft(store, 'ws_ugm', a.siteId, { ...d.draft, pages, footer: { ...d.draft.footer, email: 'contact@example.test', phone: '+33 6 12 34 56 78' },
      brand: { logo: 'https://exemple.test/logo.png' }, seo: { description: 'Coiffure à Nice' },
      business: { legalName: 'SARL <b>Iris</b>', address: '3 rue de la Paix, Nice', siret: '123 456 789 00012', publisher: 'Iris Martin', whatsapp: '06 12 34 56 78' } });
    await publish(store, 'ws_ugm', a.siteId);
    const r = await resolveHost(store, `${a.slug}.${BASE}`);
    if (r.kind !== 'site') throw new Error('site attendu');
    const html = renderToStaticMarkup(SitePage({ site: r.site, page: r.site.content.pages[0], articles: [] }));
    expect(html).toContain('<img src="https://exemple.test/logo.png" alt="Salon Iris"/>');
    expect(html).toContain('href="https://wa.me/33612345678"');
    expect(html).toContain('href="/mentions-legales"');
    expect(html).toContain('"@type":"LocalBusiness"');
    expect(html).not.toMatch(/<nav class="pk-nav">[^]*?href="\/contact"[^]*?<\/nav>/);
    expect(html).not.toContain('<b>Iris</b>');
    const legal = renderToStaticMarkup(LegalPage({ site: r.site, kind: 'mentions-legales' }));
    expect(legal).toContain('123 456 789 00012');
    expect(legal).toContain('Iris Martin');
    expect(legal).toContain('Vercel Inc.');
    const privacy = renderToStaticMarkup(LegalPage({ site: r.site, kind: 'confidentialite' }));
    expect(privacy).toContain('aucun cookie publicitaire');
    // Démo : pas de données structurées
    const demo = toPublicSite({ ...(await store.get<Site>('sites', a.siteId))!, status: 'demo' }, r.site.content, 1);
    expect(renderToStaticMarkup(SitePage({ site: demo, page: demo.content.pages[0], articles: [] }))).not.toContain('LocalBusiness');
  });
});

describe('connexion CRM en un clic', () => {
  it('crée la clé dans Nexus au nom de l\'opérateur puis l\'enregistre ; rôle insuffisant expliqué', async () => {
    const { store, a } = await setup();
    const seen: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
    const ok = (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ success: true, apiKey: `nxk_${'b'.repeat(48)}` }), { status: 200 });
    }) as unknown as typeof fetch;
    const view = await autoConnectCrm(store, 'ws_ugm', a.siteId, { nexusBaseUrl: 'https://nexus.test/', token: 'jwt', by: 'Admin', fetcher: ok });
    expect(view).toMatchObject({ connected: true, source: `${a.slug}.${BASE}` });
    expect(seen[0]).toMatchObject({ url: 'https://nexus.test/api/workspace/api-keys', headers: { Authorization: 'Bearer jwt', 'x-workspace-id': 'ws_ugm' }, body: { scopes: ['inbound.leads'] } });
    expect(JSON.stringify(await crmStatus(store, 'ws_ugm', a.siteId))).not.toContain('b'.repeat(48));
    const denied = (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch;
    await expect(autoConnectCrm(store, 'ws_ugm', a.siteId, { nexusBaseUrl: 'https://nexus.test', token: 'jwt', by: 'x', fetcher: denied })).rejects.toThrow(/administrateur/);
    await expect(autoConnectCrm(store, 'ws_autre', a.siteId, { nexusBaseUrl: 'https://nexus.test', token: 'jwt', by: 'x', fetcher: ok })).rejects.toThrow(/autre workspace/);
  });
});
