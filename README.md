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

Le parcours se déroule en trois étapes : choisir un style, personnaliser les
informations, puis ajuster et exporter. Le style, les couleurs, le logo et les
informations restent modifiables depuis la dernière étape. La planche A4 est proposée par défaut
pour une nouvelle carte ; les anciens projets conservent leur format.
Les champs ne s’effacent jamais au clic. Les adresses invalides sont signalées
près des champs et empêchent de télécharger un PDF trompeur.
Les TTF Roboto et PT Serif sont livrés avec le site : aucun service de polices
externe n’est appelé. Un seul PDF alimente l’aperçu et le téléchargement ; le
lien « Ouvrir l’aperçu » permet aussi de l’ouvrir dans le lecteur du navigateur.

---

## 2. Atelier QR 3D

[Revue du code, corrections et limites](docs/REVUE-2026-12-07.md).

Un outil de préparation pour des **objets imprimés à la commande** :
présentoirs d’avis ou de menu, plaques wifi, signalétique murale et créations
libres. [Gamme, usages, estimations et prix proposés](docs/GAMME-QR3D.md).

### Parcours de préparation

1. **Choisir l’objet** : présentoir sur socle, plaque murale, plaque aimantée,
   plaque libre ou porte-clés. Un usage facultatif prépare le contenu de départ.
2. **Ajouter le contenu** : type de QR, destination, texte, police et logo.
3. **Ajuster et exporter** : objet, taille, finition et couleurs restent
   directement modifiables autour de l’aperçu. Le contenu se modifie sur place.

Les dimensions communes, les textes, le logo et les couleurs sont conservés
lors d’un changement d’objet. Les fixations propres au nouveau support sont
initialisées ; si une plaque aimantée demande plus d’épaisseur, l’adaptation est
signalée. Un raccourci d’usage remplace les valeurs de démonstration et conserve
le contenu personnalisé ainsi que l’objet choisi.

La finition et les couleurs appartiennent à l’aspect ; la bordure et les
arrondis disposent de leurs propres détails. L’épaisseur et les accessoires
restent près du choix d’objet. Seuls les paramètres de tranchage et de QR
techniques sont regroupés dans « Réglages de fabrication ».

Sur ordinateur, l’aperçu accompagne la création. Sur mobile, « Aperçu » ouvre
une fenêtre pendant la saisie sans changer d’étape. La dernière page présente
la vérification du QR avant le panneau de téléchargement ; la barre fixe
télécharge réellement le dossier. Pour les liens, l’adresse est affichée et peut
être ouverte ou copiée, y compris depuis le téléphone utilisé pour créer le QR.

Les champs incomplets n’affichent pas d’erreur avant interaction ou tentative
de continuation. L’export attend toujours un modèle à jour. Pendant un calcul,
le dernier modèle reste affiché avec un libellé explicite ; les changements de
couleur ne réinitialisent pas la caméra. « Recentrer » ajuste le cadrage.

Une référence nomme les fichiers de chaque commande. Les projets se
sauvegardent dans le navigateur et s’exportent en JSON pour être repris ou
réimprimés. Les exemples utilisent des données fictives, à remplacer avant
fabrication d’une commande.

Les textes de décoration sont limités à 120 caractères par zone, avec
conservation des retours à la ligne et du choix de taille automatique ou
manuelle. Les projets QR 3D acceptent jusqu’à 8 Mo, pour permettre de reprendre
les deux images de 2 Mo encodées en base64. Les cartes ont leur propre format
de projet JSON, limité à 4 Mo ; les formats ne sont pas interchangeables.

### Projets et historique communs aux deux outils

- **Mes projets** conserve plusieurs copies nommées dans IndexedDB sur cet
  appareil. Chaque outil affiche ses propres créations ; ouvrir et dupliquer
  une copie ne remplace pas les autres.
- Le **brouillon** courant continue de se sauvegarder automatiquement dans
  localStorage. Un échec de sauvegarde est visible ; les fichiers JSON restent
  utilisables pour transférer ou conserver les créations ailleurs.
- **Annuler / Rétablir** conserve jusqu’à 30 actions pendant la session. Les
  frappes rapprochées dans un même champ sont regroupées. L’historique n’est
  pas restauré au rechargement.
- **Fichier** regroupe l’import, l’export d’une copie et une nouvelle création.
  Une copie enregistrée dans « Mes projets » est un instantané : pour garder
  une nouvelle version, enregistrer une nouvelle copie.
- Les étapes utilisent l’historique du navigateur : Précédent et Suivant
  retrouvent l’étape et sa saisie. Le titre de la page et le focus suivent
  l’étape courante. L’aperçu rapide revient au formulaire à sa fermeture.

