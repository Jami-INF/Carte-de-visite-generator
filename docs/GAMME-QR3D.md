# Gamme de plaques QR imprimées à la commande

La première gamme vise les commerces et hébergements qui veulent présenter un lien utile dans un objet personnalisé. Le produit vendu est une pièce imprimée, pas le générateur ni un fichier STL. La valeur recherchée combine une présentation soignée, un texte adapté au lieu et un montage qui facilite l’usage.

## Usages à proposer

| Offre | Besoin du client | Objet retenu | Pourquoi le proposer |
| --- | --- | --- | --- |
| Avis clients | Ouvrir la page d’avis d’un commerce | Plaque sur socle incliné | Placée au bon endroit, avec le nom du commerce et un appel à l’action lisible |
| Menu et tarifs | Donner accès à une page régulièrement modifiée | Même présentoir, plaque personnalisée | La page peut changer sans changer son adresse ni réimprimer le QR |
| Wifi invités | Éviter de dicter le nom du réseau et le mot de passe | Plaque avec deux logements d’aimant ; variante sur socle possible dans l’outil | Utile dans une location ou un accueil ; deux aimants limitent la rotation |
| Accueil et informations | Donner accès aux informations du séjour ou du lieu | Plaque à deux trous de fixation | Fixations séparées du QR et de sa zone blanche |

Le présentoir de comptoir est le meilleur point de départ opérationnel : ses deux éléments sont imprimables et aucun achat d’accessoire n’est nécessaire. La version wifi aimantable demande deux aimants Ø 10 × 2 mm et une colle adaptée. Leur fourniture, leur prix et leur collage doivent être précisés dans l’offre ; aucun achat n’a été réalisé. Vis et chevilles murales dépendent du support du client.

Le porte-clés reste disponible dans la création libre, mais n’est pas une offre principale : un QR suffisamment lisible devient vite grand. Une adresse courte convient mieux qu’un mot de passe wifi ou une vCard.

## Ce que montrent les offres et les retours

