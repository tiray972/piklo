# Paiement en ligne des sites

Le client paie son site par carte ; l'argent arrive sur le compte Stripe de Nexus Core. Piklo n'a pas de clé Stripe pour ce circuit.

## Parcours

1. Le client ouvre « Payer et publier » (`/admin/sites/<id>/publier`) et voit le prix de sa formule (`docs/TARIFS.md`).
2. Piklo demande la page de paiement à Nexus (`POST /api/piklo/checkout`), qui fixe seul les montants.
3. Stripe prévient Nexus (`/api/stripe/webhook`), Nexus relit l'abonnement chez Stripe, ouvre les applications comprises, puis prévient
   Piklo (`/api/platform/piklo-events`) : le site est publié. Le retour du navigateur ne publie rien à lui seul.
4. Impayé ou arrêt : le site se ferme, les données restent.

Un message « premier paiement en cours » arrivé en retard ne referme pas un site déjà payé.

## Brancher

Écran de contrôle : **Réglages de la plateforme → Paiements en ligne** (`/admin/plateforme`). Il dit ce qui est bon et ce qui manque, sans
afficher de clé. Dans Vercel, puis redéployer les deux projets :

| Variable | Piklo | Nexus | Rôle |
|---|---|---|---|
| `PIKLO_BRIDGE_SECRET` | oui | oui, même valeur | clé commune, 32 caractères au moins |
| `PIKLO_NEXUS_PAYMENTS=1` | oui | | allume les paiements |
| `STRIPE_ACCOUNT_WEBHOOK_SECRET` | | oui | clé du webhook « votre compte » (voir plus bas) |
| `PIKLO_LIVE=1` | oui | oui | vrais paiements, avec une clé `sk_live_` seulement |

Webhook Stripe vers `https://<nexus>/api/stripe/webhook`, événements de **votre compte** : `customer.subscription.created`, `.updated`,
`.deleted`, `invoice.paid`, `invoice.payment_failed`. Stripe donne une clé par webhook : celle des comptes connectés (réservations
SimplyMeet) reste dans `STRIPE_WEBHOOK_SECRET`, celle-ci va dans `STRIPE_ACCOUNT_WEBHOOK_SECRET`.

Offres UGM : aucun prix à créer dans Stripe. Formules Piklo 19/39/69 € : trois prix, `PIKLO_PRICE_SITE`, `_IA`, `_STUDIO` dans Nexus.

## À savoir

- Commencer avec la clé de test : une page confiée à un compte client d'essai se paie avec la carte `4242 4242 4242 4242`. Les démos publiques
  n'affichent le bouton de paiement qu'en réel.
- Passer Nexus de `sk_test_` à `sk_live_` concerne aussi SimplyMeet : les comptes Stripe reliés en test sont à relier de nouveau.
- L'écran ne peut pas savoir si un webhook porte sur « votre compte » ou sur les comptes connectés : Stripe ne le dit pas.
- À décider avant le réel : TVA, remboursements, relance des impayés.

Code : `platform/core/studio.ts`, `platform/core/payment-status.ts` ; Nexus : `src/lib/piklo.ts`, `src/lib/piklo-status.ts`. Tests : `studio.test.ts`,
`payment-status.test.ts` ; Nexus `checkout/route.test.ts`, `stripe/webhook/route.test.ts`, `piklo.test.ts`.
