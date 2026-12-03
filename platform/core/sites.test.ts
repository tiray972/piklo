import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import {
  activateSite, createDemo, createSite, editDraft, getSiteDetail, listSites, publish, resolveHost, pageFor, saveDraft,
  recordInterest, setModuleEnabled, validateContent,
} from './sites';
import { addSection, moveSection, removeSection, setTheme, updateSection } from './editing';
import { normalizeHost, isAppHost, appHosts } from './hosts';
import { PRESETS } from '../presets';
import { buildFixtures, FIXTURE_WORKSPACES } from '../fixtures';
import type { Site } from './types';

const NOW = new Date('2026-12-03T10:00:00Z');
const fixtures = async () => memoryStore(await buildFixtures(NOW));
const vitrineId = async (store: ReturnType<typeof memoryStore>) => (await store.find<Site>('sites', 'workspaceId', FIXTURE_WORKSPACES.agence))[0].siteId;

describe('hôtes', () => {
  it('normalise et distingue l\'application des sites', () => {
    expect(normalizeHost('Vitrine.LocalHost:3000')).toBe('vitrine.localhost:3000');
    expect(normalizeHost('exemple.com:443')).toBe('exemple.com');
    expect(normalizeHost('a.com., b.com')).toBe('a.com');
    expect(normalizeHost('evil host/../')).toBe('');
    expect(isAppHost('localhost:3000', appHosts('localhost:3000'))).toBe(true);
    expect(isAppHost('vitrine.localhost:3000', appHosts('localhost:3000'))).toBe(false);
    expect(isAppHost('piklo-abc123.vercel.app', appHosts('app.piklo.test', ['piklo-abc123.vercel.app', 'pirate.exemple.com']))).toBe(true);
    expect(isAppHost('pirate.exemple.com', appHosts('app.piklo.test', ['piklo-abc123.vercel.app', 'pirate.exemple.com']))).toBe(false);
  });
});

