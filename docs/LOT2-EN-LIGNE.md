# Lot 2 — En ligne : Firestore, Nexus, back-office, MCP (3 décembre 2026)

Le lot 2 a été poussé sur `lot2-en-ligne` (depuis `lot1-noyau-sites`). Voir le [guide de déploiement](DEPLOIEMENT.md)
pour la mise en production depuis `main`.

## Fait

| Chantier | Où | Résumé |
|---|---|---|
| Magasin par documents | `platform/core/store.ts` | Plus d'« état complet » : `get` / `find` (égalité simple) / `transaction` (écritures en attente, lecture de ses propres écritures). Mémoire, fichier (fictif), Firestore. |
| Adaptateur Firestore | `platform/core/firestore.ts` | Collections `piklo_sites`, `piklo_domains` (id = nom d'hôte), `piklo_demos`, `piklo_interests`, `piklo_events`, `piklo_oauth_*`. Application firebase-admin nommée, émulateur sans compte de service, builder-next-97206 refusé. |
| Opérations | `platform/core/sites.ts`, `editing.ts` | Création démo ou site actif depuis un preset (adresse unique `<slug>.<domaine>`), édition ciblée (sections, thème, pages), publication versionnée, activation d'une démo, archivage, intérêts. Thème validé (couleurs `#rrggbb`, polices sans caractères dangereux). |
| Auth Nexus | `platform/auth/nexus.ts`, `request.ts` | JWT Nexus vérifié par Nexus (`/api/auth/me` + `x-workspace-id`) ; repli de Nexus sur un autre workspace refusé ; rôles → lecture / édition / publication ; cookie httpOnly + contrôle d'origine pour le back-office. `PLATFORM_OPERATOR_TOKEN` supprimé. |
| Back-office | `app/admin`, `platform/admin` | Connexion Nexus, choix du workspace, création en un clic (métier, nom, palette) → lien à copier, éditeur de sections avec aperçu du brouillon, publication, activation, archivage, demandes « Je veux ce site », assistants IA autorisés (révocation). |
| MCP | `platform/mcp`, `app/api/mcp` | 13 outils (`get_context`, `list_sites`, `get_site`, `create_site`, `update_section`, `add_section`, `move_section`, `remove_section`, `update_theme`, `update_site_info`, `add_page`, `remove_page`, `publish_site`), `readOnlyHint` sur chacun. |
| OAuth | `platform/auth/oauth.ts`, `app/api/oauth`, `app/.well-known`, `app/admin/oauth/authorize` | Modèle blog-engine : PKCE S256, inscription dynamique, jetons hachés, renouvellement à usage unique. Autorisation liée à UN workspace, portées `sites:read` / `sites:write` / `sites:publish`, jamais plus que le rôle de qui l'accorde. |
| Déploiement | `docs/DEPLOIEMENT.md`, `platform/core/hosts.ts` | Variables, domaine joker, étapes. Les adresses `*.vercel.app` du déploiement sont des hôtes de l'application. |

## Vérifications (3/12/2026)

- `npm test` : 35 tests (noyau, biens, rendu, contrat du magasin, auth Nexus, OAuth, MCP).
- Contrat du magasin sur l'**émulateur Firestore** (jar local, Java 21) : 8 tests, dont 3 créations simultanées du même
  nom → 3 adresses distinctes (`FIRESTORE_EMULATOR_HOST=127.0.0.1:8090 npx vitest run platform/core/store.contract.test.ts`).
- `npm run typecheck:platform` : OK. `next build` : OK.
- Recette en **`next start`** (émulateur + faux Nexus `scripts/dev/faux-nexus.mjs`) : 45 vérifications vertes —
  connexion (origine, mot de passe, workspace non membre), CSRF, création démo et site, HTML public sans référence
  prospect / workspace / siteId / utilisateur, brouillon invisible avant publication et visible après, aperçu réservé,
  intérêt, rôle lecteur limité, jeton Nexus + `x-workspace-id`, autre workspace → 403, API et back-office fermés sur
  les hôtes des sites, découverte OAuth (401 + métadonnées), consentement, échange PKCE, MCP initialize / tools/list
  (13 outils annotés) / create_site, publication refusée hors portée, jeton d'assistant refusé hors `/api/mcp`.
  Le HTML du back-office ne contient pas le JWT.
- Firestore réel **piklo-3edb2** vérifié en lecture seule (`node scripts/verifier-firestore.mjs`) : joignable, aucune
  collection, `piklo_*` vides. Aucune écriture faite dans le vrai projet.

## Limites connues

- Une autorisation OAuth garde le rôle de son auteur au moment de l'accord : si le membre quitte le workspace dans
  Nexus, révoquer l'accès dans le back-office (pas de revérification Nexus à chaque appel, faute de jeton Nexus).
- Inscription OAuth limitée par adresse IP en mémoire (par instance) ; pas de document de métadonnées client (CIMD).
- L'aperçu du brouillon s'affiche sur l'hôte de l'application : ses liens internes et le formulaire de démo n'y
  fonctionnent pas (aperçu visuel seulement).
- Domaines propres des clients, formulaire de contact réel (→ CRM Nexus), module blog branché sur Blog Engine par site
  et engines multi-sites : lots suivants.
