import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import jsQRmod from 'jsqr';
import { buildModel } from '../src/qr3d/geometry/models.js';
import { Mesh } from '../src/qr3d/geometry/mesh.js';
import { buildMatrix } from '../src/lib/qr/matrix.js';
import { buildPayload, buildVCard, normalizeUrl, payloadErrors } from '../src/lib/qr/payload.js';
import { createProject, USE_CASES } from '../src/qr3d/lib/presets.js';
import { normalizeProject, parseProject, serializeProject } from '../src/qr3d/lib/project.js';
import { buildDecoration } from '../src/qr3d/lib/decorations.js';
import { loadFont, wrapText, lineWidth } from '../src/qr3d/text/outline.js';
import { solidsBounds } from '../src/qr3d/geometry/contours.js';
import { buildSignature } from '../src/qr3d/lib/signature.js';
import { contrastReport } from '../src/qr3d/lib/contrast.js';
import { bitmapDimensions, bitmapToSolids } from '../src/qr3d/image/trace.js';
import { buildBundle, safeName, assertExportable } from '../src/qr3d/export/bundle.js';
import { partsTo3mf } from '../src/qr3d/export/threemf.js';
import { MODELS, DEFAULT_COLORS } from '../src/qr3d/geometry/params.js';
import { rasterTopFaces } from './verifier-geometrie.mjs';

let pass = 0, fail = 0;
async function check(label, fn) {
  try { await fn(); pass++; console.log(`  ✓ ${label}`); }
  catch (error) { fail++; console.error(`  ✗ ${label}: ${error.message}`); }
}
const decodeQr = jsQRmod.default ?? jsQRmod;
const matrix = buildMatrix('https://exemple.fr/contact');
const signature = await buildSignature(true);
const make = (extra = {}) => buildModel({ matrix, ...extra });

