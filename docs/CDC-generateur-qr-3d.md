# CDC — Générateur de QR code 3D imprimable

Version 1 — 2026-12-06.

## État d'avancement au 2026-12-06

Les lots 0 à 3 sont implémentés et vérifiés par `npm test` (49 contrôles).

| Lot | État |
| --- | --- |
| 0 — multi-page, lib partagée | fait |
| 1 — MVP relief, STL, aperçus, garde-fous | fait |
| 2 — mode gravé, 3MF bicolore | fait |
| 3 — wifi et autres contenus, porte-clés, aimant, chevalet | fait |
| 4 — texte et logo (zones haute et basse) | fait |
| 5 — texte au dos, presets, version anglaise | à faire |

Écarts assumés par rapport au texte ci-dessous :

- Le **cadre périphérique (F13)** n'est pas un réglage distinct : en mode
  gravé la marge reste sombre et joue ce rôle.
- Le **chevalet** est un socle séparé plutôt qu'une plaque inclinée. Une
  plaque imprimée à plat sort bien mieux, et le socle se glisse dessous.
- Le gain de la décomposition en rectangles est de ~60 %, pas d'un ordre de
  grandeur : chiffres mesurés au § 7.3.

Ajouts non prévus au CDC initial, décidés en cours de route :

- **Texte et logo** occupent deux bandes facultatives, et sont posés dans
  la couche de couleur du QR, à la même altitude. Conséquence voulue : ils
  ne coûtent aucun changement de filament supplémentaire.
- **Contrôle de finesse par ouverture morphologique** (§ 14) : le même
  contrôle sert au texte et au logo, parce que la question posée est la
  même. Il remplace l'estimation par fût de lettre, qui ne disait rien
  d'un logo importé.
- **Triangles d'aire nulle conservés** dans les capots. Les jeter
  laisserait des arêtes non appariées, donc un maillage que le trancheur
  propose de réparer ; un triangle plat, lui, ne retire aucune matière.
  C'est le moindre des deux défauts, et il est mesuré.

---

## 1. Objet

Outil web qui transforme un contenu (URL, réseau wifi, contact) en **modèle 3D
imprimable** d'une plaque QR code, avec aperçu 3D et export vers un trancheur.
Objectif : poser une plaque sur un meuble, un comptoir ou une porte, que
n'importe qui scanne avec son téléphone — là où un autocollant papier ne tient
pas ou fait pauvre.

Même philosophie que le générateur de cartes de visite : **100 % côté client,
zéro backend, hébergement statique gratuit, aucune donnée qui quitte
l'appareil**. Cette dernière propriété n'est pas cosmétique ici : l'outil
manipule des mots de passe wifi.

## 2. Décision d'architecture : même repo, deux applications

**Oui, c'est la même branche — mais pas la même page.**

### Ce qui est réellement commun

| Élément | Réutilisable tel quel |
| --- | --- |
| Dépendance `qrcode` (déjà installée) | Oui — `QRCode.create()` expose `modules.size` + `modules.data` (Uint8Array, 1 = module sombre). Vérifié. |
| `src/lib/qrcode.js` → `buildVCard()`, `normalizeUrl()` | Oui, c'est la couche « contenu » du QR, indépendante du rendu |
| `src/hooks/useDebounce.js` | Oui, identique au besoin (aperçu recalculé après la frappe) |
| `src/lib/storage.js` | Oui, avec une réserve sur les mots de passe (§ 9) |
| Mise en page formulaire + aperçu, presets de couleur, vignettes de style | Oui, comme patron d'UI |
| Chaîne Vite / Tailwind v4 / CI GitHub Pages | Oui, une seule à maintenir |

### Ce qui n'est pas commun du tout

Le pipeline de sortie. La carte de visite produit un **PDF vectoriel 2D** via
`@react-pdf/renderer` ; le QR 3D produit un **maillage triangulaire** via
three.js pour l'aperçu et un écrivain STL/3MF maison. Aucune ligne partagée, et
deux grosses dépendances qu'il serait absurde de charger ensemble.

Le domaine métier diffère autant : la carte raisonne en millimètres papier,
fond perdu et traits de coupe ; le QR 3D raisonne en diamètre de buse, hauteur
de couche et changement de filament.

### Décision retenue

**Un seul repo, deux pages, une bibliothèque partagée.**

