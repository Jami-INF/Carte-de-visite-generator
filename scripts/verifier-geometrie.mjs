// Recette automatisée de la géométrie (critères A1 à A7 du CDC).
//
//   node scripts/verifier-geometrie.mjs
//
// Le test décisif est le dernier : on rastérise les faces supérieures du
// maillage RÉELLEMENT produit, on en fait une image, et on la passe à un
// décodeur de QR code. C'est le seul moyen de prouver que le code n'est pas
// en miroir — un QR miroir n'est pas décodé par un téléphone.

import { unzipSync, strFromU8 } from 'fflate';
import jsQRmod from 'jsqr';

import { buildMatrix, invertGrid } from '../src/lib/qr/matrix.js';
import { buildPayload, buildWifi } from '../src/lib/qr/payload.js';
import { decompose, verifyDecomposition } from '../src/qr3d/geometry/rectangles.js';
import { buildModel } from '../src/qr3d/geometry/models.js';
import { Mesh } from '../src/qr3d/geometry/mesh.js';
import { meshToStl } from '../src/qr3d/export/stl.js';
import { buildBundle } from '../src/qr3d/export/bundle.js';
import { MODELS, MODES, DEFAULT_COLORS, MIN_TRAIT } from '../src/qr3d/geometry/params.js';
import { solidsBounds, signedArea } from '../src/qr3d/geometry/contours.js';
import { thinReport, rasterize } from '../src/qr3d/geometry/features.js';
import {
  loadFont,
  textToSolids,
  stemRatio,
  minReadableSize,
  FONTS,
} from '../src/qr3d/text/outline.js';
import { bitmapToSolids, fillDiagonalPinches } from '../src/qr3d/image/trace.js';
import { buildSignature } from '../src/qr3d/lib/signature.js';
import { LAYER_HEIGHTS } from '../src/qr3d/geometry/params.js';

const decodeQr = jsQRmod.default ?? jsQRmod;

let pass = 0;
let fail = 0;
const ok = (label, cond, detail = '') => {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail++;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
};

// --- A1 : vecteur de référence -------------------------------------------
console.log('\nA1 — vecteur de référence');
{
  const m = buildMatrix('https://exemple.fr', 'M');
  ok('matrice brute = 25', m.raw === 25, `obtenu ${m.raw}`);
  ok('avec zone de silence = 33', m.size === 33, `obtenu ${m.size}`);
  ok('version = 2', m.version === 2, `obtenu ${m.version}`);
  ok('contenu vide → null', buildMatrix('', 'M') === null);
}

// --- A7 : échappement wifi ------------------------------------------------
console.log("\nA7 — échappement du payload wifi");
{
  const p = buildWifi({ ssid: 'Chez;Moi', password: 'a:b,c\\d"e', type: 'WPA' });
  ok('séparateurs échappés', p === 'WIFI:T:WPA;S:Chez\\;Moi;P:a\\:b\\,c\\\\d\\"e;;', p);
  const hex = buildWifi({ ssid: 'N', password: 'DEADBEEF12', type: 'WPA' });
  ok('mot de passe hexa mis entre guillemets', hex.includes('P:"DEADBEEF12"'), hex);
  ok('réseau ouvert sans mot de passe',
    buildWifi({ ssid: 'N', type: 'nopass', password: 'x' }) === 'WIFI:T:nopass;S:N;;');
}

