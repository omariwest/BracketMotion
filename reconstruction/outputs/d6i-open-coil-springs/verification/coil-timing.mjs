// D6I offline timing: one-off attachment outlines per frozen GLB (done once
// when the viewer sets up), and planCoilSpring + buildCoilSpringGeometry for
// every interval of both cases (done on apply, relocation, a wire change or a
// pose change at either end). Node, single thread.
//   node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6i-open-coil-springs/verification/coil-timing.mjs
import fs from "node:fs";
import { performance } from "node:perf_hooks";
import { Matrix4, Vector3 } from "three";
import { archwireCurve, archwireReferenceRadius, archwireSection } from "../../../../src/archwire.ts";
import { COIL_SPRING_INTERVALS, attachmentSurfacePoints, buildCoilSpringGeometry, coilSpringDimensions, planCoilSpring, wireEnvelopeRadius } from "../../../../src/coilSprings.ts";

const root = new URL("../../../../", import.meta.url);
const GLB = { standard: "BracketMotion_Twin_Standard_D2R2.glb", canineR: "Canine_Right.glb", canineL: "Canine_Left.glb", premolarR: "Premolar_Right.glb", premolarL: "Premolar_Left.glb" };
const outline = {};
for (const [k, file] of Object.entries(GLB)) {
  const buf = fs.readFileSync(new URL(`public/appliances/${file}`, root)); const jl = buf.readUInt32LE(12); const json = JSON.parse(buf.subarray(20, 20 + jl).toString()); const bin = 20 + jl + 8; const prim = json.meshes[0].primitives[0];
  const view = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0); const sz = a.componentType === 5126 ? 12 : a.componentType === 5125 ? 4 : 2; const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + a.count * sz); return a.componentType === 5126 ? new Float32Array(raw) : a.componentType === 5125 ? new Uint32Array(raw) : new Uint16Array(raw); };
  const pos = view(prim.attributes.POSITION), idx = view(prim.indices);
  const t0 = performance.now(); outline[k] = attachmentSurfacePoints(pos, idx); const ms = performance.now() - t0;
  console.log(`outline ${k.padEnd(9)}: ${pos.length / 3} vertices, ${idx.length / 3} triangles -> ${outline[k].length / 3} surface points in ${ms.toFixed(1)} ms`);
}
const fam = (f) => (Number(f[1]) <= 2 ? "standard" : f[1] === "3" ? "canine" : "premolar");
const left = (f) => f[0] === "2" || f[0] === "3";
const S = 0.1079;
const plans = [], builds = [];
for (let rep = 0; rep < 3; rep++) for (const c of ["1", "0"]) for (const arch of ["upper", "lower"]) {
  const m = JSON.parse(fs.readFileSync(new URL(`public/appliance-preview/case${c}.appliance-frames.json`, root))); const frames = new Map(m.teeth.map((t) => [t.fdi, t.frame]));
  const [r, l] = arch === "upper" ? ["1", "2"] : ["4", "3"];
  const order = [7, 6, 5, 4, 3, 2, 1].map((d) => r + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => l + d)).filter((f) => frames.has(f));
  const br = order.map((fdi) => { const f = frames.get(fdi); const y = new Vector3(...f.long_axis).normalize(); const fa = new Vector3(...f.facial); const z = fa.addScaledVector(y, -fa.dot(y)).normalize().negate(); const x = new Vector3().crossVectors(y, z).normalize(); const matrix = new Matrix4().makeBasis(x, y, z).scale(new Vector3(S, S, S)).setPosition(new Vector3(...f.facial_centre)); return { fdi, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) }; });
  const ref = archwireReferenceRadius(br.map((b) => b.slot)); const dims = coilSpringDimensions(ref); const last = br.length - 1;
  const radius = wireEnvelopeRadius(archwireSection("016", ref));
  for (const { start, end } of COIL_SPRING_INTERVALS[arch]) {
    const endOf = (fdi) => { const b = br.find((x) => x.fdi === fdi); const k = fam(fdi) === "standard" ? "standard" : fam(fdi) + (left(fdi) ? "L" : "R"); return { matrix: b.matrix, obstacles: [outline[k]] }; };
    const t0 = performance.now();
    const curve = archwireCurve(br.map((b) => b.slot));
    const res = planCoilSpring(curve, br.findIndex((x) => x.fdi === start) / last, br.findIndex((x) => x.fdi === end) / last, endOf(start), endOf(end), dims, radius);
    const t1 = performance.now();
    if (res.ok) { const g = buildCoilSpringGeometry(res.plan); const t2 = performance.now(); g.dispose(); if (rep) { plans.push(t1 - t0); builds.push(t2 - t1); } }
  }
}
const stat = (a) => { const s = [...a].sort((x, y) => x - y); return `median ${s[Math.floor(s.length / 2)].toFixed(2)} ms, max ${s[s.length - 1].toFixed(2)} ms (n ${s.length})`; };
console.log(`plan (curve + seating + helix path), bare ends: ${stat(plans)}`);
console.log(`geometry build: ${stat(builds)}`);
