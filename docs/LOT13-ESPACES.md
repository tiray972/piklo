# Lot 13 — Espaces client, agence et plateforme (temps 1)

5 décembre 2026. Suite du lot 12 ([LOT12-LIBRE-SERVICE.md](LOT12-LIBRE-SERVICE.md)). But : que Piklo fonctionne comme
plusieurs instances indépendantes, avec plusieurs agences, des clients en direct, et le moins de frustration possible.
Code : `platform/core/spaces.ts`, `platform/core/access.ts`, `platform/admin/SpacesPanels.tsx`. Tests :
`platform/core/spaces.test.ts` (10 tests).

## Le modèle

Chaque espace est un workspace Nexus. Les comptes, les membres et les rôles restent dans Nexus Core.

| Espace | Qui | Ce qu'il fait |
|---|---|---|
| Client | commerçant, indépendant | possède ses pages, paie, publie, garde tout s'il change d'agence |
| Agence | UGM et toute agence validée | démos, prospection, transfert aux clients, travail sur les pages de ses clients |
| Plateforme | workspaces de départ (`PIKLO_ALLOWED_WORKSPACES`) | prix, ouverture du libre-service, validation des agences (`/admin/plateforme`) |

Règles :

1. **Le client possède toujours ses pages**, même celles créées par une agence. Retirer l'agence ne met rien hors ligne.
2. **Le lien agence ↔ client se fait par client** (`piklo_links/{client}__{agence}`) : une permission (lecture,
   modification, publication) sur toutes ses pages. Le partage d'une page (`piklo_shares`) devient une exception :
   d'autres droits sur cette page, ou « aucun accès ».
3. **Le lien part des deux côtés.** Le client choisit son agence sur son tableau de bord (effet immédiat). Ou l'agence
   envoie une invitation, que le client accepte. Chacun coupe le lien quand il veut (« Retirer l'agence », « Ne plus
   suivre »). Couper le lien retire aussi les exceptions de cette agence.
4. **L'agence prépare, le client valide en un clic** : lien « Payer et publier » (`/admin/payer/<siteId>`).
5. **Celui qui paie valide** : aujourd'hui toujours le client. Paiements, domaines, CRM, pack et accès ne sont jamais
   ouverts à l'agence.
6. **Devenir agence se demande** depuis l'espace (« Vous êtes une agence ? ») et la plateforme accepte ou refuse.
   Une agence acceptée n'a pas accès aux réglages de la plateforme.

## Les trois parcours

- **En direct** (libre-service ouvert) : inscription, landing, paiement. Plus tard, « Faire appel à une agence » sur le
  tableau de bord.
- **Par une agence** : l'agence fait une démo, puis Réglages du site → « Transférer au client » (e-mail en rappel,
  droits gardés par l'agence) → lien `/admin/rejoindre/<jeton>` (copie ou e-mail prérempli, 14 jours, usage unique).
  Le client crée son compte (même libre-service fermé, grâce au jeton) ou se connecte, choisit son espace, accepte :
  - la page passe dans son espace : propriétaire = lui, brouillon privé (plus servie au public) jusqu'au paiement ;
  - la démo est close ; la fiche prospect reste dans l'invitation, côté agence ; la connexion au CRM de l'agence est
    retirée (le client relie le sien) ;
  - il arrive sur « Payer et publier » avec le prix.
  L'agence peut aussi inviter un client sans page (« Vos clients » → « Créer un lien d'invitation »).
- **Le client veut autre chose** : il change les droits, retire l'agence, en ajoute une autre ; ses pages ne bougent pas.

## Contrôles côté serveur

- `siteAccess` : page de son espace ; sinon exception de la page ; sinon lien du client avec cet espace ; sinon 404. Un
  « aucun accès » donne 404. L'opérateur de l'agence est délégué (espace du client, droits = rôle ∩ permission).
- Lien, invitations, acceptation, demande d'agence : propriétaire ou admin de l'espace (Nexus), jamais un assistant IA.
- Invitations : jeton aléatoire (192 bits), seul son hachage est stocké ; une invitation acceptée, annulée ou expirée
  ne sert plus ; un nouveau lien de transfert annule le précédent ; l'agence ne peut pas accepter dans son propre espace.
- Acceptation : l'espace du client est admis pour cette seule action même sans accès à Piklo (jamais celui de
  l'agence) ; le transfert vérifie dans la transaction que la page est toujours à l'agence, non archivée, sans client.
- Un client relié entre dans Piklo même libre-service fermé (`workspaceTierOf`) ; un inconnu reste dehors.
- Réglages et validation des agences : `canEditSettings` = admin ou propriétaire d'un workspace de la plateforme. Sans
  `PIKLO_ALLOWED_WORKSPACES` (installation locale), toute agence.

## Vérifié

- `npm test` : 119 tests (dont `spaces.test.ts`, 10 tests : isolation entre clients et entre agences, exceptions,
  retrait, transfert, invitations, demande d'agence), `npm run typecheck:platform` propre.
- Navigateur, local (`piklo-libre`, faux Nexus), libre-service FERMÉ (`/admin/inscription` en 404) :
  - l'agence crée une démo et un lien de transfert ;
  - le client ouvre le lien déconnecté, crée son compte (`@example.test`), accepte, arrive sur « Payer 49,00 € et
    publier » ; l'ancienne adresse `/s/plomberie-durand` répond 404 ;
  - son tableau de bord montre la page et « Votre agence : UGM Communication (Modifier et publier) » ;
  - côté agence : « Vos clients (1) », « Pages de vos clients » avec « Copier le lien Payer et publier », bloc « Le
    client valide et paie » sur la page de paiement ;
  - le client demande le statut agence ; la plateforme l'accepte, l'espace rejoint la liste des agences.
- Non vérifié : en production (connexion Nexus réelle), vrai paiement Stripe après un transfert.

## Limites

- Un agenda SimplyMeet relié à la démo appartient à l'agence. Depuis le 24/12/2026, le premier clic du client sur « Ouvrir mon
  agenda » recrée ces prestations dans son espace et relie son site (`platform/core/agenda.ts`).
- Les liens d'invitation ne sont pas envoyés par Piklo : l'agence les copie ou ouvre un e-mail prérempli.
- Le MCP de l'agence voit et modifie les pages de ses clients selon leurs droits depuis le 24/12/2026 ([fiche](features/marque-et-agence-ugm.md)).
- Facturation par l'agence (forfait, crédits) : pas encore ; le client paie toujours.

## Temps 2 (Nexus Core)

Les espaces agence et leurs sous-comptes clients deviennent la structure de Nexus Core, partagée par Piklo, le CRM et
le Mailer ; `piklo_links` sera remplacé par la relation tenue par Nexus.
