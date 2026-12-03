/**
 * Données FICTIVES du lot 1 (aucune donnée réelle, aucun Firebase) :
 *  - une démo vitrine fabriquée par l'agence (workspace fictif « ws_ugm_demo ») : vitrine.localhost:3000 ;
 *  - un site actif « pilote immobilier Gustave » (workspace fictif « ws_gustave_pilote ») : gustave.localhost:3000.
 * Les identifiants de workspace sont fictifs : le rattachement aux vrais workspaces Nexus se fera avec l'auth Nexus.
 */
import { memoryStore, type PlatformState } from './core/store';
import { createDemo, validateContent } from './core/sites';
import { PRESETS } from './presets';
import type { Site } from './core/types';

export const FIXTURE_WORKSPACES = { agence: 'ws_ugm_demo', gustave: 'ws_gustave_pilote' } as const;

export async function buildFixtures(now = new Date(), base = 'localhost:3000'): Promise<PlatformState> {
  const store = memoryStore();
  await createDemo(store, {
    workspaceId: FIXTURE_WORKSPACES.agence, createdBy: 'operateur_fictif', preset: PRESETS.vitrine,
    name: 'Boulangerie Exemple', prospectRef: 'crm:contact_fictif_001', expiresInDays: 14, demoBaseHost: base,
  }, now);
  // Démo vitrine : sous-domaine lisible pour les tests locaux
  await store.update((state) => {
    const d = state.domains.find((x) => x.hostname.startsWith('boulangerie-exemple.'));
    if (d) d.hostname = `vitrine.${base}`;
  });

  const content = validateContent(PRESETS.immobilier.build('Gustave Immo — pilote'));
  content.footer = { text: 'Gustave Immo — site pilote (données fictives)', email: 'contact@exemple.invalid' };
  const at = now.toISOString();
  const pilot: Site = {
    siteId: 'site_gustave_pilote', workspaceId: FIXTURE_WORKSPACES.gustave, slug: 'gustave-pilote',
    preset: { id: 'immobilier', version: 1 }, status: 'active', locale: 'fr',
    modules: [{ id: 'blog', version: 1, enabled: true, settings: { source: 'exemple', sample: [
      { slug: 'acheter-a-dubai-etapes', title: 'Acheter à Dubaï : les étapes', excerpt: 'Article fictif de test.', body: 'Contenu fictif.', date: '2026-11-28' },
    ] } }],
    draft: content, published: { version: 1, publishedAt: at, content }, createdAt: at, updatedAt: at,
  };
  await store.update((state) => {
    state.sites.push(pilot);
    state.domains.push({ hostname: `gustave.${base}`, siteId: pilot.siteId, status: 'verified', canonical: true });
  });
  return store.read();
}
