# Lot 6 — Blog natif, prise de rendez-vous, page agence, landings de démarchage (4 décembre 2026)

But : quand UGM démarche une entreprise (agence immobilière en premier), lui envoyer « voici le site que vous pourriez
avoir avec nous », déjà en ligne, avec blog, page agence et prise de rendez-vous.

## Fait

| Chantier | Où | Résumé |
|---|---|---|
| Blog natif | `platform/core/articles.ts`, collection `sites/<siteId>/articles` (Firestore `piklo_sites/<siteId>/articles`) | Articles écrits dans Piklo : brouillon → publié (capacité « publish ») → archivé. Texte simple (paragraphes, **gras**, listes « - »), image https facultative ; aucun HTML (échappé au rendu). Cloisonné par site comme les biens. Module `blog` : nouvelle source `piklo` ; la source `exemple` (démos) affiche les articles du site puis les exemples. 300 articles par site. |
| Activer le blog | `enableModule` (`platform/core/sites.ts`) | Sur un site sans blog (salon, restaurant…), ajoute le module et une page « Actualités » au brouillon. |
| Back-office | `/admin/sites/<id>/articles`, bouton « ✎ Blog (articles) » dans l'éditeur | Liste, écriture, publication, retrait, archivage ; activation du blog. API : `GET/POST …/articles` (`?activer=1`), `PUT/POST …/articles/<articleId>`. |
| Prise de rendez-vous | section `booking`, `platform/render/BookingForm.tsx`, `leads.ts` | Motif, jour (6 prochains jours ouvrés + autre date), moment (matin, midi, après-midi, soir), coordonnées → demande `rendez-vous` dans le CRM Nexus du site (réponses « Rendez-vous demandé le », « Créneau », « Motif », étiquette `form:rendez-vous`). C'est une DEMANDE à confirmer, pas un agenda partagé. Lien facultatif vers un agenda en ligne existant (`externalUrl`, https, jamais intégré). Démo : formulaire visible et utilisable, envoi simulé. |
| Modèles | `platform/presets/index.ts` | Immobilier v5 : pages « L'agence » (histoire, engagements, équipe, coordonnées, plan) et « Rendez-vous » (estimation, visite, achat, location). Salon v4, restaurant v3 (déjeuner / dîner), santé v3 : la page de contact devient une prise de rendez-vous. Les sites existants ne changent pas. |
| Landings de démarchage | `platform/prospect.ts`, MCP `create_prospect_landings` | Nouveaux champs `heroImage` (visuel d'accueil https) et `about` (présentation, page « L'agence » / « Notre histoire » : faits connus seulement). Adresse et téléphone reportés sur la page agence. |
| MCP 0.5.0 (31 outils) | `platform/mcp/server.ts` | `enable_blog`, `list_articles`, `get_article` (lecture), `save_article` (brouillon), `publish_article` (publication / retrait / archivage) ; consignes : section `booking`, démarchage d'agences. |

## Recette

**Depuis Claude** (connecteur `https://e-com-maker.vercel.app/api/mcp`) :
« Prépare une landing pour l'agence X à Antibes (téléphone, adresse, photo de leur vitrine : <lien https>), avec la page
agence et la prise de rendez-vous, puis écris un article “Vendre à Antibes : les étapes” sur son blog et publie-le. »
→ `create_prospect_landings` (preset « agence immobilière », heroImage, about) → `save_article` → `publish_article`
(après accord) → `liveUrl` + `emailLine` à coller dans l'e-mail.

**Depuis le back-office** : `/admin/prospection` (une ligne par agence) ; puis sur le site : « ✎ Blog (articles) » →
« + Nouvel article » → Enregistrer → Publier. La section « Prise de rendez-vous » s'ajoute depuis la bibliothèque
(famille Contact).

## Vérifications (4/12/2026)

- `npm test` : 61 tests. Notamment : article brouillon invisible, publié visible sur son site seulement, autre workspace
  refusé, `<script>` échappé ; blog à activer sur un salon ; créneau validé (date passée, créneau inconnu, date
  invalide refusés), réponses CRM ; agenda externe https seulement ; démo : envoi simulé ; landing agence personnalisée
  (titre, présentation, adresse, téléphone, visuel) et toutes les sections valides ; MCP : `enable_blog` et
  `publish_article` refusés sans « publish ».
- `npm run typecheck:platform`, `next build` : OK.
- En local : landing « Agence du Port (exemple) » créée par le MCP HTTP (visuel d'accueil, page agence, rendez-vous,
  blog) ; demande de créneau en démo → message simulé ; article écrit puis publié par le MCP (404 avant, 200 après) ;
  écran Blog (publier, retirer, archiver) ; mobile 375 px sans débordement.

## Limites

- Pas d'agenda partagé ni de créneaux bloqués : l'équipe confirme chaque demande (le module Booking de Nexus peut être
  relié par `externalUrl`).
- Les textes d'exemple du modèle (équipe « Prénom Nom », e-mail d'exemple, chiffres) restent à remplacer : la démo
  l'annonce dans son bandeau.
