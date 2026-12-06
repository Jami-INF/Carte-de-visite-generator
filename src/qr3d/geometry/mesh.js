import earcut from 'earcut';

// Constructeur de maillages triangulaires.
//
// Principe de toute la géométrie de cet outil : on n'utilise JAMAIS
// d'opération booléenne (CSG). Tout est exprimé comme un empilement
// d'« extrusions de profils 2D » — des solides fermés construits
// directement, dont on contrôle l'orientation des faces. Résultat : des
// maillages exacts, fermés, qu'aucun trancheur n'a besoin de réparer.
//
// Repère : X et Y au sol (plateau), Z vers le haut.

const EPS = 1e-9;

// Aire signée d'un anneau : > 0 = sens antihoraire (CCW).
export function signedArea(ring) {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export const toCCW = (ring) => (signedArea(ring) < 0 ? [...ring].reverse() : ring);
export const toCW = (ring) => (signedArea(ring) > 0 ? [...ring].reverse() : ring);

// Triangule un profil (contour + trous) dans le plan XY.
// Renvoie des triplets de points 2D, tous orientés CCW : l'orientation ne
// dépend donc pas du comportement interne d'earcut.
function triangulate(outline, holes = []) {
  const flat = [];
  const holeIndices = [];
  for (const [x, y] of outline) flat.push(x, y);
  for (const hole of holes) {
    if (hole.length < 3) continue;
    holeIndices.push(flat.length / 2);
    for (const [x, y] of hole) flat.push(x, y);
  }

  const idx = earcut(flat, holeIndices, 2);
  const out = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = [flat[idx[i] * 2], flat[idx[i] * 2 + 1]];
    const b = [flat[idx[i + 1] * 2], flat[idx[i + 1] * 2 + 1]];
    const c = [flat[idx[i + 2] * 2], flat[idx[i + 2] * 2 + 1]];
    const area =
      (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < EPS) continue; // triangle dégénéré : inutile
    out.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  return out;
}

export class Mesh {
  constructor(name = 'piece') {
    this.name = name;
    this.v = []; // plat : 9 nombres par triangle
  }

  get triangleCount() {
    return this.v.length / 9;
  }

  get isEmpty() {
    return this.v.length === 0;
  }

  // Triangle orienté : la normale sortante est (b−a) × (c−a).
  tri(a, b, c) {
    this.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    return this;
  }

  // Capot horizontal à l'altitude z. `up` = normale vers +Z.
  cap(outline, holes, z, up) {
    for (const [a, b, c] of triangulate(outline, holes)) {
      const pa = [a[0], a[1], z];
      const pb = [b[0], b[1], z];
      const pc = [c[0], c[1], z];
      if (up) this.tri(pa, pb, pc);
      else this.tri(pa, pc, pb);
    }
    return this;
  }

  // Paroi verticale le long d'un anneau, de z0 à z1. L'orientation des
  // normales découle du sens de l'anneau : CCW → normales vers l'extérieur,
  // CW → normales vers l'intérieur (ce qu'il faut pour un trou).
  wall(ring, z0, z1) {
    for (let i = 0, n = ring.length; i < n; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % n];
      if (Math.abs(x1 - x2) < EPS && Math.abs(y1 - y2) < EPS) continue;
      const b1 = [x1, y1, z0];
      const b2 = [x2, y2, z0];
      const t2 = [x2, y2, z1];
      const t1 = [x1, y1, z1];
      this.tri(b1, b2, t2);
      this.tri(b1, t2, t1);
    }
    return this;
  }

  /**
   * Dalle fermée : un solide unique, de z0 à z1, avec éventuellement des
   * trous traversants et des poches débouchant d'un seul côté.
   *
   * C'est la primitive qui couvre tout : plaque, cadre, trou de porte-clés,
   * logement d'aimant, profil de chevalet.
   *
   * @param outline        contour extérieur (tableau de [x, y])
   * @param through        trous traversants
   * @param pocketsBottom  poches ouvertes vers le bas : { profile, depth }
   * @param pocketsTop     poches ouvertes vers le haut : { profile, depth }
   */
  addSlab({ outline, z0, z1, through = [], pocketsBottom = [], pocketsTop = [] }) {
    const out = toCCW(outline);
    const thru = through.map(toCW);
    const pb = pocketsBottom.map((p) => ({ ...p, ring: toCW(p.profile) }));
    const pt = pocketsTop.map((p) => ({ ...p, ring: toCW(p.profile) }));

    // Capots : les trous traversants percent les deux faces, chaque poche
    // ne perce que la sienne.
    this.cap(out, [...thru, ...pb.map((p) => p.ring)].map(toCW), z0, false);
    this.cap(out, [...thru, ...pt.map((p) => p.ring)].map(toCW), z1, true);

    // Paroi extérieure + parois des trous traversants.
    this.wall(out, z0, z1);
    for (const ring of thru) this.wall(ring, z0, z1);

    // Poches : paroi sur la profondeur, puis plafond ou plancher qui ferme.
    for (const p of pb) {
      const zTop = z0 + p.depth;
      this.wall(p.ring, z0, zTop);
      this.cap(toCCW(p.ring), [], zTop, false); // plafond vu du dessous
    }
    for (const p of pt) {
      const zBot = z1 - p.depth;
      this.wall(p.ring, zBot, z1);
      this.cap(toCCW(p.ring), [], zBot, true); // plancher vu du dessus
    }
    return this;
  }

  // Boîte axée sur les axes, de (x, y, z) à (x+w, y+d, z+h). 12 triangles,
  // normales sortantes. C'est le chemin rapide des modules du QR.
  addBox(x, y, z, w, d, h) {
    const x2 = x + w;
    const y2 = y + d;
    const z2 = z + h;
    const p000 = [x, y, z];
    const p100 = [x2, y, z];
    const p110 = [x2, y2, z];
    const p010 = [x, y2, z];
    const p001 = [x, y, z2];
    const p101 = [x2, y, z2];
    const p111 = [x2, y2, z2];
    const p011 = [x, y2, z2];
    this.tri(p001, p101, p111).tri(p001, p111, p011); // +Z
    this.tri(p000, p010, p110).tri(p000, p110, p100); // −Z
    this.tri(p000, p100, p101).tri(p000, p101, p001); // −Y
    this.tri(p010, p011, p111).tri(p010, p111, p110); // +Y
    this.tri(p000, p001, p011).tri(p000, p011, p010); // −X
    this.tri(p100, p110, p111).tri(p100, p111, p101); // +X
    return this;
  }

  // --- transformations ---------------------------------------------------

  translate(dx, dy, dz) {
    for (let i = 0; i < this.v.length; i += 3) {
      this.v[i] += dx;
      this.v[i + 1] += dy;
      this.v[i + 2] += dz;
    }
    return this;
  }

  // Quart de tour autour de X : (x, y, z) → (x, −z, y). Une rotation
  // conserve l'orientation, donc les normales restent sortantes.
  rotateX90() {
    for (let i = 0; i < this.v.length; i += 3) {
      const y = this.v[i + 1];
      const z = this.v[i + 2];
      this.v[i + 1] = -z;
      this.v[i + 2] = y;
    }
    return this;
  }

  // --- mesures -----------------------------------------------------------

  bbox() {
    if (this.isEmpty) return null;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.v.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const val = this.v[i + k];
        if (val < min[k]) min[k] = val;
        if (val > max[k]) max[k] = val;
      }
    }
    return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
  }

  // Volume par la formule des tétraèdres signés. Un volume négatif ou
  // manifestement faux révèle des normales inversées : c'est à ce titre un
  // contrôle, pas seulement une information (voir critère A4 du CDC).
  volume() {
    let vol = 0;
    for (let i = 0; i < this.v.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = this.v.slice(i, i + 9);
      vol +=
        (ax * (by * cz - bz * cy) -
          ay * (bx * cz - bz * cx) +
          az * (bx * cy - by * cx)) /
        6;
    }
    return vol;
  }

  /**
   * Contrôle de fermeture (critère A3 du CDC).
   *
   * Invariant vérifié : pour toute arête orientée a→b, il existe autant
   * d'arêtes b→a. Vrai pour toute réunion de surfaces fermées orientées,
   * y compris plusieurs solides disjoints dans un même maillage.
   */
  checkClosed() {
    const edges = new Map();
    const key = (i, j) =>
      `${this.v[i].toFixed(5)},${this.v[i + 1].toFixed(5)},${this.v[i + 2].toFixed(5)}|` +
      `${this.v[j].toFixed(5)},${this.v[j + 1].toFixed(5)},${this.v[j + 2].toFixed(5)}`;

    for (let t = 0; t < this.v.length; t += 9) {
      const p = [t, t + 3, t + 6];
      for (let e = 0; e < 3; e++) {
        const k = key(p[e], p[(e + 1) % 3]);
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }

    let dangling = 0;
    for (const [k, n] of edges) {
      const [a, b] = k.split('|');
      if ((edges.get(`${b}|${a}`) ?? 0) !== n) dangling++;
    }
    return { ok: dangling === 0, dangling, edgeCount: edges.size };
  }
}

// Réunit plusieurs maillages en un seul (même couleur, même objet exporté).
export function mergeMeshes(name, meshes) {
  const m = new Mesh(name);
  for (const src of meshes) {
    if (!src || src.isEmpty) continue;
    // Boucle et non `push(...src.v)` : l'étalement d'un tableau de plusieurs
    // dizaines de milliers d'éléments dépasse la limite d'arguments.
    for (let i = 0; i < src.v.length; i++) m.v.push(src.v[i]);
  }
  return m;
}