// --- A4 : volume d'une primitive connue ----------------------------------
console.log('\nA4 — volume signé');
{
  const box = new Mesh().addBox(0, 0, 0, 2, 3, 4);
  ok('boîte 2×3×4 → 24 mm³', Math.abs(box.volume() - 24) < 1e-9, `${box.volume()}`);
  ok('boîte fermée', box.checkClosed().ok);

  const slab = new Mesh().addSlab({
    outline: [[0, 0], [10, 0], [10, 10], [0, 10]],
    z0: 0,
    z1: 2,
  });
  ok('dalle 10×10×2 → 200 mm³', Math.abs(slab.volume() - 200) < 1e-6, `${slab.volume()}`);
  ok('dalle fermée', slab.checkClosed().ok);

  // Dalle percée : le volume doit perdre exactement le cylindre.
  const r = 2;
  const seg = 64;
  const hole = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    hole.push([5 + r * Math.cos(a), 5 + r * Math.sin(a)]);
  }
  const pierced = new Mesh().addSlab({
    outline: [[0, 0], [10, 0], [10, 10], [0, 10]],
    z0: 0,
    z1: 2,
    through: [hole],
  });
  const polyArea = (seg / 2) * r * r * Math.sin((2 * Math.PI) / seg);
  ok('dalle percée : volume = dalle − trou',
    Math.abs(pierced.volume() - (200 - polyArea * 2)) < 1e-6,
    `${pierced.volume().toFixed(4)}`);
  ok('dalle percée fermée', pierced.checkClosed().ok);

  // Poche débouchant d'un seul côté.
  const pocket = new Mesh().addSlab({
    outline: [[0, 0], [10, 0], [10, 10], [0, 10]],
    z0: 0,
    z1: 3,
    pocketsBottom: [{ profile: hole, depth: 1 }],
  });
  ok('poche : volume = dalle − poche',
    Math.abs(pocket.volume() - (300 - polyArea * 1)) < 1e-6,
    `${pocket.volume().toFixed(4)}`);
  ok('dalle à poche fermée', pocket.checkClosed().ok);
}

// --- A2 : exactitude de la décomposition ----------------------------------
console.log('\nA2 — décomposition en rectangles');
{
  for (const [label, payload, ecc] of [
    ['URL', 'https://exemple.fr', 'M'],
    ['wifi', buildWifi({ ssid: 'MonReseau', password: 'MotDePasse2026!' }), 'M'],
    ['long', 'https://www.studio-lumiere.fr/contact-et-horaires', 'H'],
  ]) {
    const m = buildMatrix(payload, ecc);
    const direct = verifyDecomposition(m.grid, decompose(m.grid));
    const inverse = verifyDecomposition(invertGrid(m.grid), decompose(invertGrid(m.grid)));
    ok(`${label} : matrice directe exacte`, direct.ok,
      `N=${m.size}, ${decompose(m.grid).length} rectangles`);
    ok(`${label} : matrice inversée exacte`, inverse.ok);
  }
}

// --- A3 : fermeture de tous les modèles -----------------------------------
console.log('\nA3 — tous les modèles sont fermés et de volume positif');
const built = {};
{
  const matrix = buildMatrix('https://exemple.fr/m', 'M');
  for (const kind of Object.keys(MODELS)) {
    for (const mode of Object.keys(MODES)) {
      const model = await buildModel({
        kind,
        mode,
        matrix,
        params: MODELS[kind].defaults,
        layerHeight: 0.2,
      });
      built[`${kind}/${mode}`] = model;

      let allClosed = true;
      let allPositive = true;
      for (const part of model.parts) {
        if (!part.mesh.checkClosed().ok) allClosed = false;
        if (part.mesh.volume() <= 0) allPositive = false;
      }
      ok(`${kind}/${mode} fermé`, allClosed,
        `${model.parts.length} pièces, ${model.info.triangles} triangles`);
      ok(`${kind}/${mode} volume > 0`, allPositive,
        `${model.info.volumeCm3.toFixed(2)} cm³`);
    }
  }
}

