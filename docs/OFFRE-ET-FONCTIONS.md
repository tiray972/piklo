# Piklo dans l'offre UGM : ce qui existe, ce qui manque, ce qu'on vend (4 décembre 2026)

Document de décision : rien n'est lancé tant que les lots ne sont pas choisis. **Lot 7 fait** (A1, A2, B1, B3 en
partie, C1, C2, C3, C5, C6, D1, E2 : voir [LOT7-SITE-BUILDER.md](LOT7-SITE-BUILDER.md)). **Lot 8 fait** (E1, D3, C4, F1 :
voir [LOT8-SUITE-BRANCHEE.md](LOT8-SUITE-BRANCHEE.md)). Priorités : **P1** indispensable pour
vendre un « vrai » site, **P2** différenciant, **P3** plus tard. Effort : **S** (quelques heures), **M** (1–2 jours),
**L** (plusieurs jours).

## 1. Ce que le groupe a déjà (toutes briques confondues)

| Brique | Ce qu'elle fait aujourd'hui | Où |
|---|---|---|
| **Piklo** | Sites par métier (8 modèles, 36 sections), éditeur par sections, publication, démos → site actif, landings de démarchage en lot, blog, demande de rendez-vous, demandes → CRM, accès IA (39 outils MCP), archiver / restaurer / supprimer / dupliquer, domaines propres, images, pages légales, SEO | `microsaas/piklo` |
| **CRM Nexus** | Contacts, pipeline et étapes, scoring, tâches et rappels, inbox e-mail + WhatsApp (webhooks des fournisseurs réels à brancher), automatisations multi-canal (if/else, attentes, déclencheurs planifiés), formulaires publics de capture, Meta Lead Ads (application Meta à créer), notifications push (clés VAPID à poser), rôles, MCP | `microsaas/nexus-core` + `microsaas/CRM` |
| **Mailer** | Campagnes, suivi, quotas, liste de suppression, sur les contacts du CRM (lien de désinscription encore à faire : MAILER-05) | `microsaas/Mailer` |
| **SimplyMeet** | Vrais créneaux (fixes ou flexibles), page publique de réservation, paiement Stripe Connect (charges directes), e-mails de confirmation, Google Agenda | `microsaas/SimplyMeet` (données dans Nexus) |
| **Moteurs de site** | Blog SEO + MCP, annonces immobilières, boutique Stripe, hub de contenu | `plugins/*` (sites Gustave) |
| **Contenu** | Vidéos mascotte, montage de rushes, articles, publication réseaux, rapport mensuel | `outils/atelier-video`, `outils/gustave-studio` |
| **Facturation** | Droits par workspace prévus (essai 14 j, interne, actif) ; blocage pas encore branché | `nexus-core/src/lib/billing` |

