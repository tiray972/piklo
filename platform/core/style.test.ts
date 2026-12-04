import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { memoryStore } from './store';
import { createSite, editDraftRev, publish, resolveHost, saveDraft, validateContent } from './sites';
import { addSection, duplicateSection, setSectionStyle } from './editing';
import { applyLibraryEntry, insertFromLibrary, listLibrary, saveToLibrary, updateLibraryEntry } from './library';
import { patchStyle, resolveStyle, styleAttributes, validateStyle } from './style';
import { SECTION_CATEGORIES, SECTION_SCHEMAS, validateSection } from './registry';
import { PRESETS } from '../presets';
import { SitePage } from '../render/SitePage';
import type { PublicSite } from './sites';
import type { SiteContent } from './types';

const WS_A = 'ws_gustave', WS_B = 'ws_salon_abc';
async function twoSites() {
  const store = memoryStore();
  const a = await createSite(store, { workspaceId: WS_A, createdBy: 'u', preset: PRESETS.vitrine, name: 'Gustave Test', theme: {}, kind: 'site', baseHost: 'piklo.test', prospectRef: null, expiresInDays: 14, accessCode: null });
  const b = await createSite(store, { workspaceId: WS_B, createdBy: 'u', preset: PRESETS.salon, name: 'Salon ABC', theme: {}, kind: 'site', baseHost: 'piklo.test', prospectRef: null, expiresInDays: 14, accessCode: null });
  return { store, a: a.siteId, b: b.siteId };
}
const render = (content: SiteContent, path = '') => {
  const site: PublicSite = { siteId: 'site_x', status: 'active', noindex: false, content, modules: [], version: 1 };
  // Sans la feuille de style commune (qui décrit toutes les classes) : seulement le balisage des sections.
  return renderToStaticMarkup(React.createElement(SitePage, { site, page: content.pages.find((p) => p.path === path)!, articles: [], properties: [] })).replace(/<style>[\s\S]*?<\/style>/, '');
};

