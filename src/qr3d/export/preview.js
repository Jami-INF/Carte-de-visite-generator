// Aperçu vectoriel issu des faces du maillage réellement exporté.
// Aucun texte HTML ou SVG provenant du client n'est inséré dans le fichier.
export function modelToSvg(model, colors) {
  const { plateW: w, plateH: h } = model.info;
  const paths = [];
  for (const part of model.parts.filter((p) => p.role !== 'neutral')) {
    const v = part.mesh.v;
    const triangles = [];
    for (let i = 0; i < v.length; i += 9) {
      if (Math.abs(v[i + 2] - v[i + 5]) > 1e-5 || Math.abs(v[i + 2] - v[i + 8]) > 1e-5) continue;
      const area = (v[i + 3] - v[i]) * (v[i + 7] - v[i + 1]) - (v[i + 6] - v[i]) * (v[i + 4] - v[i + 1]);
      if (area <= 0) continue;
      triangles.push(`M${v[i].toFixed(4)} ${v[i + 1].toFixed(4)}L${v[i + 3].toFixed(4)} ${v[i + 4].toFixed(4)}L${v[i + 6].toFixed(4)} ${v[i + 7].toFixed(4)}Z`);
    }
    paths.push(`<path fill="${part.role === 'dark' ? colors.dark : colors.light}" d="${triangles.join('')}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm" viewBox="0 0 ${w.toFixed(4)} ${h.toFixed(4)}"><title>Aperçu de la face du modèle 3D — illustration vectorielle, pas une photographie</title><g transform="translate(0 ${h.toFixed(4)}) scale(1 -1)">${paths.join('')}</g></svg>`;
}

export async function modelToPng(model, colors) {
  const svg = new Blob([modelToSvg(model, colors)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(svg);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Impossible de préparer l’image. Utilisez l’aperçu SVG du dossier ZIP.'));
      image.src = url;
    });
    const scale = 1600 / Math.max(model.info.plateW, model.info.plateH);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(model.info.plateW * scale);
    canvas.height = Math.round(model.info.plateH * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image PNG indisponible dans ce navigateur.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Conversion PNG impossible.')), 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}
