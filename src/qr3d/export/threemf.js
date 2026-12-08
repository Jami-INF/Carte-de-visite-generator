import { zipSync, strToU8 } from 'fflate';

// Écriture de 3MF pour Bambu Studio.
//
// CE QUI A ÉTÉ APPRIS À LA DURE, en comparant avec de vrais projets exportés
// par Bambu Studio pour une A1 :
//
// 1. Bambu IGNORE les `<basematerials>` de la norme 3MF.
// 2. Il ne lit `Metadata/model_settings.config` et `project_settings.config`
//    QUE si `<metadata name="Application">` commence par « BambuStudio- ».
//    C'est de là qu'il tire sa version de générateur, et c'est cette valeur
//    qui autorise la lecture de la configuration. Sans elle, le fichier est
//    chargé « géométrie seule » et toutes les pièces tombent sur le
//    filament 1 — la plaque s'ouvre uniformément grise.
// 3. Ce marqueur seul ne suffit pas : il faut aussi l'espace de noms
//    BambuStudio, l'extension « production » (`requiredextensions="p"` et
//    les `p:UUID`) et un bloc `<plate>`.
//
// Le marqueur « BambuStudio- » est donc un ESTAMPILLE DE FORMAT, exigée par
// le lecteur, pas une revendication de paternité : notre nom reste dans
// `Designer` et `Title`.

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

// Version relevée sur les projets Bambu Studio de cette machine : c'est une
// valeur que ce lecteur accepte. Elle n'est lue que comme numéro de
// générateur.
const VERSION_BAMBU = '02.08.02.61';
const ESTAMPILLE = `BambuStudio-${VERSION_BAMBU}`;

const SLICE_INFO = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <header>
    <header_item key="X-BBL-Client-Type" value="slicer"/>
    <header_item key="X-BBL-Client-Version" value="${VERSION_BAMBU}"/>
  </header>
