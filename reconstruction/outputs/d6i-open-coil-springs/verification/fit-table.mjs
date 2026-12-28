// D6I fit table: every interval, both cases, .016 and .019 x .025, bare and O-tied ends.
import fs from "node:fs";
import { Matrix4, Vector3 } from "three";
import { archwireCurve, archwireReferenceRadius, archwireSection } from "../../../../src/archwire.ts";
import { buildOTieGeometry, findOTieWireCrossings, oTieCrossingPlanes, oTieWireSection } from "../../../../src/oTies.ts";
import { COIL_SPRING_INTERVALS, attachmentSurfacePoints, coilSpringDimensions, coilSpringPairLabel, planCoilSpring, wireEnvelopeRadius } from "../../../../src/coilSprings.ts";
const root = new URL("../../../../", import.meta.url);
const GLB = { standard: "BracketMotion_Twin_Standard_D2R2.glb", canineR: "Canine_Right.glb", canineL: "Canine_Left.glb", premolarR: "Premolar_Right.glb", premolarL: "Premolar_Left.glb" };
const outline = {};
for (const [k, file] of Object.entries(GLB)) {
  const buf = fs.readFileSync(new URL(`public/appliances/${file}`, root)); const jl = buf.readUInt32LE(12); const json = JSON.parse(buf.subarray(20, 20 + jl).toString()); const bin = 20 + jl + 8; const prim = json.meshes[0].primitives[0];
  const view = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0); const sz = a.componentType === 5126 ? 12 : a.componentType === 5125 ? 4 : 2; const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + a.count * sz); return a.componentType === 5126 ? new Float32Array(raw) : a.componentType === 5125 ? new Uint32Array(raw) : new Uint16Array(raw); };
  outline[k] = attachmentSurfacePoints(view(prim.attributes.POSITION), view(prim.indices));
}
const fam = (f) => (Number(f[1]) <= 2 ? "standard" : f[1] === "3" ? "canine" : "premolar");
const left = (f) => f[0] === "2" || f[0] === "3";
const S = 0.1079;
for (const c of ["1", "0"]) for (const arch of ["upper", "lower"]) for (const size of ["016", "019x025"]) {
  const m = JSON.parse(fs.readFileSync(new URL(`public/appliance-preview/case${c}.appliance-frames.json`, root))); const frames = new Map(m.teeth.map((t) => [t.fdi, t.frame]));
  const [r, l] = arch === "upper" ? ["1", "2"] : ["4", "3"];
  const order = [7, 6, 5, 4, 3, 2, 1].map((d) => r + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => l + d)).filter((f) => frames.has(f));
  const br = order.map((fdi) => { const f = frames.get(fdi); const y = new Vector3(...f.long_axis).normalize(); const fa = new Vector3(...f.facial); const z = fa.addScaledVector(y, -fa.dot(y)).normalize().negate(); const x = new Vector3().crossVectors(y, z).normalize(); const matrix = new Matrix4().makeBasis(x, y, z).scale(new Vector3(S, S, S)).setPosition(new Vector3(...f.facial_centre)); return { fdi, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) }; });
  const ref = archwireReferenceRadius(br.map((b) => b.slot)); const section = archwireSection(size, ref); const dims = coilSpringDimensions(ref); const curve = archwireCurve(br.map((b) => b.slot)); const last = br.length - 1;
  const row = [];
  for (const { start, end } of COIL_SPRING_INTERVALS[arch]) {
    const res = [];
    for (const tied of [false, true]) {
      const endOf = (fdi) => { const b = br.find((x) => x.fdi === fdi); const k = fam(fdi) === "standard" ? "standard" : fam(fdi) + (left(fdi) ? "L" : "R"); const obs = [outline[k]];
        if (tied) { const mir = fam(fdi) !== "standard" && left(fdi); const at = findOTieWireCrossings(curve, br.indexOf(b), br.length, b.matrix.clone().invert(), oTieCrossingPlanes(fam(fdi), mir)); const loc = oTieWireSection(section, S); obs.push(buildOTieGeometry(fam(fdi), mir, { plus: at.plus && { ...at.plus, ...loc }, minus: at.minus && { ...at.minus, ...loc } }).getAttribute("position").array); }
        return { matrix: b.matrix, obstacles: obs }; };
      const f = planCoilSpring(curve, br.findIndex((x) => x.fdi === start) / last, br.findIndex((x) => x.fdi === end) / last, endOf(start), endOf(end), dims, wireEnvelopeRadius(section));
      res.push(f.ok ? `${f.plan.turns.toFixed(1)}t/${(f.plan.pitch / (2 * dims.strandRadius)).toFixed(2)}d/L${(f.plan.end - f.plan.start).toFixed(2)}` : `NO ROOM(${f.available.toFixed(2)}<${f.required.toFixed(2)})`);
    }
    row.push(`${coilSpringPairLabel({ start, end })} ${res.join(" | ")}`);
  }
  console.log(`case ${c} ${arch} ${size} (strand d ${(2 * dims.strandRadius).toFixed(3)}, lumen clearance ${(dims.innerRadius - wireEnvelopeRadius(section)).toFixed(3)}):\n  ` + row.join("\n  "));
}
