# Lot 14 — Commerces, rendez-vous payés et annuaire

24 décembre 2026. But : prospecter les salons, instituts et autres commerces sur rendez-vous avec des pages prêtes, réservables
et payables, et leur donner une présence dans un annuaire. Écrit et testé en local ; rien n'a encore été constaté en production.

## 23 nouvelles sections

Toutes modifiables dans l'éditeur, avec aperçu, et par les assistants IA (MCP). Schémas : `platform/core/business.ts` et
`platform/core/commerce.ts`. Rendu : `platform/render/business/`.

| Besoin | Sections |
|---|---|
| Réserver | Carte des prestations, Prochaines disponibilités, Aide au choix, Accueil avec réservation, Barre d'action mobile |
| Donner envie | Accueil sur vidéo, Réalisations, Stories, Vidéos verticales, Phrase forte, Onglets |
| Rassurer | Note et lien vers les avis, Équipe détaillée, Horaires (« ouvert maintenant »), Infos pratiques, Zones d'intervention |
| Vendre plus | Offres, Carte cadeau, Carte de fidélité, Produits en vitrine, Prochaines dates, Simulateur de prix, Documents |

- **Prochaines disponibilités** montre les premières heures libres de plusieurs agendas ; un clic ouvre la réservation avec l'heure
  déjà choisie. Sans créneau libre, le bouton de demande prend le relais.
- **Prochaines dates** masque seule les dates passées. **Carte de fidélité** présente le programme, elle ne compte pas les tampons.
- Aucun avis, chiffre ou résultat inventé : les textes d'exemple disent qu'ils sont des exemples.

## Réservation et paiement sur le site

Le visiteur choisit son heure, laisse ses coordonnées et paie son acompte sur la page Stripe du professionnel, puis revient sur
le site qui vérifie le paiement avant de confirmer. Règles et limites : fiche « Réservations » de Nexus Core
(`microsaas/nexus-core/docs/features/reservations.md`).

Il faut la même clé `PIKLO_BRIDGE_SECRET` (32 caractères au moins) dans Piklo et dans Nexus. Sans elle, une prestation payante
renvoie vers la page SimplyMeet : la réservation reste possible.

## « Mon agenda » : l'espace du client après paiement

Le client paie, sa page est en ligne, et « Mes rendez-vous » apparaît sur son tableau de bord :

- **Ouvrir mon agenda** : SimplyMeet s'ouvre déjà connecté. Au premier clic, les prestations de la démo sont recréées dans son
  espace et le site en ligne pointe vers elles, sans publier le reste du brouillon. Il lui reste à indiquer ses horaires.
- **Relier Google Agenda** : écran de Google, puis retour dans Piklo.
- Ses cinq prochains rendez-vous confirmés.

L'agence invitée n'y a pas accès, même avec le droit de publier. L'agenda s'ouvre si la formule le comprend : `modules` dans
`platform/core/offers.ts`, identique à Nexus (`docs/features/modules-abonnement.md`). Les prestations recréées partagent un seul
agenda : deux rendez-vous ne se chevauchent pas ; à séparer dans SimplyMeet s'il y a plusieurs personnes.

Code : `platform/core/agenda.ts`, `platform/admin/AgendaPanel.tsx`, `GET/POST /api/platform/sites/<id>/agenda`.

## Annuaire des commerces (`/annuaire`)

- Recherche par nom ou prestation, métier et ville ; la réservation se fait sur le site du commerce.
- **Inscription volontaire** : Réglages du site → Annuaire des commerces. Retrait immédiat, visible en une minute au plus.
- **Jamais une démo de prospection** : l'entreprise n'a rien demandé. Un site en pause, archivé, non publié ou non débloqué n'apparaît pas.
- Aucun classement payant, aucune note. La fiche se lit dans la version publiée, rien n'est recopié.
- Code : `platform/core/directory.ts`, réglage `directory` sur le document du site, `PUT /api/platform/sites/<id>/directory`.
- Limite : 300 commerces, lus à chaque minute. Au-delà, prévoir une pagination.

## Prospection

Quatre modèles prêts : `salon`, `barbier`, `ongles` (nail artist, onglerie), `institut`. L'import de prospects accepte la carte des prestations, les horaires, WhatsApp,
Instagram, la note publique avec son lien source, et des photos. N'utiliser que des photos fournies ou autorisées par l'entreprise.

## Vérifié

Tests automatiques de Piklo, types, essais dans le navigateur sur ordinateur et mobile avec des données fictives : dix
nouvelles sections sur une page, réservation préremplie depuis une heure libre, stories, annuaire (recherche, inscription, retrait), éditeur.

## Pas vérifié

Vrai paiement Stripe, vrai agenda Google, e-mails réels, comportement sur les sites clients déjà publiés.