</config>
`;

// Matrice identité au format attendu par Bambu (4x4, ligne par ligne).
// Deux conventions coexistent, et les confondre donne une matrice
// dégénérée : le `transform` 3MF est 4x3 (12 valeurs), le `matrix` des
// métadonnées Bambu est 4x4 (16 valeurs).
const IDENTITE_4X4 = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';
const IDENTITE_4X3 = '1 0 0 0 1 0 0 0 1 0 0 0';
const PLATEAU_A1 = 256;

// Le repère de conception commence à (0, 0), au coin de la plaque.
// Le build 3MF doit placer l'ensemble au centre du plateau A1 : déplacer
// chaque couleur séparément ferait perdre leur alignement. La translation
// de l'instance laisse intacts les maillages et leurs coordonnées locales.
function placementSurPlateau(parts) {
  const bounds = parts.map((part) => part.mesh.bbox());
  const min = [0, 1, 2].map((axis) => Math.min(...bounds.map((b) => b.min[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...bounds.map((b) => b.max[axis])));
  const translation = [
    PLATEAU_A1 / 2 - (min[0] + max[0]) / 2,
    PLATEAU_A1 / 2 - (min[1] + max[1]) / 2,
    -min[2],
  ].map((value) => +value.toFixed(6));
  return `1 0 0 0 1 0 0 0 1 ${translation.join(' ')}`;
}

// UUID déterministes : l'export d'un même modèle doit donner le même
// fichier, octet pour octet. Seule l'unicité dans le paquet importe.
// Chaque élément a le sien : un objet, son composant et l'item du build
// sont trois choses distinctes, et Bambu leur donne trois UUID.
const uuid = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;

const escapeXml = (s) =>
  String(s).replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c],
  );

function indexMesh(mesh) {
  const map = new Map();
  const vertices = [];
  const triangles = [];
  const v = mesh.v;

  for (let i = 0; i < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = vertices.length / 3;
      map.set(key, idx);
      vertices.push(x, y, z);
    }
    triangles.push(idx);
  }
  return { vertices, triangles };
}

function objectXml(mesh, id, materialIndex, name) {
  const { vertices, triangles } = indexMesh(mesh);

  const vx = [];
  for (let i = 0; i < vertices.length; i += 3) {
    vx.push(
      `<vertex x="${+vertices[i].toFixed(6)}" y="${+vertices[i + 1].toFixed(6)}" z="${+vertices[i + 2].toFixed(6)}"/>`,
    );
  }
  const tr = [];
  for (let i = 0; i < triangles.length; i += 3) {
    tr.push(
      `<triangle v1="${triangles[i]}" v2="${triangles[i + 1]}" v3="${triangles[i + 2]}"/>`,
    );
  }

  return (
    `<object id="${id}" p:UUID="${uuid(id)}" type="model" pid="1" pindex="${materialIndex}" name="${escapeXml(name)}">` +
    `<mesh><vertices>${vx.join('')}</vertices>` +
    `<triangles>${tr.join('')}</triangles></mesh></object>`
  );
}

/**
 * @param parts  [{ mesh, role }] — `role` pointe vers une couleur
 * @param colors { light, dark }
 */
export function partsTo3mf(parts, colors) {
  if (!/^#[a-f\d]{6}$/i.test(colors.light ?? '') || !/^#[a-f\d]{6}$/i.test(colors.dark ?? '')) throw new Error('Couleur de filament invalide.');
  const exportParts = parts.filter((part) => part.mesh && !part.mesh.isEmpty);
  if (!exportParts.length) throw new Error('Aucune pièce à exporter.');
  const placement = placementSurPlateau(exportParts);
  const palette = [
    { key: 'light', name: 'Clair', color: colors.light },
    { key: 'dark', name: 'Sombre', color: colors.dark },
  ];

  const bases = palette
    .map((p) => `<base name="${escapeXml(p.name)}" displaycolor="${p.color}FF"/>`)
    .join('');

  const objects = [];
  const components = [];
  const assemblees = []; // pièces du QR, réunies en un objet
  const annexes = [];    // pièces imprimées à part (socle)
  let id = 2; // 1 est pris par <basematerials>

  for (const part of exportParts) {
    // Une pièce annexe (socle) prend la couleur claire : elle s'imprime de
    // toute façon dans un travail séparé.
    const sombre = part.role === 'dark';
    objects.push(objectXml(part.mesh, id, sombre ? 1 : 0, part.mesh.name));
    const fiche = { id, nom: part.mesh.name, extruder: sombre ? 2 : 1 };
    if (part.role === 'neutral') annexes.push(fiche);
    else { components.push(`<component objectid="${id}" p:UUID="${uuid(100 + id)}" transform="${IDENTITE_4X3}"/>`); assemblees.push(fiche); }
    id++;
  }

  // Les deux couleurs sont les composants d'UN objet : leurs positions
  // relatives sont ainsi préservées par tout lecteur 3MF.
  let idAssemblage = null;
  if (components.length) {
    idAssemblage = id;
    objects.push(`<object id="${id}" p:UUID="${uuid(id)}" type="model" name="QR code assemblé"><components>${components.join('')}</components></object>`);
    id++;
  }

  const instances = [];
  const items = [];
  if (idAssemblage != null) {
    items.push(`<item objectid="${idAssemblage}" p:UUID="${uuid(900 + idAssemblage)}" transform="${placement}" printable="1"/>`);
    instances.push(idAssemblage);
  }
  for (const a of annexes) {
    items.push(`<item objectid="${a.id}" p:UUID="${uuid(900 + a.id)}" transform="${placement}" printable="1"/>`);
    instances.push(a.id);
  }

  const model =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="fr-FR" ` +
    `xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" ` +
    `xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" ` +
    `xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" ` +
    `requiredextensions="p">` +
    // Estampille de format : sans elle, Bambu ignore toute la configuration.
    `<metadata name="Application">${ESTAMPILLE}</metadata>` +
    `<metadata name="BambuStudio:3mfVersion">1</metadata>` +
    `<metadata name="Designer">Atelier QR 3D</metadata>` +
    `<metadata name="Title">QR code imprimable</metadata>` +
    `<resources><basematerials id="1">${bases}</basematerials>` +
    objects.join('') +
    `</resources><build p:UUID="${uuid(999)}">${items.join('')}</build></model>\n`;

  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES),
      '_rels/.rels': strToU8(RELS),
      '3D/3dmodel.model': strToU8(model),
      'Metadata/model_settings.config': strToU8(modelSettingsXml({ idAssemblage, assemblees, annexes, instances })),
      'Metadata/project_settings.config': strToU8(projectSettingsJson(palette)),
      'Metadata/slice_info.config': strToU8(SLICE_INFO),
    },
    { level: 6 },
  );
}

/**
 * Affectation des extrudeurs, plus le bloc `<plate>` que Bambu attend.
 *
 * L'index d'extrudeur est 1-BASED, contrairement au `pindex` de la norme
 * 3MF qui est 0-based. `<part id>` reprend l'`objectid` du composant.
 */
