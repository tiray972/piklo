import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { createDemo, publish, resolveHost, pageFor, saveDraft, recordInterest, setModuleEnabled, validateContent } from './sites';
import { normalizeHost, isAppHost, appHosts } from './hosts';
import { PRESETS } from '../presets';
import { buildFixtures, FIXTURE_WORKSPACES } from '../fixtures';

const NOW = new Date('2026-12-03T10:00:00Z');

describe('hôtes', () => {
  it('normalise et distingue l\'application des sites', () => {
    expect(normalizeHost('Vitrine.LocalHost:3000')).toBe('vitrine.localhost:3000');
    expect(normalizeHost('exemple.com:443')).toBe('exemple.com');
    expect(normalizeHost('a.com., b.com')).toBe('a.com');
    expect(normalizeHost('evil host/../')).toBe('');
    expect(isAppHost('localhost:3000', appHosts('localhost:3000'))).toBe(true);
    expect(isAppHost('vitrine.localhost:3000', appHosts('localhost:3000'))).toBe(false);
  });
});

describe('deux sites sur le même moteur', () => {
  it('résout chaque hôte vers son site ; un hôte inconnu ne montre jamais de site', async () => {
    const state = await buildFixtures(NOW);
    const vitrine = resolveHost(state, 'vitrine.localhost:3000', { now: NOW });
    const gustave = resolveHost(state, 'GUSTAVE.localhost:3000', { now: NOW });
    expect(vitrine.kind === 'site' && vitrine.site.content.name).toBe('Boulangerie Exemple');
    expect(gustave.kind === 'site' && gustave.site.content.name).toBe('Gustave Immo — pilote');
    expect(resolveHost(state, 'inconnu.localhost:3000', { now: NOW }).kind).toBe('not_found');
    expect(resolveHost(state, 'localhost:3000', { now: NOW }).kind).toBe('not_found');
  });

  it('publier un site ne modifie pas l\'autre, et le brouillon n\'est pas public avant publication', async () => {
    const store = memoryStore(await buildFixtures(NOW));
    const before = await store.read();
    const gustaveBefore = JSON.stringify(before.sites.find((s) => s.siteId === 'site_gustave_pilote')!.published);
    const vitrineId = before.sites.find((s) => s.workspaceId === FIXTURE_WORKSPACES.agence)!.siteId;
    const draft = JSON.parse(JSON.stringify(before.sites.find((s) => s.siteId === vitrineId)!.draft));
    draft.pages[0].sections[0].settings.title = 'Nouveau titre';
    await saveDraft(store, FIXTURE_WORKSPACES.agence, vitrineId, draft, NOW);
    let res = resolveHost(await store.read(), 'vitrine.localhost:3000', { now: NOW });
    expect(res.kind === 'site' && (res.site.content.pages[0].sections[0].settings.title)).toBe('Boulangerie Exemple');
    const out = await publish(store, FIXTURE_WORKSPACES.agence, vitrineId, NOW);
    expect(out.version).toBe(2);
    res = resolveHost(await store.read(), 'vitrine.localhost:3000', { now: NOW });
    expect(res.kind === 'site' && res.site.content.pages[0].sections[0].settings.title).toBe('Nouveau titre');
    const after = await store.read();
    expect(JSON.stringify(after.sites.find((s) => s.siteId === 'site_gustave_pilote')!.published)).toBe(gustaveBefore);
    expect(after.events.filter((e) => e.type === 'content.published')).toHaveLength(1);
  });

  it('refuse qu\'un workspace modifie ou publie le site d\'un autre', async () => {
    const store = memoryStore(await buildFixtures(NOW));
    await expect(publish(store, FIXTURE_WORKSPACES.agence, 'site_gustave_pilote', NOW)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const state = await store.read();
    await expect(saveDraft(store, FIXTURE_WORKSPACES.gustave, state.sites[0].siteId, state.sites[0].draft, NOW)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('démos', () => {
  it('démo non indexée, expirée après le délai, référence prospect jamais publique', async () => {
    const store = memoryStore();
    const demo = await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.salon, name: 'Salon Été', prospectRef: 'crm:p_42', expiresInDays: 14, demoBaseHost: 'demo.test' }, NOW);
    expect(demo.url).toBe('http://salon-ete.demo.test');
    const state = await store.read();
    const res = resolveHost(state, 'salon-ete.demo.test', { now: NOW });
    expect(res.kind).toBe('site');
    if (res.kind === 'site') {
      expect(res.site.noindex).toBe(true);
      expect(JSON.stringify(res.site)).not.toContain('crm:p_42');
      expect(JSON.stringify(res.site)).not.toContain('ws_a');
    }
    expect(resolveHost(state, 'salon-ete.demo.test', { now: new Date(NOW.getTime() + 15 * 86_400_000) }).kind).toBe('expired');
    expect(state.events.map((e) => e.type)).toEqual(['demo.created']);
  });

  it('aperçu confidentiel : code d\'accès exigé', async () => {
    const store = memoryStore();
    await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.vitrine, name: 'Privé', accessCode: 'secret-123', demoBaseHost: 'demo.test' }, NOW);
    const state = await store.read();
    expect(resolveHost(state, 'prive.demo.test', { now: NOW }).kind).toBe('locked');
    expect(resolveHost(state, 'prive.demo.test', { now: NOW, accessCode: 'faux' }).kind).toBe('locked');
    expect(resolveHost(state, 'prive.demo.test', { now: NOW, accessCode: 'secret-123' }).kind).toBe('site');
  });

  it('« Je veux ce site » enregistre l\'intérêt, seulement sur une démo', async () => {
    const store = memoryStore(await buildFixtures(NOW));
    const state = await store.read();
    const demoId = state.demos[0].siteId;
    await recordInterest(store, demoId, { name: 'Léa', email: 'lea@exemple.fr' }, NOW);
    expect((await store.read()).interests).toHaveLength(1);
    await expect(recordInterest(store, 'site_gustave_pilote', { name: 'X', email: 'x@exemple.fr' }, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(recordInterest(store, demoId, { name: 'Léa', email: 'pas-un-mail' }, NOW)).rejects.toMatchObject({ code: 'INVALID' });
  });
});

describe('modules et validation', () => {
  it('un module désactivé retire ses sections et ses routes, sans perdre ses données', async () => {
    const store = memoryStore(await buildFixtures(NOW));
    await setModuleEnabled(store, FIXTURE_WORKSPACES.gustave, 'site_gustave_pilote', 'blog', false, NOW);
    const state = await store.read();
    const res = resolveHost(state, 'gustave.localhost:3000', { now: NOW });
    if (res.kind !== 'site') throw new Error('site attendu');
    expect(pageFor(res.site, 'blog')).toBeNull();
    expect(pageFor(res.site, '')!.sections.some((s) => s.type === 'blog-list')).toBe(false);
    expect(state.sites.find((s) => s.siteId === 'site_gustave_pilote')!.modules[0].settings.sample).toHaveLength(1);
  });

  it('refuse une section inconnue ou des réglages invalides', () => {
    const base = PRESETS.vitrine.build('X');
    expect(() => validateContent({ ...base, pages: [{ path: '', title: 'X', sections: [{ id: 'a', type: 'script', settings: {} }] }] })).toThrow(/inconnu/);
    expect(() => validateContent({ ...base, pages: [{ path: '', title: 'X', sections: [{ id: 'a', type: 'cta', settings: { title: 'T', label: 'L', href: 'javascript:alert(1)' } }] }] })).toThrow(/Lien invalide/);
    expect(() => validateContent({ ...base, pages: [base.pages[0], base.pages[0]] })).toThrow(/double/);
  });
});
