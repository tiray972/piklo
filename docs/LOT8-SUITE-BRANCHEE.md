# Lot 8 — La suite branchée (4 décembre 2026)

But : qu'un site Piklo travaille avec le reste de la suite UGM. Il prend de vrais rendez-vous SimplyMeet, gère les
biens d'une agence, prévient le CRM quand un prospect regarde sa maquette, et installe ses automatisations en un clic.
Choix fait dans [OFFRE-ET-FONCTIONS.md](OFFRE-ET-FONCTIONS.md) : E1, D3, C4 et F1.

## Fait

| ID | Chantier | Où | Résumé |
|---|---|---|---|
| D3 | Suivi des landings de démarchage | `platform/core/tracking.ts`, `platform/render/DemoTracker.tsx`, `POST /api/platform/track`, `/admin/prospection` (« Suivi des landings »), `…/prospects/suivi` | Une démo envoie un signal « maquette ouverte », une fois par session du navigateur. Les visites de l'opérateur connecté ne comptent pas. La fiche de la démo compte les visites (nombre, première, dernière). Le CRM d'UGM est prévenu à la première ouverture, puis au plus une fois par 12 h, et à chaque « Je veux ce site ». L'envoi passe par l'entrée de Nexus, avec une clé propre au workspace (`piklo_workspaces/<ws>`), la source `piklo-prospection` et les tags `landing:ouverte` ou `landing:je-veux`. « Relier le suivi au CRM » crée cette clé et deux automatisations : notification, push, tâche « Relancer » et e-mail aux admins pour « Je veux ce site ». Le tableau montre les visites, la dernière visite, les « Je veux » et si le prospect est joignable. Les coordonnées du prospect (e-mail, téléphone, contact, ville) sont gardées sur la démo à la création de la landing (serveur uniquement). |
| — | Correctif « Je veux ce site » | `app/api/platform/interest/route.ts`, `platform/public-request.ts` | Sur les liens `/s/<slug>` envoyés aux prospects, le bouton échouait : la démo était cherchée par le nom d'hôte de l'application. Elle est maintenant retrouvée par l'adresse `/s/<slug>`, comme les formulaires. |
| C4 | Biens dans l'admin | `/admin/sites/<id>/biens`, `platform/admin/PropertiesPanel.tsx`, `…/properties`, `…/properties/<id>` | Liste filtrable (en ligne, brouillon, archivé). Création et modification : prix, type, surface, chambres, quartier, description, photos téléversées. Disponibilité changée en un clic (disponible, réservé, loué, vendu). Mise en ligne, retrait et archivage avec le droit de publier. Le lien « 🏠 Biens » de l'éditeur s'affiche quand le site a le module Biens. |
| E1 | Rendez-vous fermes SimplyMeet | `platform/core/booking.ts`, `platform/render/SimplyMeetBooking.tsx`, `platform/admin/ServicePicker.tsx`, `/api/platform/booking`, `…/booking-services` | La section « Prise de rendez-vous » a un champ « Agenda SimplyMeet » : un service du workspace, choisi dans une liste. Une fois le site publié, elle affiche les vrais créneaux libres, par jour puis par heure, et réserve ferme. SimplyMeet confirme et envoie les e-mails au client et au prestataire. La réservation devient aussi une demande « rendez-vous » confirmée (tag `rdv:confirme`), visible dans « Demandes reçues » et envoyée au CRM. Un service payant (acompte Stripe) ou à plage libre affiche un bouton vers la page SimplyMeet du service. Sans créneau, ou si l'agenda ne répond pas, la demande de créneau classique reste affichée. Le service doit être PUBLIÉ sur le site et appartenir à son workspace : un visiteur ne peut pas réserver ailleurs en changeant l'id. Heures affichées et confirmées en heure de Paris (mention « heures de Paris » pour un visiteur d'un autre fuseau). Démo : créneaux visibles, réservation simulée. Les appels à Nexus passent par le serveur de Piklo : aucun CORS à ouvrir pour les domaines des clients. |
| F1 | Pack métier en un clic | `platform/core/pack.ts`, `platform/admin/PackPanel.tsx` (Réglages), `…/pack` | Sur un site actif, il installe trois choses. 1) La connexion au CRM, si elle manque. 2) Trois automatisations propres au site, repérées par le tag `piklo-site:<siteId>` : tâche « Répondre » et push à l'agent, relance à J+3 si le client n'a pas été contacté, e-mail de remerciement au client (actif ou en pause, au choix). La newsletter est exclue de ces automatisations, et l'e-mail de remerciement ne part pas pour les réservations SimplyMeet (déjà confirmées). 3) Un agenda SimplyMeet (service gratuit de 30 min) relié aux sections rendez-vous du brouillon : il faut ensuite publier, et poser les créneaux dans SimplyMeet. Rejouable sans doublon. Chaque étape rend compte séparément : si le module Réservations est inactif, l'agenda est marqué « à faire » et le reste s'installe. |
| — | MCP 0.7.0 (39 outils) | `platform/mcp/server.ts` | `list_properties`, `save_property`, `set_property_status` (biens), `list_booking_services` (agendas SimplyMeet, champ `simplymeetServiceId`), `get_landing_tracking` (qui relancer). Le pack métier reste dans l'admin : il demande le jeton Nexus de l'opérateur. |

