// V1-02: how far every spring and every section of a chain runs into the crowns, for every wire size, from the
// viewer's own bracket poses and the prepared crowns.   node --import <repo>/scripts/node-ts-resolve.mjs spans.mjs <repo root> [case]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const root = process.argv[2].replace(/\\/g, "/"), only = process.argv[3]; const url = (p) => pathToFileURL(`${root}/${p}`).href;
const { Matrix4, Quaternion, Vector3 } = await import(url("node_modules/three/build/three.module.js"));
const A = await import(url("src/archwire.ts")), B = await import(url("src/biteRaisers.ts")), C = await import(url("src/coilSprings.ts")), P = await import(url("src/powerChains.ts")), O = await import(url("src/oTies.ts"));
const POSES = JSON.parse(fs.readFileSync(`${root}/scripts/test-interarch-elastics.poses.json`, "utf8"));
function loadGlb(file) {
  const buf = fs.readFileSync(`${root}/public/${file}`); const len = buf.readUInt32LE(12); const json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8")); const bin = 28 + len;
  const view = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0); const [T, n] = a.componentType === 5126 ? [Float32Array, 12] : a.componentType === 5125 ? [Uint32Array, 4] : [Uint16Array, 2]; return new T(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + a.count * n)); };
  const out = new Map(); const visit = (i, parent) => { const n = json.nodes[i]; const own = n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1]))); const w = parent.clone().multiply(own); if (n.mesh !== undefined) { const [q] = json.meshes[n.mesh].primitives; const p = view(q.attributes.POSITION), v = new Vector3(); for (let k = 0; k < p.length; k += 3) v.fromArray(p, k).applyMatrix4(w).toArray(p, k); out.set(n.name, { positions: p, index: view(q.indices) }); } (n.children ?? []).forEach((c) => visit(c, w)); };
  json.scenes[json.scene ?? 0].nodes.forEach((i) => visit(i, new Matrix4())); return out;
}
const FILES = { standard: "BracketMotion_Twin_Standard_D2R2", canineR: "Canine_Right", canineL: "Canine_Left", premolarR: "Premolar_Right", premolarL: "Premolar_Left" };
const outlines = Object.fromEntries(Object.entries(FILES).map(([k, f]) => { const { positions, index } = [...loadGlb(`appliances/${f}.glb`).values()][0]; return [k, C.attachmentSurfacePoints(positions, index)]; }));
const QUAD = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" }, KIND = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const family = (f) => (f[1] <= "2" ? "standard" : f[1] === "3" ? "canine" : f[1] <= "5" ? "premolar" : "molar");
const I = new Matrix4(); const signed = (points, crown, motion = null) => { // least signed clearance: negative inside
  let deep = 0, near = Infinity; const m = motion ?? I; const v = new Vector3(); deep = B.deepestInside(points, m, crown);
  if (deep) return -deep; for (let i = 0; i < points.length; i += 9) { v.fromArray(points, i).applyMatrix4(m); if (v.x < crown.lo[0] - 1.5 || v.x > crown.hi[0] + 1.5 || v.y < crown.lo[1] - 1.5 || v.y > crown.hi[1] + 1.5 || v.z < crown.lo[2] - 1.5 || v.z > crown.hi[2] + 1.5) continue; near = Math.min(near, crown.distance(v.x, v.y, v.z)); } return near; };
