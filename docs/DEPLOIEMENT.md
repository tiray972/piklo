# Déploiement Vercel et domaine des sites

Le projet Vercel `e-com-maker` est relié au dépôt `tiray972/piklo`. Le back-office est servi sur
`https://e-com-maker.vercel.app/admin/connexion` lorsque Vercel déploie le lot 2 depuis `main`.
Les variables `PLATFORM_STORE=firestore` et `NEXUS_API_URL` sont configurées pour la production.

## Un seul dépôt, un seul projet Vercel

Le back-office, l'API, le serveur MCP et le rendu public des sites sont la même application Next.js : le rendu choisit le
site d'après le nom d'hôte (`middleware.ts`). Pas de second dépôt : il dupliquerait le registre des sections, le thème et
le modèle de données, qui divergeraient. En attendant le domaine, chaque site est en ligne sur `/s/<slug>` de
l'application.

## Domaine des sites publics

Chaque site reçoit `<slug>.<domaine>` (ex. `salon-iris.<domaine>`). Le domaine joker pour les sites générés reste à
configurer. Le back-office peut utiliser son adresse Vercel existante pendant cette étape.

## Pourquoi un domaine entier

Les sous-domaines générés à la volée exigent un domaine **joker** `*.<domaine>` sur Vercel, ce qui impose que les
serveurs de noms du domaine soient ceux de Vercel (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) : Vercel doit pouvoir
émettre les certificats du joker. Un domaine qui sert déjà un autre site (gustave-immo.com…) ne convient donc pas ;
prendre un domaine dédié (ou un sous-domaine délégué à Vercel).

Les domaines propres d'un client (`www.boulangerie-martin.fr`) viendront ensuite : ajout du domaine au projet Vercel
(API Vercel) + document `piklo_domains` en `pending` puis `verified`. Pas encore codé.

## Variables d'environnement (Production)

| Variable | Valeur | Sensible |
|---|---|---|
| `PLATFORM_STORE` | `firestore` (obligatoire sur Vercel : le code refuse le stockage fichier) | non |
| `FIREBASE_PROJECT_ID` | `piklo-3edb2` | non |
| `FIREBASE_CLIENT_EMAIL` | compte de service de piklo-3edb2 (dans `.env.local`) | oui |
| `FIREBASE_PRIVATE_KEY` | clé du compte de service (avec `\n`) | **oui** |
| `NEXUS_API_URL` | adresse de nexus-core en production (ex. `https://nexus-core-ecru.vercel.app`) | non |
| `PLATFORM_APP_HOSTS` | `app.<domaine>` (les adresses `*.vercel.app` du déploiement sont ajoutées d'office) | non |
| `PLATFORM_SITES_BASE_HOST` | `<domaine>` | non |
| `PIKLO_ALLOWED_WORKSPACES` | ids des workspaces Nexus autorisés (mode agence), séparés par des virgules ; vide = tous | non |
| `PIKLO_SELF_SERVE` | `1` : tout autre compte Nexus entre en libre-service (landings payantes, inscription `/admin/inscription`) — [lot 12](LOT12-LIBRE-SERVICE.md) | non |
| `PIKLO_AGENCIES` | agences que les clients peuvent inviter : `ws_id=UGM Communication` (sinon la liste ci-dessus) | non |
| `PIKLO_PAGE_PRICE_CENTS`, `PIKLO_PAGE_CURRENCY` | **tarif d'une landing** (centimes, ex. `4900`) et devise (défaut `eur`) ; sans tarif, le paiement est fermé | non |
| `PIKLO_STRIPE_SECRET_KEY` | clé Stripe **de test** `sk_test_…` (une clé live est refusée sans `PIKLO_STRIPE_LIVE=1`) | **oui** |
| `PIKLO_STRIPE_WEBHOOK_SECRET` | secret `whsec_…` du webhook `https://<application>/api/platform/billing/webhook` | **oui** |
| `PIKLO_SUBDOMAINS` | `1` quand le domaine joker est posé : le lien public devient `<slug>.<domaine>` au lieu de `/s/<slug>` | non |
| `PIKLO_REGISTRAR`, `PIKLO_DOMAIN_MARGIN_CENTS`, `PIKLO_DOMAIN_AUTORENEW` | achat de domaines : `vercel` (après un premier achat réel validé), marge en centimes, renouvellement auto | non |
| `NEXT_PUBLIC_FIREBASE_*` | ancien prototype boutique (pages `/`, `/auth`, `/dashboard`) : piklo-3edb2 | non |

Ne jamais mettre `builder-next-97206` : `next.config.js` et le noyau refusent de démarrer.

Côté Nexus : aucun changement. Piklo appelle `/api/auth/login`, `/api/auth/me` et `/api/workspaces` de serveur à
serveur (pas de CORS, pas de secret JWT partagé).

## Étapes de mise en ligne

1. Projet Vercel : relier `tiray972/piklo`, branche de production `main` (après revue et fusion de `lot2-en-ligne`).
2. Variables ci-dessus (Production et Preview ; en Preview, `PLATFORM_SITES_BASE_HOST` peut rester le domaine de prod
   ou un sous-domaine de test).
3. Domaines du projet : `app.<domaine>` et `*.<domaine>` ; serveurs de noms du domaine → Vercel.
4. Firestore piklo-3edb2 : laisser les règles en « tout refuser » (Piklo n'utilise que le SDK Admin). Facultatif :
   politiques TTL sur `piklo_oauth_codes` et `piklo_oauth_tokens` (champ `expiresAt` en millisecondes : à convertir en
   horodatage si on veut le TTL natif).
5. Recette en production : connexion avec un compte Nexus réel, création d'une démo, adresse partagée ouverte en
   navigation privée, publication, connecteur MCP ChatGPT/Claude sur `https://app.<domaine>/api/mcp`.
6. Vérifier la confidentialité sur le HTML public (référence prospect, workspace, brouillon) comme au lot 1, en
   production (jamais en `next dev`).
