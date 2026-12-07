import wasmUrl from 'manifold-3d/manifold.wasm?url&inline';
import { initializeKernel } from './kernel.js';
import { buildModel } from './models.js';

// Le WASM est DANS le fichier du worker. Aucune requête fetch(), même
// locale, et aucune ouverture réseau pour un projet contenant un wifi.
const binary = Uint8Array.from(atob(wasmUrl.split(',')[1]), (c) => c.charCodeAt(0));
const ready = initializeKernel(binary);
let lastJob = null;
let running = false;

self.onmessage = ({ data }) => {
  lastJob = data;
  if (!running) void runLatest();
};

async function runLatest() {
  running = true;
  while (lastJob) {
    const { id, input } = lastJob;
    lastJob = null;
    try {
      await ready;
      const model = await buildModel(input);
      const buffers = [...model.parts.map((p) => p.mesh.v.buffer), model.completeMesh.v.buffer];
      self.postMessage({ id, model }, buffers);
    } catch (error) {
      self.postMessage({ id, error: error.message, errors: error.errors ?? [error.message] });
    }
  }
  running = false;
}