Tests : `platform/core/lot8.test.ts` (9 tests), 80 au total. Le faux Nexus local (`scripts/dev/faux-nexus.mjs`) simule
maintenant les automatisations, les services, les créneaux et les réservations SimplyMeet ; `GET /__recus` montre ce qu'il a
reçu.

## Recette en production

1. **Suivi** : `/admin/prospection` → « Relier le suivi au CRM » (admin du workspace dans Nexus). Créer une landing
   pour un prospect fictif (adresse `@example.test`), ouvrir son lien `/s/…` dans une fenêtre privée (sans être connecté) :
   la visite apparaît dans le tableau, et une tâche « Relancer » arrive dans le CRM. « Je veux ce site » → notification et
   tâche « Rappeler ».
2. **Biens** : un site immobilier → « 🏠 Biens » → « + Nouveau bien » → « Enregistrer et mettre en ligne » → page `/biens`
   du site.
3. **Pack** : un site actif → Réglages → « Installer le pack métier ». Vérifier dans le CRM les trois automatisations
   « Piklo · <site> : … », puis dans SimplyMeet le service « Rendez-vous — <site> » et y poser des créneaux.
4. **Rendez-vous** : publier le site, ouvrir sa page « Rendez-vous » : les créneaux s'affichent. Réserver avec une adresse
   `@example.test` → confirmation, demande « réservé (SimplyMeet) » dans « Demandes reçues ».

## Limites

- Nexus limite à 8 les réservations publiques par adresse IP et par 10 minutes. Comme elles passent toutes par le serveur
  de Piklo, cette limite vaut pour l'ensemble des sites Piklo. C'est suffisant au début ; pour plus de volume, faire
  accepter par Nexus l'adresse du visiteur transmise par Piklo (clé de confiance).
- Heure de Paris pour tous les sites. Un client hors de France (Dubaï…) demandera un fuseau par site.
- Le pack ne touche pas aux étapes du pipeline du workspace (préréglage métier à choisir dans le CRM) : remplacer un pipeline
  existant serait destructeur.
- Les automatisations par défaut de Nexus (« Appeler le nouveau lead aujourd'hui »…) s'ajoutent à celles du pack pour un
  nouveau contact : désactiver l'une ou l'autre selon l'usage.
- Le suivi a besoin de l'e-mail ou du téléphone du prospect dans la ligne de prospection. Sans eux, les visites restent
  visibles dans Piklo seulement.
