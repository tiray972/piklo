# Lot 9 — Éditeur visuel (5 décembre 2026)

But : un éditeur « façon Shopify », rapide. On modifie les textes directement dans la page, on glisse les sections et
l'aperçu suit chaque frappe, sans attendre le serveur.

## Avant / après

| | Avant (lots 5 à 8) | Maintenant |
|---|---|---|
| Aperçu | iframe rendue par le serveur, rechargée en entier après chaque enregistrement (≈ 1 s après la frappe, plus le rendu) | canevas chargé **une seule fois** ; la page est rendue dans le navigateur à chaque modification |
| Textes | formulaires à gauche | clic sur un texte de la page → modifiable sur place (titres, sous-titres, boutons, cartes, FAQ, avis…) ; les formulaires restent à droite |
| Choisir une section | déplier une carte dans la liste | clic dans la page, ou dans l'arbre à gauche (le canevas défile jusqu'à elle) |
| Déplacer | poignée dans la liste, flèches | poignée ⠿ dans la page ou dans l'arbre, flèches de la barre d'outils, Alt + ↑ / ↓ |
| Ajouter | bibliothèque (fenêtre avec aperçu) | catalogue à glisser dans la page ou dans l'arbre, clic dans le catalogue, ou bibliothèque |
| Mise en page | 2 colonnes (formulaires, aperçu) | 3 colonnes : pages et sections · canevas · réglages |
| Réseau pendant l'édition | PUT du brouillon + rendu complet de la page (session Nexus, articles du blog) à chaque pause | PUT du brouillon seulement (enregistrement automatique, révision) |

## Comment ça marche

- `app/admin/sites/<id>/canevas` : page serveur lue une fois. Elle vérifie l'opérateur, lit le site, les articles du
  blog et les biens publiés en parallèle (une source qui ne répond pas n'empêche pas d'éditer), puis monte
  `platform/render/EditCanvas.tsx`.
- `EditCanvas` rend la page du brouillon avec le **vrai rendu public** (`SitePage`, mêmes composants, même feuille de
  style). Il échange par `postMessage` avec l'éditeur, en même origine uniquement. Le protocole est dans
  `platform/render/canvas-protocol.ts` :
  - l'éditeur envoie `state` (brouillon, page, section choisie, réduction) ;
  - le canevas répond `select`, `text`, `move`, `insert`, `action`, `nav`, `undo` et `redo`.
  
  Une poignée de main (`hello` → `ready`) couvre le cas où l'iframe se charge avant l'éditeur.
- Le canevas n'écrit rien. L'éditeur applique chaque geste à son brouillon (historique d'annulation, enregistrement
  automatique avec révision, validation par le serveur), puis renvoie l'état.
- Textes modifiables : en mode canevas, `SitePage` marque chaque texte simple avec `data-edit="<chemin>"`
  (`title`, `items.2.text`, `blocks.1.items.0.title`…). Le texte modifiable est le seul enfant de son élément : React
  le remet d'un bloc après la saisie, même si l'édition a modifié le DOM.
  - Pendant la saisie, le rendu est gelé pour que le curseur ne saute pas. Il reprend quand on appuie sur Entrée ou
    Échap, ou quand on clique ailleurs.
  - L'édition se fait en texte brut (`contenteditable="plaintext-only"`, collage sans mise en forme) : aucun HTML
    n'entre dans le brouillon.
  - Les textes longs mis en forme (« Texte et image », « Texte libre », blocs « texte » des sections personnalisées)
    restent dans le panneau de droite : leur mise en forme (`**gras**`, listes) n'est pas éditable sur place.
- `platform/core/view.ts` : `pageFor` et `formatPrice` sortis de `sites.ts` et `properties.ts`, qui importent
  `node:crypto`. Ils sont réexportés aux anciens endroits, sans changement pour le serveur.
- `platform/core/edit-path.ts` : `setPath` (écrit un texte à son chemin ; refuse les indices hors liste et
  `__proto__`) et `moveTo` (position d'insertion calculée par le canevas).
- Historique : la saisie est regroupée, une étape par pause de 700 ms. Chaque geste de structure (ajouter, déplacer,
  dupliquer, retirer, créer ou supprimer une page) a sa propre étape d'annulation.
- Les liens du menu et du pied de page ouvrent la page correspondante dans l'éditeur. Les autres liens, boutons et
  formulaires du canevas sont neutralisés.
- « Aperçu ↗ » ouvre l'ancien aperçu serveur (`/admin/sites/<id>/apercu/…`) en plein écran : c'est le brouillon
  **enregistré**, avec les agendas SimplyMeet désactivés comme avant.

## Vérifié

- Tests : `platform/core/lot9.test.tsx` (5 tests : chemins, déplacement, marquage `data-edit` absent du site public,
  fonctions partagées), 85 au total ; `npm run typecheck:platform` ; `npm run build` (éditeur 142 Ko, canevas 146 Ko au
  premier chargement).
- Navigateur, en local (faux Nexus), site immobilier de test, fenêtre 1440 × 900 :
  - texte du bandeau modifié dans la page ; le champ à droite et l'enregistrement automatique (PUT 200) suivent ;
  - sélection au clic, contour et barre d'outils, flèche « descendre » ;
  - section FAQ glissée du catalogue dans la page, avec la ligne d'insertion ; question de la FAQ modifiée sur place ;
  - déplacement dans l'arbre, ajout par clic dans le catalogue ;
  - vue mobile à 390 px (menu burger) ;
  - lien « L'agence » du menu → page de l'éditeur ;
  - tout annulé jusqu'à l'ordre d'origine.

## Limites

- En développement, React appelle deux fois les fonctions de mise à jour (mode strict). L'annulation peut alors
  demander deux clics pour un geste. Ce n'est pas le cas en production.
- Les sections qui ne rendent rien (ex. « Coordonnées en cartes » sans coordonnées) ne sont pas cliquables dans la
  page : on les choisit dans l'arbre.
- Le pied de page et l'en-tête (nom du site, coordonnées) se modifient dans le panneau de droite, pas sur place.
- Un champ vidé sur place peut faire disparaître son élément (ex. sous-titre) : on le remplit de nouveau à droite.
