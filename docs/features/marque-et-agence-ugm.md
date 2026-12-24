# Piklo et UGM : marque, liens et tarif

> État au 24/12/2026 : testé en local, pas encore en production.

## À quoi ça sert

Piklo est l'application ; UGM Communication est l'agence de la plateforme. Une personne qui utilise Piklo directement ne voit jamais UGM.
Un client venu par un lien d'UGM voit « UGM avec Piklo » et paie une offre UGM.

| Qui | Marque affichée | Prix proposé |
|---|---|---|
| Client direct | Piklo | formules Piklo (19, 39, 69 €/mois) |
| Client relié à UGM, ou sur l'adresse d'UGM | UGM avec Piklo | offre fixée par UGM |
| Client relié à une autre agence | Piklo, « avec <agence> » | formules Piklo |
| Équipe UGM | UGM avec Piklo | — |

## Où la trouver

- **Marque** : `platform/brand/who.ts` (`brandOf`), en-tête `AdminBar`, couleurs dans `app/globals.css` (`data-marque="ugm"`).
- **Règles** : `platform/core/partner.ts` (adresse des liens, agences visibles, offres permises, offre par défaut), `platform/core/sale.ts`.
- **Écrans** : fiche d'une démo et page « Publier » d'un client → « Formule que le client paiera ».
- **MCP** : `create_site`, `create_prospect_landings` (`offer`, `onlinePayment`), `set_client_offer`, `list_sites` (pages des clients).

## Adresse d'UGM

`PIKLO_UGM_HOST` (ex. `sites.ugm-communication.com`) : même application, accueil d'UGM, et tous les liens envoyés par UGM (démos, invitations,
« Payer et publier »). Vide : rien ne change, les liens gardent l'adresse en cours. Ajouter le domaine dans Vercel **avant** de poser la variable,
sinon les liens envoyés ne s'ouvrent pas. Les anciens liens `e-com-maker.vercel.app` restent valables.

Le jour où Piklo a son domaine : l'ajouter dans Vercel et dans `PLATFORM_APP_HOSTS`. L'adresse d'UGM ne bouge pas.

## À savoir

- Démo d'UGM sans formule choisie : une page = « Landing page » (279 € puis 29 €/mois), plusieurs pages = « Site vitrine » (590 € puis 29 €/mois).
  Vaut aussi pour les démos déjà créées. « Au choix du client » reste possible, sur choix explicite.
- La formule suit la page chez le client. UGM peut la changer tant que rien n'est payé, avec le droit « Modifier et publier ».
- Formule fixée par l'agence et paiement Nexus fermé : le prix s'affiche, rien ne peut être débité. L'ancien paiement unique n'est jamais proposé.
- Bouton de paiement de la démo : ouvert d'office pour UGM seulement si les vrais paiements sont branchés (`PIKLO_NEXUS_PAYMENTS=1` et `PIKLO_LIVE=1`).
- Retour de Stripe : sur l'adresse d'où le client est parti, gardée avec la commande. Reprendre la commande ailleurs rouvre le même paiement.
- MCP de l'agence : pages des clients selon les droits qu'ils ont donnés ; jamais leurs paiements, domaines, clés ni la copie d'une page.
- Une deuxième page créée par le client lui-même suit les formules Piklo, même s'il est client d'UGM.
- Inscription refermée : un client qui a déjà une page garde son accès.

## Tests

`npx vitest run platform/core/partner.test.ts` ; retour de paiement : Nexus Core, `src/app/api/piklo/checkout/route.test.ts`.