for (const c of ["0", "1"].filter((x) => !only || x === only)) {
  const meshes = loadGlb(`appliance-preview/case${c}.glb`); const poses = Object.fromEntries(Object.entries(POSES["case" + c]).map(([f, m]) => [f, new Matrix4().fromArray(m)]));
  const crowns = Object.fromEntries(Object.keys(poses).map((f) => { const { positions, index } = meshes.get(`${QUAD[f[0]]}-${KIND[f[1]]}`); return [f, new B.CrownSolid(positions, index)]; }));
  const lower = [..."37 36 35 34 33 32 31 41 42 43 44 45 46 47".split(" ")]; let front = -Infinity, back = Infinity; const tip = (f) => { const p = crowns[f].corners; let b = 1; for (let i = 1; i < p.length; i += 3) if (p[i] > p[b]) b = i; return { y: p[b], z: p[b + 1] }; }; for (const f of lower) { front = Math.max(front, crowns[f].hi[2]); back = Math.min(back, crowns[f].lo[2]); }
  const [t1, t2] = [tip("31"), tip("41")]; const opening = B.biteOpening(B.biteHinge({ y: (t1.y + t2.y) / 2, z: (t1.z + t2.z) / 2 }, front - back));
  for (const [arch, R, L] of [["upper", "1", "2"], ["lower", "4", "3"]]) {
    const order = [7, 6, 5, 4, 3, 2, 1].map((d) => R + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => L + d)); const other = Object.keys(poses).filter((f) => !order.includes(f));
    const ref = A.archwireReferenceRadius(order.map((f) => new Vector3(0, 0, family(f) === "molar" ? -6.8 : -4.8).applyMatrix4(poses[f])));
    for (const size of A.ARCHWIRE_SIZE_ORDER) {
      const section = A.archwireSection(size, ref); const curve = A.archwireCurve(order.map((f) => A.archwireSeat(family(f), poses[f], section))); const scaleOf = (f) => new Vector3().setFromMatrixColumn(poses[f], 0).length();
      // The viewer's mirrored flag follows the bracket's hand; the distal side of the neighbour tells it.
      const hand = (f) => { if (family(f) === "standard") return false; const b = new Vector3().setFromMatrixPosition(poses[f[0] + (Number(f[1]) + 1)]).applyMatrix4(poses[f].clone().invert()); return b.x < 0; };
      const mod = (f) => { const i = order.indexOf(f), inv = poses[f].clone().invert(), local = O.oTieWireSection(section, scaleOf(f)); const at = O.findOTieWireCrossings(curve, i, order.length, inv, P.powerChainCrossingPlanes(family(f))); const x = { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } }; return { module: P.buildPowerChainModule(family(f), hand(f), x), crossings: x, matrix: poses[f], wireT: i / (order.length - 1), linked: false }; };
      const say = (what, points, spanTeeth) => { const rel = (list, motion) => list.map((f) => [f, signed(points, crowns[f], motion)]).filter(([, d]) => d < 0.25).sort((a, b) => a[1] - b[1]).map(([f, d]) => `${f} ${d < 0 ? "" : "+"}${d.toFixed(3)}`).join(", ") || "-"; const toUp = arch === "lower" ? opening : opening.clone().invert(); console.log(`case ${c} ${arch} ${size.padEnd(7)} ${what.padEnd(26)} same arch: ${rel(order).padEnd(40)} opposing: ${rel(other).padEnd(40)} raised: ${rel(other, toUp)}`); };
      const seq = P.POWER_CHAIN_SEQUENCE[arch]; const mods = Object.fromEntries(seq.map((f) => [f, mod(f)]));
      const RING = mods[seq[0]].module.positions.length / 3;
      const chain = P.buildPowerChainGeometry(seq.map((f, i) => ({ ...mods[f], linked: i > 0 })), curve, section.kind === "round" ? section.radius : section.halfDepth).getAttribute("position").array;
      const BR = (chain.length / 3 - RING * seq.length) / (seq.length - 1); if (BR % 1) throw new Error("bridge size");
      seq.forEach((f, i) => say(`chain module ${f}`, chain.subarray(i * RING * 3, (i + 1) * RING * 3))); seq.slice(1).forEach((f, i) => say(`chain bridge ${seq[i]}-${f}`, chain.subarray((RING * seq.length + i * BR) * 3, (RING * seq.length + (i + 1) * BR) * 3)));
      const dims = C.coilSpringDimensions(ref); const tie = (f, k) => (k === "chain" ? [outlines[family(f) === "standard" ? "standard" : family(f) + (hand(f) ? "L" : "R")], mods[f].module.positions] : [outlines[family(f) === "standard" ? "standard" : family(f) + (hand(f) ? "L" : "R")]]);
      for (const { start, end } of C.COIL_SPRING_INTERVALS[arch]) for (const ends of ["bare", "chain"]) { const fit = C.planCoilSpring(curve, order.indexOf(start) / (order.length - 1), order.indexOf(end) / (order.length - 1), { matrix: poses[start], obstacles: tie(start, ends) }, { matrix: poses[end], obstacles: tie(end, "bare") }, dims, C.wireEnvelopeRadius(section)); if (!fit.ok) { console.log(`case ${c} ${arch} ${size.padEnd(7)} coil ${start}-${end} (${ends})`.padEnd(48), "NO ROOM"); continue; } say(`coil ${start}-${end} (${ends})`, C.buildCoilSpringGeometry(fit.plan).getAttribute("position").array); }
      const wire = B.biteWire(arch, order, order.map((f) => A.archwireSeat(family(f), poses[f], section)), section); for (let s = 0; s < order.length - 1; s++) { const n = A.ARCHWIRE_STEPS_PER_SPAN * 8 * 3; say(`wire ${order[s]}-${order[s + 1]}`, wire.points.subarray(s * n, (s + 1) * n)); }
    }
  }
}
