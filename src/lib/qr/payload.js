// Construction du *contenu* encodé dans un QR code, indépendamment du rendu
// (image 2D pour la carte de visite, maillage 3D pour le générateur de QR 3D).
//
// Un seul principe : plus la chaîne est courte, plus le code a de modules en
// moins — et en 3D chaque module coûte des millimètres de plaque.

// Normalise l'URL (ajoute https:// si absent) pour un QR scannable.
export function normalizeUrl(url) {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

// Construit une vCard 3.0 à partir des données du formulaire de carte.
export function buildVCard(data) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${data.lastName || ''};${data.firstName || ''};;;`,
    `FN:${[data.firstName, data.lastName].filter(Boolean).join(' ')}`,
  ];
  if (data.company) lines.push(`ORG:${data.company}`);
  if (data.role) lines.push(`TITLE:${data.role}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${data.phone}`);
  if (data.email) lines.push(`EMAIL:${data.email}`);
  if (data.website) lines.push(`URL:${data.website}`);
  if (data.address) lines.push(`ADR;TYPE=WORK:;;${data.address};;;;`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

// vCard réduite au strict nécessaire : en 3D, une vCard complète donne une
// plaque de 146 mm (voir docs/CDC-generateur-qr-3d.md § 5.3). Celle-ci reste
// grande, mais imprimable.
export function buildShortVCard({ firstName, lastName, phone, email }) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${[firstName, lastName].filter(Boolean).join(' ')}`,
  ];
  if (phone) lines.push(`TEL:${phone}`);
  if (email) lines.push(`EMAIL:${email}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

// --- Wifi -----------------------------------------------------------------
// Format `WIFI:` (Android, et iOS depuis iOS 11). Les caractères
// \ ; , : " doivent être échappés par un antislash, sinon le téléphone
// tronque le mot de passe au premier séparateur rencontré.
function escapeWifi(value) {
  return String(value ?? '').replace(/([\\;,:"])/g, '\\$1');
}

// Un mot de passe entièrement hexadécimal serait interprété comme une clé
// hexa brute : les guillemets lèvent l'ambiguïté.
function quoteIfHex(value) {
  const s = String(value ?? '');
  return /^[0-9a-fA-F]+$/.test(s) && s.length >= 8 ? `"${s}"` : escapeWifi(s);
}

export const WIFI_TYPES = {
  WPA: { label: 'WPA / WPA2 / WPA3', token: 'WPA' },
  WEP: { label: 'WEP (obsolète)', token: 'WEP' },
  nopass: { label: 'Réseau ouvert', token: 'nopass' },
};

export function buildWifi({ ssid, password, type = 'WPA', hidden = false }) {
  if (!ssid) return '';
  const parts = [`T:${WIFI_TYPES[type]?.token ?? 'WPA'}`, `S:${escapeWifi(ssid)}`];
  if (type !== 'nopass' && password) parts.push(`P:${quoteIfHex(password)}`);
  if (hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

// --- Autres contenus courts ----------------------------------------------

export function buildTel(phone) {
  const clean = String(phone ?? '').replace(/[^\d+]/g, '');
  return clean ? `tel:${clean}` : '';
}

export function buildSms({ phone, message }) {
  const clean = String(phone ?? '').replace(/[^\d+]/g, '');
  if (!clean) return '';
  return message ? `SMSTO:${clean}:${message}` : `SMSTO:${clean}`;
}

export function buildEmail({ email, subject, body }) {
  if (!email) return '';
  const query = [
    subject && `subject=${encodeURIComponent(subject)}`,
    body && `body=${encodeURIComponent(body)}`,
  ]
    .filter(Boolean)
    .join('&');
  return query ? `mailto:${email}?${query}` : `mailto:${email}`;
}

export function buildGeo({ lat, lon }) {
  const a = Number(lat);
  const b = Number(lon);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
  return `geo:${a},${b}`;
}

// --- Aiguillage -----------------------------------------------------------

export const PAYLOAD_KINDS = {
  url: { label: 'Site web / lien', hint: 'Le cas le plus compact' },
  wifi: { label: 'Réseau wifi', hint: 'SSID + mot de passe' },
  text: { label: 'Texte libre', hint: 'Note, référence, étiquette' },
  tel: { label: 'Téléphone', hint: 'Appel direct' },
  sms: { label: 'SMS', hint: 'Numéro + message prérempli' },
  email: { label: 'Email', hint: 'Adresse + objet' },
  vcard: { label: 'Contact court', hint: 'Nom + 1 moyen de contact' },
  geo: { label: 'Coordonnées GPS', hint: 'Point sur une carte' },
};

// Renvoie la chaîne à encoder, ou '' si la saisie est incomplète.
export function buildPayload(kind, fields) {
  switch (kind) {
    case 'url':
      return normalizeUrl(fields.url);
    case 'wifi':
      return buildWifi(fields);
    case 'text':
      return (fields.text || '').trim();
    case 'tel':
      return buildTel(fields.phone);
    case 'sms':
      return buildSms(fields);
    case 'email':
      return buildEmail(fields);
    case 'vcard':
      return buildShortVCard(fields);
    case 'geo':
      return buildGeo(fields);
    default:
      return '';
  }
}
