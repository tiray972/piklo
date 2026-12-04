# Lot 5 — Constructeur : présentation des sections, sections personnalisées, bibliothèque, MCP (4 décembre 2026)

Tranche 1 : grille de cartes → section personnalisée → mêmes opérations dans l'éditeur et par le MCP → aperçu du
brouillon identique au site public après publication. Constructeur par sections (type Shopify), pas de canevas libre.

## Fait

| Chantier | Où | Résumé |
|---|---|---|
| Présentation d'une section | `platform/core/style.ts` | Valeurs fermées validées (zod). **Rapides** : largeur, alignement, espacement, palette. **Avancées** : colonnes 1–4, taille des cartes, format des cartes, coins, bordure, ombre, marge intérieure, format des images, style des boutons. **Mobile** (seulement ce qui change vraiment le rendu) : colonnes 1–2, alignement, espacement. Ordre de priorité : thème du site → variante de la section → réglage de la section. Rendu par classes `pk-*` et variables CSS sur la racine de la section ; une page sans réglage s'affiche exactement comme avant (valeurs historiques en repli). |
| Grille de cartes | section `cards` | Variantes grille, compacte, vitrine (images carrées, ombre douce), liste ; filtres par étiquette facultatifs ; 1 à 24 cartes (titre, texte, image, icône, étiquette, lien). |
| Section personnalisée | section `custom` | Mise en page empilée / centrée / deux colonnes + blocs connus : titre, texte, image, bouton, grille de cartes, liste, séparateur (1 à 20). Aucun HTML, CSS ni script : tout est revalidé et échappé côté serveur. |
| Bibliothèque du site | `platform/core/library.ts` | Section enregistrée = `lib_…` stable + version. Une instance insérée est une copie qui garde `ref { id, version }`. « Mettre à jour le modèle » = version + 1 sans toucher aux pages (badge « vN disponible ») ; « Créer une copie » = nouveau modèle ; « Mettre à jour les instances » recopie la dernière version dans le **brouillon** seulement. 60 modèles au plus par site. |
| Concurrence | `sites.ts` (`editDraftRev`, `draftRev`) | Chaque écriture du brouillon incrémente une révision ; une révision périmée renvoie 409 « Le brouillon a été modifié ailleurs… » (éditeur : bouton « Recharger »). |
| Éditeur | `platform/admin/SiteEditor.tsx`, `StylePanel.tsx`, `LibraryPicker.tsx`, `BlocksEditor.tsx` | Bibliothèque en 6 familles + « Mes sections », recherche, aperçu réel aux couleurs du site avant insertion (badge « Exemple »). Sections repliables, onglets Contenu / Présentation, « Auto (valeur héritée) », « Revenir au style par défaut ». Dupliquer, ↑↓, glisser-déposer (poignée ⠿), Alt+↑/↓, Annuler / Rétablir (Ctrl/Cmd+Z). Enregistrement automatique du brouillon. Aperçu ordinateur (1280 px réduit) / mobile (390 px). |
| MCP | `platform/mcp/server.ts` (v0.4.0, 26 outils) | Lecture : `list_sections`, `describe_section` (réglages, valeurs permises, défauts), `list_library` (avec instances), `get_preview_link`. Écriture (brouillon) : `update_section_style` (patch : seules les clés données changent, `null` = revenir à l'hérité, renvoie `changes` avant/après), `duplicate_section`, `create_custom_section` (+ `saveAs`), `save_section_to_library`, `insert_library_section`, `update_library_section` (`version` ou `copie`), `apply_library_update`. `update_section`, `add_section`, `update_theme` acceptent ou renvoient la présentation et le diff. Publication : toujours `publish_site`, à part. |
| API | `…/library`, `…/library/<id>`, `…/draft` (rev) | Même code que le MCP ; workspace, site et droits vérifiés à chaque appel. |

## Recette

**Éditeur** (`/admin/sites/<id>`) : « + Ajouter une section » → rechercher « cartes » → « Grille de cartes » → aperçu →
« Insérer sur la page » → onglet **Présentation** → Réglages avancés : Colonnes **3**, Coins **Arrondis**, Ombre
**Douce** → Sur mobile : Colonnes **1** → « Brouillon enregistré, pas encore en ligne » → **Publier**.
Facultatif : « Enregistrer dans la bibliothèque » → nom « Services premium ».

**Claude** (connecteur `https://e-com-maker.vercel.app/api/mcp`) : « Sur la page d'accueil de Studio Nova, mets les
cartes en trois colonnes sur ordinateur et une sur mobile, adoucis les angles et ajoute une ombre légère. » →
`list_sections` / `get_site` → `update_section_style { columns: 3, mobile: { columns: 1 }, corners: "arrondi",
shadow: "douce" }` → diff + lien d'aperçu → `publish_site` seulement après accord.

## Vérifications (4/12/2026)

- `npm test` : 55 tests. Notamment : page ancienne sans attribut de style, carte voisine inchangée, priorité
  thème → variante → instance, blocs échappés, bibliothèque version / copie / application (public inchangé avant
  publication), exemple exact de la demande par le MCP (public inchangé jusqu'à `publish_site`), refus d'agir sur le
  site d'un autre workspace (Salon ABC ne touche pas à la bibliothèque de l'autre), révision périmée → conflit.
- `npm run typecheck:platform`, `next build` : OK.
- En local (site de démo) : insertion depuis la bibliothèque, réglages, duplication, annulation, Alt+↑, enregistrement
  « Services premium » v1, publication ; `/s/<slug>` public = aperçu du brouillon (3 colonnes, rayon 12 px, même
  ombre ; 1 colonne de 346 px sur mobile). Appel MCP HTTP `update_section_style` : diff exact, public inchangé.

## Limites et tranches suivantes

- Accès : mode agence actif depuis le 4/12/2026 — `PIKLO_ALLOWED_WORKSPACES` = workspace Nexus UGM (confirmé par
  l'utilisateur, celui du site DJOHER), en Production sur Vercel. Les autres workspaces n'ouvrent ni le back-office ni le
  MCP ; les sites publics `/s/…` ne changent pas.
- Sections restantes (variantes plutôt que doublons) : avis en carrousel, tarifs comparés, prestations / menu par
  catégorie, image + texte alterné, sélection de biens / produits lue dans le module du site, liste d'articles,
  rendez-vous intégré seulement si un vrai module existe.
- Le glisser-déposer réordonne les sections, pas les blocs d'une section personnalisée (↑↓).
