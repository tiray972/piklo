# Piklo — feuille de route

État au 4 décembre 2026. L'existant est décrit dans le [README](README.md) et les comptes rendus `docs/LOT*.md`.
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

Inventaire complet des fonctions manquantes, offre UGM et ordre des lots 7 à 9 : [docs/OFFRE-ET-FONCTIONS.md](docs/OFFRE-ET-FONCTIONS.md)
(IDs A1…F4, à choisir avant développement).

## À faire ou à vérifier

| ID | Tâche | Statut | Notes |
|---|---|---|---|
| PIK-01 | Connexion de l'utilisateur UGM sur `/admin` en production (workspace autorisé) | à vérifier | Test réservé à l'utilisateur (mot de passe Nexus) |
| PIK-02 | Première landing de démarchage réelle en production (agence immobilière) puis envoi | proposé | Recette dans `docs/LOT6-BLOG-RDV-AGENCE.md` |
| PIK-03 | Domaine propre (au lieu de `e-com-maker.vercel.app` et `/s/<slug>`) | différé | Choix de l'utilisateur : `/s/` suffit pour l'instant |
| PIK-04 | Rendez-vous fermes : créneaux réels via SimplyMeet / Booking Nexus au lieu d'une demande à confirmer | proposé | Aujourd'hui lien `externalUrl` possible ; dépend de SimplyMeet |
| PIK-05 | Images téléversées (aujourd'hui : liens https uniquement) | proposé | Stockage à choisir (Firebase Storage `piklo-3edb2`) |
| PIK-07 | Archiver, restaurer et supprimer définitivement un site depuis le tableau de bord | terminé (local) | 04/12/2026 ; tests `site-lifecycle.test.ts` ; à constater en prod |
| PIK-06 | Retirer ou isoler l'ancienne application e-commerce du dépôt (routes héritées) | proposé | Vérifier qu'aucune route n'est utilisée avant suppression |