describe('deux sites sur le même moteur', () => {
  it('résout chaque hôte vers son site ; un hôte inconnu ne montre jamais de site', async () => {
    const store = await fixtures();
    const vitrine = await resolveHost(store, 'vitrine.localhost:3000', { now: NOW });
    const gustave = await resolveHost(store, 'GUSTAVE.localhost:3000', { now: NOW });
    expect(vitrine.kind === 'site' && vitrine.site.content.name).toBe('Boulangerie Exemple');
    expect(gustave.kind === 'site' && gustave.site.content.name).toBe('Gustave Immo — pilote');
    expect((await resolveHost(store, 'inconnu.localhost:3000', { now: NOW })).kind).toBe('not_found');
    expect((await resolveHost(store, 'localhost:3000', { now: NOW })).kind).toBe('not_found');
  });

  it('publier un site ne modifie pas l\'autre, et le brouillon n\'est pas public avant publication', async () => {
    const store = await fixtures();
    const gustaveBefore = JSON.stringify((await store.get<Site>('sites', 'site_gustave_pilote'))!.published);
    const id = await vitrineId(store);
    const draft = JSON.parse(JSON.stringify((await store.get<Site>('sites', id))!.draft));
    draft.pages[0].sections[0].settings.title = 'Nouveau titre';
    await saveDraft(store, FIXTURE_WORKSPACES.agence, id, draft, NOW);
    let res = await resolveHost(store, 'vitrine.localhost:3000', { now: NOW });
    expect(res.kind === 'site' && (res.site.content.pages[0].sections[0].settings.title)).toBe('Boulangerie Exemple');
    expect((await listSites(store, FIXTURE_WORKSPACES.agence, NOW))[0].unpublishedChanges).toBe(true);
    const out = await publish(store, FIXTURE_WORKSPACES.agence, id, NOW);
    expect(out.version).toBe(2);
    res = await resolveHost(store, 'vitrine.localhost:3000', { now: NOW });
    expect(res.kind === 'site' && res.site.content.pages[0].sections[0].settings.title).toBe('Nouveau titre');
    expect(JSON.stringify((await store.get<Site>('sites', 'site_gustave_pilote'))!.published)).toBe(gustaveBefore);
    expect(await store.find('events', 'type', 'content.published')).toHaveLength(1);
  });

  it('refuse qu\'un workspace lise, modifie ou publie le site d\'un autre', async () => {
    const store = await fixtures();
    await expect(publish(store, FIXTURE_WORKSPACES.agence, 'site_gustave_pilote', NOW)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const id = await vitrineId(store);
    const site = (await store.get<Site>('sites', id))!;
    await expect(saveDraft(store, FIXTURE_WORKSPACES.gustave, id, site.draft, NOW)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(getSiteDetail(store, FIXTURE_WORKSPACES.gustave, id, NOW)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await listSites(store, FIXTURE_WORKSPACES.gustave, NOW)).map((s) => s.siteId)).toEqual(['site_gustave_pilote']);
  });
});

describe('création de sites', () => {
  it('site actif depuis un preset, couleurs choisies, adresse unique et partageable', async () => {
    const store = memoryStore();
    const a = await createSite(store, { workspaceId: 'ws_a', createdBy: 'u1', preset: PRESETS.salon, name: 'Salon Lumière', theme: { primary: '#112233', accent: '#ff0066' }, kind: 'site', baseHost: 'piklo.test' }, NOW);
    const b = await createSite(store, { workspaceId: 'ws_b', createdBy: 'u2', preset: PRESETS.vitrine, name: 'Salon Lumière', kind: 'site', baseHost: 'piklo.test' }, NOW);
    expect(a.url).toBe('https://salon-lumiere.piklo.test');
    expect(b.url).toBe('https://salon-lumiere-2.piklo.test');
    expect(a.expiresAt).toBeNull();
    const res = await resolveHost(store, 'salon-lumiere.piklo.test', { now: new Date(NOW.getTime() + 400 * 86_400_000) });
    expect(res.kind).toBe('site');
    if (res.kind === 'site') {
      expect(res.site.noindex).toBe(false);
      expect(res.site.content.theme.primary).toBe('#112233');
    }
    await expect(createSite(store, { workspaceId: 'ws_a', createdBy: 'u1', preset: PRESETS.salon, name: 'X', theme: { primary: 'red' }, kind: 'site', baseHost: 'piklo.test' }, NOW)).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('édition ciblée : thème, section ajoutée, déplacée, modifiée, retirée ; validation à chaque fois', async () => {
    const store = memoryStore();
    const { siteId } = await createSite(store, { workspaceId: 'ws_a', createdBy: 'u1', preset: PRESETS.vitrine, name: 'Atelier', kind: 'site', baseHost: 'piklo.test' }, NOW);
    let added = '';
    await editDraft(store, 'ws_a', siteId, (d) => { const r = addSection(setTheme(d, { accent: '#00aa00' }), '', 'faq'); added = r.sectionId; return r.content; }, NOW);
    await editDraft(store, 'ws_a', siteId, (d) => moveSection(d, '', added, 0), NOW);
    await editDraft(store, 'ws_a', siteId, (d) => updateSection(d, '', added, { title: 'FAQ' }), NOW);
    let draft = (await store.get<Site>('sites', siteId))!.draft;
    expect(draft.theme.accent).toBe('#00aa00');
    expect(draft.pages[0].sections[0]).toMatchObject({ id: added, type: 'faq', settings: { title: 'FAQ' } });
    await expect(editDraft(store, 'ws_a', siteId, (d) => updateSection(d, '', added, { items: [] }), NOW)).rejects.toMatchObject({ code: 'INVALID' });
    await expect(editDraft(store, 'ws_a', siteId, (d) => addSection(d, '', 'script').content, NOW)).rejects.toMatchObject({ code: 'INVALID' });
    await editDraft(store, 'ws_a', siteId, (d) => removeSection(d, '', added), NOW);
    draft = (await store.get<Site>('sites', siteId))!.draft;
    expect(draft.pages[0].sections.some((s) => s.id === added)).toBe(false);
  });
});

describe('démos', () => {
  it('démo non indexée, expirée après le délai, référence prospect jamais publique', async () => {
    const store = memoryStore();
    const demo = await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.salon, name: 'Salon Été', prospectRef: 'crm:p_42', expiresInDays: 14, demoBaseHost: 'demo.test' }, NOW);
    expect(demo.url).toBe('https://salon-ete.demo.test');
    const res = await resolveHost(store, 'salon-ete.demo.test', { now: NOW });
    expect(res.kind).toBe('site');
    if (res.kind === 'site') {
      expect(res.site.noindex).toBe(true);
      expect(JSON.stringify(res.site)).not.toContain('crm:p_42');
      expect(JSON.stringify(res.site)).not.toContain('ws_a');
    }
    expect((await resolveHost(store, 'salon-ete.demo.test', { now: new Date(NOW.getTime() + 15 * 86_400_000) })).kind).toBe('expired');
    expect((await store.snapshot()).events && Object.values((await store.snapshot()).events!).map((e) => e.type)).toEqual(['demo.created']);
  });

  it('aperçu confidentiel : code d\'accès exigé', async () => {
    const store = memoryStore();
    await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.vitrine, name: 'Privé', accessCode: 'secret-123', demoBaseHost: 'demo.test' }, NOW);
    expect((await resolveHost(store, 'prive.demo.test', { now: NOW })).kind).toBe('locked');
    expect((await resolveHost(store, 'prive.demo.test', { now: NOW, accessCode: 'faux' })).kind).toBe('locked');
    expect((await resolveHost(store, 'prive.demo.test', { now: NOW, accessCode: 'secret-123' })).kind).toBe('site');
  });

  it('« Je veux ce site » enregistre l\'intérêt, seulement sur une démo', async () => {
    const store = await fixtures();
    const demoId = await vitrineId(store);
    await recordInterest(store, demoId, { name: 'Léa', email: 'lea@exemple.fr' }, NOW);
    expect(await store.find('interests', 'siteId', demoId)).toHaveLength(1);
    await expect(recordInterest(store, 'site_gustave_pilote', { name: 'X', email: 'x@exemple.fr' }, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(recordInterest(store, demoId, { name: 'Léa', email: 'pas-un-mail' }, NOW)).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('une démo activée devient un site (même adresse, sans expiration ni bandeau)', async () => {
    const store = memoryStore();
    const demo = await createDemo(store, { workspaceId: 'ws_a', createdBy: 'op', preset: PRESETS.vitrine, name: 'Client', expiresInDays: 1, demoBaseHost: 'demo.test' }, NOW);
    await activateSite(store, 'ws_a', demo.siteId, NOW);
    const res = await resolveHost(store, 'client.demo.test', { now: new Date(NOW.getTime() + 30 * 86_400_000) });
    expect(res.kind === 'site' && res.site.status).toBe('active');
    await expect(activateSite(store, 'ws_a', demo.siteId, NOW)).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('modules et validation', () => {
  it('un module désactivé retire ses sections et ses routes, sans perdre ses données', async () => {
    const store = await fixtures();
    await setModuleEnabled(store, FIXTURE_WORKSPACES.gustave, 'site_gustave_pilote', 'blog', false, NOW);
    const res = await resolveHost(store, 'gustave.localhost:3000', { now: NOW });
    if (res.kind !== 'site') throw new Error('site attendu');
    expect(pageFor(res.site, 'blog')).toBeNull();
    expect(pageFor(res.site, '')!.sections.some((s) => s.type === 'blog-list')).toBe(false);
    expect((await store.get<Site>('sites', 'site_gustave_pilote'))!.modules[0].settings.sample).toHaveLength(1);
  });

  it('refuse une section inconnue, des réglages invalides, un thème dangereux', () => {
    const base = PRESETS.vitrine.build('X');
    expect(() => validateContent({ ...base, pages: [{ path: '', title: 'X', sections: [{ id: 'a', type: 'script', settings: {} }] }] })).toThrow(/inconnu/);
    expect(() => validateContent({ ...base, pages: [{ path: '', title: 'X', sections: [{ id: 'a', type: 'cta', settings: { title: 'T', label: 'L', href: 'javascript:alert(1)' } }] }] })).toThrow(/Lien invalide/);
    expect(() => validateContent({ ...base, pages: [base.pages[0], base.pages[0]] })).toThrow(/double/);
    expect(() => validateContent({ ...base, theme: { ...base.theme, primary: 'red;background:url(x)' } })).toThrow(/couleur/);
    expect(() => validateContent({ ...base, theme: { ...base.theme, bodyFont: 'x;}</style><script>' } })).toThrow(/police/);
  });
});
