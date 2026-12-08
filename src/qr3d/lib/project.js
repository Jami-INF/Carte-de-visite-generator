import { DEFAULT_ZONE, MODELS, MODES, LAYER_HEIGHTS } from '../geometry/params.js';
import { PAYLOAD_KINDS, WIFI_TYPES } from '../../lib/qr/payload.js';
import { ECC_LEVELS } from '../../lib/qr/matrix.js';
import { FONTS } from '../text/fonts/index.js';
import { createProject, USE_CASES } from './presets.js';

const HEX = /^#[0-9a-f]{6}$/i;
// Deux images de 2 Mo encodées en base64, plus les métadonnées.
export const PROJECT_MAX_BYTES = 8 * 1024 * 1024;
export const ZONE_TEXT_LIMIT = 120;
const IMAGE_MAX_LENGTH = 3 * 1024 * 1024;
const isRecord = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const known = (value, source, fallback) => Object.hasOwn(source, value) ? value : fallback;

// Ne copie que les champs du schéma. Même règle pour un fichier importé
// et une sauvegarde locale ancienne ou partiellement corrompue.
export function normalizeProject(raw) {
  if (!isRecord(raw)) throw new Error('Ce fichier ne contient pas un projet QR 3D.');
  const initial = createProject(raw.preset);
  const kind = known(raw.modelKind, MODELS, initial.modelKind);
  const next = { ...initial, modelKind: kind, params: { ...MODELS[kind].defaults }, fields: { ...initial.fields } };
  next.version = 2;
  next.preset = known(raw.preset, USE_CASES, 'libre');
  next.projectName = typeof raw.projectName === 'string' ? raw.projectName.slice(0, 60) : '';
  next.payloadKind = known(raw.payloadKind, PAYLOAD_KINDS, initial.payloadKind);
  next.ecc = known(raw.ecc, ECC_LEVELS, initial.ecc);
  next.mode = known(raw.mode, MODES, initial.mode);
  next.layerHeight = LAYER_HEIGHTS.includes(raw.layerHeight) ? raw.layerHeight : initial.layerHeight;
  next.firstLayerHeight = Number.isFinite(raw.firstLayerHeight) && raw.firstLayerHeight >= 0.08 && raw.firstLayerHeight <= 0.32 ? raw.firstLayerHeight : 0.2;
  next.signed = typeof raw.signed === 'boolean' ? raw.signed : true;
  for (const key of Object.keys(initial.fields)) {
    const value = raw.fields?.[key];
    if (typeof value === typeof initial.fields[key]) next.fields[key] = typeof value === 'string' ? value.slice(0, key === 'text' ? 2000 : 500) : value;
  }
  next.fields.type = known(next.fields.type, WIFI_TYPES, 'WPA');
  const paramKeys = new Set([...Object.keys(MODELS[kind].defaults), 'targetWidth', 'frame']);
  for (const key of paramKeys) {
    const value = raw.params?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) next.params[key] = value;
  }
  // Les projets v1 ne choisissaient pas une largeur fixe.
  if (raw.params?.targetWidth == null) delete next.params.targetWidth;
  next.colors = {
    light: HEX.test(raw.colors?.light ?? '') ? raw.colors.light : initial.colors.light,
    dark: HEX.test(raw.colors?.dark ?? '') ? raw.colors.dark : initial.colors.dark,
  };
  for (const place of ['top', 'bottom']) {
    const zone = raw.zones?.[place];
    next.zones[place] = { ...DEFAULT_ZONE };
    if (!isRecord(zone)) continue;
    const z = next.zones[place];
    z.type = ['none', 'text', 'logo'].includes(zone.type) ? zone.type : 'none';
    z.text = typeof zone.text === 'string' ? zone.text.slice(0, ZONE_TEXT_LIMIT) : '';
    if (typeof zone.autoSize === 'boolean') z.autoSize = zone.autoSize;
    z.font = FONTS.some((f) => f.id === zone.font) ? zone.font : DEFAULT_ZONE.font;
    for (const key of ['size', 'spacing', 'logoWidth', 'threshold', 'thicken']) {
      if (typeof zone[key] === 'number' && Number.isFinite(zone[key])) z[key] = zone[key];
    }
    z.invert = zone.invert === true;
    z.maskMode = ['auto', 'alpha', 'luminance'].includes(zone.maskMode) ? zone.maskMode : 'auto';
    if (isRecord(zone.logo) && typeof zone.logo.dataUrl === 'string' && zone.logo.dataUrl.length <= IMAGE_MAX_LENGTH && /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(zone.logo.dataUrl)) {
      z.logo = { name: String(zone.logo.name ?? 'logo').slice(0, 120), dataUrl: zone.logo.dataUrl };
    }
  }
  return next;
}

export function serializeProject(project) {
  const clean = normalizeProject(project);
  if (!clean.fields.keepPassword) clean.fields.password = '';
  const text = JSON.stringify({ ...clean, format: 'jami-qr3d-project' }, null, 2);
  if (new TextEncoder().encode(text).length > PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (8 Mo maximum). Réduisez les images.');
  return text;
}

export function parseProject(text) {
  if (new TextEncoder().encode(text).length > PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (8 Mo maximum).');
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('Ce fichier JSON est illisible.'); }
  if (!isRecord(raw) || (raw.format !== 'jami-qr3d-project' && !raw.modelKind)) throw new Error('Choisissez un projet exporté depuis ce générateur.');
  if (raw.version != null && ![1, 2].includes(raw.version)) throw new Error('Ce projet utilise une version plus récente du générateur.');
  return normalizeProject(raw);
}
