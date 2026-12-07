import { zipSync, strToU8 } from 'fflate';
import { meshToStl } from './stl.js';
import { partsTo3mf } from './threemf.js';
import { Mesh, mergeMeshes } from '../geometry/mesh.js';
import { buildPrintSheet } from './sheet.js';
import { modelToSvg } from './preview.js';
import { contrastReport } from '../lib/contrast.js';

export const safeName = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\d_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 50).toLowerCase();
export function baseName({ kind, info, mode, projectName }) {
  const prefix = safeName(projectName);
  return `${prefix ? `${prefix}-` : ''}qr3d-${kind}-${mode}-${info.plateW.toFixed(0)}x${info.plateH.toFixed(0)}mm`;
}

export function assertExportable(model, colors) {
  if (!model?.completeMesh || model.status?.level === 'block') throw new Error('Corrigez la configuration avant de télécharger les fichiers.');
  if (contrastReport(colors).level === 'block') throw new Error('Le contraste est insuffisant pour préparer la fabrication.');
  if (![...model.parts.map((p) => p.mesh), model.completeMesh].every((m) => m.checkManifold().ok && m.volume() > 0)) throw new Error('Un maillage ne passe pas le contrôle de fabrication.');
}

export function buildBundle({ kind, mode, info, parts, completeMesh, status, colors, payloadKind, projectName }) {
  const model = { info, parts, completeMesh, status };
  assertExportable(model, colors);
  const name = baseName({ kind, info, mode, projectName });
  const files = {};
  const plaque = parts.filter((p) => p.role !== 'neutral');
  // La pause filament est propre à la plaque : le socle est livré séparé.
  files[`fabrication/${name}.3mf`] = partsTo3mf(plaque, colors);
  for (const role of ['light', 'dark']) {
    const mesh = mergeMeshes(role, plaque.filter((p) => p.role === role).map((p) => p.mesh));
    files[`fabrication/${name}-${role === 'dark' ? 'sombre' : 'clair'}.stl`] = meshToStl(mesh, name);
  }
  files[`fabrication/${name}-complet.stl`] = meshToStl(completeMesh, name);
  const neutral = parts.find((p) => p.role === 'neutral');
  if (neutral) {
    const mesh = Object.assign(new Mesh('socle'), { v: Array.from(neutral.mesh.v) });
    const { min } = mesh.bbox();
    mesh.translate(-min[0], -min[1], -min[2]);
    files[`fabrication/${name}-socle.stl`] = meshToStl(mesh, name);
  }
  files['apercu-face.svg'] = strToU8(modelToSvg(model, colors));
  files['LISEZ-MOI.txt'] = strToU8(buildPrintSheet({ kind, mode, info, colors, payloadKind, projectName }));
  files['controle-geometrie.json'] = strToU8(JSON.stringify({
    generator: 'Atelier QR 3D — Jami', version: 2, reference: projectName || null,
    dimensionsMm: [info.plateW, info.plateH, info.totalHeight],
    kernel: info.kernel, qrEdgeClearanceMm: info.qrEdgeClearance,
    assembly: info.assembly, magnets: info.magnets, mounting: info.mounting,
    layers: { normal: info.layerHeight, first: info.firstLayerHeight, changeBefore: info.changeLayer, baseTop: info.changeZ },
    plate: completeMesh.checkManifold(),
    parts: parts.map((p) => ({ role: p.role, ...p.mesh.checkManifold() })),
    physicalTest: false,
    note: 'Contrôles numériques uniquement. Vérifier le scan réel et l’ajustement des accessoires sur la pièce imprimée.',
  }, null, 2));
  return { zip: zipSync(files, { level: 6 }), name, files };
}