// --- A5 / A6 : exports ----------------------------------------------------
console.log('\nA5 — exports');
{
  const model = built['plaque/grave'];
  const stl = meshToStl(model.parts[0].mesh);
  ok('taille STL = 84 + 50 × triangles',
    stl.length === 84 + 50 * model.parts[0].mesh.triangleCount,
    `${stl.length} octets`);
  ok("l'en-tête STL ne commence pas par « solid »",
    strFromU8(stl.slice(0, 5)) !== 'solid');

  const { zip, name, files } = buildBundle({
    kind: 'plaque',
    mode: 'grave',
    info: model.info,
    parts: model.parts,
    completeMesh: model.completeMesh,
    status: model.status,
    colors: DEFAULT_COLORS,
    payloadKind: 'Site web',
  });
  const entries = unzipSync(zip);
  ok('le lot contient le 3MF, les STL et la fiche',
    Object.keys(entries).some((f) => f.endsWith('.3mf')) &&
      Object.keys(entries).some((f) => f.endsWith('-complet.stl')) &&
      'LISEZ-MOI.txt' in entries,
    Object.keys(entries).join(', '));

  const inner = unzipSync(entries[`fabrication/${name}.3mf`]);
  const xml = strFromU8(inner['3D/3dmodel.model']);
  ok('3MF : unité millimètre', xml.includes('unit="millimeter"'));
  ok('3MF : deux matériaux', (xml.match(/<base /g) ?? []).length === 2);
  ok('3MF : un assemblage construit', (xml.match(/<item /g) ?? []).length === 1);
  ok('3MF : les deux couleurs restent liées', (xml.match(/<component /g) ?? []).length === 2);
  ok('3MF : XML équilibré', xml.trim().endsWith('</model>'));

  const standModel = built['chevalet/grave'];
  const standBundle = buildBundle({ kind: 'chevalet', mode: 'grave', ...standModel, colors: DEFAULT_COLORS, payloadKind: 'Site web' });
  const standEntries = unzipSync(standBundle.files[`fabrication/${standBundle.name}.3mf`]);
  const standXml = strFromU8(standEntries['3D/3dmodel.model']);
  ok('3MF chevalet : le socle reste séparé des deux couleurs',
    (standXml.match(/<item /g) ?? []).length === 1 && Object.keys(standBundle.files).some((name) => name.endsWith('-socle.stl')) &&
    (standXml.match(/<component /g) ?? []).length === 2);

  console.log(`  → ${name} : ${(zip.length / 1024).toFixed(1)} Ko pour le lot complet`);
}

console.log('\nA6 — garde-fou de taille de module');
{
  const matrix = buildMatrix('https://exemple.fr', 'M');
  const small = await buildModel({
    kind: 'plaque',
    mode: 'grave',
    matrix,
    params: { ...MODELS.plaque.defaults, module: 1.2 },
  });
  ok('module 1,2 mm → bloqué', small.status.level === 'block', small.status.message?.slice(0, 48));
  const limit = await buildModel({
    kind: 'plaque',
    mode: 'grave',
    matrix,
    params: { ...MODELS.plaque.defaults, module: 1.8 },
  });
  ok('module 1,8 mm → avertissement', limit.status.level === 'warn');
  ok('module 2,4 mm → accepté', built['plaque/grave'].status.level === 'ok');
}

// --- A8 automatisé : décodage du maillage réel ----------------------------
console.log('\nA8 — décodage du maillage produit (anti-miroir)');

// Rastérise les faces horizontales supérieures d'un maillage.
export function rasterTopFaces(mesh, zTarget, bounds, pxPerMm) {
  const { x0, y0, x1, y1 } = bounds;
  const w = Math.ceil((x1 - x0) * pxPerMm);
  const h = Math.ceil((y1 - y0) * pxPerMm);
  const hit = new Uint8Array(w * h);
  const v = mesh.v;

  for (let i = 0; i < v.length; i += 9) {
    const az = v[i + 2], bz = v[i + 5], cz = v[i + 8];
    // On ne garde que les faces plates à l'altitude visée.
    if (Math.abs(az - zTarget) > 1e-6 || Math.abs(bz - zTarget) > 1e-6 || Math.abs(cz - zTarget) > 1e-6)
      continue;
    const ax = v[i], ay = v[i + 1];
    const bx = v[i + 3], by = v[i + 4];
    const cx = v[i + 6], cy = v[i + 7];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area <= 0) continue; // face tournée vers le bas

    const minX = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) * pxPerMm));
    const maxX = Math.min(w - 1, Math.ceil((Math.max(ax, bx, cx) - x0) * pxPerMm));
    const minY = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) * pxPerMm));
    const maxY = Math.min(h - 1, Math.ceil((Math.max(ay, by, cy) - y0) * pxPerMm));

    for (let py = minY; py <= maxY; py++) {
      const wy = y0 + (py + 0.5) / pxPerMm;
      for (let px = minX; px <= maxX; px++) {
        const wx = x0 + (px + 0.5) / pxPerMm;
        const d1 = (bx - ax) * (wy - ay) - (by - ay) * (wx - ax);
        const d2 = (cx - bx) * (wy - by) - (cy - by) * (wx - bx);
        const d3 = (ax - cx) * (wy - cy) - (ay - cy) * (wx - cx);
        if (d1 >= 0 && d2 >= 0 && d3 >= 0) hit[py * w + px] = 1;
      }
    }
  }
  return { hit, w, h };
}

