import { loadFont, textToSolids, wrapText, autoTextSize, minReadableSize } from '../text/outline.js';
import { MIN_TRAIT } from '../geometry/params.js';
import { fileToBitmap, bitmapToSolids, filledFraction } from '../image/trace.js';

// Fabrication des décorations (texte, logo) à partir de la configuration
// d'une zone. Tout est asynchrone : une police s'importe à la demande, une
// image se décode.
//
// Le résultat est de la géométrie 2D pure — `buildModel` se charge de la
// placer et de l'extruder.

export async function buildDecoration(zone, { maxWidthMm = null } = {}) {
  if (!zone || zone.type === 'none') return null;

  if (zone.type === 'text') {
    const texte = (zone.text ?? '').trim();
    if (!texte) return null;
    const police = await loadFont(zone.font);
    const missing = [...new Set([...texte].filter((c) => !/\s/.test(c) && police.charToGlyphIndex(c) === 0))];
    if (missing.length) throw new Error(`Caractère non disponible dans cette police : ${missing.join(' ')}. Remplacez-le avant l’export.`);

    const spacingMm = Number.isFinite(zone.spacing) ? zone.spacing : 0;
    if (spacingMm < 0 || spacingMm > 3) throw new Error('Interlettrage invalide.');

    // Taille automatique par défaut : la plus grande qui tienne dans la
    // largeur en trois lignes au plus, et qui reste imprimable à la buse.
    // Le plancher vient de la police elle-même : un fin de la Inter demande
    // un corps bien plus gros qu'une Archivo Black pour sortir.
    // L'automatisme ne s'applique que si la largeur disponible est connue.
    // Sans elle il n'y a rien a ajuster : on garde la taille reglee, plutot
    // que de monter au plafond et de deborder.
    const auto = zone.autoSize !== false && maxWidthMm > 0;
    let sizeMm;
    if (auto) {
      const plancher = Math.max(4, minReadableSize(police, MIN_TRAIT));
      const plafond = Math.max(plancher, Math.min(12, maxWidthMm / 5));
      sizeMm = autoTextSize(police, texte, { maxWidthMm, spacingMm, maxLines: 3, minSize: plancher, maxSize: plafond });
    } else {
      if (!Number.isFinite(zone.size) || zone.size < 3 || zone.size > 24) throw new Error('Taille de texte invalide.');
      sizeMm = zone.size;
    }

    const lignes = wrapText(police, texte, { sizeMm, spacingMm, maxWidthMm });
    const solids = textToSolids(police, texte, { sizeMm, spacingMm, maxWidthMm });
    if (!solids.length) return null;
    return {
      kind: 'text',
      solids,
      size: sizeMm,
      lines: lignes.length,
      auto,
      label: `Le texte « ${texte.length > 24 ? `${texte.slice(0, 24)}…` : texte} »`,
    };
  }

  if (zone.type === 'logo') {
    const source = zone.logo?.dataUrl;
    if (!source) return null;

    const bitmap = await fileToBitmap(source, {
      widthMm: zone.logoWidth,
      threshold: zone.threshold,
      invert: zone.invert,
      mode: zone.maskMode,
      thickenMm: zone.thicken ?? 0,
    });

    const remplissage = filledFraction(bitmap);
    if (remplissage < 0.002) {
      return { kind: 'logo', solids: [], error: 'Rien de détecté : ajustez le seuil ou inversez.' };
    }
    if (remplissage > 0.97) {
      return { kind: 'logo', solids: [], error: 'Tout est plein : ajustez le seuil ou inversez.' };
    }

    const trace = bitmapToSolids(bitmap);
    if (!trace) return { kind: 'logo', solids: [], error: 'Contour introuvable.' };

    return {
      kind: 'logo',
      solids: trace.solids,
      label: 'Le logo',
      pieces: trace.solids.length,
      maskMode: bitmap.mode,
    };
  }

  return null;
}

// Lecture d'un fichier image en Data URL, pour pouvoir le conserver entre
// deux visites sans jamais l'envoyer nulle part.
export function fileToDataUrl(file) {
  if (file.size > 2 * 1024 * 1024) return Promise.reject(new Error('Image trop lourde : 2 Mo maximum.'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Lecture impossible'));
    reader.readAsDataURL(file);
  });
}
