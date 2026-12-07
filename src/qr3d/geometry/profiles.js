// Profils 2D servant de base aux extrusions. Tous renvoient un anneau
// orienté dans le sens antihoraire (CCW), sous forme de tableau de [x, y].

export function rect(x, y, w, h) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

// Rectangle à coins arrondis. `seg` = nombre de segments par quart de tour :
// 6 suffit visuellement, et un arrondi n'a pas besoin d'être parfait pour
// être agréable au toucher.
export function roundedRect(x, y, w, h, r, seg = 6) {
  const radius = Math.min(r, w / 2, h / 2);
  if (radius <= 0.001) return rect(x, y, w, h);

  const pts = [];
  const corners = [
    [x + w - radius, y + radius, -Math.PI / 2], // bas droit
    [x + w - radius, y + h - radius, 0], // haut droit
    [x + radius, y + h - radius, Math.PI / 2], // haut gauche
    [x + radius, y + radius, Math.PI], // bas gauche
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = start + (i / seg) * (Math.PI / 2);
      pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
    }
  }
  return pts;
}

// Cercle CCW. `seg` monte avec le rayon : un trou de porte-clés de 4 mm n'a
// pas besoin d'autant de facettes qu'un logement d'aimant de 20 mm.
export function circle(cx, cy, r, seg = Math.max(16, Math.ceil(r * 8))) {
  const pts = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/**
 * Profil du chevalet, dans le plan XY (il sera basculé pour devenir une
 * coupe verticale). Une barre dans laquelle est taillée une rainure
 * inclinée qui reçoit la plaque.
 *
 *      ╭──────────────╮        y = H
 *      │   ╲      ╲   │
 *      │    ╲      ╲  │   ← rainure inclinée de `tiltDeg`
 *      │     ╲____╱   │
 *      ╰──────────────╯        y = 0  (face posée sur le plateau)
 *
 * @param length   profondeur du socle (avant-arrière)
 * @param height   hauteur du socle
 * @param slotW    largeur de rainure = épaisseur de plaque + jeu
 * @param slotDepth profondeur de rainure
 * @param tiltDeg  inclinaison de la plaque par rapport à la verticale
 */
export function standProfile({
  length,
  height,
  slotW,
  slotDepth,
  tiltDeg = 15,
  slotCenter = length / 2,
  bevel = 0,
  ramp = false,
}) {
  const a = (tiltDeg * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);

  // Les deux parois de la rainure sont parallèles, inclinées de `a`, et
  // coupent la face supérieure en xL et xR. L'écart en haut vaut donc
  // slotW / cos(a), pas slotW.
  const span = slotW / cos;
  const xR = slotCenter + span / 2;
  const xL = xR - span;

  // Descente le long de la paroi droite, puis fond perpendiculaire à la
  // rainure : la plaque repose à plat sur ce fond.
  const p1 = [xR + slotDepth * sin, height - slotDepth * cos];
  const p2 = [p1[0] - slotW * cos, p1[1] - slotW * sin];

  if (ramp) return [
    [0, bevel], [bevel, 0], [length - bevel, 0], [length, bevel],
    [length, 3 - bevel], [length - bevel, 3], [length - 3, 3],
    [xR + 3, height], [xR, height], p1, p2, [xL, height],
    [xL - 3, height], [3, 3], [bevel, 3], [0, 3 - bevel],
  ];
  return [
    [0, bevel],
    [bevel, 0],
    [length - bevel, 0],
    [length, bevel],
    [length, height - bevel],
    [length - bevel, height],
    [xR, height],
    p1,
    p2,
    [xL, height],
    [bevel, height],
    [0, height - bevel],
  ];
}

// Hauteur minimale de socle pour que la rainure ne traverse pas le fond.
export function standMinHeight({ slotW, slotDepth, tiltDeg = 15 }) {
  const a = (tiltDeg * Math.PI) / 180;
  return slotDepth * Math.cos(a) + slotW * Math.sin(a);
}
