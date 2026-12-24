import { describe, expect, it } from 'vitest';
import { memoryStore } from './store';
import { archiveSite, createSite, editDraft, publish } from './sites';
import { PRESETS } from '../presets';
import { directoryCards, filterCards, setDirectory } from './directory';

const BASE = 'piklo.test';
const make = async (store: ReturnType<typeof memoryStore>, name: string, kind: 'site' | 'demo') =>
  (await createSite(store, { workspaceId: 'ws_a', preset: PRESETS.salon, name, createdBy: 'test', kind, baseHost: BASE })).siteId;
const wish = { listed: true, category: 'coiffure', city: 'Saint-Étienne' };

describe('annuaire', () => {
  it('une démo de prospection n\'entre jamais, même si elle est publiée', async () => {
    const store = memoryStore(), id = await make(store, 'Salon Prospect', 'demo');
    await expect(setDirectory(store, 'ws_a', id, wish)).rejects.toThrow(/démo/);
    expect(await directoryCards(store, BASE)).toEqual([]);
  });
  it('site réel : inscrit par son espace seulement, trouvé par ville et prestation, retiré à l\'archivage', async () => {
    const store = memoryStore(), id = await make(store, 'Salon Fictif', 'site');
    await publish(store, 'ws_a', id);
    await expect(setDirectory(store, 'ws_b', id, wish)).rejects.toThrow();
    await expect(setDirectory(store, 'ws_a', id, { ...wish, category: 'constructor' })).rejects.toThrow(/métier/);
    expect(await directoryCards(store, BASE)).toEqual([]);
    await setDirectory(store, 'ws_a', id, wish);
    const [card] = await directoryCards(store, BASE);
    expect(card).toMatchObject({ name: 'Salon Fictif', url: expect.stringMatching(/^\/s\//), bookable: false });
    expect(filterCards([card], { city: 'saint etienne', category: 'coiffure', text: card.services[0].title })).toHaveLength(1);
    expect(filterCards([card], { city: 'Lyon' })).toHaveLength(0);
    // Un changement de brouillon ne sort pas dans l'annuaire avant publication.
    await editDraft(store, 'ws_a', id, (d) => ({ ...d, name: 'Nom privé' }));
    expect((await directoryCards(store, BASE))[0].name).toBe('Salon Fictif');
    await archiveSite(store, 'ws_a', id);
    expect(await directoryCards(store, BASE)).toEqual([]);
  });
  it('la fiche peut être retirée à tout moment', async () => {
    const store = memoryStore(), id = await make(store, 'Salon Fictif', 'site');
    await publish(store, 'ws_a', id); await setDirectory(store, 'ws_a', id, wish);
    await setDirectory(store, 'ws_a', id, { listed: false });
    expect(await directoryCards(store, BASE)).toEqual([]);
  });
});
