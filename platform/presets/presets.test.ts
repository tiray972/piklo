import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { PRESETS } from './index';
import { SECTION_DEFAULTS, SECTION_SCHEMAS, validateSection, type SectionType } from '../core/registry';
import { SitePage } from '../render/SitePage';
import type { PublicSite } from '../core/sites';

describe('bibliothèque de sections et modèles', () => {
  it('chaque section ajoutée vide est valide telle quelle', () => {
    for (const type of Object.keys(SECTION_SCHEMAS) as SectionType[]) {
      const r = validateSection(type, SECTION_DEFAULTS[type]);
      expect(r.ok, `${type} : ${'error' in r ? r.error : ''}`).toBe(true);
    }
  });

  it('chaque modèle de métier ne contient que des sections valides', () => {
    for (const preset of Object.values(PRESETS)) {
      const content = preset.build('Exemple');
      for (const page of content.pages) for (const s of page.sections) {
        const r = validateSection(s.type, s.settings);
        expect(r.ok, `${preset.id}/${page.path}/${s.id} : ${'error' in r ? r.error : ''}`).toBe(true);
      }
    }
  });

  it('rend toutes les pages de tous les modèles, sans identifiant interne ni HTML injecté', () => {
    for (const preset of Object.values(PRESETS)) {
      const content = preset.build('Exemple <script>alert(1)</script>');
      for (const status of ['demo', 'active'] as const) {
        const site: PublicSite = { siteId: 'site_secret_123', status, noindex: false, content, modules: preset.modules(true).map((m) => ({ id: m.id, settings: m.settings })), version: 1 };
        for (const page of content.pages) {
          const html = renderToStaticMarkup(React.createElement(SitePage, { site, page, articles: [], properties: [], ctx: { base: '/s/exemple', siteSlug: 'exemple' } }));
          expect(html).not.toContain('site_secret_123');
          expect(html).not.toContain('<script>alert');
          if (page.path === '') expect(html).toContain('href="/s/exemple/');
          if (status === 'demo' && page.sections.some((s) => s.type === 'contact')) expect(html).toContain('data-simule="formulaire"');
        }
      }
    }
  });

  it('propose au moins 20 types de section et 8 métiers', () => {
    expect(Object.keys(SECTION_SCHEMAS).length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(PRESETS).length).toBeGreaterThanOrEqual(8);
  });
});
