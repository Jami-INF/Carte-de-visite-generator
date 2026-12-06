import { Mesh } from './mesh.js';
import { decompose } from './rectangles.js';
import { roundedRect, circle, standProfile, standMinHeight } from './profiles.js';
import { invertGrid } from '../../lib/qr/matrix.js';
import { snapToLayers, moduleStatus, DEFAULT_LAYER } from './params.js';

// Assemblage des pièces d'un modèle, à partir d'une matrice QR et des
// paramètres du formulaire.
//
// Chaque pièce porte un rôle de couleur : `light` et `dark` forment le code,
// `neutral` est une pièce annexe (le socle du chevalet) imprimée à part.

/**
 * Pose les modules d'une matrice sous forme de boîtes.
 *
 * Point critique : la ligne 0 de la matrice est le HAUT du code. Sur la
 * plaque vue de dessus, Y croît vers le haut, il faut donc inverser l'axe.
 * Sans cette inversion le code sort en miroir — et un QR en miroir n'est
 * pas décodé par les appareils photo de téléphone.
 */
function addModules(mesh, grid, { x0, y0, module: m, z, height, size }) {
  const rects = decompose(grid);
  for (const r of rects) {
    mesh.addBox(
      x0 + r.x * m,
      y0 + (size - r.y - r.h) * m, // inversion de l'axe vertical
      z,
      r.w * m,
      r.h * m,
      height,
    );
  }
  return rects.length;
}