L’exclusion du mot de passe wifi par défaut s’applique aussi à la bibliothèque.
Supprimer les données du navigateur efface les brouillons et les projets locaux.

### Modèles

| Objet | Forme et usage |
| --- | --- |
| Plaque libre | Coins arrondis, bordure réglable, fixation libre |
| Présentoir sur socle | Plaque remplaçable, socle à rampes incliné vers l’arrière, zone d’insertion hors du QR |
| Plaque aimantée | Un ou deux logements, avec jeu diamétral et fond minimum vérifiés |
| Plaque murale | Deux trous séparés du champ QR et des textes |
| Porte-clés | Languette arrondie et percée ; contenu court conseillé |

La largeur peut rester fixe quand le contenu change. La taille des modules
est recalculée ; l’export est bloqué sous 1,6 mm. Les dimensions complètes
restent limitées à 240 mm pour conserver une marge sur le plateau A1.

### Finition et impression

- **Gravé** : fond sombre puis face claire, avec QR et texte en creux.
- **Relief** : plaque claire puis modules, texte et bordure sombres en saillie.
- Un seul changement de bobine pour la plaque, avec ou sans AMS. Le socle
  s’imprime séparément dans une couleur.
- La hauteur de la première couche intervient dans le calcul. La notice
  distingue le dernier Z de la base de la couche avant laquelle changer.
- La signature **« Jami »** est gravée au dos, désactivable, environ 14 × 4 mm.
  Le libellé est centralisé dans `src/qr3d/lib/signature.js`.

Quatre polices embarquées et deux zones de texte ou de logo restent
personnalisables. Les caractères absents de la police, les traits trop fins,
les débordements, les poches trop profondes et les dimensions incohérentes
empêchent un export présenté comme prêt à fabriquer.

### Fichiers

Le ZIP contient :

- un **3MF de la plaque**, avec deux couleurs et un assemblage qui conserve leur alignement ;
- les **STL par couleur**, de même origine ;
- un **STL complet uni**, sans faces internes ;
- le **socle séparé** lorsque nécessaire ;
- une notice d’impression, un aperçu SVG de la face et un contrôle JSON.

#### Ce que Bambu Studio lit vraiment

Bambu Studio **ignore les `<basematerials>` de la norme 3MF**. Un 3MF
générique s’ouvre donc avec toutes les pièces sur le filament 1, et les
deux couleurs se confondent. Le fichier produit ici ajoute pour cette
raison `Metadata/model_settings.config`, que le trancheur lit réellement :
**filament 1 = fond clair, filament 2 = modules du QR et texte** (index
1-based, là où le `pindex` de la norme est 0-based).

Les teintes voyagent dans `Metadata/project_settings.config`. Sans lui, les
deux filaments arrivent à la couleur par défaut du profil et la plaque
s’ouvre **uniformément grise**, même quand les extrudeurs sont bien
affectés. Ce fichier est volontairement **partiel** : il ne nomme que les
filaments et l’identité machine, tout le reste reste au profil de celui qui
ouvre. En contrepartie il fixe le profil sur **A1 buse 0,4**, qui est la
machine de ce projet.

L’instance du 3MF est centrée sur le plateau A1 de 256 × 256 mm, à
**X = 128 mm, Y = 128 mm**, avec sa base à Z = 0. La translation porte sur
l’ensemble assemblé : les couleurs restent alignées, et les coordonnées des
maillages de conception et des STL restent inchangées. Le contour du plateau
est aussi écrit dans les réglages du projet.

Les noms de clés et le format des valeurs sont relevés sur un projet
réellement exporté par Bambu Studio pour une A1, pas devinés à partir de
documentation tierce.

À l’ouverture, le filament qui porte une couleur imposée par le fichier
apparaît comme **préréglage de projet** — affiché `(nom-du-fichier.3mf)`
au lieu de `PLA Basic`. C’est le comportement normal dès qu’une teinte est
fixée, pas un défaut du fichier : tout projet multicolore fait pareil. Pour
que ce préréglage ne parte jamais des valeurs par défaut du trancheur, le
fichier écrit aussi les valeurs physiques du PLA Basic — 220 °C à la buse,
65 °C au plateau, diamètre 1,75, débit 0,98, 21 mm³/s.

Reste vrai : c’est un fichier géométrique, pas un projet machine. Les
réglages se vérifient dans le trancheur, et aucun G-code ni contrôle
d’imprimante n’est fourni par le site.

#### Pas de bouton « Ouvrir dans Bambu Studio »

