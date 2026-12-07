// Construction du *contenu* encodé dans un QR code, indépendamment du rendu
// (image 2D pour la carte de visite, maillage 3D pour le générateur de QR 3D).
//
// Un seul principe : plus la chaîne est courte, plus le code a de modules en
// moins — et en 3D chaque module coûte des millimètres de plaque.

// Normalise l'URL (ajoute https:// si absent) pour un QR scannable.
export function normalizeUrl(url) {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!parsed.hostname || parsed.username || parsed.password || /\s/.test(trimmed)) return '';
    return parsed.href;
  } catch { return ''; }
}

const vText = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
function vLines(lines) {
  return lines.map((line) => {
    let folded = '', bytes = 0;
    for (const char of line) {
      const length = new TextEncoder().encode(char).length;
      if (bytes + length > 75) { folded += '\r\n '; bytes = 1; }
      folded += char;
      bytes += length;
    }
    return folded;
  }).join('\r\n');
}

// Construit une vCard 3.0 à partir des données du formulaire de carte.
export function buildVCard(data) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${vText(data.lastName)};${vText(data.firstName)};;;`,
    `FN:${vText([data.firstName, data.lastName].filter(Boolean).join(' '))}`,
  ];
  if (data.company) lines.push(`ORG:${vText(data.company)}`);
  if (data.role) lines.push(`TITLE:${vText(data.role)}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${vText(data.phone)}`);
  if (data.email) lines.push(`EMAIL:${vText(data.email)}`);
  const website = normalizeUrl(data.website);
  if (website) lines.push(`URL:${website}`);
  if (data.address) lines.push(`ADR;TYPE=WORK:;;${vText(data.address)};;;;`);
  lines.push('END:VCARD');
  return vLines(lines);
}

// vCard réduite au strict nécessaire : en 3D, une vCard complète donne une
// plaque de 146 mm (voir docs/CDC-generateur-qr-3d.md § 5.3). Celle-ci reste
// grande, mais imprimable.
export function buildShortVCard({ firstName, lastName, phone, email }) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${vText(lastName)};${vText(firstName)};;;`,
    `FN:${vText([firstName, lastName].filter(Boolean).join(' '))}`,
  ];
  if (phone) lines.push(`TEL:${vText(phone)}`);
  if (email) lines.push(`EMAIL:${vText(email)}`);
  lines.push('END:VCARD');
  return vLines(lines);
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
  if (/^[0-9a-f]{64}$/i.test(s)) return s;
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
  if (lat === '' || lon === '' || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return '';
  return `geo:${a},${b}`;
}

export function payloadErrors(kind, fields) {
  const errors = [];
  if (['tel', 'sms', 'vcard'].includes(kind) && (fields.phone || kind !== 'vcard')) {
    const digits = String(fields.phone ?? '').replace(/[\s().-]/g, '');
    if (!/^\+?\d{3,20}$/.test(digits)) errors.push('Renseignez un numéro de téléphone valide, avec son indicatif si nécessaire.');
  }
  if (['email', 'vcard'].includes(kind) && (fields.email || kind === 'email')) {
    if (!/^[^\s@?#&]+@[^\s@?#&]+\.[^\s@?#&]+$/.test(fields.email ?? '')) errors.push('Renseignez une adresse email valide.');
  }
  if (kind === 'url' && !normalizeUrl(fields.url)) errors.push('Renseignez une adresse web valide (http ou https).');
  if (kind === 'wifi') {
    const bytes = new TextEncoder().encode(fields.ssid ?? '').length;
    if (bytes < 1 || bytes > 32) errors.push('Le nom du réseau wifi doit contenir de 1 à 32 octets.');
    if (fields.type === 'WEP') {
      if (!fields.password) errors.push('Renseignez la clé de ce réseau WEP.');
    } else if (fields.type !== 'nopass') {
      const pass = fields.password ?? '';
      if ((pass.length < 8 || pass.length > 63) && !/^[0-9a-f]{64}$/i.test(pass)) errors.push('Renseignez le mot de passe wifi : 8 à 63 caractères, ou une clé hexadécimale de 64 caractères.');
    }
  }
  if (kind === 'vcard' && (!(fields.firstName || fields.lastName) || !(fields.phone || fields.email))) errors.push('Renseignez un nom et au moins un téléphone ou un email.');
  if (kind === 'geo' && !buildGeo(fields)) errors.push('Latitude entre −90 et 90, longitude entre −180 et 180.');
  return errors;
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
