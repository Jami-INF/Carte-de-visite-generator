import { boundingBox, pointInPolygon, solidsBounds } from './contours.js';
import { snapToLayers } from './params.js';
import { SIGNATURE_DEPTH } from '../lib/signature.js';

export function signaturePockets({ signature, footprint, obstacles, baseHeight, layerHeight, plateW }) {
  if (!signature?.solids?.length) return { pockets: [], info: null };
  const bounds = solidsBounds(signature.solids);
  const depth = snapToLayers(SIGNATURE_DEPTH, layerHeight).height;
  if (baseHeight - depth < Math.max(0.8, 2 * layerHeight) - 1e-6) return { pockets: [], info: null, warning: 'Signature omise : épaississez la plaque pour conserver au moins 0,8 mm de matière au-dessus de la gravure.' };
  const clearance = 1.2;
  // Essayer le centre puis les côtés pour contourner une vis ou un aimant.
  // X réfléchi : le nom se lit dans le bon sens lorsque le dos est face à soi.
  for (const centerX of [plateW / 2, plateW * 0.25, plateW * 0.75]) {
    const map = (ring) => ring.map(([x, y]) => [centerX + bounds.w / 2 - (x - bounds.x0), 3 + y - bounds.y0]);
    const solids = signature.solids.map((s) => ({ outline: map(s.outline), holes: s.holes.map(map) }));
    const placed = solidsBounds(solids);
    const fits = solids.every((s) => s.outline.every(([x, y]) =>
      [[x - clearance, y - clearance], [x + clearance, y - clearance], [x - clearance, y + clearance], [x + clearance, y + clearance]].every((p) => pointInPolygon(p, footprint))));
    const overlaps = obstacles.some((ring) => {
      const b = boundingBox(ring);
      return placed.x0 - clearance < b.x1 && placed.x1 + clearance > b.x0 && placed.y0 - clearance < b.y1 && placed.y1 + clearance > b.y0;
    });
    if (!fits || overlaps) continue;
    return { pockets: solids.map((s) => ({ profile: s.outline, holes: s.holes, depth })), info: { text: signature.text, width: placed.w, height: placed.h, depth } };
  }
  return { pockets: [], info: null, warning: 'Signature omise : espace insuffisant au dos, près du bord ou d’une fixation.' };
}
