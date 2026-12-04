# Piklo — constructeur de sites multi-sites

Un seul déploiement Next sert tous les sites selon le nom d'hôte. Un site = un preset métier (pages + sections +
modules), un thème, un brouillon et une version publiée. Les démos UGM deviennent des sites payants sans changer
d'identifiant ni d'adresse. Historique : prototype boutique « E-comMaker » (plus bas, encore présent).

Feuilles de route : [lot 0](docs/LOT0-INVENTAIRE.md), [lot 2](docs/LOT2-EN-LIGNE.md), [lot 3](docs/LOT3-STUDIO.md), [lot 4 — prospection](docs/LOT4-PROSPECTION.md), [lot 5 — constructeur](docs/LOT5-BUILDER.md), [lot 6 — blog, rendez-vous, agence](docs/LOT6-BLOG-RDV-AGENCE.md), [offre et fonctions manquantes](docs/OFFRE-ET-FONCTIONS.md), [déploiement](docs/DEPLOIEMENT.md).

## Fonctionnement

- `middleware.ts` : hôte de l'application (`PLATFORM_APP_HOSTS`, + adresses `*.vercel.app`) → back-office et API ;
  tout autre hôte → rendu public `/sites/<hôte>/…` (404 si l'hôte n'est rattaché à aucun site). Sur un site, seule
  les API `/api/platform/interest` et `/api/platform/lead` sont ouvertes. Chaque site est aussi servi sur
  `/s/<slug>` de l'application (en ligne sans domaine, non indexé).
- `platform/core` : types, registre des sections et modules, opérations (`sites.ts`, `editing.ts`), magasin
  (`store.ts` mémoire / fichier, `firestore.ts`).
- `platform/auth` : opérateurs Nexus (`nexus.ts`, `request.ts`, `session.ts`), serveur OAuth pour les assistants IA.
- `platform/mcp` : serveur MCP (31 outils annotés `readOnlyHint` : sites, sections, présentation,
  sections personnalisées, bibliothèque, aperçu, prospection, blog). Brouillon par défaut, publication à part.
- `platform/prospect.ts` : landing pages de prospection (une démo personnalisée par prospect).
- `platform/render` : rendu public (composants serveur, feuille de style `pk-…` pilotée par le thème, 36 types de
  section en 6 familles (dont prise de rendez-vous), présentation par section (`platform/core/style.ts`, thème → variante → section), animations au défilement, formulaires reliés au CRM). Détail : [docs/LOT3-STUDIO.md](docs/LOT3-STUDIO.md).
- `platform/core/articles.ts` : blog natif (articles par site, brouillon → publié). `leads.ts` : demandes, dont
  rendez-vous (motif, jour, moment) envoyées au CRM.
- `platform/core/library.ts` : sections enregistrées du site (`lib_…` + version), instances liées, mises à jour
  dans le brouillon. Détail : [docs/LOT5-BUILDER.md](docs/LOT5-BUILDER.md).
