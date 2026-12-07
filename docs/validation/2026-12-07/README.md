# Contrôles du générateur et de la gamme — 2026-12-07

Ce dossier distingue les contrôles numériques des essais physiques. Aucun exemplaire imprimé, essai de stabilité, de collage ou de scan sur pièce n’est attribué à cette intervention.

## Code et exports

- `npm test` : **190 contrôles réussis, zéro échec**. Ils couvrent les cinq familles en gravé et relief, le décodage du maillage, la signature à plusieurs hauteurs de couche, les garde-fous de dimensions, les contreformes des logos et textes, les fichiers de projet et la confidentialité du mot de passe.
- Builds de production réussis à la racine et sous `/Carte-de-visite-generator/`, pour le chemin GitHub Pages.
- Audit npm : **zéro vulnérabilité connue remontée** au 2026-12-07, dépendances de développement comprises. Rapport : [audit-npm.json](audit-npm.json). Un audit n’est pas une garantie de sécurité complète.
- [Contrôle externe des exports](controle-exports.json) : **18 fichiers STL/3MF vérifiés** par trimesh et Bambu Studio `--info`. Les STL complets et socles ont chacun un seul corps fermé, un volume positif et des orientations cohérentes. Les pièces par couleur peuvent avoir plusieurs îlots : c’est normal pour les caractères et les zones claires du QR. Les deux couleurs restent liées dans un assemblage 3MF.
- Deux assemblages de présentoir vérifiés : pas de collision volumique significative entre plaque et socle (tolérance numérique 0,001 mm³) ; projection géométrique du centre de la plaque dans l’appui du socle. Cela ne prouve pas la stabilité sur une pièce réelle, la friction ni l’ajustement après retrait du PLA.

Les empreintes SHA-256 du rapport permettent de rattacher les résultats aux fichiers livrés dans `exemples/qr3d/`. Aucun maillage livré n’a été réparé automatiquement pour masquer un défaut d’export.

## Estimations de fabrication

[Résultats Bambu Studio](estimations-bambu.json) : six travaux tranchés sans erreur, sans envoyer de fichier à une imprimante.

| Exemple | Masse estimée | Temps estimé total |
| --- | --- | --- |
| Avis, plaque et socle | 58,56 g | 1 h 49 min 36 s |
| Menu, plaque et socle | 58,50 g | 1 h 48 min 04 s |
| Wifi, plaque seule | 40,83 g | 1 h 17 min 33 s |
| Accueil, plaque seule | 37,41 g | 1 h 11 min 26 s |

Hypothèses : Bambu A1, buse 0,4 mm, PLA Basic, première couche et couches 0,20 mm, quatre parois, remplissage 20 %, sans supports ni tour de purge. Les profils résolus sont conservés dans [profil-machine.json](profil-machine.json), [profil-process.json](profil-process.json) et [profil-filament.json](profil-filament.json). La déclinaison exacte du PLA disponible et le plateau réel ne sont pas confirmés par ces profils.

Les temps comprennent les démarrages estimés des travaux séparés. Ils excluent l’attente du changement manuel de bobine, les purges manuelles et la finition. Le STL complet a servi au chiffrage de la plaque ; le changement de couleur s’ajoute selon la notice et le réglage de couche effectif. Aucun G-code n’est livré comme fichier prêt à imprimer.

## À constater sur la pièce fabriquée

Scanner le QR sous plusieurs angles et éclairages ; comparer la destination au bon de commande. Vérifier l’insertion et la retenue de la plaque, la stabilité du présentoir, les dimensions des logements et le collage éventuel des aimants. Adapter les jeux si le comportement du filament et les réglages réels l’exigent. Ne pas déduire une résistance à la chaleur ou un usage extérieur de la seule géométrie.

## Vérification interactive du site

Une version intermédiaire a été inspectée dans Chrome, notamment le calcul WASM sous la CSP de production et le débordement à 320 px. La reprise du contrôle sur la dernière version est actuellement bloquée par une fenêtre d’extension ouverte dans Chrome. La fermeture de cette fenêtre a été demandée à l’utilisateur ; aucun contournement par un autre navigateur n’a été tenté.

Les téléchargements PNG/ZIP, l’import de projet et la navigation de la dernière version restent donc à revérifier dans le navigateur. Les tests de données, les exports indépendants et les builds ci-dessus sont terminés ; ils ne sont pas présentés comme une validation interactive de ces boutons.
