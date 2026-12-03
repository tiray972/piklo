# Lot 0 — Inventaire, sauvegarde et cartographie (3 décembre 2026)

> **Mise à jour du 3/12/2026 (soir)** : le produit s'appelle **Piklo**. Dépôt renommé `tiray972/E-comMaker` →
> **`tiray972/piklo`** (même dépôt, historique conservé ; l'ancienne URL redirige), `origin` aligné, dossier local
> `microsaas/site-platform` → **`microsaas/piklo`**. Projet Firebase dédié : **`piklo-3edb2`** (configuration et compte de
> service dans `.env.local`, non commité ; Firestore à activer).
> Reste à vérifier : le projet Vercel (site d'accueil du dépôt encore `e-com-maker.vercel.app`, derniers déploiements
> Production et Preview en échec au 3/12).

Constats faits sur le Mac de l'utilisateur, en lecture seule sauf le déplacement du clone. Aucune clé ni valeur secrète
n'est recopiée ici : seulement des identifiants de projet et des noms de variables.

## Checkout conservé

| Élément | Constat |
|---|---|
| Clone retenu | `~/Documents/E-comMaker` → déplacé (mv, aucun reclonage) vers `~/Documents/GustaveGroup/microsaas/site-platform` |
| État au déplacement | branche `main`, HEAD `a6bbce9` (= `origin/main`, 23/12/2025), 0 modification, 0 commit non poussé, 1 stash (`jknj`), branches locales `main`, `dev` (`f3e1a99` = `origin/dev`), distant aussi `vercel/dependencies-for-react-flight-fi8zld` |
| Fichiers locaux ignorés conservés | `.env.local`, `.bolt/` (vérifiés présents après déplacement) |
| Worktrees liés | aucun |
| Sauvegarde | `~/Documents/sauvegardes/site-platform-2026-12-03/` (droits 700/600) : `E-comMaker-toutes-branches.bundle` (toutes les refs + stash, vérifié) et `E-comMaker-dossier-complet.tgz` (dossier entier, `.git`, `.env.local`, `.bolt`) |
| Autre copie | `~/Documents/E-comMaker copie` : même dépôt, `main` en retard de 18 commits (mai 2025), 11 fichiers modifiés + 6 non suivis. Ces fichiers existent tous dans `main` dans une version plus récente : ancien brouillon. **Laissée intacte.** |

## Dépôt distant

- `origin` = `https://github.com/tiray972/E-comMaker.git`, même HEAD que le clone. Le dépôt est **public** (l'API GitHub
  répond sans authentification) : à confirmer, et à rendre privé si ce n'est pas voulu (non modifié ici).
- `tiray972/site-platform` n'existe pas : **renommage non fait**. Blocage : ni `gh` ni navigateur piloté disponibles sur ce
  Mac. À faire dans GitHub → Settings → Repository name, puis `git remote set-url origin <nouvelle URL>`.
- Références à l'ancien nom : aucun workflow (`.github/` absent), pas de `.vercel/` local. Une branche
  `vercel/dependencies-…` prouve que l'intégration Vercel suit ce dépôt (Vercel suit un renommage GitHub). Projet Vercel
  à vérifier dans le tableau de bord après renommage.
- `.env.local` jamais commité (`.gitignore` : `.env`, `.env*.local`).

## Firebase (identifiants de projet seulement)

| Checkout | Client (`NEXT_PUBLIC_FIREBASE_PROJECT_ID`) | Serveur | `.firebaserc` | Statut du rapprochement |
|---|---|---|---|---|
| site-platform (ex-E-comMaker) | `builder-next-97206` | `FIREBASE_PROJECT_ID=builder-next-97206` + compte de service | — | référencé seulement |
| E-comMaker copie | `builder-next-97206` | `builder-next-97206` | — | référencé seulement |
| nexus-core | `lyvio-marine` (`.env.local`, `.env.production`) | compte de service | `default: lyvio-marine` | référencé seulement (Vercel non consulté) |
| sites/GustaveGroup | `gustave-group` | compte de service | `gustave-group` | confirmé dans `.env.vercel` (tiré de Vercel) |
| sites/gustave-immo | `gustave-immo` | compte de service | `gustave-immo` | référencé seulement |
| sites/RentGustaveGroup | `expatlife-740f7` | compte de service | `expatlife-740f7` | référencé seulement |
| sites/SnaggingGustaveGroup | `gustave-snagging` | compte de service | `gustave-snagging` | confirmé dans `.env.vercel` |
| sites/ExpatGustaveGroup | `gustave-expat` | compte de service | `gustave-expat` | confirmé dans `.env.vercel` |

**Bloquant :** `builder-next-97206` est l'application Vinted en production, sans rapport avec le groupe ; la consigne de
l'espace interdit d'y écrire ou d'y déployer. site-platform ne doit **jamais** tourner avec ce `.env.local`. Le lot 1
fonctionne sans Firebase (données fictives locales) ; il faudra un **projet Firebase dédié** (local / staging / prod)
avant toute persistance réelle. Aucun Firebase n'a été lu, modifié ni migré. **Confirmé par l'utilisateur le 03/12/2026 :
builder-next-97206 reste interdit** (l'application Vinted en dépend) ; garde-fous dans `next.config.js` et `platform/server.ts`.

## Qui possède quoi (constaté dans le code)

| Dépôt | Rôle constaté | Contrat réutilisable |
|---|---|---|
| tiray972/E-comMaker → site-platform | Prototype « boutique » (Bolt) : Next 15, React 18.2, Firebase client, 16 sections (`components/sections`), thèmes clonés par boutique (`lib/firebase/themes`), Stripe Connect boutique (`app/api/stripe/*`, webhook) | Sections et rendu à reprendre ; auth/paiement à ne pas reproduire |
| tiray972/nexus-core | Identité (JWT maison), workspaces, rôles, modules, CRM, Mailer, MCP, intégrations sites | `POST /api/inbound/leads` (clé `nxk_` scope `inbound.leads` par site, `externalId` anti-doublon, `source`, `tags`, `stageId`, `ownerOfProperty`) ; connexion d'un site `integrations/sites/{authorize,exchange}` |
| tiray972/blog-engine | Blog plug-and-play installé dans chaque site | `GET /api/v1/articles` (clé `articles:read`), `/api/v1/articles/[slug]` |
| tiray972/property-engine | Annonces / biens, demandes → CRM | `server/properties.ts` (catalogue public), `server/site-crm.ts` |
| tiray972/content-engine | Hub de contenu (gustave.group) | Contenus, publication réseaux |
| tiray972/ecom-engine | Commerce | À auditer au lot 3 (après le flux Stripe Connect) |
| rayan972-ai/CRM, Mailer, SimplyMeet | Fronts Vite branchés sur nexus-core | — |
| rayan972-ai/GustaveGroup, gustave-immo, Rent, Snagging, Expat | Sites en production, chacun son Firebase | Ne rien repointer sans recette |

Tous ces checkouts sont propres (aucune modification locale) au 3 décembre 2026.

## Ce qui avance sans accès externe

Lot 1 (noyau : registre sites/domaines, résolution d'hôte, sections, publication, démos, adaptateur blog) sur données
fictives et tests locaux. Bloqué ou à décider : renommage GitHub, projet Firebase dédié, nom de marque, secret partagé
avec Nexus pour l'authentification des opérateurs.

## Lot 1 — vérifications (3/12/2026)

- `npm test` : 12 tests (noyau + rendu) ; `npm run typecheck:platform` : OK.
- Serveur de développement (port 3030) : deux sites isolés, démo salon sans code dédié, 401 sans jeton, 403 sur le site
  d'un autre workspace, module coupé → 404, intérêt « Je veux ce site » enregistré.
- `next build` : OK après correction de `/onboarding/redirect` (`useSearchParams` hors `Suspense` faisait échouer le
  pré-rendu ; cause probable des déploiements Vercel en échec). `next start` : la référence prospect, un brouillon non
  publié et les identifiants de workspace sont absents du HTML public des trois sites. En développement seulement, Next
  joint au HTML les valeurs lues côté serveur (débogage) : ne jamais tester la confidentialité en `next dev`.
- Firestore `piklo-3edb2` accessible en lecture avec le compte de service (base vide, mode production) ; le noyau reste
  sur données fictives tant que l'adaptateur Firestore n'est pas écrit.