for (const mode of ['relief', 'grave']) {
  const payload = 'https://exemple.fr/salon';
  const matrix = buildMatrix(payload, 'M');
  const params = MODELS.plaque.defaults;
  const model = await buildModel({ kind: 'plaque', mode, matrix, params, layerHeight: 0.2 });
  const { info } = model;

  const bounds = { x0: 0, y0: 0, x1: info.plateW, y1: info.plateH };
  const pxPerMm = 6;

  let dark;
  if (mode === 'relief') {
    // Les modules sombres sont les boîtes du dessus.
    const modules = model.parts.find((p) => p.role === 'dark').mesh;
    dark = rasterTopFaces(modules, info.totalHeight, bounds, pxPerMm);
  } else {
    // En gravé, le sombre est ce que la couche claire NE couvre pas.
    const light = model.parts.find((p) => p.role === 'light').mesh;
    const lit = rasterTopFaces(light, info.totalHeight, bounds, pxPerMm);
    dark = { hit: lit.hit.map((x) => (x ? 0 : 1)), w: lit.w, h: lit.h };
  }

  // Vue de dessus : Y du monde monte, Y de l'image descend.
  const { w, h } = dark;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const isDark = dark.hit[(h - 1 - py) * w + px];
      const o = (py * w + px) * 4;
      const value = isDark ? 0 : 255;
      rgba[o] = rgba[o + 1] = rgba[o + 2] = value;
      rgba[o + 3] = 255;
    }
  }

  const result = decodeQr(rgba, w, h);
  ok(`${mode} : le maillage se décode`, result?.data === payload,
    result ? `lu « ${result.data} »` : 'illisible');
}

// --- A9 : texte -----------------------------------------------------------
console.log('\nA9 — contours de texte');
{
  const police = await loadFont('inter-bold');
  ok('police embarquée lisible', !!police.unitsPerEm, `unitsPerEm ${police.unitsPerEm}`);

  // « oO » : deux lettres, chacune avec une contreforme. C'est le test de
  // l'imbrication — un trou mal rattaché donnerait des lettres pleines.
  const oo = textToSolids(police, 'oO', { sizeMm: 10 });
  const trous = oo.reduce((n, s) => n + s.holes.length, 0);
  ok('« oO » → 2 solides, 2 contreformes', oo.length === 2 && trous === 2,
    `${oo.length} solides, ${trous} trous`);

  const texte = textToSolids(police, 'Wifi invités', { sizeMm: 8 });
  ok('texte accentué composé', texte.length > 0, `${texte.length} solides`);

  const mesh = new Mesh();
  for (const s of texte) mesh.addSlab({ outline: s.outline, through: s.holes, z0: 0, z1: 0.8 });
  ok('texte extrudé fermé', mesh.checkClosed().ok, `${mesh.triangleCount} triangles`);
  ok('texte extrudé de volume positif', mesh.volume() > 0, `${mesh.volume().toFixed(1)} mm³`);

  const b = solidsBounds(texte);
  ok('hauteur cohérente avec le corps demandé', b.h > 5 && b.h < 9,
    `${b.w.toFixed(1)} × ${b.h.toFixed(1)} mm`);

  for (const f of FONTS) {
    const p = await loadFont(f.id);
    const ratio = stemRatio(p);
    console.log(`  → ${f.label.padEnd(26)} fût ${(ratio * 100).toFixed(1)} % du cadratin, ` +
      `taille mini ${minReadableSize(p, MIN_TRAIT).toFixed(1)} mm`);
  }
}

// --- A10 : détection des traits trop fins ---------------------------------
console.log('\nA10 — contrôle de finesse');
{
  const police = await loadFont('inter-regular');
  const petit = thinReport(textToSolids(police, 'Boutique', { sizeMm: 2.5 }), MIN_TRAIT);
  const grand = thinReport(textToSolids(police, 'Boutique', { sizeMm: 14 }), MIN_TRAIT);
  ok('texte de 2,5 mm signalé comme trop fin', petit && !petit.ok,
    `${Math.round((petit?.lostFraction ?? 0) * 100)} % de surface perdue`);
  ok('texte de 14 mm accepté', grand && grand.ok,
    `${Math.round((grand?.lostFraction ?? 0) * 100)} % de surface perdue`);
}