Le site gustave.group présente les quatre activités immobilières du groupe (Immo, Rent, Snagging, Expat), **pas l'offre
logicielle UGM** : aucune page ne la décrit aujourd'hui. Le document de référence est
`nexus-core/NEXUS_NORTHSTAR.md` (suite « boss de l'automatisation », rivale de GoHighLevel). Sa phase 5 « Funnels /
landing / formulaires » est marquée ❌ : **Piklo est cette phase**, il faut le brancher comme tel.

## 2. Ce qui manque pour un bon site builder

### A. Gérer les sites

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| A1 | Dupliquer un site (modèle maison, nouveau client à partir d'un existant) | P1 | S | |
| A2 | Renommer et changer l'adresse `/s/<slug>` | P1 | S | |
| A3 | Mettre en pause (hors ligne sans archiver), prolonger une démo, code d'accès d'une démo | P2 | S | statut `paused` déjà prévu |
| A4 | Historique des versions publiées et retour à une version | P2 | M | |
| A5 | Recherche, filtres (démo / actif / métier) et vignettes dans le tableau de bord | P2 | S | |

### B. Noms de domaine

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| B1 | **Domaine propre du client** (`www.salon-iris.fr`) : saisi dans l'admin, ajouté au projet Vercel par l'API, enregistrements DNS affichés, vérification et HTTPS automatiques, domaine principal + redirections | P1 | M | Le routage par nom d'hôte existe déjà ; il faut un jeton Vercel (`VERCEL_TOKEN`) côté serveur |
| B2 | Domaine joker de la plateforme (`<client>.<domaine-ugm>`) | P2 | S | Décision et achat de ton côté (sujet reporté) |
| B3 | Outils MCP pour les domaines (état, instructions DNS) | P2 | S | |

### C. Contenu, médias, données

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| C1 | **Téléverser des images** (logo, photos, vitrines) avec bibliothèque média et compression | P1 | M | Aujourd'hui liens https seulement |
| C2 | **Demandes reçues** dans l'admin : liste, statut, renvoi au CRM | P1 | S | Fonctions déjà écrites, pas d'écran |
| C3 | **Connexion CRM automatique** au workspace Nexus de l'opérateur (aujourd'hui clé à coller, sans écran) | P1 | S | |
| C4 | **Gestion des biens** (agences immobilières) dans l'admin et par MCP | P1 | M | Fonctions déjà écrites, pas d'écran |
| C5 | Logo, favicon, menu et pied de page personnalisables | P1 | S | |
| C6 | Pages légales générées (mentions légales, confidentialité, cookies) à partir des coordonnées | P1 | S | Obligatoire en France |
| C7 | Formulaires à champs libres (devis, candidature…) | P2 | M | |
| C8 | Multilingue | P3 | L | |

### D. Référencement et suivi

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| D1 | Titre et description par page, image de partage, `sitemap.xml`, `robots.txt`, données structurées (LocalBusiness) | P1 | S | Démos toujours non indexées |
| D2 | Statistiques de visites par site (pages vues, sources, demandes) | P2 | M | |
| D3 | **Suivi des landings de démarchage** : savoir quand le prospect ouvre sa démo, clique « Je veux ce site » → notification et tâche dans le CRM | P1 | S | Très utile pour relancer au bon moment |

### E. Conversion et modules (relier la suite)

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| E1 | **Rendez-vous fermes SimplyMeet** : la section rendez-vous affiche les vrais créneaux du service SimplyMeet du workspace, réservation confirmée, acompte Stripe possible | P1 | M | Remplace la « demande à confirmer » quand le module Réservations est actif |
| E2 | Bouton WhatsApp flottant et appel en un clic | P1 | S | |
| E3 | Newsletter reliée au Mailer (liste, désinscription) | P2 | S | |
| E4 | Boutique (produits, Stripe Connect) via le moteur e-commerce | P2 | L | |
| E5 | Avis Google affichés automatiquement | P3 | M | |
| E6 | Bandeau promo / pop-up | P3 | S | |

### F. Vendre et livrer l'offre

| ID | Fonction | Prio | Effort | Note |
|---|---|---|---|---|
| F1 | **Pack métier en un clic** : site + pipeline CRM + automatisations (bienvenue, relance, rappel de rendez-vous) + agenda SimplyMeet, créés ensemble pour un nouveau client | P1 | L | = phase 7 « snapshots » de Nexus |
| F2 | Espace client : le client se connecte et modifie son site lui-même, avec des droits limités | P2 | M | Aujourd'hui seul UGM gère (mode agence) |
| F3 | Formules et paiement (Stripe Billing, droits Nexus déjà prévus) | P2 | M | |
| F4 | E-mail de démarchage envoyé depuis le Mailer avec la landing jointe, suivi des ouvertures | P2 | M | |

## 3. Offre UGM proposée (à valider, prix à fixer par toi)

| Formule | Contenu | Briques |
|---|---|---|
| **Présence** | Site par métier, domaine propre, blog, formulaires et demandes de rendez-vous vers un CRM simple, mises à jour par l'IA | Piklo + CRM (contacts) |
| **Clients** | Présence + CRM complet (pipeline, inbox WhatsApp / e-mail, tâches), vrais rendez-vous avec acompte, newsletter | + SimplyMeet + Mailer |
| **Automatisation** (« boss de l'automatisation ») | Clients + automatisations sur mesure (relances, séquences, Meta Lead Ads), contenus (articles, vidéos mascotte, réseaux), reporting mensuel | + hub de contenu + atelier vidéo |

Argument de vente : la **landing de démarchage** (« voici le site que vous pourriez avoir »), déjà prête quand on
contacte le prospect, avec ses vrais rendez-vous et son CRM branchés dès la signature (pack F1).

## 4. Ordre proposé

1. ✅ **Lot 7, vrai site builder** : B1 domaines, C1 images, C2 + C3 demandes et CRM, C5 + C6 identité et pages légales,
   D1 SEO, A1 + A2 dupliquer et renommer, E2 WhatsApp.
2. ✅ **Lot 8, la suite branchée** : E1 SimplyMeet, D3 suivi des landings, C4 biens, F1 pack métier.
3. **Lot 9, le SaaS** : F2 espace client, F3 formules et paiement, D2 statistiques, E3 newsletter, E4 boutique.
