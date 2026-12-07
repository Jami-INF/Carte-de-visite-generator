# Générateurs pour l'impression

Deux outils 100 % côté client (zéro backend), déployés ensemble sur GitHub
Pages :

| Outil | Page | Sortie |
| --- | --- | --- |
| **Cartes de visite** | `/` | PDF vectoriel prêt à imprimer |
| **QR code 3D** | `/qr-3d/` | 3MF bicolore et STL prêts à trancher |

https://jami-inf.github.io/Carte-de-visite-generator/

> **Renommage prévu.** Le dépôt s'appelle encore `Carte-de-visite-generator`
> alors qu'il héberge désormais deux outils. Le code n'en dépend plus : le
> préfixe de GitHub Pages est déduit de `GITHUB_REPOSITORY` au moment du
> build (voir `vite.config.js`). Renommer le dépôt dans ses réglages GitHub
> suffit donc, sans toucher une ligne — seule l'URL publique change.

---

## 1. Générateur de cartes de visite

Formulaire, aperçu en temps réel, export **PDF vectoriel** prêt pour
l'impression.

### Contexte

Né d'un besoin concret : **imprimer mes propres cartes de visite chez moi, sur
du papier glacé standard**, sans passer par un imprimeur ni un service payant.

D'où l'accent mis sur :

- le **format « Planche A4 »**, 10 cartes bord à bord avec lignes de découpe ;
- un **PDF vectoriel** (texte net même après impression) ;
- des **dimensions strictes** au standard 85 × 55 mm.

### Formats

| Format | Dimensions | Usage |
|--------|-----------|-------|
| Maison | 85 × 55 mm net | impression personnelle |
| Pro | 91 × 61 mm | fond perdu 3 mm + traits de coupe |
| Planche A4 | 10 cartes 85 × 55 mm | impression maison en série |

### Templates

Minimaliste, Moderne, Élégant, Contraste, Bandeau, Bicolore, Ligne, Cadre.
Couleur d'accent libre, logo importable, QR code vCard ou lien web.

---

## 2. Générateur de QR code 3D

Transforme une adresse ou un réseau wifi en **modèle 3D imprimable**.

Cahier des charges complet : [docs/CDC-generateur-qr-3d.md](docs/CDC-generateur-qr-3d.md).

### Objets disponibles

| Objet | Particularité |
| --- | --- |
| Plaque | le modèle de base, à poser ou à coller |
| Porte-clés | languette percée |
| Aimant | logement pour aimant néodyme au dos |
| Chevalet | plaque + socle incliné, à imprimer à part |

### Deux rendus, un seul changement de filament

Un téléphone lit une **différence de luminosité**, pas un relief : un QR
monochrome ne se scanne pratiquement pas. Toute la géométrie est donc pensée
pour un tirage bicolore réalisable sur une Bambu A1 **sans AMS**, avec une
seule pause.

- **Gravé** (recommandé) — socle sombre, couche claire percée aux modules.
  Surface plane, modules protégés. Changement de filament à `épaisseur −
  profondeur`.
- **En relief** — plaque claire, modules sombres posés dessus. Changement à
  `épaisseur`.

L'outil calcule la **hauteur exacte et le numéro de couche** du changement, et
les met dans la fiche d'impression livrée avec les fichiers.

### Texte et logo

Deux bandes facultatives, au-dessus et au-dessous du code, reçoivent du
texte ou un logo.

L'un comme l'autre sont posés **dans la même couche de couleur que les
modules du QR, à la même altitude**. Le texte et le logo ne coûtent donc
aucun changement de filament supplémentaire : il n'y en a toujours qu'un
seul sur toute la pièce.

- **Texte** — quatre polices embarquées, taille et interlettrage réglables.
  Les polices sont converties en contours vectoriels, pas en image : le
  tracé est exact à n'importe quelle échelle.
- **Logo** — PNG, JPEG, WebP ou SVG. L'image est ramenée à deux niveaux
  (une buse ne fait pas de demi-teinte), vectorisée, puis simplifiée.
  Seuil, inversion et **épaississement des traits** sont réglables.

#### Le contrôle qui compte

À buse 0,4 mm, un trait plein de moins de **0,8 mm** — deux largeurs
d'extrusion — ne sort pas. L'outil rastérise le texte ou le logo et lui
applique une **ouverture morphologique** : tout ce qui disparaît était
trop fin. La proportion de surface perdue est affichée en avertissement,
avec ce qu'il faut faire (agrandir, changer de graisse, épaissir).

