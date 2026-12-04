# Lot 4 — Prospection : une landing page par prospect, 10 nouvelles sections, animations (4 décembre 2026)

## Fait

| Chantier | Où | Résumé |
|---|---|---|
| Landings de prospection | `platform/prospect.ts` | Une démo personnalisée par prospect : nom de l'entreprise, ville (bandeau d'accueil, adresse, pied de page), accroche, sous-titre, services, téléphone (carte, bouton WhatsApp), bandeau « Maquette préparée pour Marc, Plomberie Durand (Bordeaux) ». Métier reconnu en clair (« plombier » → artisan, « coiffure » → salon, « kiné » → santé…). Publiée aussitôt si le rôle le permet, sinon brouillon + note. Démo de 30 jours par défaut, non indexée, formulaires simulés, bouton « Je veux ce site ». L'e-mail du prospect est gardé comme référence privée (jamais dans la page). |
| MCP | `platform/mcp/server.ts` (v0.3.0) | `create_prospect_landings` (1 à 20 prospects par appel → `liveUrl` + `emailLine` à coller dans l'e-mail) ; `list_interests` (qui a cliqué « Je veux ce site ») ; `create_site` accepte `accessCode` et `prospectRef`. Consignes du serveur : accroche tirée de ce que l'on sait du prospect, jamais de chiffre ni d'avis inventé présenté comme réel. |
| Back-office | `/admin/prospection`, `POST /api/platform/prospects` | Coller une ligne par prospect (`Entreprise ; métier ; ville ; e-mail ; contact ; téléphone ; services séparés par /`, ou colonnes d'un tableur), durée et code d'accès communs → liste des pages en ligne, « Copier la phrase » par prospect, « Copier tout » (tableau Entreprise / E-mail / Page / Phrase pour un publipostage). |
| 10 sections (33 au total) | `registry.ts`, `SitePage.tsx` | Comparatif nous / ailleurs (✓ / ✗), frise chronologique, compte à rebours (offre, ouverture), appel à l'action avec photo, cartes de contact (téléphone, WhatsApp, e-mail, adresse, horaires), réseaux sociaux, bandeau défilant (plein ou lettres en contour), avant / après à curseur, mosaïque (bento), bouton WhatsApp flottant. Bandeau d'accueil « dégradé animé ». |
| Animations | `SitePage.tsx` | Entrée du bandeau d'accueil, apparition des blocs au défilement (`animation-timeline: view()`, ignorée par les navigateurs qui ne la gèrent pas), survol des cartes, pulsation WhatsApp. Tout est coupé si l'utilisateur a demandé moins d'animations. |
| Métiers | `platform/presets/index.ts` | Nouvelles sections utilisées : vitrine (défilant, comparatif), salon (réseaux, WhatsApp), immobilier (estimation avec photo), restaurant (frise, réseaux), coach (dégradé, compte à rebours), artisan (avant / après, comparatif, WhatsApp), santé (cartes de contact), agence (dégradé, défilant, mosaïque). |

## Utilisation depuis Claude ou ChatGPT

Connecteur MCP : `https://e-com-maker.vercel.app/api/mcp` (autorisation OAuth sur `/admin/oauth/authorize`, révocable
dans `/admin`). Exemple de demande : « Crée des landings pour ces 10 prospects (liste), accroche adaptée à chacun,
puis donne-moi le tableau entreprise / lien / phrase d'e-mail. »

## Vérifications (4/12/2026)

- `npm test` : 44 tests (dont : prospection MCP — personnalisation publiée, e-mail absent de la page, métier reconnu ;
  sans droit de publication → brouillon + note ; lecture seule → refus ; chaque modèle personnalisé reste valide).
- `npm run typecheck:platform`, `next build` : OK.
- En local : trois landings (plombier, agence, coach) créées puis affichées sur `/s/<slug>`, ordinateur et mobile
  (comparatif sans débordement, avant / après, mosaïque, compte à rebours, WhatsApp), aucune erreur de console.

## Limites

- Les contenus non personnalisés (avis, chiffres, photos) restent ceux du modèle : la page le dit dans le bandeau
  « Site de démonstration : contenus d'exemple ».
- Les services d'un prospect remplacent les titres des cartes ; descriptions et prix sont à compléter dans l'éditeur.
