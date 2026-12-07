import { groupContours, simplifyClosed, solidsBounds } from '../geometry/contours.js';
import { dilate } from '../geometry/features.js';

// Transformation d'une image en contours imprimables.
//
//   image → bitmap seuillé → contours en escalier → simplification → mm
//
// Le seuillage est volontairement binaire : une buse ne sait pas faire de
// demi-teinte. Un logo en niveaux de gris doit donc être tranché quelque
// part, et autant que ce soit l'utilisateur qui décide où.

export const MODES_MASQUE = {
  auto: { label: 'Automatique', hint: 'Transparence si elle existe, sinon luminosité' },
  luminance: { label: 'Luminosité', hint: 'Le foncé devient plein' },
  alpha: { label: 'Transparence', hint: 'L’opaque devient plein' },
};

function chargerImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = url;
  });
}

export function bitmapDimensions(widthMm, sourceW, sourceH, pxPerMm = 12) {
  if (sourceW <= 0 || sourceH <= 0 || !Number.isFinite(sourceW / sourceH) || sourceW / sourceH > 50 || sourceH / sourceW > 50) throw new Error('Logo trop allongé : recadrez l’image autour de son dessin.');
  const fit = Math.min(1, 1200 / (widthMm * pxPerMm), 1200 / (widthMm * pxPerMm * sourceH / sourceW));
  const w = Math.max(1, Math.round(widthMm * pxPerMm * fit));
  const h = Math.max(1, Math.round(w * sourceH / sourceW));
  return { w, h, pxPerMm: w / widthMm };
}

/**
 * Fichier image → grille binaire.
 *
 * Fonctionne pour PNG, JPEG, WebP et SVG : le SVG est rastérisé par le
 * navigateur, ce qui évite d'écrire un interpréteur de chemins SVG.
 */
export async function fileToBitmap(
  source,
  { widthMm = 30, pxPerMm = 12, threshold = 0.55, invert = false, mode = 'auto', thickenMm = 0 } = {},
) {
  // `source` accepte aussi bien un fichier choisi à l'instant qu'une Data
  // URL relue du stockage local au rechargement de la page.
  const estUrl = typeof source === 'string';
  const url = estUrl ? source : URL.createObjectURL(source);
  let img;
  try {
    img = await chargerImage(url);
  } finally {
    if (!estUrl) URL.revokeObjectURL(url);
  }

  // Un SVG sans dimensions intrinsèques peut arriver à 0 : on lui en donne.
  const sourceW = img.naturalWidth || 512;
  const sourceH = img.naturalHeight || 512;

  if (!Number.isFinite(widthMm) || widthMm < 8 || widthMm > 100 || !Number.isFinite(thickenMm) || thickenMm < 0 || thickenMm > 2 || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('Dimensions ou seuil du logo invalides.');
  const { w, h, pxPerMm: effectivePxPerMm } = bitmapDimensions(widthMm, sourceW, sourceH, pxPerMm);
  // La résolution change pour conserver le rapport d'aspect. Un pixel
  // doit garder la même taille en mm en X et en Y.

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const pixels = ctx.getImageData(0, 0, w, h).data;

  // Mode automatique : si l'image a une vraie couche de transparence,
  // c'est elle qui porte la forme ; sinon on se rabat sur la luminosité.
  let effectif = mode;
  if (mode === 'auto') {
    let transparents = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) transparents++;
    effectif = transparents > pixels.length / 4 / 20 ? 'alpha' : 'luminance';
  }

  let grid = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < grid.length; i++, p += 4) {
    let plein;
    if (effectif === 'alpha') {
      plein = pixels[p + 3] >= 128;
    } else {
      // Sur fond transparent, on considère le pixel comme blanc.
      const a = pixels[p + 3] / 255;
      const r = pixels[p] * a + 255 * (1 - a);
      const g = pixels[p + 1] * a + 255 * (1 - a);
      const b = pixels[p + 2] * a + 255 * (1 - a);
      const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      plein = luminance < threshold;
    }
    grid[i] = plein !== invert ? 1 : 0;
  }

  if (thickenMm > 0) grid = dilate(grid, w, h, (thickenMm / 2) * effectivePxPerMm);

  return { grid, w, h, pxPerMm: effectivePxPerMm, mode: effectif };
}

