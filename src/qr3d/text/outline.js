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
/** Largeur d'une ligne composee, en millimetres. */
export function lineWidth(police, ligne, sizeMm, spacingMm = 0) {
  if (!police || !ligne) return 0;
  const echelle = sizeMm / police.unitsPerEm;
  let x = 0;
  let precedent = null;
  for (const caractere of ligne) {
    const glyphe = police.charToGlyph(caractere);
    if (precedent) x += police.getKerningValue(precedent, glyphe) * echelle;
    x += (glyphe.advanceWidth ?? police.unitsPerEm / 2) * echelle + spacingMm;
    precedent = glyphe;
  }
  // Le dernier interlettrage ne compte pas : il n'y a plus de lettre apres.
  return Math.max(0, x - spacingMm);
}

/**
 * Decoupe un texte en lignes qui tiennent dans `maxWidthMm`.
 *
 * La coupure se fait aux espaces, jamais au milieu d'un mot : une plaque
 * porte des mots courts, et un mot coupe serait illisible grave. Un mot
 * plus large que la place disponible reste donc seul sur sa ligne et
 * depasse — c'est a la taille automatique, ou a l'avertissement de
 * debordement, de le rattraper.
 *
 * Les retours a la ligne tapes par l'utilisateur sont respectes.
 */
export function wrapText(police, texte, { sizeMm, spacingMm = 0, maxWidthMm = null }) {
  const lignes = [];
  for (const paragraphe of String(texte ?? '').split(/\r?\n/)) {
    const mots = paragraphe.replace(/[ \t]+/g, ' ').trim().split(' ').filter(Boolean);
    if (!mots.length) continue;
    if (!police || !Number.isFinite(maxWidthMm) || maxWidthMm <= 0) {
      lignes.push(mots.join(' '));
      continue;
    }
    let courante = '';
    for (const mot of mots) {
      const essai = courante ? `${courante} ${mot}` : mot;
      if (courante && lineWidth(police, essai, sizeMm, spacingMm) > maxWidthMm) {
        lignes.push(courante);
        courante = mot;
      } else {
        courante = essai;
      }
    }
    if (courante) lignes.push(courante);
  }
  return lignes;
}

/**
 * Plus grande taille de corps qui tienne dans la largeur en `maxLines`
 * lignes au plus, sans descendre sous `minSize`.
 *
 * Le parcours va du grand vers le petit : la premiere taille acceptee est
 * donc la plus grande. Le nombre de lignes ne peut que croitre quand la
 * taille augmente, ce qui rend ce parcours sur.
 */
export function autoTextSize(police, texte, { maxWidthMm, spacingMm = 0, maxLines = 3, minSize = 4, maxSize = 12 }) {
  if (!police || !String(texte ?? '').trim() || !(maxWidthMm > 0)) return maxSize;
  for (let taille = maxSize; taille >= minSize; taille -= 0.25) {
    const lignes = wrapText(police, texte, { sizeMm: taille, spacingMm, maxWidthMm });
    if (!lignes.length) return taille;
    const debordement = lignes.some((l) => lineWidth(police, l, taille, spacingMm) > maxWidthMm);
    if (lignes.length <= maxLines && !debordement) return taille;
  }
  return minSize;
}

/**
 * Compose un texte et renvoie des solides (contour + trous) en mm.
 *
 * Les lignes sont centrees les unes sur les autres et empilees vers le
 * bas. `buildModel` recentre ensuite le bloc entier dans sa bande.
 */
export function textToSolids(police, texte, { sizeMm, spacingMm = 0, tolerance = 0.04, maxWidthMm = null, interligne = 1.25 }) {
  if (!police) return [];
  const lignes = wrapText(police, texte, { sizeMm, spacingMm, maxWidthMm });
  if (!lignes.length) return [];

  const echelle = sizeMm / police.unitsPerEm;
  const hauteurLigne = sizeMm * interligne;
  const contours = [];

  lignes.forEach((ligne, indice) => {
    // Chaque ligne est centree sur x = 0.
    let x = -lineWidth(police, ligne, sizeMm, spacingMm) / 2;
    // `pathToContours` inverse Y : pour descendre une ligne dans le repere
    // final, il faut donc AUGMENTER la coordonnee donnee a opentype.
    const ligneDeBase = indice * hauteurLigne;
    let precedent = null;
    for (const caractere of ligne) {
      const glyphe = police.charToGlyph(caractere);
      if (precedent) x += police.getKerningValue(precedent, glyphe) * echelle;
      if (caractere !== ' ') {
        contours.push(...pathToContours(glyphe.getPath(x, ligneDeBase, sizeMm), tolerance));
      }
      x += (glyphe.advanceWidth ?? police.unitsPerEm / 2) * echelle + spacingMm;
      precedent = glyphe;
    }
  });

  // Simplification apres coup : elle retire les points que la subdivision
  // a poses sur des portions presque droites.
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
