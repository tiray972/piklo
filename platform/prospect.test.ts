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
    expect(resolvePreset('')).toBe('vitrine');
  });

  it('personnalise chaque modèle en restant valide', () => {
    for (const preset of Object.values(PRESETS)) {
      const content = personalize(preset.build('Entreprise Test'), { company: 'Entreprise Test', city: 'Nantes', contactName: 'Léa', services: ['A', 'B', 'C'], phone: '02 40 00 00 00', headline: 'Titre sur mesure' });
      const home = content.pages.find((p) => p.path === '')!;
      expect(home.sections[0].type, preset.id).toBe('banner');
      expect(home.sections.find((s) => s.type === 'hero')?.settings.title).toBe('Titre sur mesure');
      expect(content.pages.flatMap((p) => p.sections).some((s) => s.type === 'services')).toBe(true);
      for (const page of content.pages) for (const s of page.sections) {
        const r = validateSection(s.type, s.settings);
        expect(r.ok, `${preset.id}/${s.id} : ${'error' in r ? r.error : ''}`).toBe(true);
      }
    }
  });
});
