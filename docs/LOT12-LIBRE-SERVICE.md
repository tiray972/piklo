# Lot 12 — Libre-service : landing payante, domaine, espace client et espace agence (5 décembre 2026)

But : un client crée seul sa landing page dans Piklo, la paie quand elle lui plaît, puis choisit son adresse. Il reste
propriétaire de son projet et peut inviter l'agence UGM avec les droits qu'il choisit.

Le lot 11 (moteurs branchés) reste proposé : ce lot prend le numéro 12 pour ne pas le décaler.

## Parcours du client

1. **Compte.** `/admin/inscription` (si le libre-service est ouvert dans les réglages de la plateforme) : nom, e-mail, mot de passe. Nexus crée le compte et son
   workspace (`POST /api/auth/register`) ; la session s'ouvre. Un compte existant se connecte par `/admin/connexion`.
2. **Création.** `/admin/nouveau` crée une landing en **brouillon privé**. Pour un client, toute demande de création
   (API, MCP, assistant) devient une landing privée : jamais de démo, de site actif ni de prospection.
3. **Édition.** L'éditeur visuel (lot 9) et l'aperçu fonctionnent normalement. Bandeau « Brouillon privé ». Le bouton
   « Publier » est remplacé par « 🔓 Débloquer et publier ». Le public reçoit une 404 (`/s/<slug>`, sous-domaine) et
   `publish` est refusé par le noyau.
4. **Débloquer et publier.** `/admin/sites/<id>/publier` affiche le prix, « paiement unique » et ce que comprend le
   déblocage **avant** le paiement, puis ouvre Stripe Checkout.
   - Le retour « succès » attend la confirmation du serveur (relecture de l'état toutes les 2,5 s), sans rien
     débloquer lui-même.
   - Seul le webhook signé (`checkout.session.completed` payé, ou `async_payment_succeeded`) débloque la page et la
     publie. Le lien public s'affiche alors, avec « Copier le lien ».
5. **Après publication.** La page se modifie et se republie avec « Publier », sans repayer.
6. **Réglages → Adresse de votre page**, trois choix :
   - **Garder mon adresse Piklo** : lien public et « Copier le lien ».
   - **Acheter un domaine chez Piklo** : recherche, disponibilité, prix d'achat et de renouvellement, coordonnées du
     titulaire, paiement séparé. Le domaine n'est acheté qu'après confirmation du paiement, puis il est connecté à la
     page ; si l'achat échoue, le client est remboursé automatiquement. **Fermé aujourd'hui** (aucun registrar relié) :
     l'écran le dit, et rien ne peut être demandé ni débité.
   - **Connecter mon domaine** : enregistrements DNS, « Vérifier », puis état HTTPS (connexion TLS constatée). Tant que
     le domaine est en attente, l'adresse Piklo reste l'adresse principale et continue de fonctionner.

## Espace client et espace agence

> Complété par le lot 13 ([LOT13-ESPACES.md](LOT13-ESPACES.md)) : lien agence ↔ client par client (le partage page par
> page ci-dessous devient une exception), transfert d'une démo au client, lien « Payer et publier », plusieurs agences
> validées par la plateforme.

- Chaque personne a son propre compte Nexus : le client dans son workspace, UGM dans le workspace de l'agence.
- Le projet appartient au client (`site.selfServe.ownerUserId`). Les autres membres de son workspace ne peuvent que le
  lire.
- **Réglages → Accès de l'agence** (propriétaire seulement) : inviter une agence (workspaces de l'agence déclarés dans les réglages de la plateforme),
  choisir ses permissions, les changer, retirer l'accès. Le retrait prend effet tout de suite.

  | Permission | L'agence peut |
  |---|---|
  | Lecture seule | voir le projet, son brouillon et ses demandes |
  | Modifier le brouillon | en plus, modifier le brouillon (sections, images, articles, biens) |
  | Modifier et publier | en plus, publier les modifications d'une page **déjà payée** |

- Jamais pour l'agence, quelle que soit la permission : payer, acheter, connecter ou retirer un domaine, voir le CRM et
  le pack, changer l'adresse, supprimer, archiver, dupliquer, gérer les accès. **Le client valide seul les paiements et
  les achats de domaine.**
