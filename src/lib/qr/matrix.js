import QRCode from 'qrcode';

// Accès à la matrice brute du QR code, sans passer par une image.
//
// `QRCode.create()` expose `modules.size` (côté n) et `modules.data`
// (Uint8Array de n*n, 1 = module sombre). La zone de silence n'y est PAS
// incluse : c'est à nous de l'ajouter, et c'est la première cause de QR
// imprimé illisible quand on l'oublie.

// 4 modules de chaque côté : minimum imposé par la norme ISO/IEC 18004.
export const QUIET_ZONE = 4;

export const ECC_LEVELS = {
  L: { label: 'L — 7 %', detail: 'le plus compact, le moins tolérant' },
  M: { label: 'M — 15 %', detail: 'bon compromis, recommandé' },
  Q: { label: 'Q — 25 %', detail: 'plus robuste, plus grand' },
  H: { label: 'H — 30 %', detail: 'très robuste, coûte +4 à +8 modules de côté' },
};
export const DEFAULT_ECC = 'M';

/**
 * Calcule la matrice d'un QR code, zone de silence comprise.
 *
 * @returns {null | {
 *   grid: boolean[][],  // N×N, true = module sombre
 *   size: number,       // N = n + 2 × QUIET_ZONE
 *   raw: number,        // n, sans zone de silence
 *   version: number,    // 1 à 40
 *   ecc: string,
 *   darkCount: number,
 * }} null si le contenu est vide ou trop long pour un QR code.
 */
export function buildMatrix(payload, ecc = DEFAULT_ECC) {
  if (!payload) return null;

  let qr;
  try {
    qr = QRCode.create(payload, { errorCorrectionLevel: ecc });
  } catch {
    // Contenu au-delà de la version 40 : aucun QR code ne peut l'encoder.
    return null;
  }

  const raw = qr.modules.size;
  const data = qr.modules.data;
  const size = raw + 2 * QUIET_ZONE;

  const grid = Array.from({ length: size }, () => new Array(size).fill(false));
  let darkCount = 0;
  for (let y = 0; y < raw; y++) {
    for (let x = 0; x < raw; x++) {
      if (data[y * raw + x]) {
        grid[y + QUIET_ZONE][x + QUIET_ZONE] = true;
        darkCount++;
      }
    }
  }

  return { grid, size, raw, version: qr.version, ecc, darkCount };
}

// Matrice inversée, bornée à la plaque : sert à construire la couche claire
// percée du mode gravé (le « négatif » du code).
export function invertGrid(grid) {
  return grid.map((row) => row.map((cell) => !cell));
}
