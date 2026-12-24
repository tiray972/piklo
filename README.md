# Piklo — constructeur de sites multi-sites

Un seul déploiement Next sert tous les sites selon le nom d'hôte. Un site = un preset métier (pages + sections +
modules), un thème, un brouillon et une version publiée. Les démos UGM deviennent des sites payants sans changer
d'identifiant ni d'adresse. Historique : prototype boutique « E-comMaker » (plus bas, encore présent).

Feuilles de route : [lot 0](docs/LOT0-INVENTAIRE.md), [lot 2](docs/LOT2-EN-LIGNE.md), [lot 3](docs/LOT3-STUDIO.md), [lot 4 — prospection](docs/LOT4-PROSPECTION.md), [lot 5 — constructeur](docs/LOT5-BUILDER.md), [lot 6 — blog, rendez-vous, agence](docs/LOT6-BLOG-RDV-AGENCE.md), [lot 7 — site builder](docs/LOT7-SITE-BUILDER.md), [lot 8 — suite branchée](docs/LOT8-SUITE-BRANCHEE.md), [lot 12 — libre-service, espace client et agence](docs/LOT12-LIBRE-SERVICE.md), [lot 13 — espaces client, agence, plateforme](docs/LOT13-ESPACES.md), [offre et fonctions manquantes](docs/OFFRE-ET-FONCTIONS.md), [déploiement](docs/DEPLOIEMENT.md).

