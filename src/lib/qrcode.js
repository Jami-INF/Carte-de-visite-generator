import QRCode from 'qrcode';
import { buildVCard, normalizeUrl } from './qr/payload.js';

// Rendu du QR code en image, pour le PDF de la carte de visite.
// La construction du *contenu* vit dans ./qr/payload.js, partagée avec le
// générateur de QR 3D. Ces deux ré-exports gardent les anciens imports valides.
export { buildVCard, normalizeUrl };

// Construit le contenu du QR selon le mode choisi.
// - vcard : contact complet (dense → beaucoup de modules)
// - website : simple URL (peu de modules → bien plus facile à scanner)
// - none / contenu vide : pas de QR
function qrPayload(data, mode) {
  if (mode === 'vcard') return buildVCard(data);
  if (mode === 'website') {
    const url = normalizeUrl(data.website);
    if (!url) throw new Error('Saisissez une adresse web valide pour afficher le QR, ou choisissez « Aucun ».');
    return url;
  }
  return null;
}

// Génère le QR code en Data URL (PNG) : react-pdf ne supporte pas les
// SVG complexes, on passe donc une image bitmap haute résolution à <Image>.
// Renvoie `null` quand il n'y a rien à encoder (mode « aucun » ou site vide).
export async function generateQrDataUrl(data, mode = 'vcard') {
  const payload = qrPayload(data, mode);
  if (!payload) return null;
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    // Petite marge intégrée : garantit une zone de silence minimale même
    // si la plaque blanche du template était retirée un jour.
    margin: 1,
    width: 640, // haute résolution → net à l'impression, même agrandi
    color: { dark: '#0B2C49', light: '#FFFFFF' },
  });
}
