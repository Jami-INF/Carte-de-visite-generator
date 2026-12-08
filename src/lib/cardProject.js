import { DEFAULT_ACCENT, DEFAULT_QR_MODE, FORMATS, QR_MODES, TEMPLATES, QR_TEMPLATES } from '../pdf/constants.js';
import { normalizeUrl } from './qr/payload.js';

export const EXAMPLE_DATA = {
  firstName: 'Marie', lastName: 'Dupont', role: 'Directrice artistique', company: 'Studio Lumière',
  phone: '+33 6 12 34 56 78', email: 'marie@studio-lumiere.fr', website: 'www.studio-lumiere.fr', address: '12 rue des Lilas, 75011 Paris',
};
export const CARD_PROJECT_MAX_BYTES = 4 * 1024 * 1024;
const known = (value, choices, fallback) => Object.hasOwn(choices, value) ? value : fallback;

export function createCardProject(example = true) {
  return { version: 1, data: Object.fromEntries(Object.entries(EXAMPLE_DATA).map(([key, value]) => [key, example ? value : ''])), template: 'minimal', format: 'planche', accent: DEFAULT_ACCENT, logo: null, qrMode: DEFAULT_QR_MODE };
}

export function normalizeCardProject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Ce fichier ne contient pas une carte de visite.');
  const next = createCardProject(false);
  for (const key of Object.keys(next.data)) next.data[key] = typeof raw.data?.[key] === 'string' ? raw.data[key].slice(0, 250) : '';
  next.template = known(raw.template, TEMPLATES, next.template);
  next.format = known(raw.format, FORMATS, next.format);
  next.qrMode = known(raw.qrMode, QR_MODES, next.qrMode);
  next.accent = /^#[0-9a-f]{6}$/i.test(raw.accent ?? '') ? raw.accent : next.accent;
  if (typeof raw.logo?.url === 'string' && /^data:image\/(png|jpeg);base64,/.test(raw.logo.url) && raw.logo.url.length <= 3 * 1024 * 1024) {
    next.logo = { url: raw.logo.url, aspect: Number.isFinite(raw.logo.aspect) && raw.logo.aspect > 0 ? raw.logo.aspect : 1 };
  }
  return next;
}

export function serializeCardProject(project) {
  const text = JSON.stringify({ ...normalizeCardProject(project), fileType: 'jami-card-project' }, null, 2);
  if (new TextEncoder().encode(text).length > CARD_PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (4 Mo maximum).');
  return text;
}

export function parseCardProject(text) {
  if (new TextEncoder().encode(text).length > CARD_PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (4 Mo maximum).');
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('Ce fichier JSON est illisible.'); }
  if (raw?.fileType !== 'jami-card-project' || raw.version !== 1) throw new Error('Choisissez un projet de carte exporté depuis cet atelier.');
  return normalizeCardProject(raw);
}

export function cardErrors(project) {
  const { data } = project;
  const errors = {};
  if (data.website.trim() && !normalizeUrl(data.website)) errors.website = 'Saisissez une adresse web valide, par exemple exemple.fr.';
  if (project.qrMode === 'website' && QR_TEMPLATES.includes(project.template) && !normalizeUrl(data.website)) errors.website = 'Une adresse web valide est nécessaire pour ce QR. Renseignez-la ou choisissez « Aucun ».';
  if (data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) errors.email = 'Vérifiez l’adresse email.';
  return errors;
}

export function cardWarnings({ data }) {
  const warnings = {};
  if ([data.firstName, data.lastName].filter(Boolean).join(' ').length > 32) warnings.lastName = 'Le nom est long : vérifiez sa lisibilité et ses retours à la ligne dans le PDF.';
  for (const [field, length] of Object.entries({ role: 45, company: 40, email: 45, website: 55, address: 70 })) {
    if (data[field].length > length) warnings[field] = 'Ce texte est long pour une carte. Contrôlez le PDF ou raccourcissez-le.';
  }
  return warnings;
}
