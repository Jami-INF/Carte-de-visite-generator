import { MODELS, snapSurfaceToLayers, snapToLayers } from '../geometry/params.js';
import { createProject, USE_CASES } from './presets.js';

const COMMON_PARAMS = ['module', 'thickness', 'relief', 'engrave', 'margin', 'radius', 'frame', 'targetWidth'];

// Un changement d’objet conserve la création. Seules les contraintes propres
// au nouveau support sont initialisées ou adaptées.
export function changeModelKind(project, kind) {
  if (!Object.hasOwn(MODELS, kind) || project.modelKind === kind) return project;
  const params = { ...MODELS[kind].defaults };
  for (const key of COMMON_PARAMS) {
    if (Object.hasOwn(project.params, key)) params[key] = project.params[key];
  }
  if (kind === 'aimant') {
    const h = project.layerHeight, first = project.firstLayerHeight;
    const engraved = project.mode === 'grave' ? snapToLayers(params.engrave, h).height : 0;
    const base = (thickness) => snapSurfaceToLayers(thickness, h, first).height - engraved;
    if (base(params.thickness) - params.magnetDepth < 0.8 - 1e-6) {
      params.thickness = Math.max(params.thickness, MODELS.aimant.defaults.thickness);
      while (base(params.thickness) - params.magnetDepth < 0.8 - 1e-6 && params.thickness < 8) {
        params.thickness = +(params.thickness + h).toFixed(3);
      }
    }
  }
  return { ...project, modelKind: kind, params };
}

export function modelChangeNotice(before, after) {
  if (before.params.thickness === after.params.thickness) return null;
  return `Épaisseur adaptée de ${String(before.params.thickness).replace('.', ',')} à ${String(after.params.thickness).replace('.', ',')} mm pour conserver le fond des logements d’aimant. Le contenu, les couleurs et les dimensions communes sont conservés.`;
}

export function applyUseCase(project, preset) {
  if (!Object.hasOwn(USE_CASES, preset)) return project;
  const previous = createProject(project.preset), next = createProject(preset);
  const fields = { ...project.fields };
  for (const key of Object.keys(next.fields)) {
    if (key === 'password' || key === 'keepPassword') continue;
    if (fields[key] === '' || fields[key] === previous.fields[key]) fields[key] = next.fields[key];
  }
  const zones = { ...project.zones };
  for (const place of ['top', 'bottom']) {
    const old = project.zones[place], initial = previous.zones[place];
    if (old.type === initial.type && old.text === initial.text && old.logo === initial.logo) {
      zones[place] = { ...old, type: next.zones[place].type, text: next.zones[place].text };
    }
  }
  return { ...project, preset, payloadKind: next.payloadKind, fields, zones };
}

export function widthChoices(kind, current) {
  const choices = kind === 'porte-cles' ? [50, 60, 70] : [90, 100, 110, 140];
  return [...new Set([...choices, ...(Number.isFinite(current) ? [current] : [])])].sort((a, b) => a - b);
}
