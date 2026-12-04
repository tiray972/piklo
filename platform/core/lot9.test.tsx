import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { moveTo, setPath } from './edit-path';
import { formatPrice, pageFor } from './view';
import { SitePage } from '../render/SitePage';
import type { PublicSite } from './sites';
import type { SiteContent } from './types';

const content = (): SiteContent => ({
  name: 'Iris', theme: { primary: '#112233', accent: '#ff5500', background: '#ffffff', text: '#111111', radius: 8, headingFont: 'Georgia', bodyFont: 'system-ui' },
  pages: [{ path: '', title: 'Accueil', sections: [
    { id: 'hero-1', type: 'hero', settings: { variant: 'centre', title: 'Bonjour', subtitle: 'Sous-titre', ctaLabel: 'Contact', ctaHref: '/contact' } },
    { id: 'feat-1', type: 'features', settings: { title: 'Atouts', items: [{ icon: '⭐', title: 'Rapide', text: 'Très' }, { icon: '✓', title: 'Sûr', text: 'Oui' }] } },
  ] }, { path: 'biens', title: 'Biens', sections: [{ id: 'pl-1', type: 'property-list', settings: { title: 'Nos biens' } }] }],
} as unknown as SiteContent);
const site = (modules: string[] = []): PublicSite => ({ siteId: 's1', status: 'active', noindex: false, content: content(), modules: modules.map((id) => ({ id, settings: {} })), version: 1 });

describe('lot 9 — éditeur visuel', () => {
  it('setPath écrit un texte à son chemin, sur une copie', () => {
    const s = { title: 'A', items: [{ title: 'x' }, { title: 'y' }] };
    const out = setPath(s, 'items.1.title', 'Z');
    expect(out).toEqual({ title: 'A', items: [{ title: 'x' }, { title: 'Z' }] });
    expect(s.items[1].title).toBe('y');
    expect(setPath(s, 'title', 'B').title).toBe('B');
  });

  it('setPath refuse les chemins invalides ou dangereux', () => {
    const s = { items: [{ title: 'x' }] };
    expect(setPath(s, 'items.5.title', 'Z')).toBe(s);
    expect(setPath(s, 'items.0.__proto__', 'Z')).toBe(s);
    expect(setPath(s, 'nope.title', 'Z')).toBe(s);
    expect(({} as Record<string, unknown>).title).toBeUndefined();
  });

  it('moveTo déplace selon la position d\'insertion du canevas (avant retrait)', () => {
    expect(moveTo(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveTo(['a', 'b', 'c', 'd'], 0, 4)).toEqual(['b', 'c', 'd', 'a']);
    expect(moveTo(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveTo(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
    expect(moveTo(['a', 'b', 'c'], 1, 2)).toEqual(['a', 'b', 'c']);
    expect(moveTo(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });

  it('le rendu marque les textes modifiables seulement dans le canevas', () => {
    const v = site();
    const page = pageFor(v, '')!;
    const edit = renderToStaticMarkup(<SitePage site={v} page={page} articles={[]} ctx={{ preview: true, edit: true }} />);
    expect(edit).toContain('data-sid="hero-1"');
    expect(edit).toMatch(/<h1 data-edit="title">Bonjour<\/h1>/);
    expect(edit).toContain('data-edit="subtitle"');
    expect(edit).toContain('data-edit="ctaLabel"');
    expect(edit).toContain('data-edit="items.1.title"');
    const pub = renderToStaticMarkup(<SitePage site={v} page={page} articles={[]} />);
    expect(pub).not.toContain('data-edit');
    expect(pub).not.toContain('data-sid');
  });

  it('les fonctions de présentation partagées restent pures et identiques', () => {
    expect(pageFor(site(), 'biens')).toBeNull(); // module Biens inactif
    expect(pageFor(site(['property']), 'biens')?.sections).toHaveLength(1);
    expect(formatPrice({ price: 95000, currency: 'AED', transaction: 'rent', rentPeriod: 'yearly' } as never)).toBe('95 000 AED / an');
  });
});
