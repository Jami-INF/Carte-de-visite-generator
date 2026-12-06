// Écriture de STL binaire. Aucune dépendance : le format tient en
// quelques lignes.
//
// 80 octets d'en-tête, uint32 nombre de triangles, puis 50 octets par
// triangle (normale + 3 sommets en float32 petit-boutiste, 2 octets
// d'attribut à zéro).

export function meshToStl(mesh, header = 'genere hors ligne') {
  const count = mesh.triangleCount;
  const buffer = new ArrayBuffer(84 + count * 50);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // L'en-tête ne doit surtout pas commencer par « solid » : certains
  // lecteurs y verraient un STL ASCII.
  const text = `3D QR ${header}`.slice(0, 79);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0x7f;

  view.setUint32(80, count, true);

  let o = 84;
  const v = mesh.v;
  for (let i = 0; i < v.length; i += 9) {
    const ax = v[i], ay = v[i + 1], az = v[i + 2];
    const bx = v[i + 3], by = v[i + 4], bz = v[i + 5];
    const cx = v[i + 6], cy = v[i + 7], cz = v[i + 8];

    // Normale = (b − a) × (c − a), normalisée.
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const wx = cx - ax, wy = cy - ay, wz = cz - az;
    let nx = uy * wz - uz * wy;
    let ny = uz * wx - ux * wz;
    let nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    view.setFloat32(o, nx, true);
    view.setFloat32(o + 4, ny, true);
    view.setFloat32(o + 8, nz, true);
    view.setFloat32(o + 12, ax, true);
    view.setFloat32(o + 16, ay, true);
    view.setFloat32(o + 20, az, true);
    view.setFloat32(o + 24, bx, true);
    view.setFloat32(o + 28, by, true);
    view.setFloat32(o + 32, bz, true);
    view.setFloat32(o + 36, cx, true);
    view.setFloat32(o + 40, cy, true);
    view.setFloat32(o + 44, cz, true);
    view.setUint16(o + 48, 0, true);
    o += 50;
  }

  return new Uint8Array(buffer);
}
