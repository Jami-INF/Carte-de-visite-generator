// Outils sur les contours 2D : simplification, orientation, imbrication.
//
// Le texte et les logos arrivent tous deux sous forme d'un paquet de
// contours fermés, sans indication de ce qui est plein et de ce qui est
// creux : le « o » a un contour extérieur et un intérieur, un logo peut
// avoir des découpes. C'est ici qu'on démêle les deux, pour alimenter
// `Mesh.addSlab({ outline, through })`.

import { signedArea, toCCW, toCW } from './mesh.js';

export { signedArea };

// Point dans polygone, par lancer de rayon horizontal.
export function pointInPolygon([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function boundingBox(ring) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/**
 * Simplification de Douglas-Peucker.
 *
 * Sur un contour en escalier issu d'une image, elle recoupe les marches en
 * diagonales : c'est exactement l'effet recherché. La tolérance se règle
 * bien en dessous de ce qu'une buse de 0,4 mm sait restituer, donc rien de
 * visible n'est perdu.
 */
export function simplify(ring, tolerance) {
  if (ring.length < 4 || tolerance <= 0) return ring;

  const keep = new Uint8Array(ring.length);
  keep[0] = 1;
  keep[ring.length - 1] = 1;

  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    if (last - first < 2) continue;

    const [ax, ay] = ring[first];
    const [bx, by] = ring[last];
    const dx = bx - ax;
    const dy = by - ay;
    const norm = Math.hypot(dx, dy);

    let worst = -1;
    let worstIndex = -1;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = ring[i];
      const distance =
        norm < 1e-12
          ? Math.hypot(px - ax, py - ay)
          : Math.abs(dy * px - dx * py + bx * ay - by * ax) / norm;
      if (distance > worst) {
        worst = distance;
        worstIndex = i;
      }
    }

    if (worst > tolerance) {
      keep[worstIndex] = 1;
      stack.push([first, worstIndex], [worstIndex, last]);
    }
  }

  const out = [];
  for (let i = 0; i < ring.length; i++) if (keep[i]) out.push(ring[i]);
  return out.length >= 3 ? out : ring;
}

// Un contour fermé n'a pas de « premier » point : on le coupe en deux pour
// que Douglas-Peucker ne fige pas arbitrairement un sommet de départ.
export function simplifyClosed(ring, tolerance) {
  if (ring.length < 8 || tolerance <= 0) return ring;
  const half = Math.floor(ring.length / 2);
  const a = simplify(ring.slice(0, half + 1), tolerance);
  const b = simplify(ring.slice(half), tolerance);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/**
 * Démêle une liste de contours fermés en solides.
 *
 * Un contour imbriqué dans un nombre pair d'autres est plein, dans un
 * nombre impair il est creux. Chaque creux est rattaché au plus petit
 * plein qui le contient — ce qui gère le point du « i » dans le « ï »
 * comme le trou du « 8 ».
 *
 * @returns {{outline: number[][], holes: number[][][]}[]}
 */
export function groupContours(contours) {
  const rings = contours.filter((c) => c.length >= 3 && Math.abs(signedArea(c)) > 1e-9);
  if (!rings.length) return [];

  const infos = rings.map((ring) => ({
    ring,
    area: Math.abs(signedArea(ring)),
    box: boundingBox(ring),
  }));

  const contains = (a, b) => {
    // Test rapide par boîte englobante avant le lancer de rayon.
    if (a.box.x0 > b.box.x0 || a.box.y0 > b.box.y0) return false;
    if (a.box.x1 < b.box.x1 || a.box.y1 < b.box.y1) return false;
    return pointInPolygon(b.ring[0], a.ring);
  };

  const depth = infos.map((info, i) =>
    infos.reduce((n, other, j) => (i !== j && contains(other, info) ? n + 1 : n), 0),
  );

  const solids = [];
  const parentOf = new Map();

  infos.forEach((info, i) => {
    if (depth[i] % 2 === 0) {
      parentOf.set(i, solids.length);
      solids.push({ outline: toCCW(info.ring), holes: [] });
    }
  });

  infos.forEach((info, i) => {
    if (depth[i] % 2 === 0) return;
    // Parent = le plus petit contour plein qui le contient.
    let best = -1;
    infos.forEach((other, j) => {
      if (i === j || depth[j] % 2 !== 0) return;
      if (!contains(other, info)) return;
      if (best === -1 || other.area < infos[best].area) best = j;
    });
    if (best !== -1) solids[parentOf.get(best)].holes.push(toCW(info.ring));
  });

  return solids;
}

// Déplace et met à l'échelle un paquet de solides.
export function transformSolids(solids, { scale = 1, dx = 0, dy = 0 }) {
  const map = (ring) => ring.map(([x, y]) => [x * scale + dx, y * scale + dy]);
  return solids.map((s) => ({ outline: map(s.outline), holes: s.holes.map(map) }));
}

export function solidsBounds(solids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of solids) {
    const b = boundingBox(s.outline);
    x0 = Math.min(x0, b.x0);
    y0 = Math.min(y0, b.y0);
    x1 = Math.max(x1, b.x1);
    y1 = Math.max(y1, b.y1);
  }
  if (!Number.isFinite(x0)) return null;
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