- UGM ne voit que ses propres sites et les projets partagés avec elle (« Projets partagés par vos clients » sur
  `/admin`, et `GET /api/platform/sites`). Un projet non partagé répond « Site introuvable » (404), sans révéler qu'il
  existe.

## Contrôles côté serveur

- `platform/core/access.ts` → `siteAccess(opérateur, site, capacité, partie)` décide de chaque accès :
  - projet de son workspace : accès normal ; landing en libre-service = écritures réservées au propriétaire ;
  - projet partagé : opérateur **délégué** (workspace du projet, capacités = rôle Nexus ∩ permission du partage) ;
    parties réservées refusées (`billing` et `domains` en écriture, `crm`, `pack`, `access`, `modules`, `activate`,
    actions sur le projet) ;
  - sinon : 404.
- `operatorFor` (toutes les routes `/api/platform/sites/<id>/<partie>`) et `operatorForSite` (toutes les pages
  `/admin/sites/<id>/…`) passent par ce contrôle. Le noyau vérifie en plus :
  - le workspace (`siteOf`) ;
  - le propriétaire pour les paiements (`billing.ts`) et les accès (`grantShare`, `revokeShare`) ;
  - le déblocage avant toute publication (`assertUnlocked`) et avant tout domaine (`addDomain`).
