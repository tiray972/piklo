# Grille commerciale UGM Communication et Piklo

Version du 24 décembre 2026, fournie par l'utilisateur (17/12, puis landing sans frais de départ le 24/12 : 279 € était trop
cher pour les nail artists et salons, qui peuvent faire leur site avec l'IA). C'est la référence des prix pour les parcours de paiement
(voir AMELIORATIONS.md, PIK-21). Montants hors taxes pour UGM ; Piklo : 19, 39 et 69 € par mois sans TVA ajoutée, sous
réserve du régime fiscal applicable (ne pas affirmer l'éligibilité à la franchise de TVA sans confirmation).

## Piklo en direct (le client gère son site en autonomie)

Prix par site et par mois, sans frais de création. Une seule formule par site.

| Formule | Mensualité | Contenu |
|---|---|---|
| Piklo Site | 19 € | Site hébergé, modèle métier, éditeur par sections, formulaire, domaine, blog manuel (aucun article IA) |
| Piklo Site + IA | 39 € | Site + jusqu'à 2 articles IA par mois |
| Piklo Studio | 69 € | Site + jusqu'à 6 articles IA par mois au total |

Les trois prix existent dans Stripe (circuit d'abonnement nexus-core, `PIKLO_PRICE_SITE/IA/STUDIO` ; réel seulement
avec `PIKLO_LIVE=1` : `docs/PIKLO-NEXUS-STUDIO.md`). Payables en ligne aujourd'hui : les trois formules Piklo, la
landing UGM et le site vitrine UGM (catalogue `platform/core/offers.ts`, identique à nexus-core). Le reste : sur devis. Vérifier que la formule est ouverte et ses fonctions actives avant
de proposer un paiement. Pas de visuels IA, de relecture humaine ni de résultat commercial promis.

### Applications comprises (24/12/2026)

Agenda en ligne dans toutes les offres payables en ligne ; CRM à partir de Piklo Site + IA ; newsletters avec Piklo Studio
(confirmé le 24/12/2026).
À trancher : l'agenda est aussi vendu plus bas en option « réservation intégrée » (99 € + 9 €/mois).

## UGM Communication (prestations gérées)

Mise en place facturée une fois ; le premier mois inclut la première mensualité ; packs avec site = hébergement compris.

| Prestation | Mise en place | Mensualité | Premier mois | 12 mois |
|---|---|---|---|---|
| Landing page sur modèle (accueil, avec ou sans page de contact ou de rendez-vous) | 0 € | 29 € | 29 € | 348 € |
| Site vitrine jusqu'à 5 pages | 590 € | 29 € | 619 € | 938 € |
| Site + SEO | dès 790 € | 149 € | dès 939 € | dès 2 578 € |
| Site + Ads | dès 790 € | 290 € | dès 1 080 € | dès 4 270 € |
| Automatisation + CRM | dès 690 € | 49 € | dès 739 € | dès 1 278 € |
| Agent IA sur un canal | dès 890 € | 149 € | dès 1 039 € | dès 2 678 € |

Options : module blog 99 € + 9 €/mois ; 2 articles par mois 79 €/mois ; blog + 2 articles 99 € + 88 €/mois ;
réservation intégrée 99 € + 9 €/mois ; e-mailing et automatisation simple 149 € + 29 €/mois ; rédaction d'une landing
150 à 250 € ; seconde langue sur une page (traductions fournies) 180 €.

## Règles à respecter dans tout parcours de paiement

- Ne jamais additionner un abonnement Piklo à une prestation UGM qui comprend déjà la technologie et l'hébergement.
- Ne pas ajouter les 29 €/mois d'hébergement aux packs Site + SEO ou Site + Ads ; ne pas ajouter le prix d'une landing
  standard à un pack qui la comprend.
- Toujours séparer mise en place et mensualités, budget publicitaire et honoraires, installation du blog et rédaction.
- Garder « dès » pour les prix de départ ; aucun engagement, remise ou tarif unitaire inventé ; « sur devis » pour ce
  qui n'est pas listé (e-commerce, plus de 5 pages, traduction professionnelle, identité visuelle, etc.).
- Domaine, budget publicitaire, licences, messagerie payante, consommations IA externes et frais de paiement : à part.
- Jamais les anciens tarifs (estimateur, landing à 249 € ou 279 €, pilotes) ni les coûts internes Piklo ↔ UGM.
- Devis personnalisé : https://www.ugm-communication.com/estimation
