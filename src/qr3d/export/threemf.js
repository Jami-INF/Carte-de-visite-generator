import { zipSync, strToU8 } from 'fflate';

// Écriture de 3MF : une archive ZIP contenant un modèle XML.
//
// On produit du 3MF *standard* (norme 3MF Consortium), pas le format projet
// propriétaire de Bambu. Bambu Studio et Orca lisent ce format générique et
// conservent l'affectation des matériaux : l'utilisateur ouvre un seul
// fichier et les deux couleurs sont déjà posées.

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
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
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
      `<vertex x="${+vertices[i].toFixed(4)}" y="${+vertices[i + 1].toFixed(4)}" z="${+vertices[i + 2].toFixed(4)}"/>`,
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
  const palette = [
    { key: 'light', name: 'Clair', color: colors.light },
    { key: 'dark', name: 'Sombre', color: colors.dark },
  ];

  const bases = palette
    .map((p) => `<base name="${escapeXml(p.name)}" displaycolor="${p.color}FF"/>`)
    .join('');

  const objects = [];
  const items = [];
  let id = 2; // 1 est pris par <basematerials>

  for (const part of parts) {
    if (!part.mesh || part.mesh.isEmpty) continue;
    // Une pièce annexe (socle) prend la couleur claire par défaut : elle
    // s'imprime de toute façon dans un travail séparé.
    const materialIndex = part.role === 'dark' ? 1 : 0;
    objects.push(objectXml(part.mesh, id, materialIndex, part.mesh.name));
    items.push(`<item objectid="${id}"/>`);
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
    },
    { level: 6 },
  );
}
