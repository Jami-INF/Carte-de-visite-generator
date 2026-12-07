import { FONTS, LOADERS } from './fonts/index.js';

// opentype.js pèse plus que tout le reste de la page réuni : on ne le
// charge que si du texte est réellement demandé.
//
// Il est livré en deux variantes, et chaque outil choisit la sienne :
// Vite résout le module ES (exports nommés, pas d'export par défaut),
// Node résout le CommonJS (l'inverse). D'où la détection sur `parse`.
let opentypePromise = null;

function getOpentype() {
  if (!opentypePromise) {
    opentypePromise = import('opentype.js').then((mod) =>
      typeof mod.parse === 'function' ? mod : mod['default'],
    );
  }
  return opentypePromise;
}
import { groupContours, simplifyClosed } from '../geometry/contours.js';

export { FONTS };

// Transformation d'un texte en contours fermés, prêts à être extrudés.
//
// Les polices sont embarquées en base64 dans le code : la page a une CSP
// `connect-src 'none'` et ne peut donc rien télécharger. Chaque police est
// en import dynamique — on ne paie son poids que si on ajoute du texte.

const cache = new Map();

function base64ToBytes(b64) {
  const binaire = atob(b64);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

export async function loadFont(id) {
  if (cache.has(id)) return cache.get(id);
  const loader = LOADERS[id];
  if (!loader) throw new Error(`Police inconnue : ${id}`);
  const [opentype, module] = await Promise.all([getOpentype(), loader()]);
  const octets = base64ToBytes(module.default);
  const police = opentype.parse(octets.buffer);
  cache.set(id, police);
  return police;
}

export function isFontLoaded(id) {
  return cache.has(id);
}

// --- courbes → polylignes -------------------------------------------------

function quadPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [
    u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
    u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
  ];
}

// Nombre de segments proportionné à la longueur du polygone de contrôle :
// une petite courbe n'a pas besoin d'autant de points qu'une grande.
function segmentCount(points, tolerance) {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return Math.max(2, Math.min(32, Math.ceil(length / Math.max(tolerance * 6, 1e-6))));
}

/**
 * Chemin opentype → contours fermés, en millimètres, Y vers le haut.
 *
 * opentype travaille en Y vers le bas (convention écran) : on inverse,
 * sinon le texte sortirait à l'envers sur la plaque.
 */
function pathToContours(path, tolerance) {
  const contours = [];
  let courant = null;
  let curseur = [0, 0];

  const pousser = (point) => {
    if (!courant) return;
    const dernier = courant[courant.length - 1];
    if (!dernier || Math.abs(dernier[0] - point[0]) > 1e-9 || Math.abs(dernier[1] - point[1]) > 1e-9) {
      courant.push(point);
    }
  };

  for (const cmd of path.commands) {
    switch (cmd.type) {
      case 'M':
        if (courant && courant.length >= 3) contours.push(courant);
        curseur = [cmd.x, -cmd.y];
        courant = [curseur];
        break;
      case 'L':
        curseur = [cmd.x, -cmd.y];
        pousser(curseur);
        break;
      case 'Q': {
        const p0 = curseur;
        const p1 = [cmd.x1, -cmd.y1];
        const p2 = [cmd.x, -cmd.y];
        const n = segmentCount([p0, p1, p2], tolerance);
        for (let i = 1; i <= n; i++) pousser(quadPoint(p0, p1, p2, i / n));
        curseur = p2;
        break;
      }
      case 'C': {
        const p0 = curseur;
        const p1 = [cmd.x1, -cmd.y1];
        const p2 = [cmd.x2, -cmd.y2];
        const p3 = [cmd.x, -cmd.y];
        const n = segmentCount([p0, p1, p2, p3], tolerance);
        for (let i = 1; i <= n; i++) pousser(cubicPoint(p0, p1, p2, p3, i / n));
        curseur = p3;
        break;
      }
      case 'Z':
        if (courant && courant.length >= 3) contours.push(courant);
        courant = null;
        break;
      default:
        break;
    }
  }
  if (courant && courant.length >= 3) contours.push(courant);
  return contours;
}

/**
 * Compose un texte et renvoie des solides (contour + trous) en mm.
 *
 * @param police      objet opentype
 * @param texte       chaîne à composer
 * @param sizeMm      hauteur de corps en millimètres
 * @param spacingMm   interlettrage additionnel
 * @param tolerance   écart maximal de la polyligne à la courbe
 */
export function textToSolids(police, texte, { sizeMm, spacingMm = 0, tolerance = 0.04 }) {
  const propre = (texte ?? '').replace(/\s+/g, ' ').trim();
  if (!propre || !police) return [];

  const echelle = sizeMm / police.unitsPerEm;
  const contours = [];
  let x = 0;
  let precedent = null;

  for (const caractere of propre) {
    const glyphe = police.charToGlyph(caractere);
    if (precedent) x += police.getKerningValue(precedent, glyphe) * echelle;

    if (caractere !== ' ') {
      const chemin = glyphe.getPath(x, 0, sizeMm);
      contours.push(...pathToContours(chemin, tolerance));
    }

    x += (glyphe.advanceWidth ?? police.unitsPerEm / 2) * echelle + spacingMm;
    precedent = glyphe;
  }

  // Simplification après coup : elle retire les points que la subdivision
  // a posés sur des portions presque droites.
  const simplifies = contours.map((c) => simplifyClosed(c, tolerance / 2));
  return groupContours(simplifies);
}

/**
 * Largeur du fût vertical, en fraction de cadratin.
 *
 * Mesurée sur le « I », dont le dessin se réduit au fût dans toutes les
 * polices sans empattement proposées ici. C'est une approximation, mais
 * elle sert seulement à proposer une taille de départ : le contrôle qui
 * fait foi est l'ouverture morphologique du texte composé.
 */
export function stemRatio(police) {
  const glyphe = police.charToGlyph('I');
  const boite = glyphe.getBoundingBox();
  const largeur = boite.x2 - boite.x1;
  if (!Number.isFinite(largeur) || largeur <= 0) return 0.1;
  return largeur / police.unitsPerEm;
}

// Taille de corps minimale pour que le fût atteigne `minWidthMm`.
export function minReadableSize(police, minWidthMm) {
  return minWidthMm / stemRatio(police);
}
