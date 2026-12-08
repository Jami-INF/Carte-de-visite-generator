// Paramètres, seuils physiques et modèles de produit.
//
// Les seuils ne sont pas décoratifs : ils encodent ce qu'une buse de 0,4 mm
// sait réellement imprimer. Voir docs/CDC-generateur-qr-3d.md § 5.

export const NOZZLE = 0.4;
export const LINE_WIDTH = 0.42; // largeur d'extrusion usuelle pour 0,4

// Un QR contient toujours des modules isolés : ce sont eux qui fixent la
// limite, pas les grands carrés de repérage.
export const MODULE_MIN = 1.6; // 4 largeurs d'extrusion
export const MODULE_SAFE = 2.0;

// Largeur minimale d'un trait plein — fût de lettre, branche de logo.
// Deux largeurs d'extrusion : en dessous, la buse ne pose plus deux
// cordons côte à côte et le trait devient irrégulier ou disparaît.
export const MIN_TRAIT = 0.8;
export const TRAIT_SUR = 1.2;

export const LAYER_HEIGHTS = [0.08, 0.12, 0.16, 0.2, 0.28];
export const DEFAULT_LAYER = 0.2;
export const DEFAULT_FIRST_LAYER = 0.2;
export const MAX_PLATE = 240; // marge sur un plateau A1 de 256 mm
export const QR_EDGE_CLEARANCE = 0.01; // microjeu contre les contacts par arête
export const STAND_INSERTION = 12;

// Zones de décoration, au-dessus et au-dessous du code.
export const ZONE_TYPES = {
  none: { label: 'Rien' },
  text: { label: 'Texte' },
  logo: { label: 'Logo' },
};

export const DEFAULT_ZONE = {
  type: 'none',
  text: '',
  font: 'inter-bold',
  size: 7,
  spacing: 0,
  logo: null, // { name, dataUrl } conservé hors du maillage
  logoWidth: 24,
  threshold: 0.55,
  invert: false,
  maskMode: 'auto',
  thicken: 0,
};

export function moduleStatus(moduleSize) {
  if (!Number.isFinite(moduleSize) || moduleSize <= 0) {
    return { level: 'block', message: 'Dimension invalide.' };
  }
  if (moduleSize < MODULE_MIN) {
    return {
      level: 'block',
      message:
        `Module de ${moduleSize.toFixed(2)} mm : moins de 4 largeurs ` +
        `d'extrusion pour une buse de ${NOZZLE} mm. Les modules isolés ` +
        `sortiraient irréguliers et le code ne se scannerait pas. ` +
        `Agrandissez la plaque ou raccourcissez le contenu.`,
    };
  }
  if (moduleSize < MODULE_SAFE) {
    return {
      level: 'warn',
      message:
        `Module de ${moduleSize.toFixed(2)} mm : imprimable mais à la ` +
        `limite. Visez ${MODULE_SAFE} mm pour être tranquille.`,
    };
  }
  return { level: 'ok', message: null };
}

// Arrondit une hauteur à un multiple de la hauteur de couche : une épaisseur
// de 0,75 mm en couches de 0,2 n'existe pas à l'impression.
export function snapToLayers(height, layerHeight = DEFAULT_LAYER) {
  const count = Math.max(1, Math.round(height / layerHeight));
  return { count, height: +(count * layerHeight).toFixed(3) };
}

export function snapSurfaceToLayers(height, layerHeight = DEFAULT_LAYER, firstLayerHeight = DEFAULT_FIRST_LAYER) {
  const count = Math.max(1, Math.round((height - firstLayerHeight) / layerHeight) + 1);
  return { count, height: +(firstLayerHeight + (count - 1) * layerHeight).toFixed(3) };
}

// Les modèles de produit. `defaults` sert à l'initialisation du formulaire.
export const MODELS = {
  plaque: {
    label: 'Plaque libre',
    hint: 'À poser ou à coller. Le modèle de base.',
    defaults: {
      module: 2.4,
      thickness: 2.8,
      relief: 0.8,
      engrave: 0.6,
      margin: 4,
      radius: 6,
      frame: 1.2,
      tab: 0,
      hole: 0,
      magnet: 0,
    },
  },
  'porte-cles': {
    label: 'Porte-clés',
    hint: 'Languette percée. Garder le contenu très court.',
    defaults: {
      module: 1.8,
      thickness: 2.8,
      relief: 0.6,
      engrave: 0.6,
      margin: 3,
      radius: 3,
      frame: 1.2,
      tab: 10,
      hole: 4.5,
      magnet: 0,
    },
  },
  aimant: {
    label: 'Plaque aimantée',
    hint: 'Logement pour aimant néodyme collé au dos.',
    defaults: {
      module: 2.2,
      thickness: 3.6,
      relief: 0.8,
      engrave: 0.6,
      margin: 4,
      radius: 6,
      frame: 1.2,
      tab: 0,
      hole: 0,
      magnet: 10,
      magnetDepth: 2,
      magnetCount: 2,
    },
  },
  chevalet: {
    label: 'Présentoir sur socle',
    hint: 'Plaque remplaçable et socle large. Idéal sur un comptoir.',
    defaults: {
      module: 2.6,
      thickness: 2.8,
      relief: 0.8,
      engrave: 0.6,
      margin: 5,
      radius: 6,
      frame: 1.2,
      tab: 0,
      hole: 0,
      magnet: 0,
      tilt: 15,
    },
  },
  murale: {
    label: 'Plaque murale',
    hint: 'Deux trous de fixation hors du QR. Vis et chevilles non fournies.',
    defaults: {
      module: 2.4, thickness: 3.2, relief: 0.6, engrave: 0.6,
      margin: 4, radius: 6, frame: 1.2, hole: 4, tab: 0, magnet: 0,
    },
  },
};

export const MODES = {
  grave: {
    label: 'Gravé',
    hint: 'Face claire, QR et texte en creux. Les détails sont protégés.',
  },
  relief: {
    label: 'En relief',
    hint: 'Modules en saillie sur la plaque.',
  },
};

export const DEFAULT_COLORS = {
  // Palette volontairement sobre : ce sont les bobines les plus courantes,
  // et le contraste noir/blanc est celui que les téléphones lisent le mieux.
  light: '#F2F2F2',
  dark: '#1A1A1A',
};
