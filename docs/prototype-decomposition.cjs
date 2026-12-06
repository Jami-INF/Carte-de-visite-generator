const QRCode = require("qrcode");
const Q = 4;
function matrix(payload, ecc) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: ecc });
  const n = qr.modules.size, N = n + 2 * Q;
  const g = Array.from({ length: N }, () => new Array(N).fill(false));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[y + Q][x + Q] = !!qr.modules.data[y * n + x];
  return { g, N, n, version: qr.version };
}
// run-length horizontal puis fusion verticale des segments identiques
function rects(g, N) {
  const runs = [];
  for (let y = 0; y < N; y++) {
    let x = 0;
    while (x < N) {
      if (!g[y][x]) { x++; continue; }
      let x2 = x; while (x2 + 1 < N && g[y][x2 + 1]) x2++;
      runs.push({ y, x, w: x2 - x + 1 }); x = x2 + 1;
    }
  }
  const used = new Array(runs.length).fill(false);
  const byRow = new Map();
  runs.forEach((r, i) => { if (!byRow.has(r.y)) byRow.set(r.y, []); byRow.get(r.y).push(i); });
  const out = [];
  for (let i = 0; i < runs.length; i++) {
    if (used[i]) continue;
    const r = runs[i]; let h = 1;
    for (let y = r.y + 1; y < N; y++) {
      const cand = (byRow.get(y) || []).find(j => !used[j] && runs[j].x === r.x && runs[j].w === r.w);
      if (cand === undefined) break;
      used[cand] = true; h++;
    }
    used[i] = true; out.push({ x: r.x, y: r.y, w: r.w, h });
  }
  return out;
}
for (const [nom, p, ecc] of [['URL courte','https://exemple.fr','M'],['Wifi WPA','WIFI:T:WPA;S:MonReseauMaison;P:MotDePasse2026!;;','M'],['URL moyenne','https://www.studio-lumiere.fr/contact','H']]) {
  const { g, N, version } = matrix(p, ecc);
  let dark = 0; for (let y=0;y<N;y++) for (let x=0;x<N;x++) if (g[y][x]) dark++;
  const R = rects(g, N);
  // controle A2 : recomposition exacte
  const chk = Array.from({length:N},()=>new Array(N).fill(false));
  let overlap = 0;
  for (const r of R) for (let y=r.y;y<r.y+r.h;y++) for (let x=r.x;x<r.x+r.w;x++) { if (chk[y][x]) overlap++; chk[y][x]=true; }
  let diff = 0; for (let y=0;y<N;y++) for (let x=0;x<N;x++) if (chk[y][x]!==g[y][x]) diff++;
  console.log(`${nom.padEnd(12)} v${version} N=${N} | modules sombres ${String(dark).padStart(4)} -> ${String(R.length).padStart(3)} boites`
    + ` | triangles ${dark*12} -> ${R.length*12} (-${(100-100*R.length/dark).toFixed(0)}%)`
    + ` | A2 recouvrement=${overlap} ecart=${diff}`);
}
