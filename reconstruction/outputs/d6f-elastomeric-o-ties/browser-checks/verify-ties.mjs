// Offline geometric verification of O-tie paths against the frozen appliance meshes.
// node verify-ties.mjs <repo> [R016] [family]
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const repo = process.argv[2];
const R = Number(process.argv[3] || 1.48);
const only = process.argv[4];
const T = await import(pathToFileURL(`${repo}/node_modules/three/build/three.module.js`).href);
const ties = await import(pathToFileURL(`${repo}/src/oTies.ts`).href);

function load(file) {
  const buf = fs.readFileSync(`${repo}/public/appliances/${file}`);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen + 8;
  const prim = json.meshes[0].primitives[0];
  const read = (i, float) => { const acc = json.accessors[i]; const view = json.bufferViews[acc.bufferView];
    const off = binStart + (view.byteOffset || 0) + (acc.byteOffset || 0);
    if (float) return new Float32Array(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * 12));
    const size = acc.componentType === 5125 ? 4 : 2; const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size);
    return size === 4 ? new Uint32Array(raw) : new Uint16Array(raw); };
  return { pos: read(prim.attributes.POSITION, true), idx: read(prim.indices, false) };
}
// Spatial hash of triangles, cell 1.0
function indexMesh({ pos, idx }) {
  const tris = [];
  const cells = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = [pos[idx[t]*3], pos[idx[t]*3+1], pos[idx[t]*3+2]], b = [pos[idx[t+1]*3], pos[idx[t+1]*3+1], pos[idx[t+1]*3+2]], c = [pos[idx[t+2]*3], pos[idx[t+2]*3+1], pos[idx[t+2]*3+2]];
    const id = tris.length; tris.push([a, b, c]);
    const lo = [0,1,2].map((k) => Math.floor(Math.min(a[k], b[k], c[k]))), hi = [0,1,2].map((k) => Math.floor(Math.max(a[k], b[k], c[k])));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const key = `${x},${y},${z}`; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(id); }
  }
  return { tris, cells };
}
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
function closestOnTri(p, a, b, c) { // Ericson
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1/(d1-d3); return [a[0]+ab[0]*v, a[1]+ab[1]*v, a[2]+ab[2]*v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2/(d2-d6); return [a[0]+ac[0]*w, a[1]+ac[1]*w, a[2]+ac[2]*w]; }
  const va = d3*d6 - d5*d4; if (va <= 0 && (d4-d3) >= 0 && (d5-d6) >= 0) { const w = (d4-d3)/((d4-d3)+(d5-d6)); return [b[0]+(c[0]-b[0])*w, b[1]+(c[1]-b[1])*w, b[2]+(c[2]-b[2])*w]; }
  const denom = 1/(va+vb+vc), v = vb*denom, w = vc*denom; return [a[0]+ab[0]*v+ac[0]*w, a[1]+ab[1]*v+ac[1]*w, a[2]+ab[2]*v+ac[2]*w];
}
// signed distance: negative inside (closest-face normal test)
function signedDistance(m, p, reach = 4) {
  let best = Infinity, bestTri = null, bestQ = null; const seen = new Set();
  const c0 = p.map(Math.floor);
  for (let x = c0[0]-reach; x <= c0[0]+reach; x++) for (let y = c0[1]-reach; y <= c0[1]+reach; y++) for (let z = c0[2]-reach; z <= c0[2]+reach; z++) {
    const l = m.cells.get(`${x},${y},${z}`); if (!l) continue;
    for (const id of l) { if (seen.has(id)) continue; seen.add(id); const [a, b, c] = m.tris[id]; const q = closestOnTri(p, a, b, c);
      const d = Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]); if (d < best - 1e-9) { best = d; bestTri = [a, b, c]; bestQ = q; } }
  }
  if (!bestTri) return reach + 1;
  const n = cross(sub(bestTri[1], bestTri[0]), sub(bestTri[2], bestTri[0]));
  const side = dot(sub(p, bestQ), n);
  return side < 0 ? -best : best;
}
// parity inside test along a slightly skewed ray (robust to coplanar hits)
function makeRaycastMesh({ pos, idx }) {
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(idx, 1));
  return new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
}
const files = { standard: ["BracketMotion_Twin_Standard_D2R2.glb"], canine: ["Canine_Right.glb", "Canine_Left.glb"], premolar: ["Premolar_Right.glb", "Premolar_Left.glb"] };
const wires = {
  ".016": { halfHeight: R, halfDepth: R, corner: R },
  ".019x.025": { halfHeight: R * 1.1875, halfDepth: R * 1.5625, corner: R * 2 * 0.019 / 0.016 * 0.18 },
};
for (const [family, list] of Object.entries(files)) {
  if (only && only !== family) continue;
  list.forEach((file, mirroredIdx) => {
    const mirrored = file.includes("Left");
    const mesh = load(file); const m = indexMesh(mesh); const rc = makeRaycastMesh(mesh); const ray = new T.Raycaster();
    for (const [wname, w] of Object.entries(wires)) {
      const crossing = { y: 0, z: ties.O_TIE_ANCHOR_Z, slopeY: 0, slopeZ: 0, ...w };
      const geo = ties.buildOTieGeometry(family, mirrored, { plus: crossing, minus: crossing });
      const p = geo.getAttribute("position");
      let inside = 0, minSd = Infinity, worst = null, parityInside = 0, minWire = Infinity, worstWire = null, maxY = -Infinity, minY = Infinity, maxX = -Infinity, minX = Infinity, minZ = Infinity, maxZ = -Infinity;
      let hookMin = Infinity;
      for (let i = 0; i < p.count; i++) {
        const v = [p.getX(i), p.getY(i), p.getZ(i)];
        maxY = Math.max(maxY, v[1]); minY = Math.min(minY, v[1]); maxX = Math.max(maxX, v[0]); minX = Math.min(minX, v[0]); minZ = Math.min(minZ, v[2]); maxZ = Math.max(maxZ, v[2]);
        const sd = signedDistance(m, v);
        if (sd < minSd) { minSd = sd; worst = v; }
        if (sd < 0) {
          inside++;
          // confirm with parity
          ray.set(new T.Vector3(...v), new T.Vector3(0.0137, 0.0071, -1).normalize());
          const hits = ray.intersectObject(rc, false); if (hits.length % 2 === 1) parityInside++;
        }
        // wire: rounded rect along x at (0, -4.8)
        const dy = Math.abs(v[1] - crossing.y) - (w.halfHeight - w.corner), dz = Math.abs(v[2] - crossing.z) - (w.halfDepth - w.corner);
        const outside = Math.hypot(Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dy, dz), 0) - w.corner;
        if (Math.abs(v[0]) > 12.6 && outside < minWire) { minWire = outside; worstWire = v; }
      }
      const f = (n) => n.toFixed(2);
      console.log(`${file.padEnd(36)} ${wname.padEnd(10)} verts ${p.count} | bracket: minSD ${f(minSd)} at (${worst.map(f)}) inside ${inside} parity-confirmed ${parityInside} | wire (beyond slot ends) min ${f(minWire)} at (${worstWire?.map(f)}) | extent x ${f(minX)}..${f(maxX)} y ${f(minY)}..${f(maxY)} z ${f(minZ)}..${f(maxZ)}`);
      geo.dispose();
    }
  });
}

