// Contrôle de finesse : « ce dessin a-t-il des traits qu'une buse de
// 0,4 mm ne sait pas imprimer ? »
//
// Le même contrôle sert au texte et aux logos, parce que dans les deux cas
// la question est la même : existe-t-il des parties pleines plus étroites
// que la largeur minimale imprimable ?
//
// Méthode : on rastérise le dessin, puis on lui applique une OUVERTURE
// morphologique (érosion suivie d'une dilatation du même rayon). Tout ce
// qui disparaît était plus fin que le double du rayon. La proportion de
// surface perdue est une mesure honnête de ce qui ne sortira pas.

import { boundingBox } from './contours.js';

/**
 * Rastérise des solides (contour + trous) par remplissage pair-impair.
 * @returns {{ grid: Uint8Array, w: number, h: number, x0: number, y0: number }}
 */
export function rasterize(solids, pxPerMm, padPx = 2) {
  const rings = solids.flatMap((s) => [s.outline, ...s.holes]);
  if (!rings.length) return null;

  let box = boundingBox(rings[0]);
  for (const ring of rings.slice(1)) {
    const b = boundingBox(ring);
    box = {
      x0: Math.min(box.x0, b.x0),
      y0: Math.min(box.y0, b.y0),
      x1: Math.max(box.x1, b.x1),
      y1: Math.max(box.y1, b.y1),
    };
  }

  const w = Math.ceil((box.x1 - box.x0) * pxPerMm) + 2 * padPx;
  const h = Math.ceil((box.y1 - box.y0) * pxPerMm) + 2 * padPx;
  if (w <= 0 || h <= 0 || w * h > 16e6) return null;

  const grid = new Uint8Array(w * h);
  const toPx = (x, y) => [
    (x - box.x0) * pxPerMm + padPx,
    (y - box.y0) * pxPerMm + padPx,
  ];

  // Remplissage pair-impair ligne par ligne : les trous se creusent seuls.
  const edges = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = toPx(...ring[i]);
      const [bx, by] = toPx(...ring[(i + 1) % ring.length]);
      if (ay !== by) edges.push({ ax, ay, bx, by });
    }
  }

  const crossings = [];
  for (let py = 0; py < h; py++) {
    const y = py + 0.5;
    crossings.length = 0;
    for (const e of edges) {
      const { ax, ay, bx, by } = e;
      if (y >= Math.min(ay, by) && y < Math.max(ay, by)) {
        crossings.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    if (crossings.length < 2) continue;
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const to = Math.min(w - 1, Math.floor(crossings[i + 1] - 0.5));
      for (let px = from; px <= to; px++) grid[py * w + px] = 1;
    }
  }

  return { grid, w, h, x0: box.x0 - padPx / pxPerMm, y0: box.y0 - padPx / pxPerMm };
}

/**
 * Transformée de distance par chanfrein 3-4, en pixels.
 * Distance de chaque pixel allumé au fond le plus proche.
 */
export function distanceTransform(grid, w, h) {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < grid.length; i++) d[i] = grid[i] ? INF : 0;

  const relax = (i, j, cost) => {
    const v = d[j] + cost;
    if (v < d[i]) d[i] = v;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      if (x > 0) relax(i, i - 1, 3);
      if (y > 0) relax(i, i - w, 3);
      if (x > 0 && y > 0) relax(i, i - w - 1, 4);
      if (x < w - 1 && y > 0) relax(i, i - w + 1, 4);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      if (x < w - 1) relax(i, i + 1, 3);
      if (y < h - 1) relax(i, i + w, 3);
      if (x < w - 1 && y < h - 1) relax(i, i + w + 1, 4);
      if (x > 0 && y < h - 1) relax(i, i + w - 1, 4);
    }
  }

  for (let i = 0; i < d.length; i++) d[i] /= 3; // chanfrein → pixels
  return d;
}

// Dilatation d'un rayon donné, en pixels. Sert à épaissir un logo dont
// les traits sont trop fins pour sortir.
export function dilate(grid, w, h, radiusPx) {
  if (radiusPx <= 0) return grid;
  const inverse = new Uint8Array(grid.length);
  for (let i = 0; i < grid.length; i++) inverse[i] = grid[i] ? 0 : 1;
  const d = distanceTransform(inverse, w, h); // distance au plein
  const out = new Uint8Array(grid.length);
  for (let i = 0; i < grid.length; i++) out[i] = d[i] <= radiusPx ? 1 : 0;
  return out;
}

export function erode(grid, w, h, radiusPx) {
  if (radiusPx <= 0) return grid;
  const d = distanceTransform(grid, w, h);
  const out = new Uint8Array(grid.length);
  for (let i = 0; i < grid.length; i++) out[i] = d[i] > radiusPx ? 1 : 0;
  return out;
}

/**
 * Part de la surface plus fine que `minWidthMm`.
 *
 * @returns {{ ok: boolean, lostFraction: number, areaMm2: number } | null}
 */
export function thinReport(solids, minWidthMm, pxPerMm = 12) {
  const raster = rasterize(solids, pxPerMm);
  if (!raster) return null;
  const { grid, w, h } = raster;

  let area = 0;
  for (let i = 0; i < grid.length; i++) area += grid[i];
  if (!area) return null;

  const radiusPx = (minWidthMm / 2) * pxPerMm;
  const opened = dilate(erode(grid, w, h, radiusPx), w, h, radiusPx);

  let kept = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] && opened[i]) kept++;

  const lostFraction = 1 - kept / area;
  return {
    // Un peu de perte est normal : les angles vifs et les extrémités de
    // trait disparaissent toujours à l'ouverture. Au-delà de 12 %, c'est
    // la forme elle-même qui est trop fine.
    ok: lostFraction < 0.12,
    lostFraction,
    areaMm2: area / (pxPerMm * pxPerMm),
  };
}
