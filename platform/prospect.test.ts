import { describe, it, expect } from 'vitest';
import { personalize, resolvePreset } from './prospect';
import { PRESETS } from './presets';
import { validateSection } from './core/registry';

describe('landing pages de prospection', () => {
  it('reconnaît le métier écrit en clair', () => {
    expect(resolvePreset('salon')).toBe('salon');
    expect(resolvePreset('Électricien')).toBe('artisan');
    expect(resolvePreset('Agence immobilière')).toBe('immobilier');
    expect(resolvePreset('kinésithérapeute')).toBe('sante');
    expect(resolvePreset('boulangerie')).toBe('restaurant');
    expect(resolvePreset('studio photo')).toBe('agence');
    expect(resolvePreset('Barber shop')).toBe('barbier');
    for (const v of ['onglerie', 'Nail artist', 'nails', 'Prothésiste ongulaire', 'manucure', 'Beauté des ongles']) expect(resolvePreset(v), v).toBe('ongles');
    for (const v of ['institut de beauté et ongles', 'esthéticienne', 'spa', 'extension de cils']) expect(resolvePreset(v), v).toBe('institut');
    for (const v of ['coiffeuse à domicile', 'Hair stylist', 'tresses africaines']) expect(resolvePreset(v), v).toBe('salon');
    expect(resolvePreset('Coiffeuse à domicile')).toBe('salon');
    expect(resolvePreset('')).toBe('vitrine');
  });

  it('personnalise chaque modèle en restant valide', () => {
    for (const preset of Object.values(PRESETS)) {
      const content = personalize(preset.build('Entreprise Test'), { company: 'Entreprise Test', city: 'Nantes', contactName: 'Léa', services: ['A', 'B', 'C'], phone: '02 40 00 00 00', headline: 'Titre sur mesure' });
      const home = content.pages.find((p) => p.path === '')!;
      expect(home.sections[0].type, preset.id).toBe('banner');
      expect(home.sections.find((s) => s.type.startsWith('hero'))?.settings.title).toBe('Titre sur mesure');
      expect(content.pages.flatMap((p) => p.sections).some((s) => ['services', 'service-menu'].includes(s.type))).toBe(true);
      // Sous le nom d'une vraie entreprise : ni avis ni chiffre d'exemple.
      expect(content.pages.flatMap((p) => p.sections).some((s) => ['testimonials', 'stats', 'reviews', 'opening-hours'].includes(s.type)), preset.id).toBe(false);
      for (const page of content.pages) for (const s of page.sections) {
        const r = validateSection(s.type, s.settings);
        expect(r.ok, `${preset.id}/${s.id} : ${'error' in r ? r.error : ''}`).toBe(true);
      }
    }
  });

  it('fiche complète : vraie carte, vrais horaires, vraie note, photos, numéros', () => {
    const photos = [1, 2, 3].map((n) => `https://exemple.test/${n}.jpg`);
    const full = { company: 'Salon Test', city: 'Lyon', phone: '04 78 00 00 00', whatsapp: '+33 6 00 00 00 00', address: '3 rue Exemple, Lyon', instagram: 'https://instagram.com/exemple',
      menu: [{ category: 'Coupe', title: 'Coupe', duration: '30 min', price: '30 €' }, { category: 'Couleur', title: 'Balayage', price: '90 €' }],
      hours: { lundi: 'fermé', mardi: '9:00-12:00, 14:00-19:00' }, reviews: { rating: 4.7, count: 85, url: 'https://maps.example.test/fiche' }, photos };
    for (const preset of Object.values(PRESETS)) {
      const content = personalize(preset.build('Salon Test'), full);
      const all = content.pages.flatMap((p) => p.sections), of = (t: string) => all.find((s) => s.type === t)?.settings as Record<string, any>;
      expect(of('service-menu').items, preset.id).toHaveLength(2);
      expect(of('reviews')).toMatchObject({ rating: 4.7, count: 85, source: 'google' });
      expect(of('opening-hours')).toMatchObject({ mardi: '9:00-12:00, 14:00-19:00', jeudi: 'fermé' });
      expect((of('lookbook') || of('gallery')).items.map((i: { image: string }) => i.image), preset.id).toEqual(photos);
      // Aucune phrase d'exemple ne passe dans une fiche complète.
      expect(JSON.stringify([of('service-menu'), of('reviews'), of('lookbook')]), preset.id).not.toMatch(/exemple [àa] remplacer|Exemple :|d'exemple/i);
      if (of('whatsapp')) expect(of('whatsapp').phone).toBe('+33 6 00 00 00 00');
      for (const s of all) { const r = validateSection(s.type, s.settings); expect(r.ok, `${preset.id}/${s.type} : ${'error' in r ? r.error : ''}`).toBe(true); }
    }
  });

  it('un numéro fixe n\'est jamais proposé sur WhatsApp', () => {
    const type = (phone: string) => personalize(PRESETS.salon.build('X'), { company: 'X', phone }).pages[0].sections.some((s) => s.type === 'whatsapp');
    expect(type('04 78 00 00 00')).toBe(false);
    expect(type('06 00 00 00 00')).toBe(true);
    expect(type('+971 50 000 0000')).toBe(true);
  });
});
