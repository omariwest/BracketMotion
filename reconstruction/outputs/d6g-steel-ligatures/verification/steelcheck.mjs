// Offline check of steel ligatures against the frozen bracket GLBs.
// node --import <repo>/scripts/node-ts-resolve.mjs steelcheck.mjs [radius] [family]
import { pathToFileURL } from "node:url";
import { load, repo, T, FILES } from "./glb.mjs";
const steel = await import(pathToFileURL(`${repo}/src/steelLigatures.ts`).href);
const R = Number(process.argv[2] || 0.85);
const only = process.argv[3];

function indexMesh({ pos, idx }) {
  const tris = []; const cells = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => [pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]]);
    const id = tris.length; tris.push(v);
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(v[0][k], v[1][k], v[2][k])));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(v[0][k], v[1][k], v[2][k])));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const key = `${x},${y},${z}`; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(id);
    }
  }
  return { tris, cells };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function closestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const denom = 1 / (va + vb + vc), v = vb * denom, w = vc * denom; return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
function signedDistance(m, p, reach = 3) {
  let best = Infinity, bestTri = null, bestQ = null; const seen = new Set(); const c0 = p.map(Math.floor);
  for (let x = c0[0] - reach; x <= c0[0] + reach; x++) for (let y = c0[1] - reach; y <= c0[1] + reach; y++) for (let z = c0[2] - reach; z <= c0[2] + reach; z++) {
    const l = m.cells.get(`${x},${y},${z}`); if (!l) continue;
    for (const id of l) { if (seen.has(id)) continue; seen.add(id); const [a, b, c] = m.tris[id]; const q = closestOnTri(p, a, b, c);
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < best - 1e-9) { best = d; bestTri = [a, b, c]; bestQ = q; } }
  }
  if (!bestTri) return reach + 1;
  const n = cross(sub(bestTri[1], bestTri[0]), sub(bestTri[2], bestTri[0]));
  return dot(sub(p, bestQ), n) < 0 ? -best : best;
}
function rayMesh({ pos, idx }) { const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); return new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); }

export function stats(geometry) {
  const position = geometry.getAttribute("position"); const index = geometry.getIndex().array;
  const edges = new Map();
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + (k + 1) % 3]; const key = a < b ? `${a},${b}` : `${b},${a}`; edges.set(key, (edges.get(key) || 0) + 1); }
  let volume = 0; const p = (i) => new T.Vector3().fromBufferAttribute(position, i);
  for (let t = 0; t < index.length; t += 3) volume += p(index[t]).dot(new T.Vector3().crossVectors(p(index[t + 1]), p(index[t + 2]))) / 6;
  return { verts: position.count, tris: index.length / 3, closed: [...edges.values()].every((c) => c === 2), volume };
}

const variants = [["standard", false], ["standard", true], ["canine", false], ["canine", true], ["premolar", false], ["premolar", true]];
const fileFor = (family, mirrored) => family === "standard" ? FILES.standard : FILES[family + (mirrored ? "L" : "R")];
const wires = { ".016": { halfHeight: 1.6 * R, halfDepth: 1.6 * R, corner: 1.6 * R }, ".019x.025": { halfHeight: 1.9 * R, halfDepth: 2.5 * R, corner: 1.9 * R * 0.36 } };
for (const [family, mirrored] of variants) {
  if (only && only !== family) continue;
  const src = load(fileFor(family, mirrored)); const m = indexMesh(src); const rc = rayMesh(src); const ray = new T.Raycaster();
  for (const [wname, w] of Object.entries(wires)) {
    const crossing = { y: 0, z: -4.8, slopeY: 0, slopeZ: 0, ...w };
    const geo = steel.buildSteelLigatureGeometry(family, mirrored, R, { plus: crossing, minus: crossing });
    const s = stats(geo);
    const pos = geo.getAttribute("position");
    let minSd = Infinity, worst = null, inside = 0, parity = 0, minWire = Infinity;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.count; i++) {
      const v = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
      const sd = signedDistance(m, v);
      if (sd < minSd) { minSd = sd; worst = v; }
      if (sd < 0) { inside++; ray.set(new T.Vector3(...v), new T.Vector3(0.0137, 0.0071, -1).normalize()); if (ray.intersectObject(rc, false).length % 2 === 1) parity++; }
      const dy = Math.abs(v[1]) - (w.halfHeight - w.corner), dz = Math.abs(v[2] + 4.8) - (w.halfDepth - w.corner);
      const out = Math.hypot(Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dy, dz), 0) - w.corner;
      if (Math.abs(v[0]) > 12 && out < minWire) minWire = out;
    }
    const f = (n) => n.toFixed(2);
    console.log(`${family}${mirrored ? "L" : "R"} ${wname.padEnd(9)} v${s.verts} t${s.tris} closed ${s.closed} vol ${f(s.volume)} | bracket minSD ${f(minSd)} at (${worst.map(f)}) inside ${inside} parity ${parity} | wire min ${f(minWire)} | x ${f(lo[0])}..${f(hi[0])} y ${f(lo[1])}..${f(hi[1])} z ${f(lo[2])}..${f(hi[2])}`);
  }
}