export function buildModel({
  kind = 'plaque',
  mode = 'grave',
  matrix,
  params,
  layerHeight = DEFAULT_LAYER,
}) {
  if (!matrix) return null;

  const warnings = [];
  const { grid, size: N } = matrix;
  const m = params.module;

  // --- dimensions ---------------------------------------------------------
  const field = N * m; // côté du champ QR, zone de silence comprise
  const margin = Math.max(0, params.margin ?? 0);
  const plateW = field + 2 * margin;
  const tab = Math.max(0, params.tab ?? 0);
  const plateH = plateW + tab;

  // Les épaisseurs sont ramenées à un multiple de la hauteur de couche :
  // une plaque de 2,05 mm en couches de 0,2 n'existe pas.
  const t = snapToLayers(params.thickness, layerHeight);
  const relief = snapToLayers(params.relief, layerHeight);
  const engrave = snapToLayers(params.engrave, layerHeight);

  const status = moduleStatus(m);

  // --- profils ------------------------------------------------------------
  const footprint = roundedRect(0, 0, plateW, plateH, params.radius ?? 0);

  const through = [];
  if (tab > 0 && params.hole > 0) {
    const r = params.hole / 2;
    const cy = plateH - tab / 2;
    if (r + 1.2 > tab / 2) {
      warnings.push(
        `Le trou de ${params.hole} mm laisse moins de 1,2 mm de matière ` +
          `autour : agrandissez la languette ou réduisez le trou.`,
      );
    }
    through.push(circle(plateW / 2, cy, r));
  }

  const pocketsBottom = [];
  const magnetDiam = params.magnet ?? 0;
  if (magnetDiam > 0) {
    const depth = params.magnetDepth ?? 2.2;
    // Le logement est pris dans la pièce du dessous : sa profondeur doit
    // laisser de la matière, sinon il débouche.
    const base = mode === 'grave' ? t.height - engrave.height : t.height;
    const maxDepth = base - 0.8;
    const used = Math.min(depth, Math.max(0, maxDepth));
    if (used < depth) {
      warnings.push(
        `Logement d'aimant ramené à ${used.toFixed(1)} mm : au-delà il ` +
          `déboucherait. Épaississez la plaque pour un aimant plus épais.`,
      );
    }
    if (used > 0.4) {
      // +0,4 mm de jeu au diamètre : un aimant doit entrer sans forcer.
      pocketsBottom.push({
        profile: circle(plateW / 2, margin + field / 2, (magnetDiam + 0.4) / 2),
        depth: used,
      });
    }
  }

  // --- pièces -------------------------------------------------------------
  const parts = [];
  let rectCount = 0;
  let changeZ;

  if (mode === 'relief') {
    // Plaque claire, modules sombres posés dessus.
    const plate = new Mesh('plaque');
    plate.addSlab({ outline: footprint, z0: 0, z1: t.height, through, pocketsBottom });

    const modules = new Mesh('modules');
    rectCount = addModules(modules, grid, {
      x0: margin,
      y0: margin,
      module: m,
      z: t.height,
      height: relief.height,
      size: N,
    });

    changeZ = t.height;
    parts.push({ mesh: plate, role: 'light' }, { mesh: modules, role: 'dark' });
  } else {
    // Mode gravé : socle sombre, puis couche claire percée aux modules.
    // La marge reste sombre et forme un cadre — c'est voulu : le contraste
    // en est renforcé et la surface claire reste parfaitement plane.
    const base = new Mesh('socle');
    const baseTop = t.height - engrave.height;
    if (baseTop <= 0) {
      warnings.push(
        `Profondeur de gravure (${engrave.height} mm) trop grande pour une ` +
          `plaque de ${t.height} mm.`,
      );
    }
    base.addSlab({
      outline: footprint,
      z0: 0,
      z1: Math.max(layerHeight, baseTop),
      through,
      pocketsBottom,
    });

    const lightLayer = new Mesh('couche-claire');
    rectCount = addModules(lightLayer, invertGrid(grid), {
      x0: margin,
      y0: margin,
      module: m,
      z: Math.max(layerHeight, baseTop),
      height: engrave.height,
      size: N,
    });

    changeZ = Math.max(layerHeight, baseTop);
    parts.push({ mesh: base, role: 'dark' }, { mesh: lightLayer, role: 'light' });
  }

  // --- socle du chevalet --------------------------------------------------
  let stand = null;
  if (kind === 'chevalet') {
    const tilt = params.tilt ?? 15;
    const slotW = t.height + 0.4; // jeu d'insertion
    const slotDepth = Math.min(12, Math.max(7, plateH * 0.14));
    const length = 26;
    const height = Math.max(
      12,
      standMinHeight({ slotW, slotDepth, tiltDeg: tilt }) + 4,
    );
    const width = Math.min(45, Math.max(22, plateW * 0.55));

    stand = new Mesh('chevalet');
    stand
      .addSlab({
        outline: standProfile({ length, height, slotW, slotDepth, tiltDeg: tilt }),
        z0: 0,
        z1: width,
      })
      // Le profil est dessiné en coupe : on le bascule pour qu'il repose
      // sur le plateau, rainure vers le haut.
      .rotateX90()
      .translate(plateW + 10, width, 0);

    parts.push({ mesh: stand, role: 'neutral' });
    warnings.push(
      `Le socle s'imprime dans un travail séparé : un changement de ` +
        `filament s'applique à toute la hauteur du plateau, il teinterait ` +
        `le socle au même niveau.`,
    );
  }

  // --- synthèse -----------------------------------------------------------
  const volumes = {};
  let triangles = 0;
  for (const p of parts) {
    volumes[p.role] = (volumes[p.role] ?? 0) + p.mesh.volume();
    triangles += p.mesh.triangleCount;
  }

  const changeLayer = Math.round(changeZ / layerHeight) + 1;

  return {
    parts,
    warnings,
    status,
    info: {
      matrixSize: N,
      rawSize: matrix.raw,
      version: matrix.version,
      ecc: matrix.ecc,
      module: m,
      field,
      plateW,
      plateH,
      totalHeight: mode === 'relief' ? t.height + relief.height : t.height,
      thickness: t,
      relief,
      engrave,
      rectCount,
      triangles,
      volumes,
      // Volume total en cm³ : utile pour estimer la matière consommée.
      volumeCm3: Object.values(volumes).reduce((a, b) => a + b, 0) / 1000,
      layerHeight,
      changeZ,
      changeLayer,
      stand: stand ? stand.bbox()?.size : null,
    },
  };
}