```
/                 → générateur de cartes de visite (existant, inchangé)
/qr-3d/           → générateur de QR 3D (nouveau)
src/lib/qr/       → partagé : payloads (vCard, URL, wifi…) + accès matrice
```

Vite gère le multi-page nativement (`build.rollupOptions.input` avec deux
`index.html`). three.js et l'écrivain 3MF sont en **import dynamique** : la
page carte de visite ne paie pas un octet pour la 3D, et inversement.

Gains concrets : une seule CI, un seul déploiement, un seul Tailwind, et la
couche payload — la plus susceptible de grossir (wifi, SMS, geo, vCard 4.0) —
écrite une fois. Les deux outils servent d'ailleurs le même besoin, « partager
mes coordonnées sans les dicter », et peuvent se renvoyer l'un à l'autre.

**Coût à accepter, à trancher maintenant :** le repo s'appelle
`Carte-de-visite-generator` et GitHub Pages sert le site depuis
`/Carte-de-visite-generator/` (c'est le `base` de `vite.config.js`). Héberger
deux outils sous ce nom vieillira mal. Le renommage est quasi gratuit
aujourd'hui — 14 commits, audience nulle — et coûtera cher plus tard : il
impose de changer `base`, de refaire l'URL Pages et de corriger les liens
existants. GitHub conserve une redirection sur le nom du repo, pas sur l'URL
Pages.

> **À décider :** renommer en `generateurs-impression` (ou équivalent) et viser
> une petite famille d'outils, ou garder le nom et assumer `/qr-3d/` sous une
> URL de carte de visite. Le CDC ci-dessous est valable dans les deux cas.

## 3. Périmètre

### Inclus

- Contenus : texte libre, URL, wifi, téléphone, SMS, email, vCard **courte**
- Deux modes de relief : modules en saillie, modules gravés
- Paramétrage dimensionnel complet avec garde-fous liés à la buse
- Aperçu 3D temps réel + aperçu 2D scannable
- Export STL (deux fichiers alignés) et 3MF bicolore (un fichier)
- Instructions de tranchage calculées : hauteur de changement de filament

### Exclu

- Tout backend, compte utilisateur, sauvegarde distante
- Tranchage, génération de G-code, pilotage d'imprimante
- Modules ronds, QR « artistiques », logo incrusté au centre (§ 13)
- **vCard complète** : hors d'atteinte physique, démonstration au § 5.3
- Impression résine, multi-matériaux au-delà de deux couleurs

## 4. Cas d'usage

| # | Situation | Contenu | Conséquence sur l'outil |
| --- | --- | --- | --- |
| U1 | Plaque wifi pour invités, posée dans l'entrée | `WIFI:` | Mot de passe jamais persisté ni mis en URL |
| U2 | Plaque de comptoir vers une page / un menu / un avis | URL courte | Cas nominal, le plus petit code |
| U3 | Porte-clés avec l'URL d'une page contact | URL courte | Option trou de porte-clés |
| U4 | Étiquette d'inventaire, local ou atelier | texte court | Option texte gravé au dos |

U1 et U2 sont les cas de référence : ce sont eux qui doivent être parfaits.

## 5. Contraintes d'impression — le cœur du sujet

### 5.1 Le contraste fait le scan, pas le relief

Un QR monochrome en relief ne se scanne pratiquement pas : le téléphone cherche
une différence de **luminance**, pas une géométrie. Les ombres portées ne
suffisent ni sous éclairage diffus, ni de face.

Conséquence : l'outil est conçu pour un **tirage bicolore**, et toute la
géométrie est pensée pour que **un seul changement de filament** suffise — donc
réalisable sur une Bambu A1 sans AMS, par une pause et un échange manuel.

### 5.2 Taille minimale d'un module

Buse 0,4 mm, largeur d'extrusion ≈ 0,42 mm. Un QR contient toujours des modules
**isolés** : c'est eux qui fixent la limite, pas les grands carrés de repérage.

| Côté de module `m` | Verdict | Comportement de l'outil |
| --- | --- | --- |
| ≥ 2,0 mm | Fiable | Aucun message |
| 1,6 – 2,0 mm | Limite | Avertissement visible |
| < 1,6 mm | Non imprimable (< 4 largeurs d'extrusion) | Export bloqué, message explicatif |

### 5.3 Les dimensions réelles — mesurées, pas estimées

Matrice brute `n` donnée par la lib, zone de silence `Q = 4` modules de chaque
côté, donc `N = n + 2Q` modules de côté.

| Contenu | ECC | Version | `n` | `N` | Plaque à `m` = 2 mm | `m` si plaque 100 mm |
| --- | --- | --- | --- | --- | --- | --- |
| URL courte (`https://exemple.fr`) | M | 2 | 25 | 33 | **66 mm** | 3,03 mm |
| URL courte | H | 3 | 29 | 37 | 74 mm | 2,70 mm |
| URL moyenne (37 car.) | M | 3 | 29 | 37 | 74 mm | 2,70 mm |
| URL moyenne | H | 5 | 37 | 45 | 90 mm | 2,22 mm |
| Wifi WPA (SSID + mdp réalistes) | M | 4 | 33 | 41 | **82 mm** | 2,44 mm |
| Wifi WPA | H | 6 | 41 | 49 | 98 mm | 2,04 mm |
| vCard minimale (nom, tél, email) | M | 7 | 45 | 53 | 106 mm | 1,89 mm |
| vCard complète | M | 12 | 65 | 73 | **146 mm** | 1,37 mm |
| vCard complète | H | 17 | 85 | 93 | 186 mm | 1,08 mm |

Trois conclusions qui structurent l'outil :

1. **La vCard complète est éliminée.** 146 mm de plaque, ou un module de
   1,37 mm sous le seuil de la buse. L'outil doit le dire et proposer
   l'alternative : encoder l'URL d'une page contact. C'est exactement l'arbitrage
   que le générateur de cartes fait déjà entre ses modes « Contact » et
   « Site web » — ici le choix est contraint, pas offert.
2. **ECC H coûte très cher en 3D** (+4 à +8 modules de côté). L'outil propose
   **M par défaut** et explique le compromis au lieu de maximiser la robustesse
   à l'aveugle.
3. **Raccourcir l'URL est le levier le plus efficace** de tout l'outil. À
   afficher comme un conseil actif quand `N` dépasse 45.

### 5.4 Les deux modes de relief

Hauteur de couche de référence 0,2 mm.

**Mode saillie** — plaque claire, modules sombres posés dessus.

```
épaisseur plaque   t = 2,0 mm   (10 couches)
hauteur modules    h = 0,8 mm   (4 couches)
changement de filament à z = t = 2,0 mm → début de la couche 11
```

**Mode gravé** — surface claire continue, modules en creux montrant le sombre.

```
épaisseur totale   t = 2,0 mm   (10 couches)
profondeur creux   d = 0,6 mm   (3 couches)
socle sombre       t − d = 1,4 mm (7 couches)
puis couche claire « négative » de 0,6 mm, percée aux modules
changement de filament à z = t − d = 1,4 mm → début de la couche 8
```

Le mode gravé donne une surface supérieure plane et continue, des modules
protégés de l'abrasion, et un contraste franc. C'est le **défaut recommandé**.

### 5.5 Autres règles

- **Zone de silence obligatoire**, 4 modules, non désactivable. Première cause
  de QR imprimé illisible.
- Pas de miroir en mode saillie ni en mode gravé tel que spécifié : le code se
  lit sur la face supérieure, imprimée à l'endroit.
- Si l'option « texte au dos » est retenue (Lot 3), ce texte-là **doit** être
  mis en miroir : il est gravé dans la face plateau.

## 6. Exigences fonctionnelles

Priorités MoSCoW : **M** indispensable, **S** souhaitable, **C** confort.

### Contenu

| Réf | Exigence | Prio |
| --- | --- | --- |
| F1 | Saisie d'un texte ou d'une URL, normalisée via `normalizeUrl()` | M |
| F2 | Formulaire wifi : SSID, mot de passe, type (WPA/WEP/ouvert), réseau caché ; échappement correct de `\ ; , : "` dans le payload `WIFI:` | M |
| F3 | Choix du niveau de correction d'erreur (L/M/Q/H), M par défaut, avec l'effet sur `N` affiché en direct | M |
| F4 | Au-delà de `N` = 45, message proposant de raccourcir le contenu ; au-delà de 65, avertissement que le résultat sera grand ou fragile | M |
| F5 | Modes téléphone, SMS, email, geo | S |
| F6 | Mode vCard courte (nom + 1 moyen de contact), avec avertissement de taille et proposition de passer par une URL | S |

### Géométrie

| Réf | Exigence | Prio |
| --- | --- | --- |
| F7 | Deux façons de dimensionner, liées : saisir le **côté de module** et lire la taille totale, ou saisir la **taille totale** et lire le côté de module | M |
| F8 | Affichage permanent de `N`, du côté de module et de la taille totale, avec le code couleur du § 5.2 | M |
| F9 | Épaisseur de plaque, hauteur de relief ou profondeur de gravure réglables, exprimées **aussi en nombre de couches** pour une hauteur de couche donnée | M |
| F10 | Choix saillie / gravé | M |
| F11 | Blocage de l'export si côté de module < 1,6 mm, avec explication | M |
| F12 | Trou de porte-clés : diamètre, coin, marge, renfort automatique de la bordure | S |
| F13 | Cadre périphérique en relief (protège la surface et sert de butée) | C |
| F14 | Texte gravé au dos, mis en miroir | C |
| F15 | Logement d'aimant au dos (diamètre, profondeur) | C |

### Aperçu

| Réf | Exigence | Prio |
| --- | --- | --- |
| F16 | Aperçu 3D orbitable, deux couleurs distinctes, éclairage montrant le relief | M |
| F17 | **Aperçu 2D plat du QR, à l'échelle, scannable depuis l'écran** — l'utilisateur vérifie que le code fonctionne avant d'imprimer | M |
| F18 | Aperçu mis à jour 300 ms après la dernière frappe (`useDebounce` existant) | M |
| F19 | Compteur de triangles et volume estimé affichés | C |

### Export

| Réf | Exigence | Prio |
| --- | --- | --- |
| F20 | Export **STL binaire, deux fichiers** (`-plaque.stl`, `-modules.stl`) partageant la même origine, donc alignés à l'import | M |
| F21 | Export **3MF bicolore, un fichier** : deux objets, deux matériaux, unité millimètre, à ouvrir directement dans Bambu Studio ou Orca | M |
| F22 | Fiche d'impression affichée et copiable : mode, hauteur exacte du changement de filament, numéro de couche, couleurs, supports non nécessaires | M |
| F23 | Nommage : `qr3d-<slug>-<N>x<N>-m<module>mm-<mode>.<ext>` | S |
| F24 | Export d'un seul STL fusionné, pour qui veut un tirage monochrome | C |

## 7. Spécification géométrique

### 7.1 Principe : aucune opération booléenne

Tout est aligné sur une grille de carrés axée sur les axes. Le maillage se
construit donc exactement, sans bibliothèque CSG, sans WASM, sans union
approximative.

```
contenu → matrice N×N (bool) → décomposition en rectangles → boîtes → triangles
```

### 7.2 Matrice

```js
const qr = QRCode.create(payload, { errorCorrectionLevel });
// qr.modules.size → n ; qr.modules.data → Uint8Array n*n, 1 = sombre
```

La zone de silence est ajoutée par nous : matrice de côté `N = n + 8`, bordure à
`false`. La lib ne l'inclut pas.

### 7.3 Décomposition en rectangles

1. Par ligne, fusion des suites horizontales de modules identiques (run-length).
2. Fusion verticale des suites de lignes dont les segments coïncident exactement.

Glouton, déterministe, linéaire. Pour le mode gravé, la même fonction tourne sur
la matrice **inversée** pour produire la couche claire percée.

Algorithme prototypé dans [`prototype-decomposition.cjs`](prototype-decomposition.cjs)
(`node docs/prototype-decomposition.cjs`), contrôle A2 vérifié — aucun trou,
aucun recouvrement :

| Contenu | `N` | Modules sombres | Boîtes | Triangles | Gain |
| --- | --- | --- | --- | --- | --- |
| URL courte, ECC M | 33 | 326 | 124 | 1 488 | −62 % |
| Wifi WPA, ECC M | 41 | 558 | 236 | 2 832 | −58 % |
| URL moyenne, ECC H | 45 | 682 | 302 | 3 624 | −56 % |

Le gain plafonne autour de 60 % : une matrice QR est bruitée par nature, les
grands rectangles sont rares en dehors des carrés de repérage. C'est suffisant —
quelques milliers de triangles sont négligeables pour three.js comme pour un
trancheur — mais il ne faut pas en attendre un ordre de grandeur. Une
décomposition en rectangles maximaux ferait marginalement mieux pour une
complexité bien supérieure : non retenue.

### 7.4 Dimensions

```
N  = n + 2Q,  Q = 4
W  = N × m                      côté de la plaque
boîte module (saillie)  : m × m × h, posée à z = t
boîte plaque            : W × W × t, posée à z = 0
origine                 : coin (0,0,0), partagée par les deux objets
```

### 7.5 Maillage

Une boîte = 12 triangles, normales sortantes, sommets en ordre antihoraire vu de
l'extérieur. Les boîtes voisines se touchent sans interpénétration : chaque
solide reste **fermé et manifold** indépendamment, ce qui est la condition pour
que le trancheur ne signale aucune réparation.

### 7.6 Exports

**STL binaire** : en-tête 80 octets, `uint32` nombre de triangles, puis 50
octets par triangle (normale + 3 sommets en `float32` little-endian, 2 octets
d'attribut à zéro). Écrit à la main, sans dépendance.

**3MF** : archive ZIP (`fflate`) contenant au minimum

```
[Content_Types].xml
_rels/.rels
3D/3dmodel.model     unit="millimeter", <basematerials> 2 entrées,
                     2 <object>, 2 <item> dans <build>
```

3MF standard, pas le format projet propriétaire de Bambu : Bambu Studio et Orca
lisent le 3MF générique et conservent l'affectation des matériaux.

## 8. Architecture technique

```
index.html                    carte de visite (inchangé)
qr-3d/index.html              nouvelle page
vite.config.js                + rollupOptions.input : 2 entrées

src/
├─ lib/qr/
│  ├─ payload.js              vCard, URL, wifi, tel, sms, email, geo + échappements
│  └─ matrix.js               QRCode.create → matrice N×N avec zone de silence
├─ qr3d/
│  ├─ App.jsx                 formulaire + aperçu, même patron que la carte
│  ├─ geometry/
│  │  ├─ rectangles.js        décomposition gloutonne
│  │  ├─ mesh.js              rectangles → BufferGeometry / tableaux de triangles
│  │  └─ params.js            constantes, seuils buse, calculs de couches
│  ├─ export/
│  │  ├─ stl.js               STL binaire
│  │  └─ threemf.js           3MF bicolore (import dynamique avec fflate)
│  └─ components/             Form3D, Preview3D (three.js, import dynamique), Preview2D
```

`src/lib/qrcode.js` existant est scindé : `buildVCard` / `normalizeUrl`
descendent dans `src/lib/qr/payload.js`, la génération de Data URL reste côté
carte de visite. Refactor à somme nulle pour la carte, à vérifier par la recette
existante.

**Dépendances à ajouter :** `three` (aperçu), `fflate` (ZIP du 3MF). Rien
d'autre. Pas de lib QR supplémentaire, pas de CSG.

## 9. Exigences non fonctionnelles

| Réf | Exigence |
| --- | --- |
| N1 | **Zéro requête réseau après chargement.** À rendre vérifiable par une CSP `connect-src 'none'` dans le `<head>` de la page. L'outil manipule des mots de passe wifi : l'affirmation doit être démontrable, pas déclarative. |
| N2 | **Le mot de passe wifi n'est jamais persisté** par défaut, ni dans `localStorage`, ni ailleurs. Case à cocher explicite si l'utilisateur le souhaite. |
| N3 | **Aucun contenu dans l'URL** — ni query, ni fragment. Pas de fonction « partager ma configuration » qui mettrait un mot de passe dans un lien. |
| N4 | three.js et l'écrivain 3MF en import dynamique : la page carte de visite ne régresse pas en poids. |
| N5 | Recalcul matrice → maillage sous 50 ms jusqu'à `N` = 100, sur une machine de bureau. |
| N6 | Utilisable au téléphone : une colonne, aperçu 3D tactile. Signaler que sous iOS le fichier arrive dans Fichiers. |
| N7 | Accessibilité : libellés de champs, contraste AA, navigation clavier complète ; l'aperçu 2D (F17) sert de repli si la 3D ne s'initialise pas. |
| N8 | Interface en français, textes centralisés pour permettre une version anglaise plus tard. |
| N9 | Navigateurs : deux dernières versions de Chrome, Firefox, Safari, Edge. |

## 10. Lots de livraison

| Lot | Contenu | Résultat vérifiable |
| --- | --- | --- |
| **0** | Extraction de `src/lib/qr/`, Vite multi-page, page `/qr-3d/` vide déployée | La carte de visite fonctionne à l'identique, les deux URL répondent |
| **1 — MVP** | Texte/URL, mode saillie, dimensionnement + garde-fous, aperçu 3D et 2D, export STL ×2, fiche d'impression | Une plaque imprimée se scanne |
| **2** | Mode gravé, export 3MF bicolore | Un seul fichier ouvert dans Bambu Studio, deux couleurs déjà posées |
| **3** | Wifi, tel/SMS/email, trou de porte-clés, cadre | Plaque wifi d'entrée imprimée et scannée par un invité |
| **4** | vCard courte, texte au dos, logement d'aimant, presets de taille, version anglaise | — |

Le Lot 1 est la vraie cible : tout le reste est du confort.

## 11. Critères d'acceptation

### Automatisables

| Réf | Test |
| --- | --- |
| A1 | `https://exemple.fr` en ECC M → `n` = 25, `N` = 33. Vecteur de référence figé. |
| A2 | La décomposition en rectangles couvre exactement les modules sombres : aucun trou, aucun recouvrement. Vérifié par recomposition de la matrice. |
| A3 | Chaque solide exporté est fermé : dans le maillage, **chaque arête est partagée par exactement deux triangles**. Script de contrôle sur le STL produit. |
| A4 | Volume calculé par la formule des tétraèdres = somme des volumes des boîtes, à 1e-6 près. Détecte normales inversées et sommets mal ordonnés. |
| A5 | Le 3MF produit est un ZIP valide, `3dmodel.model` est un XML bien formé déclarant `unit="millimeter"` et 2 matériaux. |
| A6 | Côté de module < 1,6 mm → export refusé. |
| A7 | Payload wifi : un mot de passe contenant `;` `,` `:` `\` est correctement échappé et redonne la chaîne d'origine au décodage. |

### Manuels

| Réf | Test |
| --- | --- |
| A8 | L'aperçu 2D se scanne depuis l'écran avec l'appareil photo d'un téléphone. |
| A9 | Les deux STL importés dans Bambu Studio se superposent sans recentrage manuel. |
| A10 | Le 3MF s'ouvre avec les deux objets déjà colorés, aucune réparation de maillage proposée. |
| A11 | **Une plaque réellement imprimée en bicolore se scanne**, de face et en lumière rasante. Seul test qui valide le produit. |
| A12 | La carte de visite est inchangée après le Lot 0 : les 8 templates et les 3 formats sortent le même PDF. |

## 12. Risques

| Risque | Gravité | Traitement |
| --- | --- | --- |
| Contenu long → plaque énorme ou module sous le seuil | Élevée | Garde-fous F4/F8/F11, conseil de raccourcissement, vCard complète écartée |
| Tirage monochrome → ne scanne pas | Élevée | Mode bicolore par défaut, fiche d'impression, mention explicite dans l'interface |
| Changement manuel de filament raté sur A1 sans AMS | Moyenne | Un seul changement par conception, hauteur et numéro de couche donnés |
| `qrcode` expose `modules` sans que ce soit une API publique garantie | Moyenne | Vérifié sur la version installée ; vecteur de référence A1 en test, version figée dans `package.json` |
| Renommage du repo cassant l'URL Pages | Faible | À trancher maintenant (§ 2), avant toute diffusion |
| Deux outils sur une page d'accueil peu lisible | Faible | Deux URL distinctes, chacune avec son propre titre |

## 13. Hors périmètre assumé

- **Modules arrondis ou connectés** : jolis à l'écran, ils compliquent la
  décomposition en rectangles et dégradent le scan à l'impression. Rediscutable
  après le Lot 4, pas avant.
- **Logo au centre** : repose sur la tolérance de l'ECC. Fragile, et coûteux en
  modules supplémentaires. Non retenu.
- **QR 3D de vCard complète** : écarté pour raison physique, § 5.3.

## 14. Droits et mentions

- La géométrie est **entièrement générée par notre code**, à partir d'une
  matrice calculée localement. Aucun modèle tiers, donc aucune licence à tracer
  et aucune restriction de redistribution sur les fichiers produits.
- « QR Code » est une **marque déposée de Denso Wave**. La norme elle-même
  (ISO/IEC 18004) est libre d'implémentation. Mention à porter en pied de page.
- Dépendances : `qrcode` (MIT), `three` (MIT), `fflate` (MIT). Compatibles avec
  une diffusion libre du projet.
