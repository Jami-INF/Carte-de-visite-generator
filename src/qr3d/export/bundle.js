import { zipSync, strToU8 } from 'fflate';
import { meshToStl } from './stl.js';
import { partsTo3mf } from './threemf.js';
import { mergeMeshes } from '../geometry/mesh.js';
import { buildPrintSheet } from './sheet.js';

// Noms de fichiers : lisibles, triables, et qui disent la dimension du
// module — l'information qu'on cherche six mois plus tard.
export function baseName({ kind, info, mode }) {
  const m = info.module.toFixed(1).replace('.', ',');
  return `qr3d-${kind}-${mode}-${info.matrixSize}x${info.matrixSize}-m${m}mm`;
}

const ROLE_FILE = { light: 'clair', dark: 'sombre', neutral: 'socle' };

/**
 * Lot complet, prêt à être livré ou vendu : le 3MF bicolore, les STL par
 * couleur, le STL fusionné, et la fiche d'impression.
 */
export function buildBundle({ kind, mode, info, parts, colors, payloadKind }) {
  const name = baseName({ kind, info, mode });
  const files = {};

  // 3MF bicolore : le fichier à ouvrir en priorité.
  files[`${name}.3mf`] = partsTo3mf(parts, colors);

  // STL par rôle de couleur, même origine donc alignés à l'import.
  const byRole = new Map();
  for (const p of parts) {
    if (!p.mesh || p.mesh.isEmpty) continue;
    if (!byRole.has(p.role)) byRole.set(p.role, []);
    byRole.get(p.role).push(p.mesh);
  }
  for (const [role, meshes] of byRole) {
    const merged = mergeMeshes(role, meshes);
    files[`stl/${name}-${ROLE_FILE[role] ?? role}.stl`] = meshToStl(
      merged,
      `${name} ${role}`,
    );
  }

  // STL fusionné, pour un tirage monochrome ou une simple vérification.
  const all = mergeMeshes(
    'complet',
    parts.filter((p) => p.role !== 'neutral').map((p) => p.mesh),
  );
  files[`stl/${name}-complet.stl`] = meshToStl(all, `${name} complet`);

  files['LISEZ-MOI.txt'] = strToU8(
    buildPrintSheet({ kind, mode, info, colors, payloadKind }),
  );

  return { zip: zipSync(files, { level: 6 }), name, files };
}
