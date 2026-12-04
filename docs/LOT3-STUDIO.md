# Lot 3 — Studio : bibliothèque de sections, onboarding, mise en ligne directe (4 décembre 2026)

## Fait

| Chantier | Où | Résumé |
|---|---|---|
| 23 types de section | `platform/core/registry.ts` | 15 nouveaux : bandeau d'annonce, logos, chiffres clés, services (cartes, prix, photo), étapes, avis (étoiles), tarifs (formule mise en avant), équipe, galerie, citation, texte libre (paragraphes, listes, **gras**), vidéo (YouTube/Vimeo), adresse + horaires + carte, newsletter, grande image. Bandeau d'accueil en 4 styles (fond de couleur, centré, photo en fond, texte + photo). Un champ facultatif vide vaut « absent ». |
| Rendu | `platform/render/SitePage.tsx` | Feuille de style commune `pk-…` pilotée par le thème (couleurs, polices, arrondis), responsive, menu mobile, pied de page en colonnes. Aucun HTML brut, aucun identifiant interne dans la page. |
| Formulaires → CRM | `platform/render/LeadForm.tsx`, `app/api/platform/lead` | Contact, newsletter et demande sur un bien sur un site **actif** : demande enregistrée sous son site puis envoyée au CRM Nexus du workspace du site (après la réponse). Site retrouvé par le nom d'hôte ou par `/s/<slug>`, jamais par un id envoyé. Champ piège anti-robot, 8 envois / minute / IP. Démo : simulé. |
| Biens | `platform/render/publicRoute.tsx` | Liste avec recherche (`?q=`) et fiche `/biens/<slug>` avec demande de visite (module « biens » du site uniquement). |
| En ligne sans domaine | `app/s/[slug]` | Chaque site est servi tout de suite sur `https://<application>/s/<slug>` (non indexé) ; le sous-domaine prend le relais quand le domaine joker est branché. |
| 8 métiers | `platform/presets/index.ts` | Vitrine, salon, immobilier (refaits) + restaurant, coach, artisan, santé, agence. |
| Onboarding | `app/admin/nouveau`, `platform/admin/Onboarding.tsx` | Métier → identité (nom, palette) → mise en ligne (site actif ou démo) → lien du site. |
| Mode agence | `platform/auth/nexus.ts` | `PIKLO_ALLOWED_WORKSPACES` (ids Nexus séparés par des virgules) : seuls ces workspaces ouvrent le back-office et l'API. Vide = tous. |

## Vérifications (4/12/2026)

- `npm test` : 40 tests (dont : chaque section par défaut et chaque modèle valides ; rendu de toutes les pages de tous
  les modèles sans identifiant interne ni HTML injecté ; liste blanche agence).
- `npm run typecheck:platform`, `next build` : OK.
- En local (`next dev`, données fictives) : pilote Gustave et démo vitrine sous `/s/<slug>`, ordinateur et mobile ;
  demande de contact envoyée depuis `/s/gustave-pilote/contact` → enregistrée sous `site_gustave_pilote`
  (formulaire `contact`, en attente : pas de CRM en local).

## Reste

- Domaine des sites (joker) : à choisir, voir `docs/DEPLOIEMENT.md`.
- Envoi réel d'une demande au CRM en production : connecter la clé d'entrée Nexus du site (déjà codé, `connectCrm`),
  puis envoyer une demande de test avec une adresse `@example.test`.
- Éditeur : glisser-déposer et aperçu en direct section par section ; bibliothèque d'images.
