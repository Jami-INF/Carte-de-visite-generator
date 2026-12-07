import { Mesh } from './mesh.js';
import { decompose } from './rectangles.js';
import { roundedRect, circle, standProfile, standMinHeight } from './profiles.js';
import { solidsBounds, transformSolids } from './contours.js';
import { thinReport } from './features.js';
import { invertGrid } from '../../lib/qr/matrix.js';
import { snapToLayers, moduleStatus, MIN_TRAIT, DEFAULT_LAYER } from './params.js';

// Assemblage des pièces d'un modèle, à partir d'une matrice QR, de
// décorations déjà vectorisées (texte, logo) et des paramètres du
// formulaire.
//
// Chaque pièce porte un rôle de couleur : `light` et `dark` forment le
// code, `neutral` est une pièce annexe (le socle du chevalet) imprimée à
// part.
//
// Décision structurante : les décorations sont posées dans la MÊME couche
// de couleur que les modules du QR, à la même altitude. Le texte et le
// logo ne coûtent donc aucun changement de filament supplémentaire — il
// n'y en a toujours qu'un seul sur toute la pièce.

const PADDING_ZONE = 1.6; // marge autour d'une décoration, en mm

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

// Hauteur occupée par une décoration, marges comprises.
function zoneHeight(decoration) {
  if (!decoration?.solids?.length) return 0;
  const b = solidsBounds(decoration.solids);
  return b ? b.h + 2 * PADDING_ZONE : 0;
}

// Centre une décoration dans sa bande et l'extrude.
function addDecoration(mesh, decoration, { centerX, centerY, z, height }) {
  const b = solidsBounds(decoration.solids);
  if (!b) return 0;
  const dx = centerX - (b.x0 + b.w / 2);
  const dy = centerY - (b.y0 + b.h / 2);
  let count = 0;
  for (const s of transformSolids(decoration.solids, { dx, dy })) {
    mesh.addSlab({ outline: s.outline, through: s.holes, z0: z, z1: z + height });
    count++;
  }
  return count;
}