function modelSettingsXml({ idAssemblage, assemblees, annexes, instances }) {
  const bloc = [];

  if (idAssemblage != null && assemblees.length) {
    const parties = assemblees
      .map((p) =>
        `<part id="${p.id}" subtype="normal_part">` +
        `<metadata key="name" value="${escapeXml(p.nom)}"/>` +
        `<metadata key="matrix" value="${IDENTITE_4X4}"/>` +
        `<metadata key="extruder" value="${p.extruder}"/>` +
        `</part>`,
      )
      .join('');
    bloc.push(
      `<object id="${idAssemblage}">` +
      `<metadata key="name" value="QR code assemblé"/>` +
      // Repli : il doit désigner le fond clair, pour qu'une lecture
      // partielle ne teinte pas toute la plaque en sombre.
      `<metadata key="extruder" value="1"/>` +
      parties +
      `</object>`,
    );
  }

  for (const p of annexes) {
    bloc.push(
      `<object id="${p.id}">` +
      `<metadata key="name" value="${escapeXml(p.nom)}"/>` +
      `<metadata key="extruder" value="${p.extruder}"/>` +
      `</object>`,
    );
  }

  const plateau =
    `<plate>` +
    `<metadata key="plater_id" value="1"/>` +
    `<metadata key="plater_name" value=""/>` +
    `<metadata key="locked" value="false"/>` +
    instances
      .map((objectId, i) =>
        `<model_instance>` +
        `<metadata key="object_id" value="${objectId}"/>` +
        `<metadata key="instance_id" value="${i}"/>` +
        `</model_instance>`,
      )
      .join('') +
    `</plate>`;

  return `<?xml version="1.0" encoding="UTF-8"?>\n<config>${bloc.join('')}${plateau}</config>\n`;
}

/**
 * Réglages de projet : filaments et plateau de l’A1.
 *
 * Noms de clés et formats relevés sur un projet réellement exporté par
 * Bambu Studio pour une A1 à buse 0,4. Les tableaux ont une entrée par
 * filament, dans l'ordre des extrudeurs : l'index 0 est le filament 1 de
 * `model_settings.config`. Le fichier est volontairement PARTIEL — tout ce
 * qu'il ne nomme pas reste au profil de celui qui ouvre.
 */
function projectSettingsJson(palette) {
  const pour_chaque = (valeur) => palette.map(() => valeur);
  return JSON.stringify(
    {
      from: 'project',
      name: 'project_settings',
      version: VERSION_BAMBU,
      filament_colour: palette.map((p) => p.color.toUpperCase()),
      filament_multi_colour: palette.map((p) => p.color.toUpperCase()),
      filament_type: pour_chaque('PLA'),
      filament_is_support: pour_chaque('0'),
      filament_ids: pour_chaque('GFA00'),
      filament_vendor: pour_chaque('Bambu Lab'),
      filament_settings_id: pour_chaque('Bambu PLA Basic @BBL A1'),
      // Valeurs physiques du profil « Bambu PLA Basic @BBL A1 ».
      // Bambu Studio retrouve normalement ces valeurs tout seul à partir du
      // nom de profil ci-dessus ; les écrire ne change donc rien dans le cas
      // courant. Elles sont là pour le cas contraire : si le lecteur partait
      // de ses valeurs par défaut au lieu du profil nommé, une plaque PLA
      // sortirait à la mauvaise température. Relevées sur un projet A1 buse
      // 0,4 exporté par Bambu Studio.
      nozzle_temperature: pour_chaque('220'),
      nozzle_temperature_initial_layer: pour_chaque('220'),
      hot_plate_temp: pour_chaque('65'),
      hot_plate_temp_initial_layer: pour_chaque('65'),
      textured_plate_temp: pour_chaque('65'),
      textured_plate_temp_initial_layer: pour_chaque('65'),
      filament_diameter: pour_chaque('1.75'),
      filament_density: pour_chaque('1.26'),
      filament_flow_ratio: pour_chaque('0.98'),
      filament_max_volumetric_speed: pour_chaque('21'),
      nozzle_diameter: ['0.4'],
      printer_model: 'Bambu Lab A1',
      printer_variant: '0.4',
      printer_settings_id: 'Bambu Lab A1 0.4 nozzle',
      printable_area: ['0x0', `${PLATEAU_A1}x0`, `${PLATEAU_A1}x${PLATEAU_A1}`, `0x${PLATEAU_A1}`],
      printable_height: String(PLATEAU_A1),
      print_settings_id: '0.20mm Standard @BBL A1',
    },
    null,
    2,
  );
}
