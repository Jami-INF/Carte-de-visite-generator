import assert from 'node:assert/strict';
import { createProject } from '../src/qr3d/lib/presets.js';
import { normalizeProject, parseProject, serializeProject, PROJECT_MAX_BYTES } from '../src/qr3d/lib/project.js';
import { buildDecoration } from '../src/qr3d/lib/decorations.js';
import { createCardProject, normalizeCardProject, parseCardProject, serializeCardProject, cardErrors, cardWarnings } from '../src/lib/cardProject.js';
import { generateQrDataUrl } from '../src/lib/qrcode.js';
import { historyReducer, initialHistory } from '../src/hooks/history.js';
import { changeModelKind, modelChangeNotice, applyUseCase, widthChoices } from '../src/qr3d/lib/choices.js';
import { snapSurfaceToLayers, snapToLayers } from '../src/qr3d/geometry/params.js';
import { saveProject as saveCard } from '../src/lib/storage.js';

let pass = 0, fail = 0;
async function check(label, fn) {
  try { await fn(); pass++; console.log(`  ✓ ${label}`); }
  catch (e) { fail++; console.error(`  ✗ ${label}: ${e.message}`); }
}
console.log('\nU1 — fidélité des projets et validation des cartes');
await check('120 caractères, retours à la ligne et taille manuelle survivent à la reprise', async () => {
  const state = createProject();
  state.zones.top.text = 'Été\n'.repeat(30);
  state.zones.top.autoSize = false; state.zones.top.size = 6;
  state.signed = false; state.layerHeight = 0.12; state.firstLayerHeight = 0.24;
  for (const restored of [normalizeProject(state), parseProject(serializeProject(state))]) {
    assert.deepEqual(restored.zones.top, state.zones.top);
    assert.equal(restored.signed, false);
    assert.equal(restored.layerHeight, 0.12);
    assert.equal(restored.firstLayerHeight, 0.24);
  }
  state.zones.top.text = 'WIFI';
  const restored = parseProject(serializeProject(state));
  const before = await buildDecoration(state.zones.top, { maxWidthMm: 80 });
  const after = await buildDecoration(restored.zones.top, { maxWidthMm: 80 });
  assert.deepEqual(after, before);
});
await check('deux images acceptées restent réimportables ensemble', () => {
  const state = createProject();
  for (const place of ['top', 'bottom']) state.zones[place] = { ...state.zones[place], type: 'logo', logo: { name: 'image.png', dataUrl: 'data:image/png;base64,' + 'A'.repeat(2800000) } };
  const text = serializeProject(state);
  assert.ok(text.length > 3 * 1024 * 1024);
  assert.deepEqual(parseProject(text).zones, state.zones);
});
await check('la limite du projet est appliquée aux octets UTF-8', () => {
  assert.throws(() => parseProject('É'.repeat(PROJECT_MAX_BYTES / 2 + 1)), /volumineux/);
});
await check('bibliothèque et fichier utilisent la même exclusion du mot de passe', () => {
  const state = createProject('wifi'); state.fields.password = 'Prive2026!';
  assert.equal(JSON.parse(serializeProject(state)).fields.password, '');
});
await check('une URL QR vide ou incomplète provoque une erreur explicite', async () => {
  for (const website of ['', 'https://', 'javascript:alert(1)']) await assert.rejects(generateQrDataUrl({ website }, 'website'), /adresse web valide/);
  assert.equal(await generateQrDataUrl({ website: '' }, 'none'), null);
});
await check('une carte avec QR web ne permet pas de destination vide', () => {
  const card = createCardProject(false); card.template = 'modern'; card.qrMode = 'website';
  assert.ok(cardErrors(card).website);
  card.data.website = 'exemple.fr';
  assert.deepEqual(cardErrors(card), {});
});
await check('les champs email et site invalides sont repérés aussi sans QR', () => {
  const card = createCardProject(); card.data.website = 'https://'; card.data.email = 'sans-arobase';
  assert.ok(cardErrors(card).website); assert.ok(cardErrors(card).email);
});
await check('une carte vide est explicite et démarre en planche A4', () => {
  const card = createCardProject(false);
  assert.ok(Object.values(card.data).every((v) => v === ''));
  assert.equal(card.format, 'planche');
});
await check('les textes longs sont signalés sans être tronqués dans un projet', () => {
  const card = createCardProject(); card.data.address = 'Une très longue adresse '.repeat(5);
  assert.ok(cardWarnings(card).address);
  assert.equal(parseCardProject(serializeCardProject(card)).data.address, card.data.address);
});
await check('import/export des cartes conserve les informations et la présentation', () => {
  const card = createCardProject(); card.template = 'elegant'; card.format = 'pro'; card.accent = '#503326';
  card.logo = { url: 'data:image/png;base64,AAAA', aspect: 1.5 };
  assert.deepEqual(parseCardProject(serializeCardProject(card)), card);
});
await check('les deux formats de projet ne sont pas confondus', () => {
  assert.throws(() => parseCardProject(serializeProject(createProject())));
  assert.throws(() => parseProject(serializeCardProject(createCardProject())));
  assert.throws(() => parseCardProject('{bad}'));
});
await check('une ancienne sauvegarde de carte corrompue est normalisée', () => {
  const card = normalizeCardProject({ template: '__proto__', format: '???', data: { firstName: 42 }, logo: { url: 'https://example.fr/a.png' } });
  assert.equal(card.template, 'minimal'); assert.equal(card.format, 'planche'); assert.equal(card.data.firstName, ''); assert.equal(card.logo, null);
});
await check('la carte signale un quota de sauvegarde dépassé', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem() { throw new Error('quota'); } } }); assert.equal(saveCard(createCardProject()), false); }
  finally { if (old === undefined) delete globalThis.localStorage; else Object.defineProperty(globalThis, 'localStorage', old); }
});
console.log('\nU2 — annulation et rétablissement');
await check('la frappe est groupée, puis les actions distinctes restent annulables', () => {
  let h = initialHistory('départ');
  h = historyReducer(h, { type: 'set', value: 'A', group: 'texte', at: 100 });
  h = historyReducer(h, { type: 'set', value: 'AB', group: 'texte', at: 200 });
  h = historyReducer(h, { type: 'set', value: 'autre usage', at: 300 });
  h = historyReducer(h, { type: 'undo' }); assert.equal(h.present, 'AB');
  h = historyReducer(h, { type: 'undo' }); assert.equal(h.present, 'départ');
  h = historyReducer(h, { type: 'redo' }); assert.equal(h.present, 'AB');
  h = historyReducer(h, { type: 'redo' }); assert.equal(h.present, 'autre usage');
});
await check('une nouvelle saisie après Annuler remplace la branche de rétablissement', () => {
  let h = historyReducer(initialHistory(0), { type: 'set', value: 1, at: 100 });
  h = historyReducer(h, { type: 'undo' });
  h = historyReducer(h, { type: 'set', value: (n) => n + 2, at: 200 });
  assert.equal(h.present, 2); assert.equal(h.future.length, 0);
});
await check('la profondeur de l’historique reste bornée', () => {
  let h = initialHistory(0);
  for (let n = 1; n <= 50; n++) h = historyReducer(h, { type: 'set', value: n, at: n * 1000 });
  assert.equal(h.past.length, 30);
});
console.log('\nU3 — choix de l’objet et personnalisation');
await check('changer d’objet conserve les dimensions communes, le texte, le logo et les couleurs', () => {
  const state = createProject('avis');
  state.fields.url = 'https://exemple.fr/avis'; state.projectName = 'Mon client';
  state.params = { ...state.params, thickness: 4, radius: 8, margin: 5, targetWidth: 120 };
  state.zones.top.text = 'CAFÉ DES LILAS';
  state.zones.bottom = { ...state.zones.bottom, type: 'logo', logo: { name: 'client.png', dataUrl: 'data:image/png;base64,AAAA' } };
  state.colors.dark = '#503326';
  for (const kind of ['murale', 'aimant', 'plaque', 'porte-cles']) {
    const next = changeModelKind(state, kind);
    for (const key of ['thickness', 'radius', 'margin', 'targetWidth']) assert.equal(next.params[key], state.params[key]);
    assert.equal(next.fields, state.fields); assert.equal(next.zones, state.zones); assert.equal(next.colors, state.colors);
    assert.equal(next.projectName, 'Mon client');
    assert.equal(modelChangeNotice(state, next), null);
  }
});
await check('le même objet ne modifie pas le projet et les fixations restent propres à chaque support', () => {
  const state = createProject('wifi');
  assert.equal(changeModelKind(state, 'aimant'), state);
  const keyring = changeModelKind(state, 'porte-cles');
  assert.equal(keyring.params.hole, 4.5); assert.equal(keyring.params.tab, 10);
  assert.equal(keyring.params.magnetDepth, undefined);
  const wall = changeModelKind(keyring, 'murale');
  assert.equal(wall.params.hole, 4); assert.equal(wall.params.tab, 0);
});
await check('une plaque trop mince devient aimantée avec une adaptation explicite, à toutes les couches', () => {
  for (const mode of ['grave', 'relief']) for (const layer of [0.08, 0.12, 0.16, 0.2, 0.28]) {
    const state = createProject('avis'); state.mode = mode; state.layerHeight = layer; state.params.thickness = 2;
    const next = changeModelKind(state, 'aimant');
    const t = snapSurfaceToLayers(next.params.thickness, layer, state.firstLayerHeight).height;
    const engraved = mode === 'grave' ? snapToLayers(next.params.engrave, layer).height : 0;
    assert.ok(t - engraved - next.params.magnetDepth >= 0.8 - 1e-6);
    assert.match(modelChangeNotice(state, next), /Épaisseur adaptée/);
    assert.equal(next.fields, state.fields);
  }
});
await check('un raccourci d’usage conserve les contenus personnalisés et le support choisi', () => {
  const state = createProject('avis'); state.modelKind = 'murale'; state.params.radius = 8;
  state.fields.url = 'https://exemple.fr/mon-lien'; state.zones.top.text = 'MON COMMERCE PERSONNALISÉ';
  state.zones.bottom = { ...state.zones.bottom, type: 'logo', logo: { name: 'logo.png', dataUrl: 'data:image/png;base64,AAAA' } };
  const next = applyUseCase(state, 'wifi');
  assert.equal(next.payloadKind, 'wifi'); assert.equal(next.fields.ssid, 'Invites');
  assert.equal(next.fields.url, state.fields.url); assert.equal(next.zones.top.text, state.zones.top.text);
  assert.deepEqual(next.zones.bottom, state.zones.bottom); assert.equal(next.params, state.params); assert.equal(next.modelKind, 'murale');
});
await check('les raccourcis remplacent les textes de démonstration et préservent les secrets et la typographie', () => {
  const state = createProject('avis'); state.zones.top.autoSize = false; state.zones.top.size = 9;
  state.fields.password = 'Prive2026!'; state.fields.keepPassword = true;
  const next = applyUseCase(state, 'wifi');
  assert.equal(next.zones.top.text, 'WIFI INVITÉS'); assert.equal(next.zones.top.autoSize, false); assert.equal(next.zones.top.size, 9);
  assert.equal(next.fields.password, state.fields.password); assert.equal(next.fields.keepPassword, true);
});
await check('les tailles proposées incluent le format courant et des formats de porte-clés', () => {
  assert.deepEqual(widthChoices('porte-cles'), [50, 60, 70]);
  assert.ok(widthChoices('chevalet', 120).includes(120));
  assert.equal(widthChoices('chevalet', 100).filter((n) => n === 100).length, 1);
});
export const journeyResults = { pass, fail };
if (fail) process.exitCode = 1;
console.log(`\nParcours : ${pass} réussis, ${fail} échoués.`);
