import Module from 'manifold-3d';
import { Mesh } from './mesh.js';

let kernelPromise;
export function initializeKernel(wasmBinary) {
  if (!kernelPromise) {
    kernelPromise = Module(wasmBinary ? { wasmBinary } : {}).then((module) => {
      module.setup();
      return module;
    }).catch((error) => { kernelPromise = null; throw error; });
  }
  return kernelPromise;
}

// Chaque objet WASM créé est libéré, y compris si une opération échoue.
export function geometryScope(kernel) {
  const owned = [];
  const own = (value) => { owned.push(value); return value; };
  return {
    own,
    section: (rings = []) => own(new kernel.CrossSection(rings)),
    dispose: () => { for (const value of owned.reverse()) value.delete(); },
  };
}

export function meshFromSolid(solid, name) {
  if (solid.status() !== 'NoError') throw new Error(`Géométrie invalide : ${solid.status()}`);
  // Tolérance de génération de 1 µm : écarte les micro-faces des booléens
  // avant la conversion en float32. Ce n'est pas une réparation de STL.
  const clean = solid.simplify(0.001);
  let indexed;
  try { indexed = clean.getMesh(); } finally { clean.delete(); }
  const mesh = new Mesh(name);
  // Les sorties restent compatibles STL et aperçu ; le moteur a supprimé
  // les faces internes avant cette conversion, pas après le téléchargement.
  const v = new Float32Array(indexed.triVerts.length * 3);
  let at = 0;
  for (const index of indexed.triVerts) {
    const offset = index * indexed.numProp;
    v[at++] = indexed.vertProperties[offset];
    v[at++] = indexed.vertProperties[offset + 1];
    v[at++] = indexed.vertProperties[offset + 2];
  }
  mesh.v = v;
  return mesh;
}
