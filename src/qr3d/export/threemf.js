import { zipSync, strToU8 } from 'fflate';

// Écriture de 3MF : une archive ZIP contenant un modèle XML.
//
// La géométrie et les matériaux suivent la norme 3MF Consortium. Mais
// Bambu Studio IGNORE les `<basematerials>` de la norme : sans rien de
// plus, il pose toutes les pièces sur le filament 1 et les deux couleurs
// se confondent à l'ouverture.
//
// On ajoute donc `Metadata/model_settings.config`, le fichier que Bambu
// lit réellement pour l'affectation des extrudeurs. L'index y est
// 1-BASED, contrairement au `pindex` de la norme qui est 0-based.
//
// On écrit aussi `Metadata/project_settings.config`, qui porte les
// couleurs : sans lui, les deux filaments arrivent à la teinte par défaut
// du profil et la plaque s'ouvre uniformément grise, même quand les
// extrudeurs sont bien affectés.
//
// Les clés et leurs valeurs sont relevées sur un vrai projet exporté par
// Bambu Studio pour une A1 à buse 0,4 — pas devinées. Le fichier est
// volontairement PARTIEL : tout ce qu'il ne nomme pas reste au profil de
// celui qui ouvre. En contrepartie, il fixe bien le profil imprimante sur
// l'A1 0,4, qui est la machine de ce projet.

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

const escapeXml = (s) =>
  String(s).replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c],
  );

// Le 3MF veut des sommets indexés. La déduplication divise aussi la taille
// du fichier par trois environ : chaque sommet d'une boîte est partagé.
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
    `<object id="${id}" type="model" pid="1" pindex="${materialIndex}" name="${escapeXml(name)}">` +
    `<mesh><vertices>${vx.join('')}</vertices>` +
    `<triangles>${tr.join('')}</triangles></mesh></object>`
  );
}

/**
 * @param parts  [{ mesh, role }] — `role` pointe vers une couleur
 * @param colors { light, dark, neutral }
 */
export function partsTo3mf(parts, colors) {
  if (!/^#[a-f\d]{6}$/i.test(colors.light ?? '') || !/^#[a-f\d]{6}$/i.test(colors.dark ?? '')) throw new Error('Couleur de filament invalide.');
  const palette = [
    { key: 'light', name: 'Clair', color: colors.light },
    { key: 'dark', name: 'Sombre', color: colors.dark },
  ];

  const bases = palette
    .map((p) => `<base name="${escapeXml(p.name)}" displaycolor="${p.color}FF"/>`)
    .join('');

  const objects = [];
  const items = [];
  const components = [];
  // Ce qui servira à écrire les affectations d'extrudeur, en 1-based.
  const assemblees = []; // { id, nom, extruder }
  const annexes = [];    // { id, nom, extruder }
  let id = 2; // 1 est pris par <basematerials>

  for (const part of parts) {
    if (!part.mesh || part.mesh.isEmpty) continue;
    // Une pièce annexe (socle) prend la couleur claire par défaut : elle
    // s'imprime de toute façon dans un travail séparé.
    const sombre = part.role === 'dark';
    const materialIndex = sombre ? 1 : 0;
    objects.push(objectXml(part.mesh, id, materialIndex, part.mesh.name));
    const fiche = { id, nom: part.mesh.name, extruder: sombre ? 2 : 1 };
    if (part.role === 'neutral') { items.push(`<item objectid="${id}"/>`); annexes.push(fiche); }
    else { components.push(`<component objectid="${id}"/>`); assemblees.push(fiche); }
    id++;
  }

  // Les couleurs sont les composants d'UN objet : un lecteur 3MF peut
  // déplacer les items du build indépendamment, mais doit conserver les
  // positions relatives des composants (Core § 3.4 et 4.2).
  let idAssemblage = null;
  if (components.length) {
    idAssemblage = id;
    objects.push(`<object id="${id}" type="model" name="QR code assemblé"><components>${components.join('')}</components></object>`);
    items.unshift(`<item objectid="${id}"/>`);
    id++;
  }

  const model =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="fr-FR" ` +
    `xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<resources><basematerials id="1">${bases}</basematerials>` +
    objects.join('') +
    `</resources><build>${items.join('')}</build></model>\n`;

  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES),
      '_rels/.rels': strToU8(RELS),
      '3D/3dmodel.model': strToU8(model),
      'Metadata/model_settings.config': strToU8(modelSettingsXml({ idAssemblage, assemblees, annexes })),
      'Metadata/project_settings.config': strToU8(projectSettingsJson(palette)),
    },
    { level: 6 },
  );
}

/**
 * Affectation des extrudeurs telle que Bambu Studio la lit.
 *
 * Un objet assemblé porte ses pièces en `<part>`, chacune avec son propre
 * extrudeur ; un objet seul (le socle) porte directement le sien. L'index
 * est 1-based : `1` est le premier filament, et `0` n'est pas utilisé.
 */
function modelSettingsXml({ idAssemblage, assemblees, annexes }) {
  const bloc = [];

  if (idAssemblage != null && assemblees.length) {
    const parties = assemblees
      .map((p) =>
        `<part id="${p.id}" subtype="normal_part">` +
        `<metadata key="name" value="${escapeXml(p.nom)}"/>` +
        `<metadata key="extruder" value="${p.extruder}"/>` +
        `</part>`,
      )
      .join('');
    bloc.push(
      `<object id="${idAssemblage}">` +
      `<metadata key="name" value="QR code assemblé"/>` +
      // L'extrudeur de l'objet sert de repli : il doit désigner le fond
      // clair, pas les modules, pour qu'une lecture partielle ne teinte pas
      // toute la plaque en sombre.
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

  return `<?xml version="1.0" encoding="UTF-8"?>\n<config>${bloc.join('')}</config>\n`;
}

/**
 * Réglages de projet, réduits à ce qui détermine les filaments.
 *
 * Les noms de clés et le format des valeurs viennent d'un projet réellement
 * exporté par Bambu Studio pour une A1 à buse 0,4 ; les tableaux ont une
 * entrée par filament, dans l'ordre des extrudeurs (donc index 0 = filament
 * 1 de `model_settings.config`).
 */
function projectSettingsJson(palette) {
  const pour_chaque = (valeur) => palette.map(() => valeur);
  return JSON.stringify(
    {
      from: 'project',
      // Une entrée par filament : c'est ce tableau qui donne leur nombre.
      filament_colour: palette.map((p) => p.color.toUpperCase()),
      filament_multi_colour: palette.map((p) => p.color.toUpperCase()),
      filament_type: pour_chaque('PLA'),
      filament_ids: pour_chaque('GFA00'),
      filament_settings_id: pour_chaque('Bambu PLA Basic @BBL A1'),
      nozzle_diameter: ['0.4'],
      printer_model: 'Bambu Lab A1',
      printer_variant: '0.4',
      printer_settings_id: 'Bambu Lab A1 0.4 nozzle',
      print_settings_id: '0.20mm Standard @BBL A1',
    },
    null,
    2,
  );
}
