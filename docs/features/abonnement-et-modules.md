# Abonnement et modules

> État au 24/12/2026 : testé en local, pas encore en production.

## À quoi ça sert

Voir les applications de l'espace actif, ce qu'elles coûtent, en ajouter, en désactiver ou en arrêter. Une personne qui ne paie pas peut demander l'accès.

## Où la trouver

- **Écran** : tableau de bord → « Abonnement et modules » (`/admin/abonnement`). L'abonnement d'un site se gère toujours depuis ce site.
- **Code** : `platform/admin/SubscriptionPanel.tsx`, `SubscriptionScreen.tsx`, relais `app/api/platform/abonnement`, règles du relais `platform/core/subscription.ts`.
- **Routes de Nexus Core** : `/api/billing/*` et `/api/workspace/modules`. Les règles et les textes viennent de là ; la fiche complète est dans Nexus Core,
  `docs/features/abonnements-espaces.md`.

## À savoir

- `SubscriptionPanel.tsx` est **identique dans le CRM, SimplyMeet, le Mailer et Piklo**. Référence : le CRM. Le modifier là, puis le recopier.
- Changer d'espace remet l'écran à zéro ; une réponse en retard de l'ancien espace est ignorée.
- Au retour du paiement, l'écran attend la confirmation du serveur : l'adresse de retour n'ouvre aucun droit.
- Désactiver ferme l'application sans supprimer de données et n'arrête pas l'abonnement ; « Arrêter » l'arrête à la fin de la période payée.
- Le relais n'accepte que les routes de cet écran et impose l'espace de la session.
- Déconnecter un site du CRM révoque la clé que Piklo avait créée pour lui, et elle seule. Les connexions faites avant le 24/12/2026 ne portent pas
  cette marque : leur clé reste à révoquer dans le CRM.
- Essai avec carte (SimplyMeet, 14 jours) : l'écran annonce la date et le montant du premier prélèvement avant la carte. Arrêté avant, il ne coûte rien.
- « J'ai un code » : code gratuit, sans carte. Un lien `?offre=CODE` le remplit après connexion ou inscription ; règles dans Nexus Core, `docs/features/tableau-de-bord.md`.

## Tests

`npx vitest run platform/core/subscription.test.ts platform/core/crm-revoke.test.ts`.
