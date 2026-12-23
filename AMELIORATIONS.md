# Piklo — feuille de route

État au 5 décembre 2026. L'existant est décrit dans le [README](README.md) et les comptes rendus `docs/LOT*.md`.
Statuts : proposé → accepté → en cours → à vérifier → terminé, ou différé avec motif.

## Fait (en production sur https://e-com-maker.vercel.app)

| Lot | Contenu | Preuve |
|---|---|---|
| 0–3 | Plateforme multi-sites, magasin Firestore `piklo-3edb2`, rendu public `/s/<slug>`, connexion Nexus, leads → CRM | `docs/LOT0…LOT3` |
| 4 | Landings de prospection (MCP + `/admin/prospection`) | `docs/LOT4-PROSPECTION.md` |
| 5 | Constructeur par sections (bibliothèque, présentation, sections personnalisées) | `docs/LOT5-BUILDER.md`, `f565544` |
| Marque | Accueil blanc et rose, page partenariat `/ugm`, back-office aux couleurs UGM, workspace UGM seul autorisé | `b20416d`, `9e5b28d` |
| Accueil | Maquette animée de l'éditeur (glisser-déposer) à cheval sur l'offre, en rose | `platform/brand/EditeurDemo.tsx` |
| 6 | Blog natif, prise de rendez-vous, page agence, visuel et présentation des landings | `docs/LOT6-BLOG-RDV-AGENCE.md`, `52fcf63` |
| 8 | Suite branchée : rendez-vous fermes SimplyMeet, suivi des landings vers le CRM, biens dans l'admin, pack métier ; correctif « Je veux ce site » sur `/s/` | `docs/LOT8-SUITE-BRANCHEE.md` |
| 9 | Éditeur visuel : canevas instantané (rendu dans le navigateur), textes modifiés dans la page, sélection au clic, glisser-déposer depuis le catalogue, 3 colonnes | `docs/LOT9-EDITEUR.md` |
| 7 | Site builder : domaines propres, images téléversées, demandes reçues, CRM en un clic, identité, pages légales, SEO, dupliquer, changer l'adresse, WhatsApp | `docs/LOT7-SITE-BUILDER.md` |

Inventaire complet des fonctions manquantes, offre UGM et ordre des lots 7 à 9 : [docs/OFFRE-ET-FONCTIONS.md](docs/OFFRE-ET-FONCTIONS.md)
(IDs A1…F4, à choisir avant développement).

## À faire ou à vérifier

