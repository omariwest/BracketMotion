// Inherited-wire crossing table: slice the exported live wire (wexport.mjs JSON)
// at each tie's mesial/distal planes, in the bracket's local frame.
// node wcross.mjs <export.json> [--md]
import fs from "node:fs";
const [file, flag] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const SIDE = { standard: 14.25, canine: 13.0, premolar: 13.15 };
const family = (fdi) => (fdi[1] === "3" ? "canine" : fdi[1] === "1" || fdi[1] === "2" ? "standard" : "premolar");
function invert(m) {
  // affine 4x4, column-major (three.js elements)
  const M = (r, c) => m[c * 4 + r];
  const [tx, ty, tz] = [m[12], m[13], m[14]];
  const det = M(0, 0) * (M(1, 1) * M(2, 2) - M(1, 2) * M(2, 1)) - M(0, 1) * (M(1, 0) * M(2, 2) - M(1, 2) * M(2, 0)) + M(0, 2) * (M(1, 0) * M(2, 1) - M(1, 1) * M(2, 0));
  const cof = (r, c) => {
    const rs = [0, 1, 2].filter((k) => k !== r), cs = [0, 1, 2].filter((k) => k !== c);
    const v = M(rs[0], cs[0]) * M(rs[1], cs[1]) - M(rs[0], cs[1]) * M(rs[1], cs[0]);
    return (r + c) % 2 ? -v : v;
  };
  const inv3 = []; // row-major inverse: inv[r][c] = cof(c, r) / det
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) inv3.push(cof(c, r) / det);
  return (x, y, z) => {
    const px = x - tx, py = y - ty, pz = z - tz;
    return [inv3[0] * px + inv3[1] * py + inv3[2] * pz, inv3[3] * px + inv3[4] * py + inv3[5] * pz, inv3[6] * px + inv3[7] * py + inv3[8] * pz];
  };
}
const rows = [];
for (const t of data.ties) {
  const toLocal = invert(t.matrix);
  const side = SIDE[family(t.fdi)];
  const wire = t.near.filter((n) => n.kind === "wire");
  const res = {};
  for (const [name, X] of [["plus", side], ["minus", -side]]) {
    let ymin = Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity, n = 0;
    for (const w of wire) {
      const tr = w.tris;
      for (let k = 0; k < tr.length; k += 9) {
        const p = [toLocal(tr[k], tr[k + 1], tr[k + 2]), toLocal(tr[k + 3], tr[k + 4], tr[k + 5]), toLocal(tr[k + 6], tr[k + 7], tr[k + 8])];
        for (let e = 0; e < 3; e++) {
          const u = p[e], v = p[(e + 1) % 3];
          if ((u[0] - X) * (v[0] - X) > 0 || u[0] === v[0]) continue;
          const s = (X - u[0]) / (v[0] - u[0]);
          const y = u[1] + s * (v[1] - u[1]), z = u[2] + s * (v[2] - u[2]);
          ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); n++;
        }
      }
    }
    res[name] = n ? { y: (ymin + ymax) / 2, z: (zmin + zmax) / 2, h: ymax - ymin, d: zmax - zmin } : null;
  }
  rows.push({ fdi: t.fdi, family: family(t.fdi), scale: t.scale, ...res });
}
rows.sort((a, b) => a.fdi.localeCompare(b.fdi));
const f = (c) => (c ? `y ${c.y.toFixed(2)}, z ${c.z.toFixed(2)}` : "none");
if (flag === "--md") {
  console.log(`| FDI | family | scale | distal/mesial +x plane (y, z) | -x plane (y, z) | max offset from slot (y 0, z -4.8) |`);
  console.log(`|---|---|---|---|---|---|`);
}
let worst = 0;
for (const r of rows) {
  const off = Math.max(...[r.plus, r.minus].filter(Boolean).map((c) => Math.hypot(c.y, c.z + 4.8)));
  worst = Math.max(worst, off);
  if (flag === "--md") console.log(`| ${r.fdi} | ${r.family} | ${r.scale.toFixed(4)} | ${f(r.plus)} | ${f(r.minus)} | ${off.toFixed(2)} |`);
  else console.log(r.fdi.padEnd(3), r.family.padEnd(9), r.scale.toFixed(4), "+x:", f(r.plus).padEnd(20), "-x:", f(r.minus).padEnd(20), "offset", off.toFixed(2));
}
console.log(`${flag === "--md" ? "\n" : ""}worst offset from slot anchor at a tie plane: ${worst.toFixed(2)} local units (case ${data.case}, ${data.wire})`);
