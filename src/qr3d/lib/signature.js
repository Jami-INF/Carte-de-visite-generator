import { loadFont, textToSolids } from '../text/outline.js';

// Libellé centralisé pour pouvoir changer la signature plus tard.
export const CREATOR_NAME = 'Jami';
export const SIGNATURE_DEPTH = 0.4;

let signaturePromise;

export function buildSignature(enabled) {
  if (!enabled) return Promise.resolve(null);
  if (!signaturePromise) {
    signaturePromise = loadFont('archivo-black')
      .then((font) => ({
        text: CREATOR_NAME,
        // Environ 14 × 4 mm : discret, avec des traits adaptés à une buse 0,4.
        solids: textToSolids(font, CREATOR_NAME, { sizeMm: 5.5 }),
      }))
      .catch((error) => {
        signaturePromise = null;
        throw error;
      });
  }
  return signaturePromise;
}
