# Déploiement Vercel et domaine des sites (préparé, non exécuté)

Rien n'a été fait côté Vercel, DNS ni GitHub : ces actions attendent deux réponses de l'utilisateur.

## Questions ouvertes

1. **Domaine des sites.** Chaque site reçoit `<slug>.<domaine>` (ex. `salon-iris.<domaine>`). Quel domaine
   (acheté ou à acheter) ? Le back-office peut vivre sur `app.<domaine>` ou sur un autre domaine.
2. **Projet Vercel.** Réutiliser le projet historique `e-com-maker` (relié au dépôt `tiray972/piklo`, déploiements en
   échec jusqu'au lot 1) en le renommant `piklo`, ou en créer un neuf ? Le dépôt GitHub est **public** : à rendre
   privé si ce n'est pas voulu (non modifié).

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
| `NEXT_PUBLIC_FIREBASE_*` | ancien prototype boutique (pages `/`, `/auth`, `/dashboard`) : piklo-3edb2 | non |

Ne jamais mettre `builder-next-97206` : `next.config.js` et le noyau refusent de démarrer.

Côté Nexus : aucun changement. Piklo appelle `/api/auth/login`, `/api/auth/me` et `/api/workspaces` de serveur à
serveur (pas de CORS, pas de secret JWT partagé).

## Étapes (une fois les réponses obtenues)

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
