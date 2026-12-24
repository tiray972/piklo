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

## Adresses

| Adresse | Ce qu'elle ouvre |
|---|---|
| `piklo-nexus.vercel.app` | Piklo |
| `sites.ugm-communication.com` | la même application aux couleurs d'UGM ; `/ugm` y renvoie à la racine |
| domaine d'un client (`www.nails-lea.fr`) | son site, directement, sans `/s/…` ; ni back-office, ni mention de Piklo ou d'UGM |

- Les deux premières sont dans le code (`platform/core/hosts.ts`) : aucune variable n'est nécessaire en production.
- Tous les liens envoyés par UGM (démos, invitations, « Payer et publier ») partent sur son adresse. Sans domaine propre, un site reste sur `/s/<nom>`.
- `PIKLO_UGM_HOST` remplace l'adresse d'UGM ; `PLATFORM_APP_HOSTS` ajoute une adresse (futur domaine de Piklo). L'ajouter dans Vercel **avant**.
- L'ancienne adresse `*.vercel.app` du projet est abandonnée. Son nom peut être repris par n'importe qui : Nexus l'ignore même si une variable la
  contient encore (`src/lib/piklo-origin.ts`). Un assistant IA relié à l'ancienne adresse doit être relié à la nouvelle.

## À savoir

- Démo d'UGM sans formule choisie : une page = « Landing page » (29 €/mois, sans frais de départ), page de contact ou de
  rendez-vous comprise (salon, barbier, ongles, institut) ; plusieurs pages = « Site vitrine » (590 € puis 29 €/mois).
  Vaut aussi pour les démos déjà créées. « Au choix du client » reste possible, sur choix explicite.
- La formule suit la page chez le client. UGM peut la changer tant que rien n'est payé, avec le droit « Modifier et publier ».
- Formule fixée par l'agence et paiement Nexus fermé : le prix s'affiche, rien ne peut être débité. L'ancien paiement unique n'est jamais proposé.
- Bouton de paiement de la démo : ouvert d'office pour UGM seulement si les vrais paiements sont branchés (`PIKLO_NEXUS_PAYMENTS=1` et `PIKLO_LIVE=1`).
- Retour de Stripe : sur l'adresse d'où le client est parti, gardée avec la commande. Reprendre la commande ailleurs rouvre le même paiement.
- MCP : chaque connexion est liée à un seul espace, choisi à l'autorisation. Aucun outil n'atteint la page d'un autre espace (test qui passe tous
  les outils en revue).
- MCP de l'agence : pages des clients selon les droits qu'ils ont donnés ; jamais leurs paiements, domaines, clés ni la copie d'une page.
- Une deuxième page créée par le client lui-même suit les formules Piklo, même s'il est client d'UGM.
- Inscription refermée : un client qui a déjà une page garde son accès.

## Tests

`npx vitest run platform/core/partner.test.ts` ; retour de paiement : Nexus Core, `src/app/api/piklo/checkout/route.test.ts`.
