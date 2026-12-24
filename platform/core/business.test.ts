import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { clock, localMoment, openState, parseDay, DAYS } from './hours';
import { readableOn } from './contrast';
import { businessDefaults, type BusinessType } from './business';
import { SECTION_CATEGORIES, validateSection } from './registry';
import { configuredServices } from './booking';
import { SitePage } from '../render/SitePage';
import type { PublicSite } from './sites';

const render = (type: string, settings: Record<string, unknown>, status: 'demo' | 'active' = 'active') => {
  const r = validateSection(type, settings);
  if (!r.ok) throw new Error('error' in r ? r.error : type);
  const page = { path: '', title: 'Test', sections: [{ id: 's1', type, settings: r.settings }] };
  const site = { siteId: 'x', status, noindex: false, content: { name: 'Test', theme: { primary: '#111111', background: '#ffffff', text: '#111111', accent: '#aa3300', headingFont: 'serif', bodyFont: 'serif', radius: 8 }, pages: [page] }, modules: [], version: 1 } as unknown as PublicSite;
  return renderToStaticMarkup(React.createElement(SitePage, { site, page, articles: [], ctx: { base: '/s/test', siteSlug: 'test' } }));
};

it('texte lisible sur la couleur d\'accent', () => {
  expect(readableOn('#3d2a3a')).toBe('#ffffff');
  expect(readableOn('#b8763e')).toBe('#ffffff');
  expect(readableOn('#ffd400')).toBe('#111318');
});

describe('horaires', () => {
  it('lit les écritures courantes et refuse le reste', () => {
    expect(parseDay('9:00-12:00, 14 h 30 - 19h')).toEqual([{ from: 540, to: 720 }, { from: 870, to: 1140 }]);
    expect(parseDay('fermé')).toEqual([]);
    expect(parseDay('le matin')).toBeNull();
    expect(parseDay('9:00-25:00')).toBeNull();
    expect(clock(870)).toBe('14 h 30');
  });
  it('ouvert, fermé, prochaine ouverture, soirée après minuit', () => {
    const week = DAYS.map((d) => (d === 'lundi' ? [] : d === 'samedi' ? [{ from: 1080, to: 1560 }] : [{ from: 540, to: 1140 }]));
    expect(openState(week, 1, 600)).toEqual({ open: true, text: 'Ouvert, ferme à 19 h' });
    expect(openState(week, 1, 480).text).toBe('Fermé, ouvre à 9 h');
    expect(openState(week, 6, 1200).text).toBe('Fermé, ouvre mardi à 9 h');
    expect(openState(week, 6, 60).open).toBe(true); // samedi soir jusqu'à 2 h, dimanche 1 h
    expect(localMoment(new Date('2026-07-06T22:30:00Z'), 'Europe/Paris')).toEqual({ day: 1, minute: 30 });
  });
});

describe('sections des commerces', () => {
  it('chaque type est rendu, classé dans une famille et échappe le HTML', () => {
    const types = Object.keys(businessDefaults) as BusinessType[];
    const filed = Object.values(SECTION_CATEGORIES).flat() as string[];
    for (const t of types) {
      expect(filed, t).toContain(t);
      const html = render(t, { ...businessDefaults[t], ...('title' in businessDefaults[t] ? { title: '<b>Titre</b>' } : {}) });
      expect(html, t).toContain(`data-section="${t}"`);
      expect(html, t).not.toContain('<b>Titre</b>');
    }
  });
  it('une offre terminée disparaît du site', () => {
    const offer = { title: 'Ancienne', until: '2020-01-31' };
    expect(render('offers', { items: [offer] })).not.toContain('Ancienne');
    expect(render('offers', { items: [offer, { title: 'Actuelle' }] })).toContain('Actuelle');
  });
  it('un avis sans note ne montre aucune étoile ; une vidéo ou une note fausse est refusée', () => {
    expect(render('reviews', { url: 'https://exemple.test/avis' })).not.toContain('sur 5');
    expect(validateSection('reviews', { url: 'https://exemple.test', rating: 7 }).ok).toBe(false);
    expect(validateSection('hero-video', { title: 'X', image: '/a.jpg', videoUrl: 'javascript:alert(1)' }).ok).toBe(false);
  });
  it('carte : onglets par catégorie, agenda par ligne, lien sinon', () => {
    const html = render('service-menu', { title: 'Carte', href: '/contact', items: [{ category: 'A', title: 'Un', simplymeetServiceId: 'svc_un' }, { category: 'B', title: 'Deux' }] });
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Réserver : Un"');
    expect(html).toContain('href="/s/test/contact"');
  });
});

describe('sections de commerce (suite)', () => {
  it('une date passée disparaît du site, la prochaine passe en premier', () => {
    const items = [{ title: 'Plus tard', date: '2999-06-01' }, { title: 'Passé', date: '2020-01-01' }, { title: 'Bientôt', date: '2999-01-01' }];
    const html = render('events', { items });
    expect(html).not.toContain('Passé');
    expect(html.indexOf('Bientôt')).toBeLessThan(html.indexOf('Plus tard'));
    expect(render('events', { items: [items[1]], emptyText: 'Rien pour le moment' })).toContain('Rien pour le moment');
  });
  it('la carte de fidélité reste entre 3 et 12 cases, un document n\'accepte pas de lien exécutable', () => {
    expect(render('loyalty', { title: 'Carte', stamps: 5, reward: 'Un soin' }).match(/<li/g)?.length).toBeGreaterThanOrEqual(5);
    expect(validateSection('loyalty', { title: 'Carte', stamps: 40 }).ok).toBe(false);
    expect(validateSection('downloads', { items: [{ title: 'x', href: 'javascript:alert(1)' }] }).ok).toBe(false);
  });
  it('les agendas de « Prochaines disponibilités » sont ouverts à la réservation du site', () => {
    const r = validateSection('next-slots', { items: [{ title: 'Coupe', simplymeetServiceId: 'svc_abc' }] });
    if (!r.ok) throw new Error('invalide');
    expect([...configuredServices({ pages: [{ path: '', title: '', sections: [{ id: 'a', type: 'next-slots', settings: r.settings }] }] } as never)]).toEqual(['svc_abc']);
  });
});
