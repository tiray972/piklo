# Piklo et Nexus Core · Recette isolée

Ce lot est limité au mode test. Un paiement de test déverrouille un vrai rendu dans l’environnement de recette. Utiliser des données fictives, des domaines de recette et des bases Firebase séparées. Ne jamais ouvrir cette version aux clients payants. Ne pas remplacer les clés des réservations SimplyMeet en production.

## Ce que voit le client

1. Dans un espace Nexus de libre-service, ouvrir /admin/nouveau, choisir un modèle, une vitrine ou une boutique et renseigner l’activité. L’option IA transmet le nom et le descriptif à OpenAI. Elle remplit le titre et l’introduction du bandeau et la description SEO. Tous les autres blocs restent éditables et peuvent contenir des exemples à remplacer.
2. Enregistrer et vérifier le brouillon privé. Remplacer les avis, prix, horaires, images et mentions de démonstration. Sélectionner la formule par site. Les montants simulés sont 19, 39 et 69 € par mois. La publication attend un abonnement actif avec facture payée. Une modification du brouillon entre commande et confirmation impose une publication manuelle depuis l’éditeur.
3. Depuis le studio, activer le blog natif puis republier la navigation. Les articles manuels et le MCP restent disponibles. Les formules IA et Studio permettent deux et six textes par mois civil UTC. Le calendrier consomme la liste de sujets fournie. Le choix de publication automatique est explicite. Le dernier jeu de variantes publicitaires est visible dans le studio. Aucune campagne n’est lancée.
4. En boutique, associer le compte Connect du workspace marchand, ajouter une référence et tester un achat unitaire. Le catalogue est mis à jour immédiatement. Prix et bénéficiaire sont résolus sur serveur. Le compte Connect est commun aux sites du même workspace. Utiliser un workspace distinct par entreprise marchande.

## Paramètres de recette

- Les deux applications partagent PIKLO_BRIDGE_SECRET, valeur aléatoire dédiée de 32 octets minimum, et PIKLO_APP_ORIGIN, origine HTTPS fixe de Piklo. Réserver ces valeurs aux serveurs.
- Côté Nexus, utiliser STRIPE_SECRET_KEY de test et trois prix Stripe récurrents en EUR, mensuels, sans quantité variable. PIKLO_PRICE_SITE = identifiant du prix à 1 900 centimes, PIKLO_PRICE_IA à 3 900, PIKLO_PRICE_STUDIO à 6 900. Le portail client Stripe de test doit gérer ces trois prix, la carte et la résiliation. La facturation CRM et son essai gratuit restent indépendants.
- Le webhook de plateforme /api/stripe/webhook utilise STRIPE_WEBHOOK_SECRET. Activer customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid et invoice.payment_failed. Conserver les événements de réservation existants. Pour les comptes connectés, ajouter un endpoint distinct /api/piklo/connect-events avec PIKLO_CONNECT_WEBHOOK_SECRET et les événements checkout.session.completed et checkout.session.async_payment_succeeded. Les deux endpoints doivent être accessibles depuis Stripe.
- Côté Piklo, conserver les paramètres Nexus et Firestore du lot 12 pour un environnement isolé. Définir NEXUS_API_URL avec l’origine HTTPS de Nexus, PIKLO_NEXUS_PAYMENTS=1 (ancien nom PIKLO_NEXUS_TEST=1, toujours accepté) et PIKLO_SELF_SERVE=1. Vérifier les réglages de plateforme qui peuvent prendre le dessus. L’ancien paiement ponctuel et le paiement du domaine restent distincts.
- Rédaction facultative avec PIKLO_OPENAI_KEY et PIKLO_OPENAI_MODEL compatible Chat Completions, sortie JSON et max_completion_tokens. Les appels IA peuvent être facturés même en test. Définir CRON_SECRET aléatoire de 32 caractères minimum. Le cron Vercel appelle /api/platform/editorial à 07 h 15 UTC, cinq sujets maximum par exécution, avec reprise des échéances dépassées dans Firestore. Les crons Vercel ne tournent pas automatiquement sur une preview. En préproduction, utiliser un ordonnanceur de test avec Authorization Bearer et vérifier séparément son exécution.
- Fusionner l’index de docs/PIKLO-INDEXES.json avec les index existants du projet Piklo. En attendant l’index, la liste publique garde son ancien tri local sur 300 articles maximum. Les articles restent dans piklo_sites/{siteId}/articles et les commandes dans la sous-collection sales. Le Hub Gustave ne fournit aucune donnée à ce circuit.

## Offres et formule fixée par l’agence (17/12/2026)

Le catalogue des offres payables est commun aux deux applications : `platform/core/offers.ts` (Piklo, affichage) et
`PIKLO_OFFERS` dans `src/lib/piklo.ts` (nexus-core, seul à fixer les montants facturés). Grille : `docs/TARIFS.md`.
- Formules Piklo 19/39/69 €/mois : prix Stripe fixés par `PIKLO_PRICE_*`, au choix du client par défaut.
- Offres UGM « Landing page » (29 €/mois, sans mise en place) et « Site vitrine » (590 € + 29 €/mois) : abonnement mensuel ; pour le
  site vitrine, la première facture comprend la mise en place ; montants du catalogue, sans prix Stripe à créer.
- L’agence fixe la formule d’un site (« Formule que le client paiera », bloc du lien de la démo ; action `offer` de
  `/api/platform/sites/<id>`, agences seulement). Elle suit la page au transfert ; le client ne peut payer qu’elle (refus
  serveur sinon). Changement impossible une fois payé.

## Passage aux vrais paiements

Nexus Core encaisse tout (Piklo n’a pas besoin de ses propres clés Stripe pour ce circuit). Côté nexus-core : clé
`sk_live_`, prix `PIKLO_PRICE_*` créés en mode réel, webhook réel, puis `PIKLO_LIVE=1` ; sans cette variable, clés,
prix et abonnements réels sont refusés. Côté Piklo : `PIKLO_LIVE=1` retire la mention « Mode test » de l’écran. La
boutique (Connect) reste limitée aux comptes de test. Fiscalité (TVA), impayés et remboursements : à décider avant.

## Avant toute ouverture réelle

Tester avec deux entreprises, une agence et un marchand Connect de test. Vérifier les refus inter-espaces, le retour sans webhook, les événements rejoués, le changement de formule, la résiliation et les impayés. Contrôler la réception de commande par le bon marchand. L’application n’accepte que des clés Stripe de test sur ce nouveau circuit. L’ouverture réelle nécessite une évolution dédiée après recette, avec politique d’impayés et de fiscalité, rapprochement Stripe et traitement des remboursements.

La boutique pilote ne gère ni panier multiple, ni stock, ni frais de port, ni expédition. Le blog IA ne produit pas d’images. La file s’arrête après le dernier sujet. L’IA ne contrôle pas les faits et les exemples des modèles ne sont pas des données client. La connexion MCP utilise les droits de l’espace Nexus autorisé, qui peut comprendre plusieurs sites.

Références techniques · [Stripe et abonnements](https://docs.stripe.com/billing/subscriptions/webhooks) · [Paiements directs](https://docs.stripe.com/connect/direct-charges) · [Webhooks Connect](https://docs.stripe.com/connect/webhooks).