describe('style des sections', () => {
  it('se résout thème → variante → instance, mobile fusionné', () => {
    const r = resolveStyle({ corners: 'carre', shadow: 'aucune', mobile: { spacing: 'S' } }, 'cards', { layout: 'vitrine' }, { shadow: 'marquee', mobile: { columns: 2 } });
    expect(r).toEqual({ corners: 'arrondi', shadow: 'marquee', imageRatio: 'carre', border: 'aucune', mobile: { spacing: 'S', columns: 2 } });
    expect(resolveStyle(undefined, 'hero', {}, undefined)).toEqual({});
  });

  it('correctif partiel : seules les clés données changent, null revient au défaut, valeurs hors liste refusées', () => {
    const r = patchStyle({ width: 'large', shadow: 'douce' }, { columns: 3, mobile: { columns: 1 }, corners: 'arrondi', shadow: null });
    expect(r.style).toEqual({ width: 'large', columns: 3, mobile: { columns: 1 }, corners: 'arrondi' });
    expect(r.changes).toEqual([
      { key: 'columns', before: null, after: 3 }, { key: 'mobile.columns', before: null, after: 1 },
      { key: 'corners', before: null, after: 'arrondi' }, { key: 'shadow', before: 'douce', after: null },
    ]);
    expect(() => patchStyle({}, { shadow: 'box-shadow: 0 0 9px red' })).toThrow();
    expect(validateStyle({ css: 'color:red' }).ok).toBe(false);
  });

  it('aucun réglage = aucun attribut ; réglages = variables CSS fermées', () => {
    expect(styleAttributes({})).toEqual({ className: '', vars: {} });
    const a = styleAttributes({ columns: 3, mobile: { columns: 1 }, corners: 'arrondi', shadow: 'douce' });
    expect(a.vars['--grid-cols']).toBe('repeat(3, minmax(0, 1fr))');
    expect(a.vars['--grid-cols-m']).toBe('repeat(1, minmax(0, 1fr))');
    expect(a.className).toContain('pk-styled');
  });

  it('une page ancienne (sans style) se rend sans aucun attribut de style ; une section stylée n\'affecte pas ses voisines', () => {
    for (const preset of Object.values(PRESETS)) {
      const html = render(validateContent(preset.build('Ancien')));
      expect(html, preset.id).not.toContain('pk-styled');
      expect(html).not.toContain('--grid-cols');
    }
    let c = validateContent(PRESETS.vitrine.build('Mix'));
    const svc = c.pages.find((p) => p.path === 'services')!;
    const target = svc.sections[0].id;
    c = setSectionStyle(c, 'services', target, { columns: 3, shadow: 'douce' }).content;
    c = duplicateSection(c, 'services', target).content;
    c = setSectionStyle(c, 'services', svc.sections.length > 1 ? c.pages.find((p) => p.path === 'services')!.sections[1].id : target, { shadow: 'marquee' }).content;
    const [first, copy] = c.pages.find((p) => p.path === 'services')!.sections;
    expect(first.style).toEqual({ columns: 3, shadow: 'douce' });
    expect(copy.style).toEqual({ columns: 3, shadow: 'marquee' });
    const html = render(validateContent(c), 'services');
    expect(html.match(/--grid-cols:repeat\(3/g)?.length).toBe(2);
    expect(render(validateContent(c), '')).not.toContain('pk-styled');
  });

  it('chaque section du registre est rangée dans une famille de la bibliothèque', () => {
    const listed = new Set(Object.values(SECTION_CATEGORIES).flat());
    for (const t of Object.keys(SECTION_SCHEMAS)) expect(listed.has(t as never), t).toBe(true);
  });
});

describe('section personnalisée', () => {
  it('n\'accepte que les blocs connus et échappe le texte', () => {
    expect(validateSection('custom', { layout: 'pile', blocks: [{ kind: 'html', html: '<script>x</script>' }] }).ok).toBe(false);
    const c = validateContent(PRESETS.vitrine.build('Blocs'));
    const r = addSection(c, '', 'custom', { layout: 'deux-colonnes', blocks: [{ kind: 'titre', text: '<script>alert(1)</script>', size: 'L' }, { kind: 'cartes', col: 2, items: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }] }, 1, { columns: 3, imageRatio: 'carre', corners: 'arrondi', shadow: 'douce' });
    const html = render(validateContent(r.content));
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('--img-r:1 / 1');
  });
});

describe('bibliothèque du site et révision du brouillon', () => {
  it('versionne sans modifier silencieusement les pages ; mise à jour des instances = brouillon seulement', async () => {
    const { store, a } = await twoSites();
    // « Services premium » : section personnalisée de 3 cartes, images carrées, coins arrondis, ombre douce.
    const { rev } = await editDraftRev(store, WS_A, a, (d) => addSection(d, '', 'custom', { layout: 'pile', blocks: [{ kind: 'titre', text: 'Services premium' }, { kind: 'cartes', items: [{ title: 'Un' }, { title: 'Deux' }, { title: 'Trois' }] }] }, 1, { columns: 3, imageRatio: 'carre', corners: 'arrondi', shadow: 'douce' }).content);
    expect(rev).toBeGreaterThan(0);
    const home = (await store.get<{ draft: SiteContent }>('sites', a))!.draft.pages[0];
    const srcId = home.sections[1].id;
    const saved = await saveToLibrary(store, WS_A, a, { name: 'Services premium', from: { path: '', sectionId: srcId } });
    expect(saved.entry).toMatchObject({ version: 1, type: 'custom', style: { columns: 3, imageRatio: 'carre', corners: 'arrondi', shadow: 'douce' } });
    expect(saved.entry.id).toMatch(/^lib_/);
    const ins = await insertFromLibrary(store, WS_A, a, { libraryId: saved.entry.id, path: 'contact' });
    await publish(store, WS_A, a);

    // Nouvelle version depuis l'accueil (ombre marquée) : la copie de /contact garde la v1.
    await editDraftRev(store, WS_A, a, (d) => setSectionStyle(d, '', srcId, { shadow: 'marquee' }).content);
    const v2 = await updateLibraryEntry(store, WS_A, a, { libraryId: saved.entry.id, mode: 'version', from: { path: '', sectionId: srcId } });
    expect(v2.entry.version).toBe(2);
    let draft = (await store.get<{ draft: SiteContent }>('sites', a))!.draft;
    const contactCopy = () => draft.pages.find((p) => p.path === 'contact')!.sections.find((s) => s.id === ins.sectionId)!;
    expect(contactCopy().ref).toEqual({ id: saved.entry.id, version: 1 });
    expect(contactCopy().style?.shadow).toBe('douce');

    // « Créer une copie » : nouveau modèle, l'original reste en v2.
    const copy = await updateLibraryEntry(store, WS_A, a, { libraryId: saved.entry.id, mode: 'copie', name: 'Services premium bis', from: { path: 'contact', sectionId: ins.sectionId } });
    expect(copy.entry.id).not.toBe(saved.entry.id);
    expect((await listLibrary(store, WS_A, a)).map((e) => [e.name, e.version])).toEqual([['Services premium', 2], ['Services premium bis', 1]]);

    // Remettre /contact sur le modèle d'origine puis « mettre à jour les instances ».
    await editDraftRev(store, WS_A, a, (d) => { const s = d.pages.find((p) => p.path === 'contact')!.sections.find((x) => x.id === ins.sectionId)!; s.ref = { id: saved.entry.id, version: 1 }; return d; });
    const applied = await applyLibraryEntry(store, WS_A, a, saved.entry.id);
    expect(applied.updated).toEqual([{ path: 'contact', sectionId: ins.sectionId, from: 1, to: 2 }]);
    draft = (await store.get<{ draft: SiteContent }>('sites', a))!.draft;
    expect(contactCopy().style?.shadow).toBe('marquee');
    // Le public ne change qu'à la publication.
    const pub = await resolveHost(store, 'gustave-test.piklo.test');
    expect(pub.kind === 'site' && pub.site.content.pages.find((p) => p.path === 'contact')!.sections.find((s) => s.id === ins.sectionId)!.style?.shadow).toBe('douce');
  });

  it('isolation : Salon ABC ne lit ni ne modifie la bibliothèque ou les pages de Gustave', async () => {
    const { store, a, b } = await twoSites();
    const home = (await store.get<{ draft: SiteContent }>('sites', a))!.draft.pages[0];
    const saved = await saveToLibrary(store, WS_A, a, { name: 'Bandeau Gustave', from: { path: '', sectionId: home.sections[0].id } });
    await expect(listLibrary(store, WS_B, a)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(insertFromLibrary(store, WS_B, a, { libraryId: saved.entry.id, path: '' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(insertFromLibrary(store, WS_B, b, { libraryId: saved.entry.id, path: '' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(applyLibraryEntry(store, WS_B, a, saved.entry.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await listLibrary(store, WS_B, b)).toEqual([]);
  });

  it('refuse d\'écraser un brouillon modifié ailleurs (révision périmée)', async () => {
    const { store, a } = await twoSites();
    const site = (await store.get<{ draft: SiteContent; draftRev?: number }>('sites', a))!;
    const rev = site.draftRev ?? 0;
    await editDraftRev(store, WS_A, a, (d) => setSectionStyle(d, '', d.pages[0].sections[0].id, { spacing: 'L' }).content); // ex. assistant IA
    await expect(saveDraft(store, WS_A, a, site.draft, new Date(), rev)).rejects.toMatchObject({ code: 'CONFLICT' });
    const ok = await saveDraft(store, WS_A, a, site.draft, new Date(), rev + 1);
    expect(ok.rev).toBe(rev + 2);
  });
});
