import { decompose } from './rectangles.js';
import { roundedRect, circle, standProfile, standMinHeight } from './profiles.js';
import { solidsBounds, transformSolids } from './contours.js';
import { toCCW, toCW } from './mesh.js';
import { thinReport } from './features.js';
import { signaturePockets } from './signature.js';
import { initializeKernel, geometryScope, meshFromSolid } from './kernel.js';
import { validateInput, assertDimensions, ModelValidationError } from './validation.js';
import { snapToLayers, snapSurfaceToLayers, moduleStatus, MIN_TRAIT, DEFAULT_LAYER, QR_EDGE_CLEARANCE, STAND_INSERTION } from './params.js';

const PADDING_ZONE = 2;
const zoneHeight = (d) => d?.solids?.length ? solidsBounds(d.solids).h + 2 * PADDING_ZONE : 0;

// Toute la géométrie finale est construite par profils puis booléens
// Manifold : ni faces internes dans le STL complet, ni boîtes superposées.
export async function buildModel({ kind = 'plaque', mode = 'grave', matrix, params, decorations = {}, signature = null, layerHeight = DEFAULT_LAYER, firstLayerHeight = 0.2 }) {
  if (!matrix) return null;
  const p = validateInput({ kind, mode, params, matrix, layerHeight, firstLayerHeight });
  const N = matrix.size;
  const m = p.targetWidth != null ? (p.targetWidth - 2 * p.margin) / N : p.module;
  const status = moduleStatus(m);
  const field = N * m;
  const t = snapSurfaceToLayers(p.thickness, layerHeight, firstLayerHeight);
  const relief = snapToLayers(p.relief, layerHeight);
  const engrave = snapToLayers(p.engrave, layerHeight);
  const topBand = zoneHeight(decorations.top);
  const bottomBand = zoneHeight(decorations.bottom);
  const insertionBand = kind === 'chevalet' ? STAND_INSERTION + 2 : 0;
  const mountingBand = kind === 'murale' ? 8 : 0;
  const plateW = field + 2 * p.margin;
  const bodyH = field + topBand + bottomBand + 2 * p.margin + insertionBand + 2 * mountingBand;
  const tab = kind === 'porte-cles' ? p.tab : 0;
  const plateH = bodyH + tab;
  assertDimensions({ plateW, plateH, thickness: t.height, engrave: engrave.height, mode, layerHeight });
  const baseHeight = mode === 'grave' ? t.height - engrave.height : t.height;
  const totalHeight = mode === 'grave' ? t.height : t.height + relief.height;
  const fieldX0 = p.margin;
  const fieldY0 = p.margin + insertionBand + mountingBand + bottomBand;
  const warnings = [];
  const errors = [];
  const bodyOutline = roundedRect(0, 0, plateW, bodyH, p.radius, 12);
  const through = [];
  if (kind === 'porte-cles') through.push(circle(plateW / 2, bodyH + tab / 2, p.hole / 2));
  if (kind === 'murale') {
    through.push(circle(plateW / 2, p.margin + 4, p.hole / 2));
    through.push(circle(plateW / 2, bodyH - p.margin - 4, p.hole / 2));
  }
  const pockets = [];
  if (kind === 'aimant' && p.magnet > 0) {
    const count = p.magnetCount ?? 1;
    const diameter = p.magnet + 0.4;
    const centers = count === 2 ? [plateW * 0.28, plateW * 0.72] : [plateW / 2];
    if (centers[0] - diameter / 2 < p.margin || (count === 2 && centers[1] - centers[0] < diameter + 2)) {
      throw new ModelValidationError(['Les logements d’aimant sont trop grands : réduisez leur diamètre ou agrandissez la plaque.']);
    }
    if (baseHeight - p.magnetDepth < 0.8 - 1e-6) {
      throw new ModelValidationError(['Le logement d’aimant laisserait moins de 0,8 mm de fond. Épaississez la plaque ou réduisez sa profondeur.']);
    }
    for (const x of centers) pockets.push({ profile: circle(x, fieldY0 + field / 2, diameter / 2), depth: p.magnetDepth });
  }
  const marking = signaturePockets({ signature, footprint: bodyOutline, obstacles: [...through, ...pockets.map((v) => v.profile)], baseHeight, layerHeight, plateW });
  pockets.push(...marking.pockets);
  if (marking.warning) warnings.push(marking.warning);
  if (kind === 'porte-cles' && plateW > 65) warnings.push('Ce contenu donne un grand porte-clés. Pour un objet de poche, utilisez une adresse plus courte ou choisissez une plaque.');

  const kernel = await initializeKernel();
  const scope = geometryScope(kernel);
  const { own, section } = scope;
  try {
    const outline = section([toCCW(bodyOutline)]);
    let footprint = outline;
    if (tab > 0) {
      const loop = section([roundedRect(plateW / 2 - 9, bodyH - 4, 18, tab + 4, 6, 12)]);
      footprint = own(outline.add(loop));
    }
    let surface = footprint;
    if (through.length) surface = own(surface.subtract(section(through.map(toCCW))));
    const rects = decompose(matrix.grid);
    const qrRings = rects.map((r) => roundedRect(fieldX0 + r.x * m, fieldY0 + (N - r.y - r.h) * m, r.w * m, r.h * m, 0));
    // Un retrait de 0,01 mm sur le contour des régions sombres sépare les
    // contacts diagonaux d'épaisseur nulle. L'effet est inférieur à 1,3 %
    // d'un module de 1,6 mm ; la matrice et sa zone de silence restent intactes.
    const qr = own(section(qrRings).offset(-QR_EDGE_CLEARANCE, 'Square'));
    const decorationSections = [];
    const decorInfo = [];
    for (const [place, d] of [['bottom', decorations.bottom], ['top', decorations.top]]) {
      if (!d?.solids?.length) continue;
      const b = solidsBounds(d.solids);
      const centerY = place === 'bottom'
        ? p.margin + insertionBand + mountingBand + bottomBand / 2
        : fieldY0 + field + topBand / 2;
      const placed = transformSolids(d.solids, { dx: plateW / 2 - (b.x0 + b.w / 2), dy: centerY - (b.y0 + b.h / 2) });
      if (b.w > field + 1e-6) errors.push(`${d.label ?? 'La décoration'} dépasse les ${field.toFixed(1)} mm disponibles. Raccourcissez le texte, réduisez sa taille ou agrandissez la plaque.`);
      const thin = thinReport(d.solids, MIN_TRAIT);
      if (thin && !thin.ok) errors.push(`${d.label ?? 'La décoration'} présente des traits trop fins pour une buse de 0,4 mm. Agrandissez-la ou choisissez une police plus épaisse.`);
      const rings = placed.flatMap((s) => [toCCW(s.outline), ...s.holes.map(toCW)]);
      decorationSections.push(section(rings));
      // `size` et `lines` remontent jusqu'au formulaire : c'est ce que la
      // taille automatique a decide, et il faut pouvoir le lire sans
      // ouvrir un export.
      decorInfo.push({ place, kind: d.kind, width: b.w, height: b.h, size: d.size ?? null, lines: d.lines ?? null, pieces: d.solids.length, thin: thin?.lostFraction ?? null });
    }
    const ink = decorationSections.length ? own(kernel.CrossSection.union([qr, ...decorationSections])) : qr;
    let base = own(surface.extrude(baseHeight));
    for (const pocket of pockets) {
      const profile = section([toCCW(pocket.profile), ...(pocket.holes ?? []).map(toCW)]);
      const cut = own(own(profile.extrude(pocket.depth + 0.02)).translate([0, 0, -0.02]));
      base = own(base.subtract(cut));
    }
    let upperProfile;
    if (mode === 'grave') {
      const face = p.frame > 0 ? own(surface.offset(-p.frame, 'Round', 2, 48)) : surface;
      upperProfile = own(face.subtract(ink));
    } else {
      upperProfile = ink;
      if (p.frame > 0) {
        const inside = own(surface.offset(-p.frame, 'Round', 2, 48));
        const frame = own(surface.subtract(inside));
        upperProfile = own(ink.add(frame));
      }
      upperProfile = own(upperProfile.intersect(surface));
    }
    // Supprime en 2D les segments sous le micron créés par les offsets,
    // avant l'extrusion : ils s'écraseraient à l'export float32 du STL.
    upperProfile = own(upperProfile.simplify(0.001));
    const upperHeight = mode === 'grave' ? engrave.height : relief.height;
    const upper = own(own(upperProfile.extrude(upperHeight)).translate([0, 0, baseHeight]));
    const full = own(kernel.Manifold.union([base, upper]));
    const parts = [
      { mesh: meshFromSolid(base, 'plaque'), role: mode === 'grave' ? 'dark' : 'light' },
      { mesh: meshFromSolid(upper, mode === 'grave' ? 'face-claire' : 'qr-et-texte'), role: mode === 'grave' ? 'light' : 'dark' },
    ];
    const completeMesh = meshFromSolid(full, 'plaque-complete');
    let stand = null;
    let assembly = null;
    if (kind === 'chevalet') {
      const tilt = p.tilt ?? 15;
      const slotW = t.height + 0.4;
      const slotDepth = STAND_INSERTION;
      const length = Math.min(95, Math.max(50, plateH * 0.48));
      const width = Math.min(90, Math.max(45, plateW * 0.68));
      const height = Math.max(16, standMinHeight({ slotW, slotDepth, tiltDeg: tilt }) + 3);
      // La plaque penche vers l'arrière : face dirigée vers la personne
      // qui scanne depuis le dessus du comptoir. Le pied s'étend derrière.
      const slotCenter = length * 0.36;
      const profile = standProfile({ length, height, slotW, slotDepth, tiltDeg: -tilt, slotCenter, bevel: 1.2, ramp: true });
      const solid = own(own(section([toCCW(profile)]).extrude(width)).rotate([90, 0, 90]));
      const positioned = own(solid.translate([plateW + 10, 0, 0]));
      stand = meshFromSolid(positioned, 'socle');
      parts.push({ mesh: stand, role: 'neutral' });
      const a = tilt * Math.PI / 180;
      const xR = slotCenter + slotW / (2 * Math.cos(a));
      const floorY = xR - slotDepth * Math.sin(a) - slotW * Math.cos(a) / 2;
      const floorZ = height - slotDepth * Math.cos(a) + slotW * Math.sin(a) / 2;
      assembly = {
        angle: 90 - tilt,
        plateY: floorY + t.height * Math.cos(a) / 2,
        plateZ: floorZ - t.height * Math.sin(a) / 2,
        standX: (plateW - width) / 2 - (plateW + 10),
        depth: length, width, slot: slotW, insertion: slotDepth,
      };
      warnings.push('Imprimez la plaque et le socle séparément. La plaque s’insère sans colle ; vérifiez l’ajustement avant fabrication en série.');
    }
    const volumes = {};
    let triangles = 0;
    for (const part of parts) {
      volumes[part.role] = (volumes[part.role] ?? 0) + part.mesh.volume();
      triangles += part.mesh.triangleCount;
    }
    for (const mesh of [...parts.map((p) => p.mesh), completeMesh]) {
      const check = mesh.checkManifold();
      if (!check.ok || mesh.volume() <= 0) {
        const error = new Error('Une géométrie ne passe pas le contrôle de maillage. Essayez un autre texte ou des dimensions plus grandes. Aucun fichier défectueux n’a été exporté.');
        error.geometry = { name: mesh.name, ...check };
        throw error;
      }
    }
    if (errors.length) { status.level = 'block'; status.message = errors.join(' '); }
    return {
      parts, completeMesh, warnings, errors, status,
      info: {
        matrixSize: N, rawSize: matrix.raw, version: matrix.version, ecc: matrix.ecc,
        module: m, field, plateW, plateH, bodyH, totalHeight, thickness: t, relief, engrave,
        rectCount: rects.length, triangles, volumes,
        volumeCm3: Object.values(volumes).reduce((a, b) => a + b, 0) / 1000,
        layerHeight, firstLayerHeight, changeZ: baseHeight, changeLayer: Math.round((baseHeight - firstLayerHeight) / layerHeight) + 2,
        decorations: decorInfo, signature: marking.info, stand: stand?.bbox().size ?? null,
        assembly, fieldX0, fieldY0, insertionBand, frame: p.frame,
        magnets: kind === 'aimant' && p.magnet > 0 ? { count: p.magnetCount ?? 1, diameter: p.magnet, pocketDiameter: p.magnet + 0.4, depth: p.magnetDepth } : null,
        mounting: kind === 'murale' ? { count: 2, diameter: p.hole, distance: bodyH - 2 * p.margin - 8 } : null,
        kernel: 'Manifold 3.5.5', qrEdgeClearance: QR_EDGE_CLEARANCE,
      },
    };
  } finally { scope.dispose(); }
}