Le lien `bambustudioopen://` de MakerWorld ne peut pas servir ici, pour
deux raisons indépendantes. Bambu Studio filtre ces liens par domaine
(contrôle dans `GUI_App.cpp`, limité à makerworld.com et aux hôtes Bambu),
et surtout le schéma suppose un fichier téléchargeable depuis une adresse
publique — alors que cette page a une CSP `connect-src 'none'` et fabrique
tout dans le navigateur, sans jamais rien envoyer. Le 3MF s’ouvre par
double-clic, ce qui revient au même sans exposer les fichiers.

[Quatre exemples complets](exemples/qr3d/README.md) sont livrés avec leurs
projets, rendus et dossiers de fabrication. Les images sont des rendus ou
des illustrations vectorielles, pas des photographies d’objets imprimés.

### Confidentialité

La page 3D conserve `connect-src 'none'`. Le moteur WASM est incorporé au
worker ; aucun contenu de commande ne sert à une requête réseau. Les
scripts et les polices embarqués sont chargés depuis le site lui-même.
Aucun contenu encodé n’est placé dans l’URL de la page.

Le mot de passe wifi n’est pas enregistré par défaut dans le navigateur ni
dans le fichier de projet. Le QR, ses images et les fichiers de fabrication
le contiennent nécessairement : garder ces fichiers privés.

## Développement et contrôles

```bash
npm ci
npm run dev
npm test
npm run build
npm run examples -- /tmp/nouveaux-exemples-qr3d
```

La génération d’exemples refuse d’écraser une sortie existante. Choisir un
nouveau dossier pour une nouvelle version.

Les tests contrôlent la matrice, le décodage du **maillage réel**, les
paramètres invalides, la topologie, les volumes, les fichiers, les profils
d’usage, les couches et la confidentialité des projets. Un contrôle de
fermeture seul ne suffit pas : les modèles finaux utilisent aussi une
vérification de deux faces par arête et des triangles non dégénérés.
Les contrôles de parcours couvrent aussi la fidélité des projets, les limites
d’images, les URL de cartes invalides et l’historique d’annulation.

Pour le contrôle externe facultatif, avec l’environnement CAO installé :

```bash
~/.venvs/cao3d/bin/python scripts/verifier-exports.py exemples/qr3d --bambu --report /tmp/controle-qr3d.json
~/.venvs/cao3d/bin/python scripts/rendu-exemples.py /tmp/nouveaux-exemples-qr3d
```

Les 18 fichiers STL/3MF des exemples ont été contrôlés par trimesh et Bambu
Studio. Les plaques complètes et les socles ont chacun un corps. Les
composants de couleur peuvent contenir plusieurs îlots attachés à la base
lors de l’impression. Les assemblages du présentoir ont aussi été contrôlés
numériquement ; aucun essai physique n’est déduit.

Résultats et profils de tranchage : [validation du 2026-12-07](docs/validation/2026-12-07/README.md).

## Architecture

Les deux pages gardent des points d’entrée séparés. Le générateur de cartes
charge son moteur PDF à la demande ; three.js ne concerne que la page 3D.

```text
src/lib/qr/            Contenus et matrice QR partagés
src/lib/               Projets de cartes et bibliothèque locale IndexedDB
src/hooks/             Délai de saisie et historique Annuler/Rétablir
src/pdf/               Document et huit modèles de cartes
src/qr3d/geometry/     Profils, validation, moteur Manifold et Web Worker
src/qr3d/lib/          Usages, projets, confidentialité et contraste
src/qr3d/components/   Formulaires, aperçus et préparation des commandes
src/qr3d/export/       STL, 3MF, PNG/SVG, ZIP et notice
scripts/              Tests, exemples, contrôles et rendus facultatifs
exemples/qr3d/         Quatre créations de démonstration
```

Le moteur Manifold remplace l’ancien empilement de boîtes indépendantes.
Les booléens et les maillages s’exécutent dans un Web Worker. La conversion
vers le STL complet élimine les interfaces internes entre couleurs. Un
microjeu de 0,01 mm sur le contour des régions QR évite les contacts
diagonaux d’épaisseur nulle ; une tolérance de génération de 0,001 mm écarte
les micro-faces avant l’export float32. Aucun STL tiers n’est réparé ou
réutilisé.

Le cahier des charges initial reste dans [docs/CDC-generateur-qr-3d.md](docs/CDC-generateur-qr-3d.md) comme historique ; les descriptions de géométrie et d’export y sont antérieures à cette version.

## Crédits

La géométrie est générée par le code du dépôt. Les bibliothèques et polices
conservent leurs crédits dans [public/licences](public/licences/NOTICE.txt).
Inter et Archivo Black sont sous OFL 1.1 ; le TTF Roboto Condensed embarqué
référence Apache 2.0. Les logos importés restent sous les droits de leurs
auteurs. « QR Code » est une marque déposée de Denso Wave.