Les offres de présentoirs personnalisés couvrent notamment les menus, avis et réseaux wifi, avec des prix très différents suivant la taille, les matériaux et les accessoires. La page Etsy consultée le 2026-12-07 affiche par exemple un présentoir de menu à 12,99 USD, un présentoir d’avis à 19,99 USD en promotion et une plaque wifi à 15 USD. Ces prix affichés ne prouvent ni les ventes ni une rentabilité, et ne sont pas un relevé du marché français. [Offres Etsy](https://www.etsy.com/market/3d_print_qr_code_sign).

Un retour d’utilisateur sur une plaque wifi souligne plusieurs limites utiles au dessin : le QR seul ne répond pas à tous les appareils, un panneau trop grand est encombrant et un mot de passe modifié oblige à refaire la partie encodée. Les commentaires proposent notamment une fixation aimantée et un support réutilisable. C’est un retour qualitatif, pas une mesure de la demande. [Discussion et retours](https://www.reddit.com/r/3Dprinting/comments/1ms6zaf/my_attempt_at_a_guest_wifi_sign/).

Le positionnement retenu est donc une petite gamme sobre, facilement personnalisable, avec une plaque remplaçable. Un QR seul n’est pas présenté comme une innovation. Les designs et fichiers concurrents n’ont pas été importés.

## Améliorations de la forme

- Face claire, QR et textes sombres, avec une bordure discrète et des coins arrondis. La zone blanche autour du QR reste réservée à sa lecture.
- Socle à rampes, arêtes adoucies, appui plus profond et plaque inclinée vers l’arrière à 15° par défaut. Une bande dédiée s’insère sur 12 mm sans cacher le QR.
- Deux logements d’aimant de diamètre nominal 10 mm, profondeur 2 mm et jeu diamétral 0,4 mm. La plaque conserve au moins 0,8 mm de matière au-dessus des logements.
- Variante murale avec deux trous de 4 mm placés hors du QR.
- Signature « Jami » gravée au dos, environ 14 × 4 mm. Le placement contourne une fixation ; l’outil prévient si l’épaisseur ne permet pas la gravure.

Les modes gravé et relief conservent un seul changement de filament. Le fond, les hauteurs utiles et la première couche sont pris en compte dans le calcul de la pause.

## Exemples et fabrication

Les fichiers dans `exemples/qr3d/` contiennent des données de démonstration. Les URL pointent vers `example.com` et le mot de passe wifi `Invites2026!` est fictif. Refaire le projet avec les informations validées du client avant fabrication.

| Exemple | Plaque en mm | Éléments imprimés | Filament estimé | Temps estimé total |
| --- | --- | --- | --- | --- |
| Avis clients | 100 × 132,5 × 2,8 | Plaque et socle | 58,56 g | 1 h 49 min 36 s |
| Menu | 100 × 132,7 × 2,8 | Plaque et socle | 58,50 g | 1 h 48 min 04 s |
| Wifi | 110 × 128,2 × 3,6 | Plaque | 40,83 g | 1 h 17 min 33 s |
| Accueil | 100 × 134,6 × 3,2 | Plaque | 37,41 g | 1 h 11 min 26 s |

Estimations Bambu Studio du 2026-12-07 : A1, buse 0,4 mm, profil PLA Basic comme hypothèse, couches et première couche 0,20 mm, quatre parois, remplissage 20 %, sans supports. Les temps comprennent les démarrages estimés des travaux séparés, sans la durée du changement manuel de bobine ni la finition. Le PLA Basic du calcul ne confirme pas la déclinaison exacte du filament disponible. Les profils et empreintes des fichiers sont conservés dans `docs/validation/2026-12-07/`.

Le socle de l’exemple Avis consomme environ 23,59 g dans ce calcul, contre 32,49 g pour le premier socle plein contrôlé avec les mêmes réglages : environ 27 % de moins. Ce gain est une estimation de trancheur.

## Prix de départ proposés

| Offre | Prix vendeur proposé | Contenu retenu pour cette proposition |
| --- | --- | --- |
| Présentoir avis ou menu | 19,90 € | Une plaque personnalisée et un socle imprimé |
| Plaque wifi aimantable | 14,90 € | Une plaque personnalisée, sans aimants ni colle |
| Plaque murale accueil | 14,90 € | Une plaque personnalisée, sans vis ni chevilles |

Ce sont des propositions non publiées, hors expédition. Aucun coût complet ni marge n’est validé : intégrer le filament réellement utilisé, la préparation, les ratés, l’emballage, les accessoires éventuels et les frais du canal. Ne pas annoncer une version « aimantée prête à poser » au prix de la plaque nue.

## Préparer chaque commande

1. Choisir l’usage et une référence de commande. Remplacer les données de démonstration.
2. Saisir le texte exact et le lien final du client. Ne jamais demander le mot de passe de son compte d’avis ou de son site ; seul le mot de passe du réseau invité est nécessaire pour un QR wifi.
3. Vérifier la lisibilité et la taille. Si le QR est trop dense, employer un lien court fourni par le client ou augmenter le format.
4. Télécharger l’image PNG de validation et faire valider les textes, couleurs, dimensions et destination. Le QR wifi et ses aperçus restent privés.
5. Enregistrer le projet, puis le dossier de fabrication. Le mot de passe wifi est exclu du projet par défaut ; sa conservation exige la case dédiée.
6. Reporter les hauteurs de couche dans le trancheur et ajouter le changement avant la couche indiquée. Imprimer le socle séparément.
7. Sur la pièce fabriquée, contrôler le scan de face et en biais, l’ajustement des accessoires et la stabilité du présentoir. Une vérification numérique ne vaut pas essai physique.

## Présentation et droits

Les PNG `rendu-modele-3d.png` sont des rendus calculés à partir des STL exacts, pas des photographies et pas des images IA. Les SVG et PNG de validation montrent la face issue du maillage. Aucun visuel de concurrent n’a été repris.

Les textes d’offre locaux sont dans chaque dossier d’exemple. Ils doivent être personnalisés pour la commande et adaptés aux règles de la plateforme avant publication. Aucun compte de vente n’a été modifié et aucune annonce n’a été publiée.

La géométrie est produite par le code de ce dépôt. Les composants et polices conservent leurs licences dans `public/licences/`. Le logo du client reste soumis à ses droits. Les images et fichiers de démonstration ne démontrent pas une impression ou un essai réel.