- MCP : tout outil d'écriture visant une landing en libre-service est réservé à son propriétaire. Pour un client :
  pas de prospection, et `create_site` / `duplicate_site` créent une landing privée (avec `unlockUrl`).

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `platform/core/billing.ts` | Offre (tarif lu dans l'environnement), commandes `piklo_orders`, `startPageCheckout`, `cancelCheckout`, `applyPaymentEvent` (webhook), déblocage idempotent, adresse publique, devis et achat de domaine, remboursement |
| `platform/core/payments.ts` | Stripe Checkout (paiement unique, session d'1 h, clé d'idempotence), signature du webhook, remboursement ; clé live refusée sans `PIKLO_STRIPE_LIVE=1` |
| `platform/core/registrar.ts` | Interface registrar + adaptateur Vercel (`/v1/registrar/domains/{d}/availability`, `/price`, `/buy`, `/v1/registrar/orders/{id}`) écrit d'après la documentation, **jamais essayé sur un vrai achat** |
| `platform/core/access.ts` | Partages `piklo_shares/<siteId>__<workspace>`, annuaire des agences, `siteAccess` |
| `platform/auth/nexus.ts` | Niveau du workspace (`agence` / `libre`), `nexusRegister` |
| `app/api/platform/sites/<id>/billing` | État, paiement de la page, annulation, devis et paiement d'un domaine |
| `app/api/platform/billing/webhook` | Webhook Stripe signé (seule source du déblocage) |
| `app/api/platform/sites/<id>/access` | Accès de l'agence (inviter, changer, retirer) |
| `app/api/platform/session/inscription` | Création de compte en libre-service |
| `platform/admin/UnlockPanel.tsx`, `AddressChoice.tsx`, `SharingPanel.tsx` | Écrans « Débloquer et publier », « Adresse de votre page », « Accès de l'agence » |

Règles de paiement :
- Une commande ne se débloque que si elle est **ouverte** : même session, même mode (test ou live), même montant et
  même devise que la commande. Un événement rejoué ne fait rien de plus.
- Un paiement annulé, expiré ou refusé clôt la commande ; un événement « payé » arrivé ensuite est ignoré.
- Un nouveau paiement ferme l'ancienne session restée ouverte. Si une page déjà débloquée est payée une seconde fois,
  ce second paiement est remboursé.

## Vérifié

- Tests : `platform/core/lot12.test.ts` (17 tests) et `platform/core/settings.test.ts` (7 tests : réglages en base, niveaux,
  droits d'écriture, validation, secrets jamais exposés, niveau relu à chaque connexion), 109 au total, `npm run typecheck:platform`.
  - brouillon privé ;
  - paiement confirmé (et rejoué) ;
  - webhooks refusés : montant, session, mode, paiement différé ;
  - vraie signature Stripe vérifiée par la bibliothèque, fausse refusée ;
  - paiement annulé, expiré ou refusé ;
  - double paiement remboursé ;
  - modification après publication ;
  - propriétaire seul (API et MCP) ;
  - domaine : refusé avant paiement, en attente avec l'adresse Piklo active, vérifié avec HTTPS ;
  - achat sans registrar : aucun débit ;
  - achat avec registrar simulé : prix et marge, achat après le webhook, remboursement en cas d'échec ;
  - **un client ne peut ni lire ni modifier le projet d'un autre** (routes, noyau, paiement, partage, MCP) ;
  - partage avec UGM : lecture, modification, publication, parties réservées, retrait ;
  - membre non propriétaire en lecture seule ; suppression du projet = partages effacés.
- Navigateur, en local (entrée `piklo-libre` de `.claude/launch.json`, faux Nexus sur le port 4556, données fictives,
  clé Stripe fictive) :
  - inscription et création de la landing ; `/s/<slug>` en 404 ; publication refusée ; démo transformée en landing
    privée ; prospection en 403 ;
  - écran « Débloquer et publier » avec prix et contenu ; clic sur « Payer » avec une clé fictive → « rien n'a été
    débité » ; retour « annulé » ;
  - webhook local : fausse signature → 400 ; commande échouée ou inconnue → ignorée ;
  - invitation d'UGM en « Modifier le brouillon » ;
  - côté UGM :
    - le projet apparaît dans « Projets partagés » ;
    - un projet non partagé répond 404 ;
    - modifier le brouillon → 200 ;
    - publier, payer, ajouter un domaine, gérer les accès, voir le CRM, supprimer → 403 ;
    - réglages : « réservés au client » ;
  - retrait de l'accès par le client → UGM reçoit une 404 et ne voit plus le projet.
- Réglages de la plateforme, dans le navigateur (local) : page `/admin/plateforme` en agence ; libre-service ouvert,
  prix 49 € et nom « UGM Communication » enregistrés → inscription ouverte, prix et nom de l'agence affichés au client
  sans redémarrer ; libre-service refermé → inscription en 404 et client refusé ; client → réglages 403/404.
- **Non vérifié** : un vrai paiement Stripe (pas de clé de test disponible ici), un vrai achat de domaine, l'HTTPS
  d'un vrai domaine.

## Réglages de la plateforme (en base, sans redéployer)

Les comptes, workspaces, membres et rôles restent gérés par **Nexus Core**. Ce que Piklo doit savoir en plus est
enregistré dans la collection `piklo_settings` (document `platform`, `platform/core/settings.ts`) et se règle dans le
back-office : **Réglages Piklo** (`/admin/plateforme`), réservé aux admins et propriétaires d'un workspace de l'agence.

| Réglage | Effet |
|---|---|
| Agence | workspaces Nexus de l'agence : toutes les fonctions, et invitables par les clients. Ajout en un clic parmi ses propres workspaces Nexus, ou par identifiant |
| Libre-service | ouvre `/admin/inscription` ; tout autre workspace Nexus devient client (landings payantes). Fermé : les clients sont refusés |
| Tarif | prix (paiement unique), devise, nom sur le reçu Stripe, liste « ce que comprend le déblocage » ; sans prix, le paiement est fermé |
| Marge sur les domaines | ajoutée au prix du registrar pour un domaine acheté |

- Effet immédiat (cache de 15 s par instance), journalisé (`settings.updated`).
- `PIKLO_ALLOWED_WORKSPACES` reste le point de départ : ces workspaces sont toujours l'agence et ne peuvent pas être
  retirés depuis l'écran (on ne peut pas s'enfermer dehors). On ne peut pas non plus retirer son propre workspace, ni
  ouvrir le libre-service sans aucune agence.
- Tant que les réglages n'ont jamais été enregistrés, ils reprennent `PIKLO_SELF_SERVE`, `PIKLO_AGENCIES`,
  `PIKLO_PAGE_*` et `PIKLO_DOMAIN_MARGIN_CENTS` (compatibilité).
- Les **secrets restent dans Vercel** (clés Stripe, jeton Vercel) : l'écran affiche seulement s'ils sont posés.

## À configurer (de ton côté)

1. **Réglages Piklo** (`/admin/plateforme`, connecté avec un compte admin d'UGM) : nom de l'agence, prix, puis
   « Ouvrir l'inscription aux clients » quand Stripe est prêt.
2. **Stripe (mode test)** :
   - `PIKLO_STRIPE_SECRET_KEY=sk_test_…` ;
   - webhook Stripe → `https://e-com-maker.vercel.app/api/platform/billing/webhook`, avec les événements
     `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
     et `checkout.session.expired` ;
   - son secret dans `PIKLO_STRIPE_WEBHOOK_SECRET`.

   Ces noms sont distincts de `STRIPE_SECRET_KEY`, qui sert à l'ancienne boutique archivée.
3. **Vérifier `PIKLO_ALLOWED_WORKSPACES`** dans Vercel : le workspace Nexus d'UGM (mode agence, accès aux réglages).
4. **Domaines connectés automatiquement** : `PIKLO_VERCEL_TOKEN` (PIK-08). Sans lui, le client voit « l'équipe Piklo
   active le domaine » et UGM doit l'ajouter à la main dans Vercel.
5. **Sous-domaines** : domaine joker (PIK-03), puis `PIKLO_SUBDOMAINS=1`. En attendant, le lien public est
   `https://e-com-maker.vercel.app/s/<slug>`.
6. **Achat de domaines (fermé)**. Pour l'ouvrir :
   1. un moyen de paiement sur l'équipe Vercel ;
   2. `PIKLO_VERCEL_TOKEN` avec droit d'achat ;
   3. un premier achat réel validé à la main : unités de prix de l'API, coordonnées, rattachement ;
   4. `PIKLO_REGISTRAR=vercel` et, si besoin, la marge dans les réglages de la plateforme.

   Reste aussi à brancher la **facturation du renouvellement** annuel au client : rien n'est facturé après la première
   année. `PIKLO_DOMAIN_AUTORENEW=1` ferait payer le renouvellement par l'équipe Vercel.
7. **Passage en réel** : clé live, `PIKLO_STRIPE_LIVE=1`, webhook live. Seulement après une recette complète en mode
   test, et avec ton accord.

## Tester de bout en bout (mode test)

1. En local : `stripe login`, puis `stripe listen --forward-to localhost:3031/api/platform/billing/webhook`. Copier le
   `whsec_…` affiché.
2. Dans l'entrée `piklo-libre` de `.claude/launch.json`, remplacer :
   - `PIKLO_STRIPE_SECRET_KEY` par la clé `sk_test_…` ;
   - `PIKLO_STRIPE_WEBHOOK_SECRET` par ce `whsec_…`.

   Démarrer l'entrée (elle lance le faux Nexus sur le port 4556).
3. Se connecter avec `admin@exemple.invalid` (faux Nexus), ouvrir **Réglages Piklo** : nom de l'agence, prix,
   « Ouvrir l'inscription aux clients », Enregistrer. Se déconnecter.
4. Sur `/admin/inscription` :
   1. créer un compte `@example.test`, puis une landing ;
   2. vérifier que `/s/<slug>` répond 404 ;
   3. « Débloquer et publier » → carte `4242 4242 4242 4242` ;
   4. au retour, le message d'attente puis le lien public apparaissent. La ligne `checkout.session.completed` s'affiche
      dans `stripe listen`.
5. Recommencer avec une autre landing et « ← Retour » sur Stripe : « Paiement annulé », la page reste privée.
6. Modifier la page payée, « Publier » : version 2, aucun nouveau paiement.
7. Réglages → « Connecter mon domaine » sur un domaine de test que tu possèdes → DNS → « Vérifier » → HTTPS.
8. Réglages → « Accès de l'agence » : inviter UGM, se connecter avec `admin@exemple.invalid` (faux Nexus), vérifier
   ce qui est permis, puis retirer l'accès.
9. En production (après les réglages ci-dessus et ton accord pour pousser) : mêmes étapes, webhook Stripe de test
   pointé sur l'application.

## Limites

- Les projets partagés ne sont pas encore accessibles par le MCP de l'agence : UGM les modifie depuis le back-office.
  Le MCP du client fonctionne sur ses projets.
- L'agence invitable est un workspace (UGM), pas une personne : tous les membres d'UGM ont l'accès, dans la limite de
  leur rôle Nexus (un lecteur reste lecteur).
- Le paiement suppose que le prix configuré est TTC : pas de Stripe Tax ni de facture générée par Piklo (Stripe envoie
  le reçu si l'option est activée dans son tableau de bord).
- La limite de créations de compte (5 par heure et par adresse IP) est tenue en mémoire, instance par instance.