/**
 * Comble les pincements en diagonale.
 *
 * Deux pixels pleins qui ne se touchent que par un coin donneraient deux
 * solides reliés par une arête d'épaisseur nulle : géométrie ambiguë pour
 * le traçage, et pincement non imprimable. On ajoute un pixel — soit
 * 0,08 mm à 12 px/mm, invisible.
 */
export function fillDiagonalPinches(grid, w, h) {
  const out = Uint8Array.from(grid);
  for (let y = 0; y + 1 < h; y++) {
    for (let x = 0; x + 1 < w; x++) {
      const tl = out[y * w + x];
      const tr = out[y * w + x + 1];
      const bl = out[(y + 1) * w + x];
      const br = out[(y + 1) * w + x + 1];
      if (tl && br && !tr && !bl) out[y * w + x + 1] = 1;
      else if (tr && bl && !tl && !br) out[y * w + x] = 1;
    }
  }
  return out;
}

/**
 * Bitmap → contours fermés, en coordonnées de pixels.
 *
 * On émet les arêtes du bord de chaque pixel plein dont le voisin est
 * vide, orientées dans le même sens, puis on les chaîne bout à bout. Une
 * fois les pincements comblés, chaque sommet n'a qu'une arête sortante :
 * le chaînage est donc sans ambiguïté.
 */
export function bitmapToContours(grid, w, h) {
  const plein = (x, y) => x >= 0 && y >= 0 && x < w && y < h && grid[y * w + x] === 1;
  const key = (x, y) => x * 8192 + y;

  const sortantes = new Map();
  const ajouter = (ax, ay, bx, by) => sortantes.set(key(ax, ay), [bx, by]);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!plein(x, y)) continue;
      if (!plein(x, y - 1)) ajouter(x, y, x + 1, y);
      if (!plein(x + 1, y)) ajouter(x + 1, y, x + 1, y + 1);
      if (!plein(x, y + 1)) ajouter(x + 1, y + 1, x, y + 1);
      if (!plein(x - 1, y)) ajouter(x, y + 1, x, y);
    }
  }

  const contours = [];
  const vus = new Set();
  for (const depart of sortantes.keys()) {
    if (vus.has(depart)) continue;

    const contour = [];
    let courant = depart;
    let garde = 0;
    while (!vus.has(courant) && sortantes.has(courant) && garde++ < 4 * w * h) {
      vus.add(courant);
      const x = Math.floor(courant / 8192);
      const y = courant % 8192;
      contour.push([x, y]);
      const [nx, ny] = sortantes.get(courant);
      courant = key(nx, ny);
    }
    if (contour.length >= 4) contours.push(contour);
  }
  return contours;
}

/**
 * Chaîne complète : bitmap → solides en millimètres, centrés sur l'origine.
 *
 * @returns {{ solids, bounds } | null}
 */
export function bitmapToSolids({ grid, w, h, pxPerMm }, { toleranceMm = 0.08 } = {}) {
  const propre = fillDiagonalPinches(grid, w, h);
  const bruts = bitmapToContours(propre, w, h);
  if (!bruts.length) return null;
  if (bruts.length > 500 || bruts.reduce((n, c) => n + c.length, 0) > 40000) throw new Error('Logo trop détaillé pour une impression nette. Utilisez un dessin monochrome plus simple.');

  const tolerancePx = Math.max(0.35, toleranceMm * pxPerMm);
  const simplifies = bruts
    .map((c) => simplifyClosed(c, tolerancePx))
    .filter((c) => c.length >= 3);

  // Passage en millimètres, Y remis vers le haut (l'image descend).
  const enMm = simplifies.map((c) => c.map(([x, y]) => [x / pxPerMm, (h - y) / pxPerMm]));

  const solids = groupContours(enMm);
  if (!solids.length) return null;

  const bounds = solidsBounds(solids);
  return { solids, bounds };
}

// Surface pleine, en mm² : sert à écarter une image vide ou toute noire.
export function filledFraction({ grid }) {
  let n = 0;
  for (let i = 0; i < grid.length; i++) n += grid[i];
  return n / grid.length;
}
