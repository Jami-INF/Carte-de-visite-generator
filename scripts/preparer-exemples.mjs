import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createProject } from '../src/qr3d/lib/presets.js';
import { buildPayload } from '../src/lib/qr/payload.js';
import { buildMatrix } from '../src/lib/qr/matrix.js';
import { buildDecoration } from '../src/qr3d/lib/decorations.js';
import { buildSignature } from '../src/qr3d/lib/signature.js';
import { buildModel } from '../src/qr3d/geometry/models.js';
import { buildBundle } from '../src/qr3d/export/bundle.js';
import { serializeProject } from '../src/qr3d/lib/project.js';

const destination = resolve(process.argv[2] ?? 'exemples/qr3d');
for (const preset of ['avis', 'wifi', 'menu', 'accueil']) {
  const state = createProject(preset);
  state.projectName = `DEMO-${preset.toUpperCase()}`;
  if (preset === 'wifi') { state.fields.password = 'Invites2026!'; state.fields.keepPassword = true; }
  const matrix = buildMatrix(buildPayload(state.payloadKind, state.fields), state.ecc);
  const decorations = { top: await buildDecoration(state.zones.top), bottom: await buildDecoration(state.zones.bottom) };
  const model = await buildModel({ kind: state.modelKind, mode: state.mode, matrix, params: state.params, decorations, signature: await buildSignature(state.signed), layerHeight: state.layerHeight, firstLayerHeight: state.firstLayerHeight });
  const bundle = buildBundle({ ...model, kind: state.modelKind, mode: state.mode, colors: state.colors, payloadKind: state.payloadKind, projectName: state.projectName });
  const directory = resolve(destination, preset);
  await mkdir(directory, { recursive: true });
  for (const [name, bytes] of Object.entries(bundle.files)) {
    const path = resolve(directory, name);
    await mkdir(resolve(path, '..'), { recursive: true });
    await writeFile(path, bytes, { flag: 'wx' });
  }
  await writeFile(resolve(directory, `${bundle.name}.zip`), bundle.zip, { flag: 'wx' });
  await writeFile(resolve(directory, 'projet.json'), serializeProject(state), { flag: 'wx' });
  console.log(`${preset} : ${model.info.plateW.toFixed(1)} × ${model.info.plateH.toFixed(1)} mm ; ${directory}`);
}