Ce contrôle mesure le dessin réel, pas une approximation : c'est pour ça
qu'il fonctionne aussi bien sur un logo importé que sur du texte.

Taille de corps minimale par police, mesurée sur le fût du « I » :

| Police | Fût | Taille minimale |
| --- | --- | --- |
| Archivo Black | 22,1 % du cadratin | 3,6 mm |
| Inter Gras | 14,9 % | 5,4 mm |
| Roboto Condensed Gras | 14,2 % | 5,6 mm |
| Inter | 9,3 % | 8,6 mm |

### Exports

- **3MF bicolore** — un fichier, deux objets, deux matériaux déjà affectés.
  3MF standard, lu tel quel par Bambu Studio et Orca.
- **STL** — par couleur (même origine, donc alignés) et fusionné.
- **Lot ZIP** — tout ce qui précède plus la fiche d'impression.

### Garde-fous

Avec une buse de 0,4 mm, un module isolé descendu sous **1,6 mm** ne s'imprime
pas proprement. L'outil affiche en permanence le côté de module et bloque
l'export sous ce seuil. Il signale aussi les contenus trop longs : une vCard
complète donnerait une plaque de 146 mm, autant encoder l'adresse d'une page
contact.

### Vie privée

La page porte une **CSP `connect-src 'none'`** : elle n'a pas le droit
d'émettre la moindre requête réseau. Ce n'est pas une promesse, c'est une
contrainte appliquée par le navigateur — ce qui compte quand l'outil manipule
des mots de passe wifi. Le mot de passe n'est d'ailleurs jamais enregistré
sans case cochée, ni mis dans l'URL.

Cette CSP ne s'applique qu'à `/qr-3d/` : le générateur de cartes charge ses
polices chez `fonts.gstatic.com`.

---

## Développement

```bash
npm install
npm run dev     # les deux pages : / et /qr-3d/
npm run build   # build de production (dist/)
npm test        # recette de la géométrie
```

Les polices embarquées sont générées une fois pour toutes et committées —
le build n'a besoin ni de Python ni de fontTools :

```bash
python3 scripts/preparer-polices.py
```

`npm test` vérifie la fermeture des maillages, l'exactitude de la
décomposition, les volumes, la structure du 3MF — et **décode un QR code
rastérisé depuis le maillage réellement produit**, ce qui est le seul moyen de
prouver que le code ne sort pas en miroir.

## Architecture

```
index.html              page cartes de visite
qr-3d/index.html        page QR 3D
src/
├── lib/qr/             PARTAGÉ : payloads (vCard, URL, wifi…) + matrice
├── pdf/                cartes de visite : document et templates react-pdf
├── components/         cartes de visite : formulaire et aperçu
└── qr3d/
    ├── geometry/       profils, extrusions, décomposition, modèles,
    │                   contrôle de finesse
    ├── text/           polices embarquées, contours de glyphes
    ├── image/          seuillage et vectorisation des logos
    ├── export/         STL, 3MF, lot ZIP, fiche d'impression
    └── components/     formulaire, zones, aperçus 3D et 2D, sorties
scripts/                recette automatisée, préparation des polices
docs/                   cahier des charges
```

Les deux applications ont leur propre point d'entrée : la page cartes de
visite ne charge rien de la 3D, et three.js reste en import dynamique côté QR.

### Pourquoi aucune bibliothèque de booléens 3D

Tout est exprimé comme un **empilement d'extrusions de profils 2D**. Les
modules du QR sont une grille de carrés, fusionnés en rectangles ; la plaque,
les trous et les poches sont des profils triangulés par `earcut`. Résultat :
des solides fermés construits directement, sans CSG, sans WASM, et sans
réparation côté trancheur.

## Droits

La géométrie est générée par notre propre code : les fichiers produits ne
dépendent d'aucun modèle tiers.

Les polices embarquées sont sous **SIL Open Font License 1.1** (Inter,
Archivo Black) ou **Apache 2.0** (Roboto Condensed). Ces licences
autorisent l'incorporation dans un logiciel, et un objet imprimé portant
des lettres n'est pas une œuvre dérivée de la police : rien n'empêche donc
de vendre ce qui sort de l'outil. Un logo importé, lui, reste sous les
droits de celui qui le détient — l'outil n'en dit rien.

« QR Code » est une marque déposée de Denso Wave ; la norme ISO/IEC 18004
est libre d'implémentation.