// --- A11 : traçage d'image ------------------------------------------------
console.log('\nA11 — traçage de logo');
{
  // Anneau de synthèse : un plein avec un trou, aux dimensions connues.
  const w = 200, h = 200, pxPerMm = 10;
  const grid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 100, y - 100);
      if (d <= 80 && d >= 40) grid[y * w + x] = 1;
    }
  }

  const trace = bitmapToSolids({ grid, w, h, pxPerMm });
  ok('anneau → 1 solide avec 1 trou',
    trace.solids.length === 1 && trace.solids[0].holes.length === 1,
    `${trace.solids.length} solide(s)`);

  const aire = Math.abs(signedArea(trace.solids[0].outline)) -
    Math.abs(signedArea(trace.solids[0].holes[0]));
  const attendue = Math.PI * (8 ** 2 - 4 ** 2); // en mm²
  ok('aire à 2 % de la couronne théorique',
    Math.abs(aire - attendue) / attendue < 0.02,
    `${aire.toFixed(1)} mm² pour ${attendue.toFixed(1)} attendus`);

  const mesh = new Mesh();
  for (const s of trace.solids) mesh.addSlab({ outline: s.outline, through: s.holes, z0: 0, z1: 0.6 });
  ok('logo extrudé fermé', mesh.checkClosed().ok, `${mesh.triangleCount} triangles`);

  // Deux pixels en diagonale : le pincement doit être comblé, sinon la
  // géométrie se touche par un point.
  const pince = new Uint8Array(9);
  pince[0] = 1; pince[4] = 1;
  const comble = fillDiagonalPinches(pince, 3, 3);
  ok('pincement diagonal comblé', comble.reduce((a, b) => a + b, 0) === 3);
}

// --- A12 : modèle décoré --------------------------------------------------
console.log('\nA12 — plaque avec texte, décodage compris');
{
  const police = await loadFont('archivo-black');
  const payload = 'https://exemple.fr/menu';
  const matrix = buildMatrix(payload, 'M');
  const decorations = {
    bottom: {
      kind: 'text',
      label: 'Le texte',
      solids: textToSolids(police, 'SCANNEZ-MOI', { sizeMm: 6 }),
    },
  };

  for (const mode of ['grave', 'relief']) {
    const model = await buildModel({
      kind: 'plaque',
      mode,
      matrix,
      params: MODELS.plaque.defaults,
      decorations,
      layerHeight: 0.2,
    });

    const ferme = model.parts.every((p) => p.mesh.checkClosed().ok);
    ok(`${mode} : décoré et fermé`, ferme,
      `plaque ${model.info.plateH.toFixed(1)} mm de haut, ${model.info.triangles} triangles`);
    ok(`${mode} : la bande agrandit la plaque`,
      model.info.plateH > model.info.plateW,
      `${model.info.plateW.toFixed(1)} × ${model.info.plateH.toFixed(1)} mm`);
    ok(`${mode} : un seul changement de filament`,
      typeof model.info.changeZ === 'number' && model.info.changeLayer > 1,
      `couche ${model.info.changeLayer}`);

    // Le texte ne doit pas empêcher la lecture du code.
    const { info } = model;
    const bounds = { x0: 0, y0: 0, x1: info.plateW, y1: info.plateH };
    const pxPerMm = 6;
    let dark;
    if (mode === 'relief') {
      dark = rasterTopFaces(model.parts.find((p) => p.role === 'dark').mesh,
        info.totalHeight, bounds, pxPerMm);
    } else {
      const lit = rasterTopFaces(model.parts.find((p) => p.role === 'light').mesh,
        info.totalHeight, bounds, pxPerMm);
      dark = { hit: lit.hit.map((x) => (x ? 0 : 1)), w: lit.w, h: lit.h };
    }
    const { w, h } = dark;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const o = (py * w + px) * 4;
        const v = dark.hit[(h - 1 - py) * w + px] ? 0 : 255;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    }
    const lu = decodeQr(rgba, w, h);
    ok(`${mode} : le code reste décodable avec le texte`, lu?.data === payload,
      lu ? `lu « ${lu.data} »` : 'illisible');
  }
}

