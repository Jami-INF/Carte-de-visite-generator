import { DEFAULT_ZONE, DEFAULT_COLORS, MODELS } from '../geometry/params.js';

const text = (value, size = 7) => ({ ...DEFAULT_ZONE, type: 'text', text: value, font: 'archivo-black', size });
export const USE_CASES = {
  avis: { label: 'Avis clients', detail: 'Un présentoir à poser sur le comptoir.', kind: 'chevalet', width: 100, payloadKind: 'url', url: 'example.com/avis', top: 'MON COMMERCE', bottom: 'Votre avis compte', audience: 'Commerces, salons, artisans' },
  wifi: { label: 'Wifi invités', detail: 'Le réseau des invités, à portée de téléphone.', kind: 'aimant', width: 110, payloadKind: 'wifi', top: 'WIFI INVITÉS', bottom: 'Scannez et connectez-vous', audience: 'Gîtes, maisons, salles d’attente' },
  menu: { label: 'Menu et tarifs', detail: 'Un QR permanent vers une page que vous pouvez mettre à jour.', kind: 'chevalet', width: 100, payloadKind: 'url', url: 'example.com/menu', top: 'À LA CARTE', bottom: 'Scannez le menu', audience: 'Restaurants, événements, marchés' },
  accueil: { label: 'Accueil et infos', detail: 'Les informations utiles d’un lieu, fixées au mur.', kind: 'murale', width: 100, payloadKind: 'url', url: 'example.com/bienvenue', top: 'BIENVENUE', bottom: 'Les infos du séjour', audience: 'Locations, hébergements, bureaux' },
  libre: { label: 'Création libre', detail: 'Une plaque à personnaliser de zéro.', kind: 'plaque', width: 90, payloadKind: 'url', url: 'example.com/contact', top: '', bottom: '', audience: 'Liens, contacts, étiquettes' },
};

export const EMPTY_FIELDS = {
  url: '', ssid: '', password: '', type: 'WPA', hidden: false, keepPassword: false,
  text: '', phone: '', message: '', email: '', subject: '', body: '',
  firstName: '', lastName: '', lat: 48.8566, lon: 2.3522,
};

export function createProject(preset = 'avis') {
  const c = USE_CASES[preset] ?? USE_CASES.avis;
  return {
    version: 2, preset, projectName: '', payloadKind: c.payloadKind,
    fields: { ...EMPTY_FIELDS, url: c.url ?? '', ssid: c.payloadKind === 'wifi' ? 'Invites' : '' },
    ecc: 'M', modelKind: c.kind, mode: 'grave',
    params: { ...MODELS[c.kind].defaults, targetWidth: c.width },
    layerHeight: 0.2, firstLayerHeight: 0.2, colors: { ...DEFAULT_COLORS }, signed: true,
    zones: { top: c.top ? text(c.top) : { ...DEFAULT_ZONE }, bottom: c.bottom ? text(c.bottom, preset === 'wifi' ? 5.5 : 6) : { ...DEFAULT_ZONE } },
  };
}
