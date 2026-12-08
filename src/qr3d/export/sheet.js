import { MODELS, MODES } from '../geometry/params.js';
const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');

export function buildPrintSheet({ kind, mode, info, colors, payloadKind, projectName }) {
  const firstColor = mode === 'grave' ? colors.dark : colors.light;
  const secondColor = mode === 'grave' ? colors.light : colors.dark;
  const lines = [
    'ATELIER QR 3D — JAMI', 'DOSSIER DE FABRICATION', '='.repeat(46), '',
    `Référence         ${projectName || 'Sans référence'}`,
    `Objet             ${MODELS[kind]?.label ?? kind}`,
    `Finition          ${MODES[mode]?.label ?? mode}`,
    `Usage du QR       ${payloadKind}`, '',
    'DIMENSIONS ET ACCESSOIRES',
    `Plaque            ${fmt(info.plateW)} × ${fmt(info.plateH)} × ${fmt(info.totalHeight, 2)} mm`,
    `Module            ${fmt(info.module, 2)} mm`,
    `Matrice           ${info.matrixSize} × ${info.matrixSize}, version ${info.version}, correction ${info.ecc}`,
  ];
  if (info.stand) {
    lines.push(`Socle séparé      ${info.stand.map((v) => fmt(v)).join(' × ')} mm`);
    lines.push(`Rainure           ${fmt(info.assembly.slot, 2)} mm, insertion ${fmt(info.assembly.insertion)} mm`);
    lines.push('Montage            Insérer la plaque dans la rainure, QR vers l’avant.');
    lines.push('                   La bande inférieure reste dans le pied, hors du QR.');
    lines.push('                   Le socle peut être conservé pour remplacer la plaque.');
  }
  if (info.magnets) {
    const m = info.magnets;
    lines.push(`Aimants à prévoir ${m.count} × Ø ${fmt(m.diameter)} × ${fmt(m.depth)} mm`);
    lines.push(`Logements         Ø ${fmt(m.pocketDiameter)} mm ; vérifier l’ajustement avant collage.`);
    lines.push('                   Employer une colle adaptée aux matériaux.');
  }
  if (info.mounting) lines.push(`Fixation murale   ${info.mounting.count} trous Ø ${fmt(info.mounting.diameter)} mm, entraxe ${fmt(info.mounting.distance)} mm. Vis/chevilles adaptées au mur.`);
  if (info.signature) lines.push(`Signature au dos  ${info.signature.text} — ${fmt(info.signature.width)} × ${fmt(info.signature.height)} mm, profondeur ${fmt(info.signature.depth, 2)} mm`);
  lines.push('', 'RÉGLAGES À REPORTER DANS LE TRANCHEUR',
    'Machine visée     Bambu A1, buse 0,4 mm. Aucun G-code fourni.',
    'Matière           PLA contrasté ; ajuster les températures au filament utilisé.',
    `Hauteur courante  ${fmt(info.layerHeight, 2)} mm`,
    `Première couche   ${fmt(info.firstLayerHeight ?? info.layerHeight, 2)} mm — doit correspondre à ce calcul.`,
    'Orientation       Plaque à plat, QR vers le haut. Socle dans un travail séparé.',
    'Base indicative   4 parois, remplissage 20 %, à adapter au résultat attendu.',
    'Supports          Pas de supports prévus ; contrôler les ponts des poches au dos.', '',
    'UN CHANGEMENT DE FILAMENT POUR LA PLAQUE',
    `Couches 1 à ${info.changeLayer - 1} : ${firstColor}.`,
    `La dernière couche de cette couleur se termine à z = ${fmt(info.changeZ, 2)} mm.`,
    `Changer AVANT la couche ${info.changeLayer}, dont la face supérieure sera à z = ${fmt(info.changeZ + info.layerHeight, 2)} mm.`,
    `À partir de la couche ${info.changeLayer} : ${secondColor}.`,
    'Sans AMS : ajouter la pause/changement avant cette couche dans le trancheur.',
    'Avec AMS : vérifier la correspondance des deux composants et des bobines.',
    'Ne pas utiliser des couches adaptatives pour conserver ce calcul.', '',
    'CONTENU DU DOSSIER',
    '3MF de la plaque : assemblage aligné, chaque pièce affectée à son extrudeur.',
    '  Filament 1 = fond clair, filament 2 = modules du QR et texte.',
    '  Le projet doit avoir DEUX filaments configurés avant l’ouverture :',
    '  les teintes viennent de vos bobines, le fichier ne les impose pas.',
    'STL clair et sombre : même origine ; importer comme pièces d’un seul objet.',
    'STL complet : une géométrie unie ; utiliser le changement de couleur ci-dessus.',
    'STL du socle, le cas échéant : à imprimer séparément, dans une seule couleur.',
    'Aperçu SVG : face vectorielle du maillage, pas une photo de produit.',
    'Contrôle JSON : vérifications numériques des maillages, sans essai physique.', '',
    'CONTRÔLE DE LA COMMANDE',
    '1. Faire valider les textes, couleurs, dimensions et destination du QR.',
    '2. Scanner l’aperçu avec un téléphone ; vérifier qu’il ouvre le bon contenu.',
    '3. Contrôler le tranchage : deux couleurs, QR dégagé, pause au bon endroit.',
    '4. Après impression, vérifier le scan de face et en biais, puis les fixations.',
    '5. Pour un présentoir : vérifier l’insertion et la stabilité sur le comptoir.', '',
    'UTILISATION ET ENTRETIEN',
    'Prévu pour un usage intérieur. Éviter la chaleur et le soleil prolongé.',
    'Nettoyer avec un chiffon doux légèrement humide, sans solvant.',
    'Pas de revendication d’étanchéité, de tenue extérieure ou de charge.', '',
    'CONFIDENTIALITÉ',
    'Le QR et les fichiers de fabrication contiennent les informations encodées.',
    'Un QR wifi contient le mot de passe : garder ces fichiers privés.',
    'La destination du QR doit rester accessible ; aucun service de redirection fourni.', '',
    'GÉOMÉTRIE',
    `Volume géométrique : ${fmt(info.volumeCm3, 2)} cm³ (pas la consommation de filament).`,
    `Moteur : ${info.kernel ?? 'non renseigné'}.`,
    'Les contrôles numériques ne remplacent pas un contrôle sur la pièce imprimée.',
  );
  return lines.join('\n');
}
