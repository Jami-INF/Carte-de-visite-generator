import { MODELS, MODES } from '../geometry/params.js';

// Fiche d'impression : tout ce qu'il faut savoir pour sortir la pièce, y
// compris la hauteur EXACTE du changement de filament. C'est la pièce
// d'information qui fait la différence entre un QR qui se scanne et un
// bloc de plastique.

const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');

export function buildPrintSheet({ kind, mode, info, colors, payloadKind }) {
  const model = MODELS[kind]?.label ?? kind;
  const lines = [];

  lines.push(`MODÈLE 3D QR CODE — FICHE D'IMPRESSION`);
  lines.push(`${'='.repeat(46)}`);
  lines.push('');
  lines.push(`Modèle            ${model}`);
  lines.push(`Rendu             ${MODES[mode]?.label ?? mode}`);
  lines.push(`Contenu encodé    ${payloadKind}`);
  lines.push('');
  lines.push(`DIMENSIONS`);
  lines.push(`Plaque            ${fmt(info.plateW)} × ${fmt(info.plateH)} × ${fmt(info.totalHeight, 2)} mm`);
  lines.push(`Côté de module    ${fmt(info.module, 2)} mm`);
  lines.push(`Matrice           ${info.matrixSize} × ${info.matrixSize} modules (version ${info.version}, correction ${info.ecc})`);
  lines.push(`Matière estimée   ${fmt(info.volumeCm3, 2)} cm³`);
  if (info.stand) {
    lines.push(`Socle             ${fmt(info.stand[0])} × ${fmt(info.stand[1])} × ${fmt(info.stand[2])} mm`);
  }
  lines.push('');
  lines.push(`IMPRESSION`);
  lines.push(`Hauteur de couche ${fmt(info.layerHeight, 2)} mm`);
  lines.push(`Buse              0,4 mm`);
  lines.push(`Supports          aucun — la pièce est posée à plat`);
  lines.push(`Remplissage       15 % suffit`);
  lines.push('');
  lines.push(`CHANGEMENT DE FILAMENT — UN SEUL`);
  lines.push(`À z = ${fmt(info.changeZ, 2)} mm, soit au début de la couche ${info.changeLayer}.`);

  if (mode === 'relief') {
    lines.push(`  couches 1 à ${info.changeLayer - 1} : ${colors.light} (plaque)`);
    lines.push(`  à partir de ${info.changeLayer} : ${colors.dark} (modules)`);
  } else {
    lines.push(`  couches 1 à ${info.changeLayer - 1} : ${colors.dark} (socle)`);
    lines.push(`  à partir de ${info.changeLayer} : ${colors.light} (surface)`);
  }
  lines.push('');
  lines.push(`Sans AMS : insérer une pause à cette hauteur et changer la`);
  lines.push(`bobine à la main. Avec AMS : affecter les deux objets du 3MF.`);
  lines.push('');
  lines.push(`POURQUOI DEUX COULEURS SONT OBLIGATOIRES`);
  lines.push(`Un téléphone lit une différence de luminosité, pas un relief.`);
  lines.push(`Imprimé dans une seule couleur, ce code ne se scannera pas.`);
  lines.push('');
  lines.push(`AVANT D'IMPRIMER`);
  lines.push(`Scanner l'aperçu plat à l'écran avec un téléphone : si le code`);
  lines.push(`ne passe pas sur l'écran, il ne passera pas sur la plaque.`);

  return lines.join('\n');
}
