// Signed distance of every tie vertex to nearby world geometry (closest-face normal sign).
// node wcheck.mjs <export.json>...
import fs from "node:fs";
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
function closestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1/(d1-d3); return [a[0]+ab[0]*v, a[1]+ab[1]*v, a[2]+ab[2]*v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2/(d2-d6); return [a[0]+ac[0]*w, a[1]+ac[1]*w, a[2]+ac[2]*w]; }
  const va = d3*d6 - d5*d4; if (va <= 0 && (d4-d3) >= 0 && (d5-d6) >= 0) { const w = (d4-d3)/((d4-d3)+(d5-d6)); return [b[0]+(c[0]-b[0])*w, b[1]+(c[1]-b[1])*w, b[2]+(c[2]-b[2])*w]; }
  const denom = 1/(va+vb+vc), v = vb*denom, w = vc*denom; return [a[0]+ab[0]*v+ac[0]*w, a[1]+ab[1]*v+ac[1]*w, a[2]+ab[2]*v+ac[2]*w];
}
function index(flat, cell) {
  const tris = [], cells = new Map();
  for (let i = 0; i < flat.length; i += 9) { const a = flat.slice(i, i+3), b = flat.slice(i+3, i+6), c = flat.slice(i+6, i+9); const id = tris.length; tris.push([a, b, c]);
    const lo = [0,1,2].map((k) => Math.floor(Math.min(a[k], b[k], c[k]) / cell)), hi = [0,1,2].map((k) => Math.floor(Math.max(a[k], b[k], c[k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const key = `${x},${y},${z}`; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(id); } }
  return { tris, cells, cell };
}
function sd(m, p, reach = 3) {
  let best = Infinity, bt = null, bq = null; const seen = new Set(); const c0 = p.map((x) => Math.floor(x / m.cell));
  for (let x = c0[0]-reach; x <= c0[0]+reach; x++) for (let y = c0[1]-reach; y <= c0[1]+reach; y++) for (let z = c0[2]-reach; z <= c0[2]+reach; z++) {
    const l = m.cells.get(`${x},${y},${z}`); if (!l) continue;
    for (const id of l) { if (seen.has(id)) continue; seen.add(id); const [a, b, c] = m.tris[id]; const q = closestOnTri(p, a, b, c); const d = Math.hypot(...sub(p, q)); if (d < best - 1e-12) { best = d; bt = m.tris[id]; bq = q; } } }
  if (!bt) return Infinity;
  const n = cross(sub(bt[1], bt[0]), sub(bt[2], bt[0])); return dot(sub(p, bq), n) < 0 ? -best : best;
}
for (const file of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const summary = {}; const issues = [];
  for (const t of d.ties) {
    const verts = []; for (let i = 0; i < t.verts.length; i += 3) verts.push(t.verts.slice(i, i+3));
    const tieRadius = 1.85 / 2 * t.scale; // side section radius, world
    for (const n of t.near) {
      const key = n.kind === "appliance" ? (n.own ? "own bracket" : "other appliance") : n.kind;
      const m = index(n.tris, Math.max(0.08, t.scale * 1.5));
      let min = Infinity, inside = 0;
      const e = t.matrix, sc = t.scale; const ax = [[e[0],e[1],e[2]],[e[4],e[5],e[6]],[e[8],e[9],e[10]]].map((v) => v.map((x) => x / sc)); const toLocal = (p) => { const q = [p[0]-e[12], p[1]-e[13], p[2]-e[14]]; return ax.map((a) => +((a[0]*q[0]+a[1]*q[1]+a[2]*q[2]) / sc).toFixed(2)); };
      const where = []; for (const p of verts) { const s = sd(m, p); if (s < min) min = s; if (s < -1e-4) { inside++; if (where.length < 3) where.push(JSON.stringify(toLocal(p))); } }
      const rel = min / t.scale; // in bracket-local units
      (summary[key] ||= []).push({ fdi: t.fdi, id: n.kind === "wire" ? "wire" : n.id, min: +min.toFixed(4), local: +rel.toFixed(3), inside });
      if (inside > 0) issues.push(`${t.fdi} vs ${key} ${n.kind === "wire" ? "" : n.id}: ${inside} vertices inside, min ${min.toFixed(4)} (${rel.toFixed(3)} local) at local ${where.join(" ")}`);
    }
  }
  // Reference: the bracket itself (D6E, unchanged) against the same crowns.
  const ref = [];
  for (const t of d.ties) {
    const wire = t.near.find((n) => n.kind === "wire");
    if (wire) { const wv = []; for (let i = 0; i < wire.tris.length; i += 9) wv.push(wire.tris.slice(i, i+3));
      for (const n of t.near.filter((x) => x.kind === "crown")) { const m = index(n.tris, Math.max(0.08, t.scale * 1.5)); let min = Infinity, inside = 0;
        for (const p of wv) { const s = sd(m, p); if (s < min) min = s; if (s < -1e-4) inside++; }
        if (inside) ref.push(`${t.fdi} D6E WIRE (in tie box) vs ${n.id}: ${inside}/${wv.length} wire vertices inside, min ${min.toFixed(4)}`); } }
    const own = t.near.find((n) => n.own); if (!own) continue;
    const bverts = []; for (let i = 0; i < own.tris.length; i += 9) bverts.push(own.tris.slice(i, i+3));
    for (const n of t.near.filter((x) => x.kind === "crown")) {
      const m = index(n.tris, Math.max(0.08, t.scale * 1.5)); let min = Infinity, inside = 0;
      for (const p of bverts) { const s = sd(m, p); if (s < min) min = s; if (s < -1e-4) inside++; }
      if (inside) ref.push(`${t.fdi} bracket vs ${n.id}: ${inside}/${bverts.length} bracket vertices inside, min ${min.toFixed(4)}`);
    }
  }
  console.log(`== case ${d.case} wire ${d.wire}: ${d.ties.length} ties`);
  console.log(ref.length ? "  BRACKETS ALREADY INSIDE CROWNS (inherited):\n    " + ref.join("\n    ") : "  no bracket inside any crown");
  for (const [k, list] of Object.entries(summary)) { list.sort((a, b) => a.min - b.min); console.log(`  ${k}: ${list.length} pairs; closest ${list.slice(0, 4).map((x) => `${x.fdi}/${x.id}:${x.min}(${x.local}L,in ${x.inside})`).join("  ")}`); }
  console.log(issues.length ? "  ISSUES:\n    " + issues.join("\n    ") : "  no vertex inside any nearby surface");
}




