// Décomposition d'une matrice booléenne en rectangles.
//
// Une boîte par module donnerait ~6 700 triangles pour un code wifi. La
// fusion gloutonne ramène à ~2 800. Le gain plafonne autour de 60 % : une
// matrice QR est bruitée par nature, les grands rectangles y sont rares en
// dehors des carrés de repérage. C'est suffisant, et il ne faut pas en
// attendre un ordre de grandeur (voir docs/CDC-generateur-qr-3d.md § 7.3).

/**
 * @param grid  matrice N×N de booléens
 * @returns {{x,y,w,h}[]} rectangles en coordonnées de modules, couvrant
 *          exactement les cellules vraies, sans trou ni recouvrement.
 */
export function decompose(grid) {
  const n = grid.length;
  if (!n) return [];

  // 1. Suites horizontales de cellules vraies, ligne par ligne.
  const runs = [];
  const byRow = new Map();
  for (let y = 0; y < n; y++) {
    let x = 0;
    const row = grid[y];
    while (x < n) {
      if (!row[x]) {
        x++;
        continue;
      }
      let x2 = x;
      while (x2 + 1 < n && row[x2 + 1]) x2++;
      if (!byRow.has(y)) byRow.set(y, []);
      byRow.get(y).push(runs.length);
      runs.push({ y, x, w: x2 - x + 1 });
      x = x2 + 1;
    }
  }

  // 2. Fusion verticale des suites dont le segment coïncide exactement.
  const used = new Array(runs.length).fill(false);
  const rects = [];
  for (let i = 0; i < runs.length; i++) {
    if (used[i]) continue;
    const r = runs[i];
    used[i] = true;
    let h = 1;
    for (let y = r.y + 1; y < n; y++) {
      const candidate = (byRow.get(y) ?? []).find(
        (j) => !used[j] && runs[j].x === r.x && runs[j].w === r.w,
      );
      if (candidate === undefined) break;
      used[candidate] = true;
      h++;
    }
    rects.push({ x: r.x, y: r.y, w: r.w, h });
  }
  return rects;
}

/**
 * Contrôle d'exactitude de la décomposition (critère A2 du CDC) :
 * recompose la matrice depuis les rectangles et la compare à l'originale.
 */
export function verifyDecomposition(grid, rects) {
  const n = grid.length;
  const seen = Array.from({ length: n }, () => new Array(n).fill(false));
  let overlap = 0;
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (seen[y][x]) overlap++;
        seen[y][x] = true;
      }
    }
  }
  let mismatch = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (seen[y][x] !== !!grid[y][x]) mismatch++;
  }
  return { ok: overlap === 0 && mismatch === 0, overlap, mismatch };
}