console.log('\nP1 — garde-fous de fabrication');
for (const [label, extra] of [
  ['gravure plus profonde que la plaque', { params: { thickness: 1.2, engrave: 1.6 } }],
  ['épaisseur négative', { params: { thickness: -1 } }],
  ['cote infinie', { params: { module: Infinity } }],
  ['cote NaN', { params: { radius: NaN } }],
  ['module négatif', { params: { module: -1 } }],
  ['couche nulle', { layerHeight: 0 }],
  ['première couche hors plage', { firstLayerHeight: 0.5 }],
  ['plaque hors plateau', { params: { module: 8 } }],
  ['aimant trop grand', { kind: 'aimant', params: { magnet: 40 } }],
  ['aimant trop profond', { kind: 'aimant', params: { magnetDepth: 5 } }],
  ['mauvais nombre d’aimants', { kind: 'aimant', params: { magnetCount: 3 } }],
  ['languette trop faible', { kind: 'porte-cles', params: { tab: 4 } }],
  ['trou mural disproportionné', { kind: 'murale', params: { hole: 8 } }],
  ['cadre dans la zone QR', { params: { frame: 3, margin: 2 } }],
  ['objet inconnu', { kind: 'inconnu' }],
  ['rendu inconnu', { mode: 'inconnu' }],
]) await check(label + ' → refus explicite', async () => assert.rejects(make(extra), { name: 'ModelValidationError' }));
await check('le contrôle strict rejette des boîtes accolées avec faces internes', () => {
  const mesh = new Mesh().addBox(0, 0, 0, 1, 1, 1).addBox(1, 0, 0, 1, 1, 1);
  assert.equal(mesh.checkClosed().ok, true);
  assert.equal(mesh.checkManifold().ok, false);
});
await check('texte débordant → export bloqué', async () => {
  const top = await buildDecoration({ type: 'text', text: 'TEXTE BEAUCOUP TROP LONG POUR CETTE PLAQUE', font: 'archivo-black', size: 15, spacing: 0 });
  const model = await make({ decorations: { top } });
  assert.equal(model.status.level, 'block');
  assert.throws(() => assertExportable(model, DEFAULT_COLORS));
});
await check('texte trop fin → export bloqué', async () => {
  const top = await buildDecoration({ type: 'text', text: 'Petit', font: 'inter-regular', size: 3, spacing: 0 });
  const model = await make({ decorations: { top } });
  assert.equal(model.status.level, 'block');
});
await check('3MF : chaque pi\u00e8ce porte son extrudeur, en 1-based', async () => {
  const model = await make({});
  const zip = unzipSync(partsTo3mf(model.parts, DEFAULT_COLORS));
  const conf = zip['Metadata/model_settings.config'];
  assert.ok(conf, 'Metadata/model_settings.config absent : Bambu Studio ignore les basematerials et tout tomberait sur le filament 1');
  const xml = strFromU8(conf);

  // Chaque objet du modele doit se retrouver dans la configuration, avec
  // l'extrudeur qui correspond a sa couleur.
  const modele = strFromU8(zip['3D/3dmodel.model']);
  for (const part of model.parts) {
    if (!part.mesh || part.mesh.isEmpty) continue;
    const objet = modele.match(new RegExp(`<object id="(\\d+)"[^>]*name="${part.mesh.name}"`));
    assert.ok(objet, `objet ${part.mesh.name} absent du modele`);
    const bloc = xml.match(new RegExp(`id="${objet[1]}"[^>]*>(?:<metadata[^>]*/>)*`));
    assert.ok(bloc, `${part.mesh.name} absent de model_settings.config`);
    const attendu = part.role === 'dark' ? '2' : '1';
    assert.ok(bloc[0].includes(`key="extruder" value="${attendu}"`), `${part.mesh.name} (${part.role}) devrait etre sur l extrudeur ${attendu} : ${bloc[0]}`);
  }

  // 0 n'est pas un extrudeur : l'index de Bambu commence a 1, contrairement
  // au pindex de la norme 3MF.
  assert.equal(/key="extruder" value="0"/.test(xml), false);
  // Les couleurs doivent voyager avec le fichier : sans elles, Bambu ouvre
  // les deux filaments a la teinte par defaut et la plaque sort unie.
  const reglages = JSON.parse(strFromU8(zip['Metadata/project_settings.config']));
  assert.deepEqual(reglages.filament_colour, [DEFAULT_COLORS.light.toUpperCase(), DEFAULT_COLORS.dark.toUpperCase()]);
  assert.equal(reglages.filament_colour.length, reglages.filament_type.length);
  assert.deepEqual(reglages.filament_is_support, ['0', '0']);
  // Les valeurs physiques du PLA Basic : une plaque sortie aux températures
  // par défaut du trancheur n'accrocherait pas au plateau.
  for (const cle of ['nozzle_temperature', 'nozzle_temperature_initial_layer', 'hot_plate_temp', 'filament_diameter']) {
    assert.equal(reglages[cle]?.length, reglages.filament_colour.length, `${cle} : une entrée par filament`);
  }
  assert.deepEqual(reglages.nozzle_temperature, ['220', '220']);
  assert.deepEqual(reglages.filament_diameter, ['1.75', '1.75']);
  assert.equal(reglages.printer_settings_id, 'Bambu Lab A1 0.4 nozzle');
  assert.deepEqual(reglages.printable_area, ['0x0', '256x0', '256x256', '0x256']);
  assert.equal(Number(reglages.printable_height), 256);

  // Le verrou : Bambu Studio ne lit Metadata/*.config QUE si l application
  // declaree commence par BambuStudio-. Sans cette estampille, tout ce qui
  // precede est ignore et la plaque s ouvre unie.
  assert.match(modele, /<metadata name="Application">BambuStudio-/);
  assert.match(modele, /xmlns:p="http:\/\/schemas\.microsoft\.com\/3dmanufacturing\/production\/2015\/06"/);
  assert.match(modele, /requiredextensions="p"/);
  assert.match(modele, /<metadata name="BambuStudio:3mfVersion">1<\/metadata>/);
  // Un bloc plate est attendu : son absence fait planter le chargeur.
  assert.match(strFromU8(zip['Metadata/model_settings.config']), /<plate>/);
  // Les p:UUID sont uniques dans le paquet.
  const uuids = [...modele.matchAll(/p:UUID="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(uuids).size, uuids.length, 'p:UUID duplique');
});
function placement3mf(parts) {
  const zip = unzipSync(partsTo3mf(parts, DEFAULT_COLORS));
  const xml = strFromU8(zip['3D/3dmodel.model']);
  const items = [...xml.matchAll(/<item\b[^>]*\btransform="([^"]+)"/g)];
  assert.ok(items.length, 'aucune instance placée sur le plateau');
  const transforms = items.map((item) => item[1].split(' ').map(Number));
  for (const transform of transforms) {
    assert.deepEqual(transform.slice(0, 9), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    assert.ok(transform.every(Number.isFinite));
    assert.deepEqual(transform, transforms[0], 'les instances doivent conserver leurs positions relatives');
  }
  const bounds = parts.filter((p) => p.mesh && !p.mesh.isEmpty).map((p) => p.mesh.bbox());
  const min = [0, 1, 2].map((axis) => Math.min(...bounds.map((b) => b.min[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...bounds.map((b) => b.max[axis])));
  const translation = transforms[0].slice(9);
  for (const axis of [0, 1]) assert.ok(Math.abs((min[axis] + max[axis]) / 2 + translation[axis] - 128) < 1e-5, `axe ${axis} décentré`);
  assert.ok(Math.abs(min[2] + translation[2]) < 1e-5, 'la base doit reposer à Z = 0');
  for (const component of xml.matchAll(/<component\b[^>]*\btransform="([^"]+)"/g)) {
    assert.equal(component[1], '1 0 0 0 1 0 0 0 1 0 0 0', 'les couleurs doivent rester dans leur repère commun');
  }
  return { xml, translation, min, max };
}
await check('3MF : les cinq supports sont centrés à 128 / 128, gravés et en relief', async () => {
  for (const kind of Object.keys(MODELS)) for (const mode of ['grave', 'relief']) {
    const model = await make({ kind, mode, params: { ...MODELS[kind].defaults, targetWidth: 90 } });
    const { min, max, translation } = placement3mf(model.parts.filter((p) => p.role !== 'neutral'));
    for (const axis of [0, 1]) {
      assert.ok(min[axis] + translation[axis] > 0);
      assert.ok(max[axis] + translation[axis] < 256);
    }
  }
});
await check('3MF : une plaque de 240 mm conserve 8 mm de marge sur le plateau A1', async () => {
  const model = await make({ params: { targetWidth: 240 } });
  const { min, max, translation } = placement3mf(model.parts);
  assert.ok(Math.abs(min[0] + translation[0] - 8) < 1e-5);
  assert.ok(Math.abs(max[0] + translation[0] - 248) < 1e-5);
});
await check('3MF : centrage commun de pièces décalées, sans modifier les maillages', () => {
  const parts = [
    { role: 'light', mesh: new Mesh('fond').addBox(10, -20, 4, 20, 30, 3) },
    { role: 'dark', mesh: new Mesh('motif').addBox(14, -15, 7, 5, 10, 0.6) },
  ];
  const before = parts.map((p) => Array.from(p.mesh.v));
  const { translation } = placement3mf(parts);
  assert.deepEqual(translation, [108, 133, -4]);
  assert.deepEqual(parts.map((p) => Array.from(p.mesh.v)), before);
});
await check('3MF : une annexe conserve son écart à la plaque pendant le centrage', async () => {
  const model = await make({ kind: 'chevalet' });
  const { xml } = placement3mf(model.parts);
  assert.equal((xml.match(/<item /g) ?? []).length, 2);
});
await check('3MF : un export vide est refusé avant tout placement invalide', () => {
  assert.throws(() => partsTo3mf([], DEFAULT_COLORS), /Aucune pièce/);
});
await check('texte long → plusieurs lignes, aucune plus large que la plaque', async () => {
  const largeur = 70;
  const police = await loadFont('archivo-black');
  const texte = 'Scannez et connectez-vous au wifi des invit\u00e9s';
  const lignes = wrapText(police, texte, { sizeMm: 7, spacingMm: 0, maxWidthMm: largeur });
  assert.ok(lignes.length > 1, `attendu plusieurs lignes, re\u00e7u ${lignes.length}`);
  for (const ligne of lignes) {
    assert.ok(lineWidth(police, ligne, 7, 0) <= largeur, `ligne trop large : ${ligne}`);
  }
  // Aucun mot perdu ni invent\u00e9 au passage.
  assert.equal(lignes.join(' ').replace(/\s+/g, ' '), texte);
});
await check('les retours \u00e0 la ligne tap\u00e9s sont respect\u00e9s', async () => {
  const police = await loadFont('archivo-black');
  assert.deepEqual(wrapText(police, 'WIFI\nINVIT\u00c9S', { sizeMm: 8, spacingMm: 0, maxWidthMm: 200 }), ['WIFI', 'INVIT\u00c9S']);
});
await check('taille automatique : tient dans la largeur, reste imprimable', async () => {
  const police = await loadFont('archivo-black');
  const court = await buildDecoration({ type: 'text', text: 'WIFI', font: 'archivo-black', spacing: 0 }, { maxWidthMm: 80 });
  const long = await buildDecoration({ type: 'text', text: 'Scannez et connectez-vous au r\u00e9seau des invit\u00e9s', font: 'archivo-black', spacing: 0 }, { maxWidthMm: 80 });
  // Un texte court obtient un corps plus gros qu'un texte long.
  assert.ok(court.size > long.size, `${court.size} devrait d\u00e9passer ${long.size}`);
  assert.ok(long.lines > 1 && long.lines <= 3, `${long.lines} ligne(s)`);
  // Et rien ne d\u00e9borde.
  for (const d of [court, long]) {
    const b = solidsBounds(d.solids);
    assert.ok(b.w <= 80, `${b.w} mm pour 80 disponibles`);
  }
});
await check('taille automatique d\u00e9sactiv\u00e9e \u2192 la valeur r\u00e9gl\u00e9e est respect\u00e9e', async () => {
  const d = await buildDecoration({ type: 'text', text: 'WIFI', font: 'archivo-black', size: 6, spacing: 0, autoSize: false }, { maxWidthMm: 80 });
  assert.equal(d.size, 6);
  assert.equal(d.auto, false);
});
await check('caractère non disponible → erreur visible', () => assert.rejects(buildDecoration({ type: 'text', text: 'Logo 🦊', font: 'archivo-black', size: 7, spacing: 0 }), /Caractère/));

function decodeModel(model, scale = 4) {
  const { info } = model;
  const bounds = { x0: 0, y0: 0, x1: info.plateW, y1: info.plateH };
  const part = model.parts.find((p) => p.role === 'light' && Math.abs(p.mesh.bbox().max[2] - info.totalHeight) < 1e-4);
  // En gravé la dernière couleur est claire ; en relief elle est sombre.
  const grave = !!part;
  const top = grave ? part.mesh : model.parts.find((p) => p.role === 'dark').mesh;
  const raster = rasterTopFaces(top, info.totalHeight, bounds, scale);
  const { w, h, hit } = raster;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const filled = hit[(h - 1 - py) * w + px];
    const value = (grave ? filled : !filled) ? 255 : 0;
    const at = (py * w + px) * 4;
    rgba[at] = rgba[at + 1] = rgba[at + 2] = value;
    rgba[at + 3] = 255;
  }
  return decodeQr(rgba, w, h)?.data;
}

console.log('\nP2 — usages commerciaux et fichiers réellement produits');
for (const preset of Object.keys(USE_CASES)) {
  const state = createProject(preset);
  state.fields.password = preset === 'wifi' ? 'Invites2026!' : '';
  state.projectName = 'Essai <référence> / 01';
  const payload = buildPayload(state.payloadKind, state.fields);
  const qr = buildMatrix(payload, state.ecc);
  const decorations = { top: await buildDecoration(state.zones.top), bottom: await buildDecoration(state.zones.bottom) };
  for (const mode of ['grave', 'relief']) {
    await check(`${preset}/${mode} : maillages sains, QR décodable, dossier complet`, async () => {
      const model = await buildModel({ kind: state.modelKind, mode, matrix: qr, params: state.params, decorations, signature });
      assert.notEqual(model.status.level, 'block');
      assert.ok(model.completeMesh.checkManifold().ok);
      assert.ok(model.parts.every((p) => p.mesh.checkManifold().ok));
      assert.equal(decodeModel(model), payload);
      const complete = model.completeMesh.volume();
      const split = model.parts.filter((p) => p.role !== 'neutral').reduce((n, p) => n + p.mesh.volume(), 0);
      assert.ok(Math.abs(complete - split) < 0.03, `volume complet ${complete}, couleurs ${split}`);
      const bundle = buildBundle({ ...model, kind: state.modelKind, mode, colors: state.colors, payloadKind: state.payloadKind, projectName: state.projectName });
      const files = unzipSync(bundle.zip);
      const raw = files[`fabrication/${bundle.name}.3mf`];
      const xml = strFromU8(unzipSync(raw)['3D/3dmodel.model']);
      assert.equal((xml.match(/<item /g) ?? []).length, 1);
      assert.equal((xml.match(/<component /g) ?? []).length, 2);
      assert.ok(!xml.includes('socle'));
      assert.ok(files['apercu-face.svg']);
      assert.ok(files['controle-geometrie.json']);
      const report = JSON.parse(strFromU8(files['controle-geometrie.json']));
      assert.equal(report.plate.ok, true);
      assert.equal(report.physicalTest, false);
      assert.ok(!strFromU8(files['LISEZ-MOI.txt']).includes('Invites2026!'));
      if (state.modelKind === 'chevalet') {
        assert.ok(Object.keys(files).some((name) => name.endsWith('-socle.stl')));
        assert.ok(model.info.fieldY0 > model.info.assembly.insertion);
        assert.ok(model.info.assembly.depth >= 50);
      }
      if (state.modelKind === 'aimant') assert.equal(model.info.magnets.count, 2);
      if (state.modelKind === 'murale') assert.equal(model.info.mounting.count, 2);
    });
  }
}
for (const layerHeight of [0.08, 0.12, 0.16, 0.28]) {
  for (const mode of ['grave', 'relief']) await check(`première couche 0,2 / couches ${layerHeight} / ${mode}`, async () => {
    const model = await make({ mode, layerHeight, firstLayerHeight: 0.2 });
    const { info } = model;
    assert.ok(Math.abs(info.changeZ - (0.2 + (info.changeLayer - 2) * layerHeight)) < 1e-6);
    assert.ok(Math.abs(model.completeMesh.bbox().max[2] - info.totalHeight) < 1e-5);
  });
}
await check('le présentoir incline la face vers le haut et l’arrière', async () => {
  const model = await make({ kind: 'chevalet' });
  assert.ok(model.info.assembly.angle < 90);
  assert.ok(model.info.assembly.angle >= 65);
});
for (const mode of ['grave', 'relief']) await check(`logo avec contreforme / ${mode} : géométrie et scan`, async () => {
  const w = 120, h = 120, grid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - 60, y - 60); if (d >= 20 && d <= 48) grid[y * w + x] = 1; }
  const trace = bitmapToSolids({ grid, w, h, pxPerMm: 6 });
  const model = await make({ mode, decorations: { top: { kind: 'logo', solids: trace.solids, label: 'Logo de test' } } });
  assert.notEqual(model.status.level, 'block');
  assert.equal(decodeModel(model), 'https://exemple.fr/contact');
});
await check('la signature contourne la fixation murale', async () => {
  const model = await make({ kind: 'murale', signature });
  assert.equal(model.info.signature.text, 'Jami');
});
await check('logo haut : proportions et largeur physique conservées', () => {
  const dimensions = bitmapDimensions(80, 100, 300);
  assert.equal(dimensions.h / dimensions.w, 3);
  assert.equal(dimensions.w / dimensions.pxPerMm, 80);
  assert.equal(dimensions.h / dimensions.pxPerMm, 240);
  assert.ok(dimensions.h <= 1200);
});

console.log('\nP3 — projets clients, confidentialité et contenus');
await check('mot de passe absent du projet par défaut', () => {
  const state = createProject('wifi'); state.fields.password = 'Secret2026!';
  assert.ok(!serializeProject(state).includes('Secret2026!'));
});
await check('mot de passe conservé uniquement sur choix explicite', () => {
  const state = createProject('wifi'); state.fields.password = 'Secret2026!'; state.fields.keepPassword = true;
  assert.equal(parseProject(serializeProject(state)).fields.password, 'Secret2026!');
});
await check('aller-retour du projet sans perte des réglages', () => {
  const state = createProject('menu'); state.projectName = 'Commande été'; state.params.tilt = 20;
  const restored = parseProject(serializeProject(state));
  assert.equal(restored.projectName, state.projectName);
  assert.equal(restored.params.targetWidth, 100);
  assert.equal(restored.params.tilt, 20);
  assert.deepEqual(restored.zones, state.zones);
});
await check('projet v1 migré avec les bons défauts de modèle', () => {
  const state = normalizeProject({ modelKind: 'aimant', params: { module: 2.4 }, fields: {}, zones: {} });
  assert.equal(state.params.magnet, MODELS.aimant.defaults.magnet);
  assert.equal(state.params.targetWidth, undefined);
});
await check('image externe importée rejetée', () => {
  const state = normalizeProject({ zones: { top: { type: 'logo', logo: { dataUrl: 'https://example.fr/image.png' } } } });
  assert.equal(state.zones.top.logo, null);
});
await check('projet inconnu et fichier JSON malformé rejetés', () => {
  assert.throws(() => parseProject('{bad}'));
  assert.throws(() => parseProject('{"hello":1}'));
  assert.throws(() => parseProject('{"modelKind":"plaque","version":99}'));
});
await check('nom de commande sûr dans les fichiers', () => assert.equal(safeName('../../Été <script>/commande'), 'ete-script-commande'));
await check('URLs normalisées et protocoles inattendus rejetés', () => {
  assert.equal(normalizeUrl(' exemple.fr/contact '), 'https://exemple.fr/contact');
  for (const url of ['javascript:alert(1)', 'ftp://example.fr', 'https://', 'https://user:secret@example.fr']) assert.equal(normalizeUrl(url), '');
});
await check('vCard : séparateurs et retours à la ligne échappés', () => {
  const card = buildVCard({ firstName: 'Élodie', lastName: 'Nom;Composé', company: 'ACME, Conseil', address: 'Rue\\Bis\n75000 Paris', website: 'exemple.fr' });
  assert.ok(card.includes('N:Nom\\;Composé;Élodie;;;'));
  assert.ok(card.includes('ORG:ACME\\, Conseil'));
  assert.ok(card.includes('Rue\\\\Bis\\n75000 Paris'));
  assert.ok(card.includes('URL:https://exemple.fr/'));
  assert.ok(card.includes('\r\n'));
});
await check('vCard : pliage UTF-8 sans couper les accents', () => {
  const card = buildVCard({ firstName: 'É'.repeat(90), lastName: 'Nom' });
  for (const line of card.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.ok(!card.includes('\uFFFD'));
});
await check('wifi protégé incomplet refusé, wifi ouvert accepté', () => {
  assert.ok(payloadErrors('wifi', { ssid: 'Invites', type: 'WPA', password: '' }).length);
  assert.equal(payloadErrors('wifi', { ssid: 'Invites', type: 'nopass' }).length, 0);
});
await check('clé WPA brute de 64 caractères conservée sans guillemets', () => {
  const key = 'A1'.repeat(32);
  const payload = buildPayload('wifi', { ssid: 'Test', password: key, type: 'WPA' });
  assert.ok(payload.includes(`P:${key};;`));
});
await check('téléphone et email malformés refusés', () => {
  assert.ok(payloadErrors('tel', { phone: '++33 abc' }).length);
  assert.ok(payloadErrors('email', { email: 'adresse-incomplete' }).length);
});
await check('SSID UTF-8 trop long refusé', () => assert.ok(payloadErrors('wifi', { ssid: 'É'.repeat(17), type: 'nopass' }).length));
await check('coordonnées GPS hors limites refusées', () => assert.ok(payloadErrors('geo', { lat: 95, lon: 3 }).length));
await check('contraste faible et couleurs inversées refusés', () => {
  assert.equal(contrastReport({ light: '#ffffff', dark: '#ffffff' }).level, 'block');
  assert.equal(contrastReport({ light: '#000000', dark: '#ffffff' }).level, 'block');
  assert.equal(contrastReport(DEFAULT_COLORS).level, 'ok');
});

export const productResults = { pass, fail };
if (fail) process.exitCode = 1;
console.log(`\nProduit : ${pass} réussis, ${fail} échoués.`);
