// V1-03: builds, offline and with the product's own code, every part the viewer can draw or withhold, so that
// blocked parts can be measured without touching the availability rules. Reads the repository, writes one JSON outside it.
//   node --import ./scripts/node-ts-resolve.mjs parts.mjs <job.json>
// job: { case, out, size?, only?: [fdi], attachments?, pads?, opening?: degrees, runs: [{ name, poses?: {fdi: 16 numbers}, crowns?: {fdi: {v, f}} }] }
// Poses are column-major world matrices of the attachments; anything not given is as published. Nothing is judged here.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..").replace(/\\/g, "/"), use = (p) => import(pathToFileURL(`${root}/${p}`).href);
const { Matrix4, Quaternion, Vector3 } = await use("node_modules/three/build/three.module.js");
const [A, B, C, P, O, S, E] = await Promise.all(["archwire", "biteRaisers", "coilSprings", "powerChains", "oTies", "steelLigatures", "interarchElastics"].map((n) => use(`src/${n}.ts`)));
const job = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), size = job.size ?? "016";
const REST = JSON.parse(fs.readFileSync(`${root}/scripts/test-interarch-elastics.poses.json`, "utf8"))["case" + job.case];
const FRAMES = Object.fromEntries(JSON.parse(fs.readFileSync(`${root}/public/appliance-preview/case${job.case}.appliance-frames.json`, "utf8")).teeth.map((t) => [t.fdi, t.frame]));

function loadGlb(file) {
  const buf = fs.readFileSync(`${root}/public/${file}`), len = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8")), bin = 28 + len, out = new Map();
  const view = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], off = buf.byteOffset + bin + (v.byteOffset || 0) + (a.byteOffset || 0); const [T, n] = a.componentType === 5126 ? [Float32Array, 12] : a.componentType === 5125 ? [Uint32Array, 4] : [Uint16Array, 2]; return new T(buf.buffer.slice(off, off + a.count * n)); };
  const visit = (i, parent) => {
    const n = json.nodes[i], own = n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1]))), w = parent.clone().multiply(own);
    if (n.mesh !== undefined) { const [q] = json.meshes[n.mesh].primitives; out.set(n.name, { positions: moved(view(q.attributes.POSITION), w), index: view(q.indices) }); }
    (n.children ?? []).forEach((c) => visit(c, w));
  };
  json.scenes[json.scene ?? 0].nodes.forEach((i) => visit(i, new Matrix4())); return out;
}
function moved(p, m) { const out = new Float32Array(p.length), v = new Vector3(); for (let i = 0; i < p.length; i += 3) v.fromArray(p, i).applyMatrix4(m).toArray(out, i); return out; }
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const QUAD = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" }, KIND = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const family = (f) => (f[1] <= "2" ? "standard" : f[1] === "3" ? "canine" : f[1] <= "5" ? "premolar" : "molar");
const FILE = { standard: "BracketMotion_Twin_Standard_D2R2", canineR: "Canine_Right", canineL: "Canine_Left", premolarR: "Premolar_Right", premolarL: "Premolar_Left", molarR: "BracketMotion_D4B_Molar_Tube_Right", molarL: "BracketMotion_D4B_Molar_Tube_Left" };
const LIB = Object.fromEntries(Object.entries(FILE).map(([k, f]) => { const m = [...loadGlb(`appliances/${f}.glb`).values()][0]; return [k, { ...m, outline: C.attachmentSurfacePoints(m.positions, m.index), body: E.surfacePoints(m.positions, m.index, 0.5), bite: E.surfacePoints(m.positions, m.index, 1.1) }]; }));
const meshes = loadGlb(`appliance-preview/case${job.case}.glb`), rest = Object.fromEntries(Object.entries(REST).map(([f, m]) => [f, new Matrix4().fromArray(m)])), ALL = Object.keys(rest);
const upper = (f) => f[0] <= "2", ORDER = { upper: [7, 6, 5, 4, 3, 2, 1].map((d) => "1" + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => "2" + d)), lower: [7, 6, 5, 4, 3, 2, 1].map((d) => "4" + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => "3" + d)) };
// The viewer's own rule for left and right parts (ClinicalViewer.tsx): the slot direction against the landmark's distal direction.
const alongDistal = (f) => new Vector3().setFromMatrixColumn(rest[f], 0).dot(new Vector3(...FRAMES[f].mesiodistal));
const right = (f) => (family(f) === "molar" ? alongDistal(f) < 0 : alongDistal(f) >= 0), key = (f) => (family(f) === "standard" ? "standard" : family(f) + (right(f) ? "R" : "L")), mirrored = (f) => key(f).endsWith("L");
const wanted = (f) => !job.only || job.only.includes(f), scaleOf = (m) => new Vector3().setFromMatrixColumn(m, 0).length();

