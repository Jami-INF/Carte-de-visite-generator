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
import { MODELS, MODES, DEFAULT_COLORS } from '../src/qr3d/geometry/params.js';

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
      const model = buildModel({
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
    colors: DEFAULT_COLORS,
    payloadKind: 'Site web',
  });
  const entries = unzipSync(zip);
  ok('le lot contient le 3MF, les STL et la fiche',
    Object.keys(entries).some((f) => f.endsWith('.3mf')) &&
      Object.keys(entries).some((f) => f.endsWith('-complet.stl')) &&
      'LISEZ-MOI.txt' in entries,
    Object.keys(entries).join(', '));

  const inner = unzipSync(entries[`${name}.3mf`]);
  const xml = strFromU8(inner['3D/3dmodel.model']);
  ok('3MF : unité millimètre', xml.includes('unit="millimeter"'));
  ok('3MF : deux matériaux', (xml.match(/<base /g) ?? []).length === 2);
  ok('3MF : deux objets construits', (xml.match(/<item /g) ?? []).length === 2);
  ok('3MF : XML équilibré', xml.trim().endsWith('</model>'));

  console.log(`  → ${name} : ${(zip.length / 1024).toFixed(1)} Ko pour le lot complet`);
}

console.log('\nA6 — garde-fou de taille de module');
{
  const matrix = buildMatrix('https://exemple.fr', 'M');
  const small = buildModel({
    kind: 'plaque',
    mode: 'grave',
    matrix,
    params: { ...MODELS.plaque.defaults, module: 1.2 },
  });
  ok('module 1,2 mm → bloqué', small.status.level === 'block', small.status.message?.slice(0, 48));
  const limit = buildModel({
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
function rasterTopFaces(mesh, zTarget, bounds, pxPerMm) {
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
  const model = buildModel({ kind: 'plaque', mode, matrix, params, layerHeight: 0.2 });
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

// --- bilan ----------------------------------------------------------------
console.log(`\n${'─'.repeat(50)}`);
console.log(`${pass} réussis, ${fail} échoués`);
process.exit(fail === 0 ? 0 : 1);
