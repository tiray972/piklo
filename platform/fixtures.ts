/**
 * Données FICTIVES (développement local et tests ; aucune donnée réelle) :
 *  - une démo vitrine fabriquée par l'agence (workspace fictif « ws_ugm_demo ») : vitrine.localhost:3000 ;
 *  - un site actif « pilote immobilier Gustave » (workspace fictif « ws_gustave_pilote ») : gustave.localhost:3000.
 * Jamais chargées dans Firestore : seulement dans les magasins mémoire et fichier.
 */
import { memoryStore, type Snapshot } from './core/store';
import { createDemo, validateContent } from './core/sites';
import { PRESETS } from './presets';
import type { Domain, Site } from './core/types';

export const FIXTURE_WORKSPACES = { agence: 'ws_ugm_demo', gustave: 'ws_gustave_pilote' } as const;

export async function buildFixtures(now = new Date(), base = 'localhost:3000'): Promise<Snapshot> {
  const store = memoryStore();
  const demo = await createDemo(store, {
    workspaceId: FIXTURE_WORKSPACES.agence, createdBy: 'operateur_fictif', preset: PRESETS.vitrine,
    name: 'Boulangerie Exemple', prospectRef: 'crm:contact_fictif_001', expiresInDays: 14, demoBaseHost: base,
  }, now);
  // Démo vitrine : sous-domaine lisible pour les tests locaux
  await store.transaction(async (tx) => {
    const old = new URL(demo.url).host;
    const d = await tx.get<Domain>('domains', old);
    tx.delete('domains', old);
    tx.set('domains', `vitrine.${base}`, { ...d!, hostname: `vitrine.${base}` });
  });

  const content = validateContent(PRESETS.immobilier.build('Gustave Immo — pilote'));
  content.footer = { text: 'Gustave Immo — site pilote (données fictives)', email: 'contact@exemple.invalid' };
  const at = now.toISOString();
  const pilot: Site = {
    siteId: 'site_gustave_pilote', workspaceId: FIXTURE_WORKSPACES.gustave, slug: 'gustave-pilote',
    preset: { id: 'immobilier', version: 1 }, status: 'active', locale: 'fr',
    modules: [{ id: 'blog', version: 1, enabled: true, settings: { source: 'exemple', sample: [
      { slug: 'acheter-a-dubai-etapes', title: 'Acheter à Dubaï : les étapes', excerpt: 'Article fictif de test.', body: 'Contenu fictif.', date: '2026-11-28' },
    ] } }, { id: 'property', version: 1, enabled: true, settings: {} }],
    draft: content, published: { version: 1, publishedAt: at, content }, createdAt: at, updatedAt: at,
  };
  await store.transaction(async (tx) => {
    tx.set('sites', pilot.siteId, pilot as unknown as Record<string, unknown>);
    tx.set('domains', `gustave.${base}`, { hostname: `gustave.${base}`, siteId: pilot.siteId, status: 'verified', canonical: true });
  });
  return store.snapshot();
}