| ID | Tâche | Statut | Notes |
|---|---|---|---|
| PIK-01 | Connexion de l'utilisateur UGM sur `/admin` en production (workspace autorisé) | à vérifier | Test réservé à l'utilisateur (mot de passe Nexus) |
| PIK-02 | Première landing de démarchage réelle en production (agence immobilière) puis envoi | proposé | Recette dans `docs/LOT6-BLOG-RDV-AGENCE.md` |
| PIK-03 | Domaine de la plateforme (au lieu de `e-com-maker.vercel.app` et `/s/<slug>`) | différé | Choix de l'utilisateur : `/s/` suffit pour l'instant. Les domaines des clients sont faits (lot 7) |
| PIK-04 | Rendez-vous fermes : créneaux réels via SimplyMeet au lieu d'une demande à confirmer | terminé (lot 8) | 04/12/2026 ; `lot8.test.ts` |
| PIK-05 | Images téléversées | terminé (lot 7) | 04/12/2026 ; base64 dans Firestore (650 Ko max) ; Firebase Storage si besoin plus tard |
| PIK-07 | Archiver, restaurer et supprimer définitivement un site depuis le tableau de bord | terminé | 04/12/2026 ; tests `site-lifecycle.test.ts` ; en prod (`1c28083`) |
| PIK-08 | Jeton Vercel `PIKLO_VERCEL_TOKEN` pour l'ajout automatique des domaines clients | proposé | Action de l'utilisateur (vercel.com → Tokens) ; sans lui, ajout manuel dans Vercel |
| PIK-09 | Recette lot 7 en production (dupliquer, logo, mentions légales, CRM en un clic, domaine de test) | à vérifier | Recette dans `docs/LOT7-SITE-BUILDER.md` ; CRM en un clic = admin du workspace Nexus |
| PIK-10 | Lot 8 : E1 rendez-vous SimplyMeet, D3 suivi des landings, C4 biens, F1 pack métier | à vérifier | 04/12/2026, local + tests ; recette prod dans `docs/LOT8-SUITE-BRANCHEE.md` |
| PIK-11 | Limite de Nexus : 8 réservations publiques par IP et par 10 min, partagées par tous les sites Piklo (appels serveur) | proposé | Faire accepter par Nexus l'IP du visiteur transmise par Piklo (clé de confiance) si le volume grandit |
| PIK-12 | Fuseau horaire par site (aujourd'hui heure de Paris) | proposé | Pour les clients hors de France (Dubaï) |
| PIK-13 | F2 espace client, F3 formules et paiement, D2 statistiques, E3 newsletter, E4 boutique | proposé | Voir `docs/OFFRE-ET-FONCTIONS.md` ; après les lots 10 et 11. F2 et F3 en partie couverts par le lot 12 (PIK-17) pour les landings en libre-service : paiement unique, pas d'abonnement |
| PIK-14 | Lot 9 : éditeur visuel | à vérifier | 05/12/2026, local + tests (`lot9.test.tsx`) ; recette prod : modifier un titre dans la page, glisser une section, publier |
| PIK-15 | Lot 10 : CI GitHub, mise à jour automatique des copies des moteurs dans les sites (vérification des types avant envoi, PR si échec) | terminé | 05/12/2026 : workflow `sites.yml` + `scripts/sync-sites.mjs` dans les 4 moteurs ; secret `ENGINES_SYNC_TOKEN` posé, passages réels réussis (dont le commit des actions v5). Les 5 sites sont à blog-engine `30ad654`, GustaveGroup à content-engine `74de3c9`, Rent à property-engine `1033227` (`plugins/<moteur>/docs/CI-SITES.md`) |
| PIK-16 | Lot 11 : moteurs branchés dans Piklo (biens et produits des sites Gustave par leur API), property-engine PBE-03/04, boutique ecom-engine de test | proposé | Après le lot 10 |
| PIK-17 | Lot 12 : libre-service (brouillon privé, « Débloquer et publier » par paiement Stripe confirmé par webhook, adresse Piklo / domaine connecté / achat de domaine) ; espace client et espace agence (le client invite UGM, choisit ses permissions, retire l'accès ; paiements et domaines réservés au client) | à vérifier | 05/12/2026, local + tests (`lot12.test.ts`, 17 tests dont isolation entre clients ; 102 au total), en production depuis ec0332f. 05/12/2026 : agence, libre-service, tarif et marge passés en base (`piklo_settings`, page `/admin/plateforme`, `settings.test.ts` 7 tests, 109 au total). Contrôlé en production le 05/12 : `/admin/inscription` en 404 (libre-service fermé, normal). Non vérifié : vrai paiement Stripe de test, vrai domaine. À configurer : Réglages Piklo (agence, prix, ouverture), clé et webhook Stripe de test dans Vercel ; achat de domaine fermé (registrar à valider, renouvellement non facturé) ; MCP de l'agence sans accès aux projets partagés. Recette : `docs/LOT12-LIBRE-SERVICE.md` |
| PIK-18 | Lot 13 (temps 1) : espaces client, agence et plateforme — lien agence ↔ client par client (exceptions page par page), « Transférer au client » une démo, lien « Payer et publier », statut agence demandé et validé par la plateforme ; réglages réservés à la plateforme | à vérifier | 05/12/2026, local + tests (`spaces.test.ts`, 10 tests ; 119 au total) ; parcours complet vérifié en local, libre-service fermé. En production depuis a08d65b ; contrôlé le 06/12 : `/admin/rejoindre/<jeton>` en ligne (« Lien invalide » pour un faux jeton), `/admin/payer` et `/admin/plateforme` renvoient vers la connexion, API liens / invitations / demandes d'agence en 401 sans session, inscription refusée avec un faux jeton (404). Non vérifié : parcours connecté en production. Recette prod : `docs/LOT13-ESPACES.md`. Dépend de PIK-17 |
| PIK-19 | Temps 2 : espaces agence et sous-comptes clients dans Nexus Core (CRM, Mailer, Piklo) ; `piklo_links` remplacé par la relation de Nexus | proposé | Après PIK-18 ; voir `docs/LOT13-ESPACES.md` |
| PIK-20 | Démos : lien à envoyer (code relisible, inclus dans le lien, gardé en cookie ; changer, retirer, prolonger) et **paiement en ligne depuis la démo** (« Mettre ce site en ligne » → compte du prospect → transfert → « Payer et publier », sans action de l'agence) | à vérifier | 17/12/2026 : `demo-link.test.ts` (4), `demo-activation.test.ts` (3), 132 tests ; parcours vérifié en local (faux Nexus) jusqu'à la page de paiement. Non vérifié : vrai paiement (le prix de la page et Stripe ne sont pas configurés en production). Corrige aussi « Je veux ce site » sur une démo protégée (code jamais transmis à l'API) |
| PIK-21 | Paiement selon la grille du 17/12 (`docs/TARIFS.md`), **encaissé par Nexus Core** : catalogue commun (`platform/core/offers.ts` ↔ `PIKLO_OFFERS` de nexus-core), formule fixée par l'agence pour un site (offres UGM Landing 279 € + 29 €/mois, Vitrine 590 € + 29 €/mois ; sinon Piklo 19/39/69 au choix), mode réel derrière `PIKLO_LIVE=1` | à vérifier | 17/12/2026 : `offers.test.ts` (2), 134 tests Piklo ; nexus-core `piklo.test.ts` + `checkout/route.test.ts` (10) ; parcours local démo → formule UGM → compte → écran de paiement, refus serveur d'une autre formule (403). Non vérifié : session Stripe réelle (bridge exige Nexus en HTTPS). Reste : retirer le Stripe propre à Piklo (paiement ponctuel du lot 12 et achat de domaine), options de la grille (blog, articles, réservation), TVA, impayés et remboursements avant `PIKLO_LIVE=1` |
| PIK-06 | Retirer ou isoler l'ancienne application e-commerce du dépôt (routes héritées) | proposé | Vérifier qu'aucune route n'est utilisée avant suppression |
| PIK-20 | Galeries animées dans la section Galerie photos | à vérifier | 20/12/2026. Éventail, Carrousel, Ruban et Scène. Grille conservée sur les galeries historiques. 140 tests dont 6 sur la galerie, vérification des types, build et essai des quatre variantes dans Chrome réussis. À vérifier dans une session de l’éditeur en production avec un brouillon client. |
| PIK-21 | Vitrine 3D, section de projets avec liens indépendants | à vérifier | 20/12/2026. Catalogue, éditeur et MCP. 142 tests, dont deux pour la validation et le rendu de la vitrine. Restent les essais de création dans un brouillon utilisateur. |
| PIK-22 | Mouvement et 3D | à vérifier | 21/12/2026. Local uniquement. Huit entrées distinctes et Vitrine 3D enrichie avec défilement vertical facultatif. 162 tests au total, vérification des types et compilation réussies. Les neuf sections ont été essayées dans Chrome à 390 et 1440 px. Reste la recette dans un espace authentifié. |
| PIK-23 | Création IA de l’accueil privé | à vérifier | 21/12/2026. Local uniquement. Huit modèles testés avec un rédacteur simulé, y compris le refus des sorties invalides et la protection des modifications concurrentes. Reste un essai du fournisseur configuré et du parcours connecté. |
| PIK-24 | Objets GLB et démonstrations dans le blog | à vérifier | 21/12/2026. Local uniquement. 166 tests, types et compilation. Vue 3D testée dans Chrome avec un modèle GLB de vase, la lampe et la sculpture, ainsi que l’export dans Blog Engine sur écran mobile et ordinateur. Restent l’import depuis un espace client authentifié et les tests en production. |
