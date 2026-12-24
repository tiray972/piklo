# Lot 7 — Un vrai site builder (4 décembre 2026)

But : qu'un site Piklo se vende comme un site complet. Il a son domaine, ses images, ses demandes visibles et
envoyées au CRM, son identité, ses pages légales, son SEO et son bouton WhatsApp. Choix fait dans
[OFFRE-ET-FONCTIONS.md](OFFRE-ET-FONCTIONS.md) : B1, C1, C2, C3, C5, C6, D1, A1, A2 et E2.

## Fait

| ID | Chantier | Où | Résumé |
|---|---|---|---|
| A1 | Dupliquer un site | `duplicateSite` (`platform/core/sites.ts`), bouton « Dupliquer » du tableau de bord, MCP `duplicate_site` | Le brouillon est copié (renommé ; les titres de page égaux à l'ancien nom suivent), ainsi que les modules et la bibliothèque. La copie est publiée en v1 sous une nouvelle adresse. Une démo dure 14 jours. Créer un site actif exige le droit de publier. Les demandes, articles, biens et images ne sont pas copiés. |
| A2 | Changer l'adresse `/s/<slug>` | `changeSlug`, page Réglages, `POST /api/platform/sites/<id>` `{action:'slug', slug}` | 3 à 40 caractères `a-z0-9-`. L'adresse de plateforme est déplacée et garde son rôle d'adresse principale. Les anciens liens ne marchent plus (le dire au client). |
| B1 | Domaine propre du client | `platform/core/domains.ts`, `platform/admin/DomainsPanel.tsx`, `…/domains` | Saisir `salon-iris.fr` ajoute la paire `www.salon-iris.fr` (principale) + `salon-iris.fr` (redirigé en 308 vers www), en attente. Avec `PIKLO_VERCEL_TOKEN`, les domaines sont ajoutés au projet Vercel par l'API. Sinon, l'ajouter à la main dans Vercel → e-com-maker → Domains. L'écran affiche les enregistrements DNS (A `@` 76.76.21.21, CNAME `www` cname.vercel-dns.com). « Vérifier » interroge Vercel, ou le DNS à défaut. Une fois vérifié, le www devient l'adresse principale et `/s/<slug>` redirige vers lui. Au plus 6 domaines par site. Domaines refusés : ceux de l'application, `gustave-immo.com`, `gustave.group`, `vercel.app`. Retirer remet l'adresse de plateforme en principale. Supprimer un site retire aussi ses domaines de Vercel. |
| C1 | Téléverser des images | `platform/core/media.ts`, `platform/admin/ImageField.tsx`, `…/media`, `/m/<siteId>/<fichier>` | Compression dans le navigateur (WebP, 1 600 px, ≤ 650 Ko), stockage dans `piklo_sites/<id>/media` (Firestore, base64). Le type est contrôlé par la signature : JPEG, PNG, WebP et GIF ; SVG refusé. 300 images par site au maximum. Chaque image est servie avec un cache d'un an, `nosniff` et une CSP sandbox. Tous les champs image de l'éditeur (sections, bloc image, logo, favicon, image de partage) proposent « Téléverser » et « Images du site ». |
| C2 | Demandes reçues | `/admin/sites/<id>/demandes`, `platform/admin/LeadsList.tsx`, `…/leads` | Liste filtrable (contact, rendez-vous, bien, newsletter, en attente), état d'envoi au CRM, « Renvoyer » et « Renvoyer tout » (50 au plus). |
| C3 | Connexion CRM en un clic | `autoConnectCrm` (`platform/core/leads.ts`), page Réglages, `…/crm` | Le bouton crée une clé d'entrée dédiée au site (`POST /api/workspace/api-keys` de Nexus, portée `inbound.leads`) avec le jeton de l'opérateur. Il faut être admin du workspace dans le CRM. Les demandes en attente partent ensuite. Une clé `nxk_…` existante peut aussi être collée. Déconnexion possible. |
| C5 | Identité | `SiteEditor` → « Identité et thème » et « Coordonnées et mentions légales » | Logo (remplace le nom dans l'en-tête), favicon, image de partage, description du site. Page masquable du menu. Pied de page : téléphone, e-mail, adresse, raison sociale. |
| C6 | Pages légales | `LegalPage` (`platform/render/SitePage.tsx`) | `/mentions-legales` et `/confidentialite` sont générées depuis les coordonnées : éditeur, SIRET, directeur de publication, hébergeur Vercel, données collectées, durée de 3 ans, droits, CNIL, absence de cookie publicitaire. Une mention « à compléter » s'affiche quand un champ manque. Une page du site au même chemin a priorité. Liens dans le pied de page. |
| D1 | Référencement | `publicMetadata` (`platform/render/publicRoute.tsx`), `platform/render/seoFiles.ts` | Description par page (sinon celle du site), URL canonique, favicon, Open Graph avec image de partage, données structurées LocalBusiness. `sitemap.xml` liste les pages, les pages légales, les articles et les biens ; `robots.txt` est servi aussi. Les démos et `/s/` restent `noindex`. |
| E2 | Bouton WhatsApp | `SitePage.tsx` (`.pk-wa`) | Bouton flottant `wa.me` quand le numéro WhatsApp est renseigné. Le téléphone du pied de page s'appelle en un clic. |
| — | MCP 0.6.0 (34 outils) | `platform/mcp/server.ts` | `update_site_info` accepte maintenant `brand`, `business` et `seoDescription`. Consigne : n'inventer aucune information légale. Nouveaux outils : `duplicate_site`, `list_leads` (lecture), `get_domains` (lecture, renvoie le lien des réglages). |

Tests : `platform/core/lot7.test.ts` (8 tests), 71 au total. Le faux Nexus local (`scripts/dev/faux-nexus.mjs`) gère
maintenant la création de clé et l'entrée des demandes.

## À poser de ton côté

1. **Domaines automatiques** : créer un jeton Vercel (vercel.com → Account Settings → Tokens, portée
   `tiray972s-projects`) et l'ajouter aux variables du projet Vercel de Piklo sous `PIKLO_VERCEL_TOKEN`. Facultatif :
   `PIKLO_VERCEL_PROJECT` (défaut : `VERCEL_PROJECT_ID`, fourni par Vercel) et `PIKLO_VERCEL_TEAM_ID`. Sans jeton, tout fonctionne, mais
   l'ajout dans Vercel reste manuel.
2. **CRM en un clic** : il faut être admin ou owner du workspace dans Nexus.

## Recette en production

1. `/admin` → un site → « Dupliquer » → nom → le nouveau site s'ouvre.
2. Éditeur → « Identité et thème » → téléverser un logo → publier → le logo apparaît sur le site.
3. « Coordonnées et mentions légales » → raison sociale, SIRET, WhatsApp → publier → `/mentions-legales`, bouton
   WhatsApp.
4. Réglages → « Relier au CRM en un clic » → envoyer un formulaire de contact sur le site (adresse `@example.test`) →
   la demande apparaît dans « Demandes reçues » et dans le CRM.
5. Réglages → domaine : sur un domaine de test que tu possèdes, poser les DNS affichés puis « Vérifier ».

## Limites

- Images en base64 dans Firestore : simple et sans bucket, mais 650 Ko par image au maximum (1 Mo par document).
  Passer à Firebase Storage si les galeries grossissent.
- Pas d'historique des adresses : changer le slug casse les anciens liens `/s/…` (voulu, signalé dans l'écran).
- La vérification DNS sans jeton Vercel ne prouve pas que Vercel a émis le certificat : ajouter le domaine dans Vercel
  reste nécessaire.