Fiches : [abonnement et modules](docs/features/abonnement-et-modules.md), [marque Piklo / UGM, adresse et tarif d'UGM](docs/features/marque-et-agence-ugm.md).

## Mouvement et 3D en local

Dans **Ajouter une section → Mouvement et 3D**, chaque composant se choisit séparément. Les réglages de couleur peuvent être réinitialisés pour reprendre ceux du thème. Les collections se réordonnent avec Monter et Descendre.

| Section | Type | Réglages spécifiques |
|---|---|---|
| Texte + objet 3D | `text-object` | Cube illustré, lampe, sculpture ou GLB importé. Rotation de 6 à 60 secondes |
| Texte + carrousel | `text-carousel` | 2 à 12 visuels, cadrage, position et minuterie |
| Image à points interactifs | `image-points` | 1 à 8 repères en pourcentage de la photo, couleur et légendes |
| Accordéon illustré | `image-accordion` | 2 à 8 volets, position et numérotation |
| Récit au défilement | `scroll-story` | 2 à 8 étapes, hauteur et position. Lecture en colonne sur mobile |
| Éventail, Ruban et Carrousel 3D | `photo-deck`, `photo-ribbon`, `photo-carousel` | 3 à 16 photos, hauteur et légendes. Les trois entrées partagent les moteurs de galerie |
| Vitrine 3D | `vitrine-3d` | Décor, couleurs, mouvement des orbites, lien général et navigation |

Les schémas sont dans `platform/core/scenes.ts` et le rendu dans `platform/render/gallery/`. L’éditeur, les aperçus et le MCP utilisent le même registre.

## Objets 3D dans les sections et articles

Dans Texte + objet 3D, choisir un modèle ou « Importer un objet GLB ». Les anciennes sections sans forme gardent le cube. Un GLB 2.0 autonome se téléverse dans les médias publics du site jusqu’à 650 Ko. Pour un modèle jusqu’à 8 Mo, utiliser un lien HTTPS direct en .glb avec CORS, sans authentification. Exporter les textures intégrées en JPEG, PNG ou WebP, sans décodeur Draco, KTX2 ou Meshopt obligatoire. Le lecteur montre la géométrie au repos et permet la rotation horizontale. Il ne joue pas les clips d’animation du fichier.

Dans l’éditeur d’articles, placer le curseur entre deux paragraphes et ouvrir « Insérer un objet 3D interactif ». Le texte et le MCP acceptent les blocs isolés `[[PIKLO:lampe]]`, `[[PIKLO:sculpture]]` ou `[[PIKLO:https://example.org/objet.glb]]`. Deux vues maximum, sans HTML libre. Les lecteurs peuvent tourner l’objet ou changer la finition des modèles de démonstration. Les réglages restent dans la page.

Pour les sites Blog Engine équipés, la commande `node scripts/export-3d.mjs /chemin/de/sortie/index.html` génère un lecteur autonome. Le site installe ce fichier avec les affiches lampe.jpg et sculpture.jpg dans public/piklo-3d. Le code court du moteur prend en charge les deux objets de démonstration. Le lecteur est chargé sur demande.

## Accueil IA en libre-service

La case **Composer mon accueil avec Piklo IA** demande un descriptif. Le nom, le descriptif et le choix vitrine ou boutique sont envoyés en un seul appel au modèle configuré. Le brouillon privé reçoit une introduction, des offres, les réponses disponibles, un appel à l’action et une description SEO. Les liens et les images proviennent du modèle métier. Les autres pages restent des exemples à relire. En cas d’indisponibilité, de réponse invalide ou de modification concurrente, le brouillon est conservé. Aucune publication automatique. Les tests injectent un rédacteur simulé.

## Vitrine 3D

Dans **Ajouter une section → Mouvement et 3D → Vitrine 3D**, choisir trois à huit projets. Le premier ouvre la sélection. Chaque projet contient un visuel, un titre et, si nécessaire, un secteur, une description courte et un lien. Le texte du bouton est personnalisable. Sans lien, la photo peut être agrandie. Les liens internes sont résolus dans le site courant. Les flèches et le balayage horizontal changent de projet sans bloquer le défilement vertical.

L’option **Faire défiler les projets avec la page** (`scrollTrigger`) garde la scène en place pendant la progression, puis libère la suite. Elle remplace la minuterie. Elle est désactivée par défaut, dans le canevas d’édition et si la réduction des animations est demandée. Essayer le geste dans l’aperçu. Les nouvelles vitrines ont une lecture automatique de huit secondes, réglable de quatre à trente secondes. Les anciennes restent manuelles. Les décors disponibles sont les orbites, les halos seuls et le fond uni.

Le type MCP est `vitrine-3d`. Il utilise le composant partagé `platform/render/gallery/Showcase.tsx`. La disposition Scène de Galerie photos reste disponible indépendamment.

## Galeries animées

Dans l’éditeur, ouvrir **Contenu → Galerie photos → Disposition**. Ajouter au moins trois images, idéalement en 16/9. Une nouvelle galerie commence en Éventail. Les galeries précédentes sans disposition et les collections de moins de trois images gardent la grille. Le mode Scène permet de rédiger une description par image (400 caractères).

| Disposition | Valeur MCP de `settings.layout` | Rendu |
|---|---|---|
| Grille | `grid` | Vignettes et légendes |
| Éventail | `deck` | Cartes superposées |
| Carrousel | `carousel` | Perspective latérale |
| Ruban | `ribbon` | Écran courbe WebGL, carrousel de secours si WebGL ou les textures distantes sont indisponibles |
| Scène | `showcase` | Texte et écrans synchronisés |

Les champs de la section `gallery` sont déclarés dans `platform/core/registry.ts`. Les valeurs et libellés de disposition se trouvent dans `platform/core/gallery.ts`. Le sélecteur de `platform/admin/SiteEditor.tsx` et le rendu public de `platform/render/SitePage.tsx` s’appuient sur cette section. Les composants autonomes et leurs styles se trouvent dans `platform/render/gallery/`. Ils utilisent les médias de la section et les couleurs du thème. Le balayage horizontal laisse le défilement vertical de la page libre.

Pour ajouter une variante, mettre à jour le registre et les libellés, raccorder son rendu dans `MotionGallery` et vérifier l’aperçu, le clavier, le tactile et le mode de mouvement réduit. Garder les anciennes dispositions disponibles. Les tests de compatibilité figurent dans `platform/render/gallery/gallery.test.tsx`.

## Fonctionnement

- `middleware.ts` : hôte de l'application (adresses officielles de `platform/core/hosts.ts`, `PLATFORM_APP_HOSTS`, + adresses `*.vercel.app`) → back-office et API ;
  tout autre hôte → rendu public `/sites/<hôte>/…` (404 si l'hôte n'est rattaché à aucun site). Sur un site, seule
  les API `/api/platform/interest`, `/api/platform/lead`, `/api/platform/track` et `/api/platform/booking` sont ouvertes,
  ainsi que les images `/m/…`. Chaque site est aussi servi sur
  `/s/<slug>` de l'application (en ligne sans domaine, non indexé).
- `platform/core` : types, registre des sections et modules, opérations (`sites.ts`, `editing.ts`), magasin
  (`store.ts` mémoire / fichier, `firestore.ts`).
- `platform/auth` : opérateurs Nexus (`nexus.ts`, `request.ts`, `session.ts`), serveur OAuth pour les assistants IA.
- `platform/mcp` : serveur MCP 0.8.0 (39 outils annotés `readOnlyHint` : sites, sections, présentation,
  sections personnalisées, bibliothèque, aperçu, prospection, blog, identité, duplication, demandes, domaines, biens,
  agendas SimplyMeet, suivi des landings). Brouillon par défaut, publication à part.
- `platform/prospect.ts` : landing pages de prospection (une démo personnalisée par prospect).
- `platform/render` : rendu public (composants serveur, feuille de style `pk-…` pilotée par le thème, 36 types de
  section en 6 familles (dont prise de rendez-vous), présentation par section (`platform/core/style.ts`, thème → variante → section), animations au défilement, formulaires reliés au CRM). Détail : [docs/LOT3-STUDIO.md](docs/LOT3-STUDIO.md).
- `platform/core/articles.ts` : blog natif (articles par site, brouillon → publié). `leads.ts` : demandes, dont
  rendez-vous (motif, jour, moment) envoyées au CRM.
- `platform/core/domains.ts` : domaines propres (paire www + nu, API Vercel si `PIKLO_VERCEL_TOKEN`, vérification DNS).
  `media.ts` : images téléversées (WebP compressé dans le navigateur, servies sur `/m/<siteId>/<id>.<ext>`).
  Pages légales, `sitemap.xml`, `robots.txt`, données structurées : [docs/LOT7-SITE-BUILDER.md](docs/LOT7-SITE-BUILDER.md).
- `platform/core/tracking.ts` : suivi des landings (visites, « Je veux ce site » → CRM d'UGM). `booking.ts` : vrais créneaux
  et réservation SimplyMeet. `pack.ts` : pack métier (CRM, automatisations, agenda). `nexus-client.ts` : appels à Nexus au
  nom de l'opérateur. Détail : [docs/LOT8-SUITE-BRANCHEE.md](docs/LOT8-SUITE-BRANCHEE.md).
- `platform/admin/SiteEditor.tsx` + `platform/render/EditCanvas.tsx` : éditeur visuel (canevas instantané, textes `data-edit`
  modifiés sur place, glisser-déposer, protocole `canvas-protocol.ts`). `platform/core/view.ts` : fonctions de rendu pures
  (partagées serveur / navigateur). Détail : [docs/LOT9-EDITEUR.md](docs/LOT9-EDITEUR.md).
- `platform/core/library.ts` : sections enregistrées du site (`lib_…` + version), instances liées, mises à jour
  dans le brouillon. Détail : [docs/LOT5-BUILDER.md](docs/LOT5-BUILDER.md).
- `platform/presets` : 11 métiers (vitrine, salon, barbier, ongles, institut, immobilier, restaurant, coach, artisan, santé, agence).
- `platform/brand` : en-tête et couleurs du back-office, Piklo par défaut, UGM pour UGM et ses clients (`who.ts`) ; les classes `ugm-*`
  suivent la marque de la page (`globals.css`). L'accueil
  utilise la palette `piklo-*` (rose #FF66B2). Ni l'une ni l'autre ne s'applique aux sites des clients.
- Domaines automatiques : `PIKLO_VERCEL_TOKEN` (jeton Vercel), `PIKLO_VERCEL_PROJECT` (défaut : `VERCEL_PROJECT_ID`, fourni par Vercel),
  `PIKLO_VERCEL_TEAM_ID` facultatif. Sans jeton, le domaine s'ajoute à la main dans Vercel.
- Mode agence : `PIKLO_ALLOWED_WORKSPACES` = workspaces de la PLATEFORME (toujours agence, seuls à ouvrir
  `/admin/plateforme`) ; les autres agences sont validées dans les réglages.
- Réglages de la plateforme (`platform/core/settings.ts`, collection `piklo_settings`, page `/admin/plateforme`) : agence,
  ouverture du libre-service, tarif d'une landing, marge sur les domaines, demandes de statut agence, modifiables sans
  redéployer par les admins de la plateforme. Comptes, workspaces et rôles restent dans Nexus Core ; les secrets restent dans Vercel.
- Libre-service (ouvert dans les réglages de la plateforme, lot 12) : tout autre compte Nexus crée ses landings en brouillon privé
  (`site.selfServe`), les débloque par un paiement **encaissé par Nexus Core** (cœur des paiements : `platform/core/studio.ts`,
  `bridge` → `nexus-core /api/piklo/checkout`, confirmation par `/api/platform/piklo-events` ; `PIKLO_NEXUS_PAYMENTS=1`).
  Formules du catalogue commun `platform/core/offers.ts` (grille `docs/TARIFS.md`) : Piklo 19/39/69 €/mois au choix du
  client, ou offre UGM (mise en place + mensualité) fixée par l'agence pour le site. Ancien paiement ponctuel du lot 12
  (`billing.ts`, `payments.ts`, propre Stripe de Piklo) : utilisé seulement si Nexus n'est pas branché, à retirer ; il
  sert encore à l'achat de domaine. Choisit son adresse (Piklo, domaine connecté, achat de domaine via `registrar.ts`, fermé tant
  qu'aucun registrar n'est relié) et peut inviter l'agence UGM avec des permissions (`platform/core/access.ts`,
  contrôle `siteAccess` sur toutes les routes et pages d'un projet). Détail : [docs/LOT12-LIBRE-SERVICE.md](docs/LOT12-LIBRE-SERVICE.md).
- Espaces client, agence et plateforme (lot 13, `platform/core/spaces.ts`) : lien agence ↔ client PAR CLIENT (droits sur
  toutes ses pages, exceptions page par page), « Transférer au client » une démo (lien d'invitation : la page passe dans
  l'espace du client, en brouillon privé, puis « Payer et publier »), lien de paiement envoyé par l'agence, statut agence
  demandé par un espace et validé par la plateforme. Un client relié entre même libre-service fermé. Détail :
  [docs/LOT13-ESPACES.md](docs/LOT13-ESPACES.md).

- Commerces et rendez-vous (lot 14) : 23 sections (prestations, prochaines disponibilités, stories, avis…), réservation avec acompte sur
  le site, annuaire public sur inscription volontaire. Détail : [docs/LOT14-COMMERCES-RDV.md](docs/LOT14-COMMERCES-RDV.md).

## Routes

| Route | Rôle |
|---|---|
| `/annuaire` | Annuaire public des commerces (métier, ville, prestation) : sites réels inscrits dans leurs réglages, jamais une démo |
| `/` | Accueil de Piklo (blanc et rose, titres serif, comme les sites Gustave) |
| `/ugm` | Accueil d'UGM sur Piklo, servi à la racine de `sites.ugm-communication.com` ; ni lié depuis l'accueil de Piklo, ni indexé |
| `/admin/plateforme` | Réglages Piklo (admins de la plateforme) : demandes de statut agence, agences, libre-service, tarif, marge ; état des secrets de Vercel |
| `/admin/rejoindre/<jeton>` | Invitation d'une agence (14 jours, usage unique) : créer son compte ou se connecter, choisir son espace, accepter (transfert : la page passe chez le client) |
| `/admin/payer/<siteId>` | Lien « Payer et publier » envoyé par l'agence : ouvre la page de paiement dans l'espace du propriétaire (rien n'est révélé à un autre compte) |
| `/admin/inscription` | Création de compte client (libre-service) : nom, e-mail, mot de passe → compte et workspace Nexus |
| `/admin`, `/admin/connexion` | Back-office : connexion Nexus, workspace, liste des sites (dupliquer, archiver, supprimer), sites archivés (restaurer), espace client (« Votre agence », demande de statut agence) ou agence (« Vos clients », invitations, pages des clients et liens de paiement), bloc « Connecter Claude ou ChatGPT » (adresse MCP complète à copier, étapes Claude.ai/Desktop, ChatGPT, commande Claude Code ; OAuth, aucune clé), assistants autorisés (révoquer) |
| `/admin/nouveau` | Création en 3 étapes : métier → identité → mise en ligne (site actif ou démo) |
| `/admin/prospection` | Prospection en lot : une ligne par prospect → une landing de démo personnalisée par ligne ; suivi des landings (visites, « Je veux ce site », liaison au CRM) |
| `/s/<slug>/…` | Site servi sur l'application, tout de suite (non indexé) |
| `/admin/sites/<id>` | Éditeur visuel en 3 colonnes : pages et sections, canevas (textes modifiés dans la page, glisser-déposer), réglages ; publication, activation, archivage |
| `/admin/sites/<id>/canevas?p=…` | Canevas de l'éditeur (iframe chargée une fois, pilotée par messages ; brouillon rendu dans le navigateur) |
| `/admin/sites/<id>/apercu/…` | Aperçu **privé** du brouillon enregistré, en plein écran (connexion requise : ne jamais l'envoyer à un prospect) |
| `/admin/sites/<id>` (démo) | Bloc « Lien à envoyer au prospect » (`platform/admin/DemoShare.tsx`) : lien public `/s/<slug>` avec le code inclus (`?code=`), message prêt à copier, code lisible, changer / retirer le code, prolonger de 14 jours (90 jours au plus). Un lien `?code=` est gardé en cookie par le middleware : les autres pages de la démo s'ouvrent sans le redemander |
| `/admin/sites/<id>/section?type=…` ou `?lib=…` | Aperçu d'une section (exemple ou section enregistrée) avant insertion |
| `/admin/sites/<id>/articles` | Blog du site : écrire, publier, retirer, archiver ; activer le blog |
| `/admin/sites/<id>/reglages` | Adresse `/s/<slug>`, domaines propres (DNS, vérification, HTTPS), connexion au CRM en un clic, pack métier ; libre-service : « Adresse de votre page » (3 choix) et « Accès des agences à cette page » (propriétaire seul, exceptions au lien) ; agence : « Transférer au client » |
| `/admin/sites/<id>/publier` | Libre-service : formule(s) payable(s) et prix (mise en place + mensualité), paiement par Nexus Core, attente de la confirmation serveur, lien public à copier |
| `/admin/sites/<id>/biens` | Biens du site (module Biens) : création, photos, disponibilité, mise en ligne, archivage |
| `/admin/sites/<id>/demandes` | Demandes reçues (filtres, état d'envoi au CRM, renvoi) |
| `/mentions-legales`, `/confidentialite`, `/sitemap.xml`, `/robots.txt` (sur le site) | Pages légales générées depuis les coordonnées, fichiers de référencement |
| `/m/<siteId>/<id>.<ext>` | Image téléversée (cache un an, `nosniff`) |
| `/admin/oauth/authorize` | Consentement OAuth d'un assistant IA |
| `GET/POST /api/platform/sites` | Lister / créer (`preset`, `name`, `kind` demo|site, `colors`, `expiresInDays`, `accessCode`, `prospectRef`) |
| `POST /api/platform/prospects` | Landings de prospection en lot (`prospects` : 1 à 20 × { company, preset ou métier, city, contactName, email, headline, subtitle, services, phone… }) → `liveUrl`, `emailLine` |
| `GET/DELETE /api/platform/sites/<id>` | Détail / archiver (réversible) |
| `POST /api/platform/sites/<id>` `{action:'restore'}` ou `{action:'delete', confirmName}` | Restaurer un site archivé / le supprimer définitivement (nom du site à taper ; pages, biens, articles, demandes, images, adresses, domaines Vercel et connexion CRM effacés, journal conservé, adresse libérée) |
| `POST /api/platform/sites/<id>` `{action:'duplicate', name, kind}` ou `{action:'slug', slug}` | Dupliquer le site (brouillon, modules, bibliothèque) / changer son adresse |
| `GET/POST/DELETE …/domains` (`{domain}`, `{check}`, `?domaine=`) | Domaines propres : lister, ajouter, vérifier, retirer |
| `GET/POST/DELETE …/crm` (`{auto:true}` ou `{apiKey}`) | Connexion du site au CRM Nexus (clé créée automatiquement ou collée) |
| `GET/POST …/leads` (`{leadId}` ou `{all:true}`) | Demandes du site, renvoi au CRM |
| `GET/POST/DELETE …/media` (`{data, name, width, height}`, `?id=`) | Images du site |
| `GET/POST …/properties`, `GET/PUT/POST …/properties/<id>` (`{status}`) | Biens du site (POST statut : capacité « publish ») |
| `GET/POST …/agenda` (`{action: ouvrir\|google}`) | « Mon agenda » du client : état, entrée directe dans SimplyMeet, liaison Google Agenda (propriétaire du site seulement) |
| `GET …/booking-services` | Services SimplyMeet actifs du workspace (choix de l'agenda d'une section rendez-vous) |
| `GET/POST …/pack` (`{welcomeEmail, booking}`) | Pack métier : connexion CRM, automatisations du site, agenda SimplyMeet (admin Nexus) |
| `GET/POST/DELETE /api/platform/prospects/suivi` | Suivi des landings : état, démos suivies ; relier au CRM et installer les automatisations de relance |
| `GET/POST …/library`, `POST/DELETE …/library/<libId>` (`action` insert, update, apply) | Bibliothèque de sections du site |
| `GET/POST …/articles` (`?activer=1`), `PUT/POST …/articles/<articleId>` (`status`) | Blog natif du site |
| `GET/PUT …/draft` (`rev` : 409 si le brouillon a changé entre-temps), `POST …/publish`, `PATCH …/modules`, `POST …/activate`, `GET …/interests` | Brouillon, publication, modules, démo → site, demandes |
| `POST/DELETE /api/platform/session`, `POST /api/platform/session/workspace` | Connexion / déconnexion / choix du workspace |
| `POST /api/platform/session/inscription` | Création de compte en libre-service (si ouvert dans les réglages, 5 par heure et par IP) |
| `GET/PUT /api/platform/settings` | Réglages de la plateforme (admins et propriétaires d'un workspace de la plateforme, jamais un assistant IA) |
| `GET/POST/DELETE /api/platform/links` (`{agencyWorkspaceId, permission}`, `?agence=`, `?client=`) | Lien agence ↔ client : le client choisit son agence et ses droits, la retire ; l'agence liste ses clients, cesse d'en suivre un |
| `POST/DELETE /api/platform/invitations` (`{kind: client\|transfer, siteId?, permission, email?}`, `?id=`) | Invitation d'un client ou transfert d'une page par l'agence → lien à usage unique ; annulation |
| `POST /api/platform/invitations/accept` (`{token, workspaceId}`) | Acceptation par le client dans un de ses espaces (propriétaire ou admin, confirmé par Nexus) |
| `GET/POST/PUT /api/platform/agency-requests` | Demande de statut agence (espace client) ; liste, acceptation ou refus (plateforme) |
| `GET/POST …/billing` (`action` page, cancel, quote, domain) | Libre-service : état du paiement et des commandes ; payer la page, annuler, devis et paiement d'un domaine (propriétaire seul) |
| `POST /api/platform/billing/webhook` | Webhook Stripe signé : seule source du déblocage d'une page et de l'achat d'un domaine |
| `GET/POST/DELETE …/access` (`{workspaceId, permission}`, `?workspace=`) | Accès d'une agence à UNE page : lister, inviter ou changer la permission (lecture, modification, publication, aucun = exception au lien), retirer (propriétaire seul) |
| `GET/DELETE /api/platform/assistants` | Assistants autorisés / révocation |
| `/api/mcp` | Serveur MCP (jeton OAuth, ou JWT Nexus + `x-workspace-id`) |
| `/api/oauth/{register,token,authorize}`, `/.well-known/oauth-*` | Serveur d'autorisation OAuth 2.1 |
| `POST /api/platform/interest` | « Je veux ce site » (hôte d'une démo ; démo protégée : code lu dans le cookie du lien) |
| `POST /api/platform/sites/<id>` `{action:'offer', offer}` | Formule que le client paiera (agences seulement ; `null` = formules Piklo au choix) ; suit la page au transfert, refus une fois payé |
| `POST /api/platform/demo-activate` | « Mettre ce site en ligne » (démo dont l'agence a ouvert le **paiement en ligne**) : lien de transfert créé au nom de l'agence (`startDemoActivation`, 10 par démo et par 24 h), réponse = page `/admin/rejoindre/<jeton>` où le prospect crée son compte, accepte, puis arrive sur « Payer et publier » |
| `POST /api/platform/client-offer` | Agence : formule d'une page déjà chez son client, avant paiement |
| `POST /api/platform/track` | « Maquette ouverte » (démo, une fois par session ; opérateur connecté exclu) → CRM d'UGM |
| `GET/POST /api/platform/booking` | Créneaux libres d'un agenda SimplyMeet publié sur le site ; réservation ferme (`service`, `slotId`, coordonnées) |
| `POST /api/platform/lead` | Contact, newsletter, demande sur un bien, rendez-vous (site actif) → demande du site → CRM Nexus du workspace |

Droits (rôle Nexus du workspace) : `viewer` lecture ; `member` + création et brouillons ; `admin`/`owner` + publication,
modules, activation, archivage, révocation. Les écritures par cookie exigent la même origine. Landing en libre-service :
écritures réservées à son propriétaire ; agence reliée = rôle ∩ permission (exception de la page, sinon lien du client),
jamais paiements, domaines, CRM, pack ni accès ; projet d'un autre client = 404.

## Données (Firestore piklo-3edb2, SDK Admin uniquement)

`piklo_sites/{siteId}/{properties,articles,leads,private,media}` (données d'un site, cloisonnées par le chemin ; `media` = images en base64, 650 Ko au plus),
`piklo_sites/{siteId}` (workspaceId, slug, status, preset, modules, draft, draftRev, library, published), `piklo_domains/{hôte}`
(siteId, status pending|verified, canonical), `piklo_demos/{siteId}` (expiration, code d'accès haché + en clair pour l'agence depuis le 17/12/2026, référence et coordonnées du prospect, visites — jamais
publics), `piklo_workspaces/{ws}` (clé du suivi des landings, automatisations installées), `piklo_interests`, `piklo_events`, `piklo_oauth_{clients,codes,grants,tokens}` (jetons hachés),
`piklo_orders` (paiements du libre-service : page ou domaine, statut, montant, session Stripe), `piklo_shares/{siteId}__{workspace}`
(accès d'une agence à une page, exception au lien), `piklo_settings/platform` (réglages de la plateforme), `piklo_links/{client}__{agence}`
(lien agence ↔ client), `piklo_invites/inv_…` (invitations, jeton haché ; fiche prospect d'une démo transférée, côté agence),
`piklo_agency_requests/{ws}` (demandes de statut agence). `piklo_sites.selfServe` = { ownerUserId, unlockedAt, orderId }.

## Développement

```bash
npm test                       # 119 tests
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