- `platform/presets` : 8 métiers (vitrine, salon, immobilier, restaurant, coach, artisan, santé, agence).
- `platform/brand/Ugm.tsx` : identité UGM du back-office (en-tête, logo « ugm », palette `ugm-*` dans Tailwind) ; l'accueil
  utilise la palette `piklo-*` (rose #FF66B2). Ni l'une ni l'autre ne s'applique aux sites des clients.
- Mode agence : `PIKLO_ALLOWED_WORKSPACES` limite le back-office et l'API à ces workspaces Nexus.

## Routes

| Route | Rôle |
|---|---|
| `/` | Accueil de Piklo (blanc et rose, titres serif, comme les sites Gustave) |
| `/ugm` | Page de partenariat Piklo × UGM Communication (couleurs UGM : violet, vert, cyan, bleu nuit) |
| `/admin`, `/admin/connexion` | Back-office : connexion Nexus, workspace, liste des sites (archiver, supprimer), sites archivés (restaurer), assistants IA |
| `/admin/nouveau` | Création en 3 étapes : métier → identité → mise en ligne (site actif ou démo) |
| `/admin/prospection` | Prospection en lot : une ligne par prospect → une landing de démo personnalisée par ligne |
| `/s/<slug>/…` | Site servi sur l'application, tout de suite (non indexé) |
| `/admin/sites/<id>`, `/admin/sites/<id>/apercu/…` | Éditeur du brouillon, aperçu, publication, activation, archivage |
| `/admin/sites/<id>/section?type=…` ou `?lib=…` | Aperçu d'une section (exemple ou section enregistrée) avant insertion |
| `/admin/sites/<id>/articles` | Blog du site : écrire, publier, retirer, archiver ; activer le blog |
| `/admin/oauth/authorize` | Consentement OAuth d'un assistant IA |
| `GET/POST /api/platform/sites` | Lister / créer (`preset`, `name`, `kind` demo|site, `colors`, `expiresInDays`, `accessCode`, `prospectRef`) |
| `POST /api/platform/prospects` | Landings de prospection en lot (`prospects` : 1 à 20 × { company, preset ou métier, city, contactName, email, headline, subtitle, services, phone… }) → `liveUrl`, `emailLine` |
| `GET/DELETE /api/platform/sites/<id>` | Détail / archiver (réversible) |
| `POST /api/platform/sites/<id>` `{action:'restore'}` ou `{action:'delete', confirmName}` | Restaurer un site archivé / le supprimer définitivement (nom du site à taper ; pages, biens, articles, demandes, adresses et connexion CRM effacés, journal conservé, adresse libérée) |
| `GET/POST …/library`, `POST/DELETE …/library/<libId>` (`action` insert, update, apply) | Bibliothèque de sections du site |
| `GET/POST …/articles` (`?activer=1`), `PUT/POST …/articles/<articleId>` (`status`) | Blog natif du site |
| `GET/PUT …/draft` (`rev` : 409 si le brouillon a changé entre-temps), `POST …/publish`, `PATCH …/modules`, `POST …/activate`, `GET …/interests` | Brouillon, publication, modules, démo → site, demandes |
| `POST/DELETE /api/platform/session`, `POST /api/platform/session/workspace` | Connexion / déconnexion / choix du workspace |
| `GET/DELETE /api/platform/assistants` | Assistants autorisés / révocation |
| `/api/mcp` | Serveur MCP (jeton OAuth, ou JWT Nexus + `x-workspace-id`) |
| `/api/oauth/{register,token,authorize}`, `/.well-known/oauth-*` | Serveur d'autorisation OAuth 2.1 |
| `POST /api/platform/interest` | « Je veux ce site » (hôte d'une démo) |
| `POST /api/platform/lead` | Contact, newsletter, demande sur un bien, rendez-vous (site actif) → demande du site → CRM Nexus du workspace |

Droits (rôle Nexus du workspace) : `viewer` lecture ; `member` + création et brouillons ; `admin`/`owner` + publication,
modules, activation, archivage, révocation. Les écritures par cookie exigent la même origine.

## Données (Firestore piklo-3edb2, SDK Admin uniquement)

`piklo_sites/{siteId}/{properties,articles,leads,private}` (données d'un site, cloisonnées par le chemin),
`piklo_sites/{siteId}` (workspaceId, slug, status, preset, modules, draft, draftRev, library, published), `piklo_domains/{hôte}`
(siteId, status, canonical), `piklo_demos/{siteId}` (expiration, code d'accès haché, référence prospect — jamais
publique), `piklo_interests`, `piklo_events`, `piklo_oauth_{clients,codes,grants,tokens}` (jetons hachés).

## Développement

```bash
npm test                       # 63 tests
npm run typecheck:platform
node scripts/dev/faux-nexus.mjs   # faux Nexus local (comptes fictifs), puis NEXUS_API_URL=http://127.0.0.1:4555
node scripts/verifier-firestore.mjs   # lecture seule du vrai Firestore
```

Émulateur Firestore : `java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-*.jar --port=8090`, puis
`FIRESTORE_EMULATOR_HOST=127.0.0.1:8090 PIKLO_FIREBASE_PROJECT_ID=demo-piklo PLATFORM_STORE=firestore`.

Pièges : ne jamais tester la confidentialité en `next dev` (Next joint au HTML les valeurs lues côté serveur) ;
`builder-next-97206` est interdit (garde-fous) ; Tailwind doit scanner `platform/admin` ; le magasin fichier est refusé
sur Vercel.

---

> **Archive** : la suite décrit l'ancienne application e-commerce du dépôt (avant Piklo). Ses routes
> (`/dashboard`, `/editor`, `/gotoshop`, `/onboarding`, `/pricing`, `/stripe`…) ne font pas partie de la plateforme
> Piklo décrite plus haut et ne sont pas maintenues. Feuille de route Piklo : [AMELIORATIONS.md](AMELIORATIONS.md).

# 🛒 Ancienne architecture e-commerce BtoBtoC (archive)

## 🔧 Tech Stack

| Élément          | Choix                          |
|------------------|--------------------------------|
| Frontend         | Next.js                        |
| Backend (API)    | Firebase Cloud Functions       |
| Base de données  | Firebase Firestore             |
| Authentification | Firebase Auth                  |
| Stockage         | Firebase Storage               |
| Paiement         | Stripe                         |
| Hébergement      | Vercel / Firebase Hosting      |

---

## 🧱 Modules Fonctionnels

| Module                    | Description                                                                 |
|---------------------------|-----------------------------------------------------------------------------|
| 🔐 Authentification        | Login/Signup (client & vendeur), gestion des rôles                         |
| 🏬 Gestion des boutiques   | Chaque vendeur peut créer et gérer sa boutique                             |
| 📦 Produits               | CRUD de produits, variantes, images, catégories                            |
| 🛒 Panier & Checkout      | Panier client, validation commande, sélection livraison & paiement          |
| 💳 Paiement                | Intégration Stripe ou autre provider                                       |
| 📑 Commandes              | Suivi des commandes par client et vendeur                                  |
| ⭐ Avis produits           | Commentaires & notes clients                                               |
| 🧾 Facturation             | Génération de factures PDF (optionnel)                                     |
| 🛠️ Paramètres boutique     | Paramètres personnalisables pour chaque vendeur                            |
| 📊 Statistiques           | Chiffre d'affaires, ventes, vues (Firebase Analytics / BigQuery)           |

---

## 🗃️ Structure Firestore (Collections)

### 👥 `users`
- `uid`
- `role`: `admin` | `seller` | `customer`
- `email`, `name`, `createdAt`
- Lié à une boutique (`seller`)

---

### 🏪 `shops`
- `name`, `slug`, `description`, `logoURL`
- `ownerId` → `users.uid`
- `createdAt`, `active`, `theme`

---

### 🛍️ `products`
- `title`, `description`, `price`, `images`, `inventory`
- `shopId`, `categoryId`
- `variants[]`: ex: tailles, couleurs
- `status`: `draft`, `active`, `archived`
- `createdAt`, `updatedAt`

---

### 🧾 `orders`
- `userId`, `shopId`, `productItems[]`
- `total`, `status`: `pending`, `paid`, `shipped`, `cancelled`
- `shippingAddress`
- `createdAt`, `paymentId`

---

### 💳 `payments`
- `orderId`, `amount`, `provider`, `status`
- `transactionId`, `createdAt`

---

### 🎯 `categories`
- `name`, `slug`, `description`
- `parentCategoryId?`

---

### ⭐ `reviews`
- `userId`, `productId`, `rating`, `comment`
- `createdAt`, `visible`

---

### 🛒 `carts` (optionnel)
- `userId`
- `items[]`: `productId`, `quantity`, `variant`

---

## 🔐 Sécurité & Rôles

### Rôles :
- `admin` : contrôle complet
- `seller` : sa boutique uniquement
- `customer` : achats uniquement

### Claims :
```json
{
  "role": "seller"
}





This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