export function buildModel({
  kind = 'plaque',
  mode = 'grave',
  matrix,
  params,
  decorations = {},
  layerHeight = DEFAULT_LAYER,
}) {
  if (!matrix) return null;

  const warnings = [];
  const { grid, size: N } = matrix;
  const m = params.module;

  // --- dimensions ---------------------------------------------------------
  const field = N * m; // côté du champ QR, zone de silence comprise
  const margin = Math.max(0, params.margin ?? 0);

  const hautZone = zoneHeight(decorations.top);
  const basZone = zoneHeight(decorations.bottom);

  const plateW = field + 2 * margin;
  // La languette appartient au porte-clés : conditionnée ici, elle ne
  // rallonge pas non plus la plaque des autres modèles.
  const tab = kind === 'porte-cles' ? Math.max(0, params.tab ?? 0) : 0;
  const plateH = margin + basZone + field + hautZone + margin + tab;

  // Origine du champ QR : au-dessus de la bande basse.
  const fieldX0 = margin;
  const fieldY0 = margin + basZone;

  // Les épaisseurs sont ramenées à un multiple de la hauteur de couche :
  // une plaque de 2,05 mm en couches de 0,2 n'existe pas.
  const t = snapToLayers(params.thickness, layerHeight);
  const relief = snapToLayers(params.relief, layerHeight);
  const engrave = snapToLayers(params.engrave, layerHeight);

  const status = moduleStatus(m);

  // --- profils ------------------------------------------------------------
  const footprint = roundedRect(0, 0, plateW, plateH, params.radius ?? 0);

  // Les perçages sont conditionnés au modèle, pas seulement aux cotes :
  // un état relu du stockage peut porter les réglages d'un autre objet,
  // et on ne veut pas d'un logement d'aimant invisible sous une plaque.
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
  const magnetDiam = kind === 'aimant' ? (params.magnet ?? 0) : 0;
  if (magnetDiam > 0) {
    const depth = params.magnetDepth ?? 2.2;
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
      pocketsBottom.push({
        profile: circle(plateW / 2, fieldY0 + field / 2, (magnetDiam + 0.4) / 2),
        depth: used,
      });
    }
  }

  // --- pièces -------------------------------------------------------------
  const parts = [];
  let rectCount = 0;
  let changeZ;
  let decorZ;
  let decorHeight;
  let decorMesh;

  if (mode === 'relief') {
    const plate = new Mesh('plaque');
    plate.addSlab({ outline: footprint, z0: 0, z1: t.height, through, pocketsBottom });

    const modules = new Mesh('modules');
    rectCount = addModules(modules, grid, {
      x0: fieldX0,
      y0: fieldY0,
      module: m,
      z: t.height,
      height: relief.height,
      size: N,
    });

    changeZ = t.height;
    decorZ = t.height;
    decorHeight = relief.height;
    decorMesh = modules;
    parts.push({ mesh: plate, role: 'light' }, { mesh: modules, role: 'dark' });
  } else {
    // Mode gravé : socle sombre, puis couche claire percée aux modules.
    // La marge reste sombre et forme un cadre — c'est voulu : le contraste
    // en est renforcé et la surface claire reste parfaitement plane.
    const baseTop = t.height - engrave.height;
    if (baseTop <= 0) {
      warnings.push(
        `Profondeur de gravure (${engrave.height} mm) trop grande pour une ` +
          `plaque de ${t.height} mm.`,
      );
    }
    const z = Math.max(layerHeight, baseTop);

    const base = new Mesh('socle');
    base.addSlab({ outline: footprint, z0: 0, z1: z, through, pocketsBottom });

    const lightLayer = new Mesh('couche-claire');
    rectCount = addModules(lightLayer, invertGrid(grid), {
      x0: fieldX0,
      y0: fieldY0,
      module: m,
      z,
      height: engrave.height,
      size: N,
    });

    changeZ = z;
    decorZ = z;
    decorHeight = engrave.height;
    decorMesh = lightLayer;
    parts.push({ mesh: base, role: 'dark' }, { mesh: lightLayer, role: 'light' });
  }

  // --- décorations --------------------------------------------------------
  // Posées dans la couche du QR : aucun changement de filament de plus.
  const decorInfo = [];
  for (const [place, decoration] of [
    ['bottom', decorations.bottom],
    ['top', decorations.top],
  ]) {
    if (!decoration?.solids?.length) continue;

    const hauteur = place === 'bottom' ? basZone : hautZone;
    const centerY =
      place === 'bottom'
        ? margin + basZone / 2
        : margin + basZone + field + hautZone / 2;

    const pieces = addDecoration(decorMesh, decoration, {
      centerX: plateW / 2,
      centerY,
      z: decorZ,
      height: decorHeight,
    });

    const b = solidsBounds(decoration.solids);
    if (b && b.w > plateW - 2 * margin) {
      warnings.push(
        `${decoration.label ?? 'La décoration'} déborde de la plaque ` +
          `(${b.w.toFixed(1)} mm pour ${(plateW - 2 * margin).toFixed(1)} mm ` +
          `disponibles) : réduisez sa taille ou agrandissez le QR.`,
      );
    }

    // Contrôle de finesse : ce qui est plus étroit que la largeur minimale
    // ne sortira pas de la buse, quel que soit le soin apporté au reste.
    const finesse = thinReport(decoration.solids, MIN_TRAIT);
    if (finesse && !finesse.ok) {
      warnings.push(
        `${decoration.label ?? 'La décoration'} a des traits plus fins que ` +
          `${MIN_TRAIT} mm sur ${Math.round(finesse.lostFraction * 100)} % de ` +
          `sa surface : ils ne sortiront pas d'une buse de 0,4 mm. ` +
          `${decoration.kind === 'text' ? 'Agrandissez le texte ou prenez une graisse plus forte.' : 'Épaississez les traits du logo ou agrandissez-le.'}`,
      );
    }

    decorInfo.push({
      place,
      kind: decoration.kind,
      pieces,
      width: b?.w ?? 0,
      height: b?.h ?? 0,
      thin: finesse ? finesse.lostFraction : null,
    });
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
      volumeCm3: Object.values(volumes).reduce((a, b) => a + b, 0) / 1000,
      layerHeight,
      changeZ,
      changeLayer,
      decorations: decorInfo,
      stand: stand ? stand.bbox()?.size : null,
    },
  };
}