// What stands in an elastic's way: any one part whose absence clears it; failing that, any two beside the canine.
function blockers(list, plan, canine) {
  const clear = (names) => plan(list.filter((o) => !names.includes(o.of))).ok, all = list.map((o) => o.of), one = all.filter((n) => clear([n])); if (one.length) return one;
  const near = all.filter((n) => { const f = n.split(" ")[1]; return f[0] === canine[0] && Math.abs(f[1] - canine[1]) <= 2; });
  return near.flatMap((a, i) => near.slice(i + 1).filter((b) => clear([a, b])).map((b) => `${a} and ${b}`));
}

const result = { case: job.case, size, runs: [] };
for (const run of job.runs) {
  const poses = Object.fromEntries(ALL.map((f) => [f, run.poses?.[f] ? new Matrix4().fromArray(run.poses[f]) : rest[f]]));
  const crowns = Object.fromEntries(ALL.map((f) => { const c = run.crowns?.[f]; if (!c) return [f, meshes.get(`${QUAD[f[0]]}-${KIND[f[1]]}`)]; const bytes = (s) => { const b = Buffer.from(s, "base64"); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }; return [f, { positions: new Float32Array(bytes(c.v)), index: new Uint32Array(bytes(c.f)) }]; }));
  const parts = [], notes = {}, add = (name, arch, points, index = null) => parts.push({ name, arch, v: b64(points), f: index && b64(Uint32Array.from(index)) });
  const wires = {};
  for (const arch of ["upper", "lower"]) {
    const order = ORDER[arch], ref = A.archwireReferenceRadius(order.map((f) => new Vector3(0, 0, family(f) === "molar" ? -6.8 : -4.8).applyMatrix4(rest[f])));
    const section = A.archwireSection(size, ref), seats = order.map((f) => A.archwireSeat(family(f), poses[f], section)), curve = A.archwireCurve(seats), steel = S.steelLigatureRadius(ref); wires[arch] = { seats, section };
    const wire = B.biteWire(arch, order, seats, section), step = A.ARCHWIRE_STEPS_PER_SPAN * 8 * 3;
    order.slice(1).forEach((b, s) => { if (wanted(order[s]) && wanted(b)) add(`wire ${order[s]}-${b}`, arch, wire.points.subarray(s * step, (s + 1) * step)); });
    const cross = (f, planes) => { const at = O.findOTieWireCrossings(curve, order.indexOf(f), order.length, poses[f].clone().invert(), planes), local = O.oTieWireSection(section, scaleOf(poses[f])); return { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } }; };
    const seq = P.POWER_CHAIN_SEQUENCE[arch], put = (name, f, g) => add(name, arch, moved(g.getAttribute("position").array, poses[f]), g.index.array);
    const links = seq.map((f, i) => { const crossings = cross(f, P.powerChainCrossingPlanes(family(f))); return { module: P.buildPowerChainModule(family(f), mirrored(f), crossings), crossings, matrix: poses[f], wireT: order.indexOf(f) / (order.length - 1), linked: i > 0 }; });
    for (const f of seq.filter(wanted)) {
      put(`elastic tie ${f}`, f, O.buildOTieGeometry(family(f), mirrored(f), cross(f, O.oTieCrossingPlanes(family(f), mirrored(f)))));
      const r = steel / scaleOf(poses[f]); put(`steel tie ${f}`, f, S.buildSteelLigatureGeometry(family(f), !right(f), r, cross(f, S.steelCrossingPlanes(family(f), r))));
    }
    const chain = P.buildPowerChainGeometry(links, curve, section.kind === "round" ? section.radius : section.halfDepth).getAttribute("position").array, RING = links[0].module.positions.length / 3, BR = (chain.length / 3 - RING * seq.length) / (seq.length - 1);
    if (BR % 1) throw new Error("chain layout changed: modules first, then bridges, was expected");
    seq.forEach((f, i) => wanted(f) && add(`chain on ${f}`, arch, chain.subarray(i * RING * 3, (i + 1) * RING * 3)));
    seq.slice(1).forEach((f, i) => wanted(f) && wanted(seq[i]) && add(`chain ${seq[i]}-${f}`, arch, chain.subarray((RING * seq.length + i * BR) * 3, (RING * seq.length + (i + 1) * BR) * 3)));
    for (const { start, end } of C.COIL_SPRING_INTERVALS[arch]) {
      if (!wanted(start) || !wanted(end)) continue; const at = (f) => ({ matrix: poses[f], obstacles: [LIB[key(f)].outline] });
      const fit = C.planCoilSpring(curve, order.indexOf(start) / (order.length - 1), order.indexOf(end) / (order.length - 1), at(start), at(end), C.coilSpringDimensions(ref), C.wireEnvelopeRadius(section));
      if (fit.ok) { const g = C.buildCoilSpringGeometry(fit.plan); add(`spring ${start}-${end}`, arch, g.getAttribute("position").array, g.index?.array); } else notes[`spring ${start}-${end}`] = "no room between the brackets";
    }
  }
  if (job.attachments) for (const f of ALL.filter(wanted)) { const m = LIB[key(f)]; add(`attachment ${f}`, upper(f) ? "upper" : "lower", moved(m.positions, poses[f]), m.index); }

  // Interarch elastics, planned as the viewer does (without gum), then again leaving out one crown or attachment at a time.
  for (const side of job.elastics ?? []) for (const cls of E.ELASTIC_CLASSES) {
    const ends = E.INTERARCH_ELASTIC_ENDS[side][cls], hook = (f) => ({ family: family(f), mirrored: mirrored(f), matrix: poses[f] }), list = [];
    for (const f of ALL.filter((f) => f[1] >= "2" && (side === "right" ? "14" : "23").includes(f[0]))) {
      let body = LIB[key(f)].body;
      if (f === ends.canine || f === ends.molar) { const s = mirrored(f) ? -1 : 1, kept = []; for (let i = 0; i < body.length; i += 3) if (!E.isElasticHookPoint(family(f), s * body[i], body[i + 1], body[i + 2])) kept.push(body[i], body[i + 1], body[i + 2]); body = new Float32Array(kept); }
      list.push({ of: `attachment ${f}`, points: body, matrix: poses[f] }, { of: `crown ${f}`, points: E.surfacePoints(crowns[f].positions, crowns[f].index, 0.12), matrix: null });
    }
    for (const arch of ["upper", "lower"]) list.push({ of: `${arch} wire`, ...A.archwireObstacle(wires[arch].seats, wires[arch].section), matrix: null });
    const plan = (l) => E.planInterarchElastic(hook(ends.canine), hook(ends.molar), l), fit = plan(list), name = `elastic ${E.elasticEndsLabel(side, cls)}`;
    notes[name] = fit.ok ? "clear path" : fit.reason;
    if (fit.ok) { const g = E.buildInterarchElasticGeometry(fit.plan); add(name, "both", g.getAttribute("position").array, g.index?.array); }
    else for (const of of blockers(list, plan, ends.canine)) { const without = plan(list.filter((o) => !of.split(" and ").includes(o.of))); notes[name] += `; clear without ${of}`; const g = E.buildInterarchElasticGeometry(without.plan); add(`${name} if ${of} were absent`, "both", g.getAttribute("position").array, g.index?.array); }
  }

  if (job.pads) {
    const teeth = ALL.map((f) => ({ fdi: f, arch: upper(f) ? "upper" : "lower", crown: new B.CrownSolid(crowns[f].positions, crowns[f].index), crownPoints: crowns[f].positions, crownToArch: new Matrix4(), attachmentPoints: LIB[key(f)].bite, attachmentToArch: poses[f] }));
    const low = teeth.filter((t) => t.arch === "lower"), tip = (f) => { const p = crowns[f].positions; let b = 1; for (let i = 1; i < p.length; i += 3) if (p[i] > p[b]) b = i; return { y: p[b], z: p[b + 1] }; }, [a, b] = [tip("31"), tip("41")];
    const depth = Math.max(...low.map((t) => t.crown.hi[2])) - Math.min(...low.map((t) => t.crown.lo[2])), hinge = B.biteHinge({ y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, depth), opening = B.biteOpening(hinge, job.opening);
    notes.opening = { hinge, depth, matrix: opening.elements };
    for (const f of B.RAISER_TEETH) { const fit = B.planRaiserPad(f, teeth, opening); notes[`pad ${f}`] = fit.ok ? { thinnest: fit.pad.thinnest, thickest: fit.pad.thickest, contacts: fit.pad.contacts } : fit.reason; if (fit.ok) add(`pad ${f}`, "lower", fit.pad.positions, fit.pad.index); }
    if (job.product) { // what the viewer's own check reports, for comparison only
      const finish = (g) => { let s = g.next(); while (!s.done) s = g.next(); return s.value; }, w = ["upper", "lower"].map((arch) => B.biteWire(arch, ORDER[arch], wires[arch].seats, wires[arch].section));
      notes.product = { original: finish(B.checkBite(teeth, w, null)), raised: finish(B.checkBite(teeth, w, opening)) };
    }
  }
  result.runs.push({ name: run.name, notes, parts });
}
fs.writeFileSync(job.out, JSON.stringify(result));
