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
| `PIKLO_LIVE=1` | oui | | ouvre les vrais paiements ; Nexus les refuse sans lui |
| `STRIPE_SECRET_KEY` | | oui | clé secrète (`sk_`) ou limitée (`rk_`) : son préfixe décide du mode |
| `STRIPE_WEBHOOK_SECRET` | | oui | clé du webhook « votre compte » |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | | facultatif | clé d'un deuxième webhook « comptes connectés » (réservations SimplyMeet) |

Webhook Stripe vers `https://<nexus>/api/stripe/webhook`, événements de **votre compte** : `customer.subscription.created`, `.updated`,
`.deleted`. `checkout.session.completed`, `invoice.paid` et `invoice.payment_failed` sont lus aussi s'ils sont envoyés. Au 30/12/2026, la
destination « Nexus Core production » du compte Stripe envoie déjà tout le nécessaire : rien à y ajouter.

Offres UGM : aucun prix à créer dans Stripe. Formules Piklo 19/39/69 € : trois prix, `PIKLO_PRICE_SITE`, `_IA`, `_STUDIO` dans Nexus.

## À savoir

- Commencer avec la clé de test : une page confiée à un compte client d'essai se paie avec la carte `4242 4242 4242 4242`. Les démos publiques
  n'affichent le bouton de paiement qu'en réel.
- Clé limitée : l'écran vérifie ses droits de lecture. Le droit de créer un paiement ne se voit qu'en ouvrant une page de paiement ; en cas de
  refus, le droit manquant est nommé dans les journaux de Nexus (`[piklo] paiement refusé par Stripe`).
- La page de paiement et le relevé bancaire du client portent le nom public du compte Stripe : à vérifier dans Stripe avant de vendre.
- Passer Nexus de `sk_test_` à `sk_live_` concerne aussi SimplyMeet : les comptes Stripe reliés en test sont à relier de nouveau.
- Avant Stripe, la page « Débloquer et publier » affiche le total du premier paiement (« À payer aujourd'hui : 88 € »). Un client qui quitte
  Stripe sans payer revient sur cette page : elle le dit, la page reste privée et la même formule peut être reprise.
- Le bouton de paiement s'active démo par démo : fiche du site → « Paiement en ligne ».
- Essai réel annulé, le 30/12/2026 : démo fictive → compte client → page Stripe (88 € puis 29 €/mois) → retour sans payer ; page restée
  fermée au public. Pas encore prouvé : l'ouverture du site après un vrai paiement.
- L'écran ne peut pas savoir si un webhook porte sur « votre compte » ou sur les comptes connectés : Stripe ne le dit pas.
- À décider avant le réel : TVA, remboursements, relance des impayés.

Code : `platform/core/studio.ts`, `platform/core/payment-status.ts` ; Nexus : `src/lib/piklo.ts`, `src/lib/piklo-status.ts`. Tests : `studio.test.ts`,
`payment-status.test.ts` ; Nexus `checkout/route.test.ts`, `stripe/webhook/route.test.ts`, `piklo.test.ts`.