// --- A13 : signature au dos -----------------------------------------------
console.log('\nA13 — signature gravée au dos');
{
  const signature = await buildSignature(true);
  ok('signature désactivée → aucune géométrie', await buildSignature(false) === null);
  ok('signature adaptée à la buse 0,4', thinReport(signature.solids, MIN_TRAIT)?.ok);
  const area = signature.solids.reduce((sum, s) => sum +
    Math.abs(signedArea(s.outline)) - s.holes.reduce((n, r) => n + Math.abs(signedArea(r)), 0), 0);
  const matrix = buildMatrix('https://exemple.fr/contact');

  for (const kind of Object.keys(MODELS)) {
    for (const mode of Object.keys(MODES)) {
      for (const layerHeight of LAYER_HEIGHTS) {
        const options = { kind, mode, layerHeight, matrix, params: MODELS[kind].defaults };
        const plain = await buildModel(options);
        const marked = await buildModel({ ...options, signature });
        const baseRole = mode === 'grave' ? 'dark' : 'light';
        const base = marked.parts.find((p) => p.role === baseRole).mesh;
        const info = marked.info.signature;
        const removed = plain.info.volumes[baseRole] - marked.info.volumes[baseRole];
        const qrRole = mode === 'grave' ? 'light' : 'dark';
        const unchanged = JSON.stringify(plain.parts.find((p) => p.role === qrRole).mesh.v) ===
          JSON.stringify(marked.parts.find((p) => p.role === qrRole).mesh.v);
        ok(`${kind}/${mode}/${layerHeight} : signature fermée, volume et QR conservés`,
          !!info && base.checkClosed().ok && unchanged &&
          Math.abs(removed - area * info.depth) < 0.003 &&
          marked.info.changeZ === plain.info.changeZ && marked.info.plateH === plain.info.plateH &&
          marked.info.totalHeight === plain.info.totalHeight);
      }
    }
  }

  // Lire le dos en retournant la plaque autour de Y. La gravure doit
  // correspondre au texte d'origine, contreforme du « a » comprise.
  const marked = await buildModel({ matrix, params: MODELS.plaque.defaults, signature });
  const back = new Mesh('dos');
  const v = marked.parts.find((p) => p.role === 'dark').mesh.v;
  for (let i = 0; i < v.length; i += 3) back.v.push(marked.info.plateW - v[i], v[i + 1], -v[i + 2]);
  const expected = rasterize(signature.solids, 12);
  const bounds = solidsBounds(signature.solids);
  const dx = (marked.info.plateW - bounds.w) / 2 - bounds.x0;
  const dy = 3 - bounds.y0;
  const actual = rasterTopFaces(back, 0, {
    x0: expected.x0 + dx, y0: expected.y0 + dy,
    x1: expected.x0 + dx + expected.w / 12,
    y1: expected.y0 + dy + expected.h / 12,
  }, 12);
  let matches = 0;
  for (let y = 0; y < expected.h; y++) for (let x = 0; x < expected.w; x++) {
    if (expected.grid[y * expected.w + x] === 1 - actual.hit[y * actual.w + x]) matches++;
  }
  ok('le nom est lisible au dos, sans miroir ni lettre pleine', matches / expected.grid.length > 0.99);

  const thin = await buildModel({ matrix, params: { ...MODELS.plaque.defaults, thickness: 1.4 }, signature });
  ok('plaque trop mince : signature omise avec explication', !thin.info.signature && thin.warnings.some((w) => w.startsWith('Signature omise')));
  let crowdedBlocked = false;
  try { await buildModel({ kind: 'aimant', matrix, params: { ...MODELS.aimant.defaults, magnet: 70 }, signature }); }
  catch { crowdedBlocked = true; }
  ok('grand logement d’aimant hors limites : bloqué', crowdedBlocked);
  const bundle = buildBundle({ kind: 'plaque', mode: 'grave', ...marked, colors: DEFAULT_COLORS, payloadKind: 'Site web' });
  ok('la fiche du lot mentionne la gravure', strFromU8(unzipSync(bundle.zip)['LISEZ-MOI.txt']).includes('Signature au dos  Jami'));
}

// --- bilan ----------------------------------------------------------------
console.log(`\n${'─'.repeat(50)}`);
console.log(`${pass} réussis, ${fail} échoués`);
export const geometryResults = { pass, fail };
if (fail) process.exitCode = 1;
