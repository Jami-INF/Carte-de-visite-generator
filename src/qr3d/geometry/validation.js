import { DEFAULT_LAYER, LAYER_HEIGHTS, MAX_PLATE, MODELS, MODES } from './params.js';

export class ModelValidationError extends Error {
  constructor(errors) {
    super(errors.join(' '));
    this.name = 'ModelValidationError';
    this.errors = errors;
  }
}

// Appelée avant toute allocation géométrique : HTML et localStorage ne
// sont pas des sources de paramètres validés.
export function validateInput({ kind, mode, params, matrix, layerHeight = DEFAULT_LAYER, firstLayerHeight = 0.2 }) {
  const errors = [];
  if (!MODELS[kind]) errors.push('Choisissez un objet disponible.');
  if (!MODES[mode]) errors.push('Choisissez un rendu disponible.');
  if (!LAYER_HEIGHTS.includes(layerHeight)) errors.push('Choisissez une hauteur de couche proposée.');
  if (!Number.isFinite(firstLayerHeight) || firstLayerHeight < 0.08 || firstLayerHeight > 0.32) errors.push('Première couche : hauteur comprise entre 0,08 et 0,32 mm.');
  if (!matrix || !Number.isInteger(matrix.size) || matrix.size < 29 || matrix.size > 185 ||
    matrix.grid?.length !== matrix.size || matrix.grid.some((row) => row.length !== matrix.size)) {
    errors.push('Matrice QR invalide ou trop grande.');
  }
  const p = { ...MODELS[kind]?.defaults, ...params };
  const ranges = {
    module: [0.8, 8], thickness: [1.2, 8], relief: [0.2, 2], engrave: [0.2, 1.6],
    margin: [2, 12], radius: [0, 20], frame: [0, 3], tab: [0, 20],
    hole: [0, 8], magnet: [0, 40], magnetDepth: [0.5, 5], tilt: [0, 25],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (p[key] === undefined) continue;
    if (typeof p[key] !== 'number' || !Number.isFinite(p[key]) || p[key] < min || p[key] > max) {
      errors.push(`${({ module: 'Module', thickness: 'Épaisseur', engrave: 'Gravure', relief: 'Relief', margin: 'Marge', radius: 'Arrondi', frame: 'Cadre', tab: 'Languette', hole: 'Trou', magnet: 'Aimant', magnetDepth: 'Profondeur d’aimant', tilt: 'Inclinaison' })[key]} : valeur attendue entre ${min} et ${max}.`);
    }
  }
  if (p.targetWidth != null && (!Number.isFinite(p.targetWidth) || p.targetWidth < 40 || p.targetWidth > MAX_PLATE)) {
    errors.push(`La largeur doit être comprise entre 40 et ${MAX_PLATE} mm.`);
  }
  if (kind === 'aimant' && ![1, 2].includes(p.magnetCount ?? 1)) errors.push('Choisissez un ou deux aimants.');
  if (p.frame > p.margin) errors.push('Le cadre ne doit pas dépasser la marge.');
  if (p.radius > p.margin * 3) errors.push('Réduisez les arrondis ou augmentez la marge pour préserver le QR.');
  if (kind === 'porte-cles' && (p.hole < 3 || p.tab < p.hole + 4)) {
    errors.push('Le porte-clés demande un trou d’au moins 3 mm et 2 mm de matière autour.');
  }
  if (kind === 'murale' && (p.hole < 3 || p.hole > 5)) errors.push('Les trous muraux doivent mesurer entre 3 et 5 mm.');
  if (errors.length) throw new ModelValidationError(errors);
  return p;
}

export function assertDimensions({ plateW, plateH, thickness, engrave, mode, layerHeight }) {
  const errors = [];
  if (plateW > MAX_PLATE || plateH > MAX_PLATE) errors.push(`La pièce dépasse ${MAX_PLATE} mm. Raccourcissez le contenu ou choisissez un QR moins dense.`);
  if (mode === 'grave' && thickness - engrave < Math.max(0.8, 3 * layerHeight) - 1e-6) {
    errors.push('La gravure laisse moins de 0,8 mm de fond (ou de trois couches). Épaississez la plaque ou réduisez la profondeur.');
  }
  if (errors.length) throw new ModelValidationError(errors);
}
