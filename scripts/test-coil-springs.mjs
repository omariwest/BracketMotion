// D6I: open-coil spring contracts.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-coil-springs.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3 } from "three";
import { ARCHWIRE_SIZE_ORDER, archwireCurve, archwireReferenceRadius, archwireSeat, archwireSection } from "../src/archwire.ts";
import { buildOTieGeometry, findOTieWireCrossings, oTieCrossingPlanes, oTieWireSection } from "../src/oTies.ts";
import { buildSteelLigatureGeometry, steelCrossingPlanes, steelLigatureRadius } from "../src/steelLigatures.ts";
import { buildPowerChainModule, powerChainCrossingPlanes } from "../src/powerChains.ts";
import {
  COIL_SPRING_ARCHES,
  COIL_SPRING_FINISH,
  COIL_SPRING_INCHES,
  COIL_SPRING_INTERVALS,
  COIL_SPRING_PITCH,
  COIL_SPRING_SEQUENCE,
  NO_COIL_SPRINGS,
  attachmentSurfacePoints,
  buildCoilSpringGeometry,
  chainSpringConflict,
  coilSpringArchOf,
  coilSpringCheck,
  coilSpringDimensions,
  coilSpringFitKey,
  coilSpringLabel,
  coilSpringLayout,
  coilSpringLumenClearance,
  coilSpringPairLabel,
  planCoilSpring,
  sameCoilSpring,
  setCoilSpring,
  wireEnvelopeRadius,
} from "../src/coilSprings.ts";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const BRACKETED = [...UPPER, ...LOWER];
const NO_CHAINS = {};
const familyOf = (fdi) => (Number(fdi[1]) <= 2 ? "standard" : fdi[1] === "3" ? "canine" : "premolar");
const leftSide = (fdi) => fdi[0] === "2" || fdi[0] === "3";

// ------------------------------------------------------------- frozen GLBs
// The approved appliances, read straight from public/appliances (one
// primitive, identity node), as the viewer's spring seating sees them.
const GLB = {
  standard: "BracketMotion_Twin_Standard_D2R2.glb",
  canineR: "Canine_Right.glb", canineL: "Canine_Left.glb",
  premolarR: "Premolar_Right.glb", premolarL: "Premolar_Left.glb",
};
function loadGlb(file) {
  const buf = fs.readFileSync(new URL(`../public/appliances/${file}`, import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = 20 + jsonLen + 8;
  const prim = json.meshes[0].primitives[0];
  const view = (i) => {
    const acc = json.accessors[i];
    const bv = json.bufferViews[acc.bufferView];
    const off = bin + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const size = acc.componentType === 5126 ? 12 : acc.componentType === 5125 ? 4 : 2;
    const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size);
    return acc.componentType === 5126 ? new Float32Array(raw) : acc.componentType === 5125 ? new Uint32Array(raw) : new Uint16Array(raw);
  };
  const positions = view(prim.attributes.POSITION);
  const index = view(prim.indices);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = new Raycaster();
  const dirs = [new Vector3(0.0137, 0.0071, -1), new Vector3(-0.011, 1, 0.017), new Vector3(1, 0.013, -0.009)].map((d) => d.normalize());
  // Majority parity over three skewed rays.
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  // Outside the bounding box is outside; otherwise majority ray parity.
  const inside = (p) => box.containsPoint(p) &&
    dirs.filter((d) => { ray.set(p, d); return ray.intersectObject(mesh, false).length % 2 === 1; }).length >= 2;
  return { positions, index, outline: attachmentSurfacePoints(positions, index), inside };
}
const glbs = Object.fromEntries(Object.entries(GLB).map(([key, file]) => [key, loadGlb(file)]));
const glbFor = (fdi) => {
  const family = familyOf(fdi);
  return family === "standard" ? glbs.standard : glbs[family + (leftSide(fdi) ? "L" : "R")];
};

// --------------------------------------------------------------- real arches
// Both prepared cases' transferred tooth frames give each bracket a live-like
// pose (as test-power-chains.mjs): local +Y gingival, -Z facial, X along the
// slot, one uniform scale; the wire runs through every slot anchor.
const SCALE = 0.1079;
function caseArch(caseId, arch, size = "016") {
  const manifest = JSON.parse(read(`../public/appliance-preview/case${caseId}.appliance-frames.json`));
  const frames = new Map(manifest.teeth.map((t) => [t.fdi, t.frame]));
  const [right, left] = arch === "upper" ? ["1", "2"] : ["4", "3"];
  const order = [7, 6, 5, 4, 3, 2, 1].map((d) => right + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => left + d))
    .filter((fdi) => frames.has(fdi));
  const brackets = order.map((fdi) => {
    const f = frames.get(fdi);
    const y = new Vector3(...f.long_axis).normalize();
    const facial = new Vector3(...f.facial);
    const z = facial.addScaledVector(y, -facial.dot(y)).normalize().negate();
    const x = new Vector3().crossVectors(y, z).normalize();
    const matrix = new Matrix4().makeBasis(x, y, z).scale(new Vector3(SCALE, SCALE, SCALE))
      .setPosition(new Vector3(...f.facial_centre));
    return { fdi, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) };
  });
  const reference = archwireReferenceRadius(brackets.map((b) => b.slot));
  return { brackets, reference, section: archwireSection(size, reference) };
}
// The live wire: seated by its own section in every slot and tube.
const wireOf = ({ brackets, section }) => archwireCurve(brackets.map((b) => archwireSeat(familyOf(b.fdi), b.matrix, section)));

// What the viewer seats against at one end: the bracket and, if any, the
// shown ligature or chain module (as ClinicalViewer's shownAt).
function attachment(set, bracket, curve, kind) {
  const obstacles = [glbFor(bracket.fdi).outline];
  const index = set.brackets.indexOf(bracket);
  const toLocal = bracket.matrix.clone().invert();
  const local = oTieWireSection(set.section, SCALE);
  const cross = (planes) => {
    const at = findOTieWireCrossings(curve, index, set.brackets.length, toLocal, planes);
    return { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
  };
  const family = familyOf(bracket.fdi);
  // The symmetric standard twin is one GLB: never a mirrored variant.
  const mirrored = family !== "standard" && leftSide(bracket.fdi);
  if (kind === "o-tie") {
    obstacles.push(buildOTieGeometry(family, mirrored, cross(oTieCrossingPlanes(family, mirrored))).getAttribute("position").array);
  } else if (kind === "steel") {
    const radius = steelLigatureRadius(set.reference) / SCALE;
    obstacles.push(buildSteelLigatureGeometry(family, !rightHanded(bracket.fdi), radius, cross(steelCrossingPlanes(family, radius))).getAttribute("position").array);
  } else if (kind === "chain") {
    obstacles.push(buildPowerChainModule(family, mirrored, cross(powerChainCrossingPlanes(family))).positions);
  }
  return { matrix: bracket.matrix, obstacles };
}
// The patient's left side puts mesial at +X (steel twist side), as the viewer.
const rightHanded = (fdi) => !leftSide(fdi);

function plan(caseId, arch, a, b, { size = "016", ends = [null, null] } = {}) {
  const set = caseArch(caseId, arch, size);
  const curve = wireOf(set);
  const ia = set.brackets.findIndex((x) => x.fdi === a);
  const ib = set.brackets.findIndex((x) => x.fdi === b);
  const last = set.brackets.length - 1;
  const dims = coilSpringDimensions(set.reference);
  const fit = planCoilSpring(curve, ia / last, ib / last,
    attachment(set, set.brackets[ia], curve, ends[0]), attachment(set, set.brackets[ib], curve, ends[1]),
    dims, wireEnvelopeRadius(set.section));
  return { set, curve, dims, fit, ia, ib };
}

const strandPoints = (p) => Array.from({ length: p.strand.length / 3 }, (_, j) => new Vector3().fromArray(p.strand, j * 3));
const axisPoints = (p) => Array.from({ length: p.axis.length / 3 }, (_, j) => new Vector3().fromArray(p.axis, j * 3));

function meshStats(geometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex().array;
  const parent = Array.from({ length: position.count }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const edges = new Map();
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const u = index[t + k], v = index[t + (k + 1) % 3];
      parent[find(u)] = find(v);
      const key = u < v ? `${u},${v}` : `${v},${u}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  let finite = true;
  let unit = true;
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 3; k++) if (!Number.isFinite(position.getComponent(i, k))) finite = false;
    if (Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) > 1e-3) unit = false;
  }
  const p = (i) => new Vector3().fromBufferAttribute(position, i);
  let good = 0, total = 0;
  for (let t = 0; t < index.length; t += 3) {
    const n = new Vector3().crossVectors(p(index[t + 1]).sub(p(index[t])), p(index[t + 2]).sub(p(index[t])));
    if (n.lengthSq() < 1e-16) continue;
    total++;
    const avg = new Vector3().fromBufferAttribute(normal, index[t]).add(new Vector3().fromBufferAttribute(normal, index[t + 1])).add(new Vector3().fromBufferAttribute(normal, index[t + 2]));
    if (n.dot(avg) > 0) good++;
  }
  return {
    vertices: position.count, triangles: index.length / 3, finite, unit,
    components: new Set(Array.from({ length: position.count }, (_, i) => find(i))).size,
    closed: [...edges.values()].every((n) => n === 2), outward: good / total,
  };
}

// ---------------------------------------------------------------- assignments

test("default is no spring on either arch, session-local only", () => {
  assert.deepEqual(NO_COIL_SPRINGS, {});
  assert.ok(Object.isFrozen(NO_COIL_SPRINGS));
  assert.deepEqual(COIL_SPRING_ARCHES, ["upper", "lower"]);
  const app = read("../src/App.tsx");
  assert.match(app, /useState<CoilSpringAssignments>\(\{\}\)/);
  assert.match(app, /import type \{ CoilSpringAssignments \} from "\.\/coilSprings";/, "type-only: no three.js in the main bundle");
  const sources = ["../src/coilSprings.ts", "../src/CoilSpringSettings.tsx"].map(read).join("\n");
  assert.doesNotMatch(sources, /localStorage|sessionStorage|indexedDB|fetch\(/, "never persisted or sent");
  assert.match(read("../src/ClinicalViewer.tsx"), /coilSprings = NO_COIL_SPRINGS/);
});

test("intervals: nine neighbouring twin-bracket pairs per arch in archwire order, midline included", () => {
  assert.deepEqual(COIL_SPRING_SEQUENCE.upper, UPPER);
  assert.deepEqual(COIL_SPRING_SEQUENCE.lower, LOWER);
  for (const arch of COIL_SPRING_ARCHES) {
    const pairs = COIL_SPRING_INTERVALS[arch];
    assert.equal(pairs.length, 9);
    pairs.forEach((pair, i) => assert.deepEqual(pair, { start: COIL_SPRING_SEQUENCE[arch][i], end: COIL_SPRING_SEQUENCE[arch][i + 1] }));
  }
  assert.deepEqual(COIL_SPRING_INTERVALS.upper.map(coilSpringPairLabel),
    ["14–15", "13–14", "12–13", "11–12", "11–21", "21–22", "22–23", "23–24", "24–25"]);
  assert.deepEqual(COIL_SPRING_INTERVALS.lower.map(coilSpringPairLabel),
    ["44–45", "43–44", "42–43", "41–42", "41–31", "31–32", "32–33", "33–34", "34–35"]);
  for (const fdi of UPPER) assert.equal(coilSpringArchOf(fdi), "upper");
  for (const fdi of LOWER) assert.equal(coilSpringArchOf(fdi), "lower");
  for (const fdi of ["16", "17", "26", "36", "46", "47"]) assert.equal(coilSpringArchOf(fdi), null);
});

test("check: adjacent present pairs in either order; invalid and missing sites explained", () => {
  const ok = coilSpringCheck("upper", "14", "13", BRACKETED, NO_CHAINS);
  assert.deepEqual(ok, { ok: true, arch: "upper", spring: { start: "14", end: "13" } });
  assert.deepEqual(coilSpringCheck("upper", "13", "14", BRACKETED, NO_CHAINS), ok);
  assert.ok(coilSpringCheck("upper", "11", "21", BRACKETED, NO_CHAINS).ok, "upper midline");
  assert.ok(coilSpringCheck("lower", "31", "41", BRACKETED, NO_CHAINS).ok, "lower midline");
  const message = (arch, a, b, bracketed = BRACKETED, chains = NO_CHAINS) => {
    const r = coilSpringCheck(arch, a, b, bracketed, chains);
    assert.equal(r.ok, false, `${a}–${b}`);
    return r;
  };
  assert.equal(message("upper", null, null).incomplete, true);
  assert.equal(message("upper", "13", null).message, "Choose its neighbour: 14 or 12.");
  assert.equal(message("upper", null, "15").message, "Choose its neighbour: 14.");
  assert.match(message("upper", "13", "11").message, /not neighbours/);
  assert.match(message("upper", "15", "25").message, /not neighbours/);
  assert.match(message("upper", "13", "13").message, /two different/);
  assert.match(message("upper", "16", "15").message, /molar tube: springs sit between 15 and 25/);
  assert.match(message("lower", "45", "46").message, /molar tube/);
  assert.match(message("upper", "13", "43").message, /not on the upper arch/, "cross-arch pair");
  assert.match(message("lower", "21", "11").message, /not on the lower arch/);
  const without12 = BRACKETED.filter((fdi) => fdi !== "12");
  assert.equal(message("upper", "12", "13", without12).message, "Tooth 12 has no bracket: a spring needs a bracket at each end.");
  assert.match(message("upper", "11", "13", without12).message, /not neighbours/, "a skipped site never makes a pair");
});

test("labels state the arch and the pair", () => {
  assert.equal(coilSpringLabel("upper", { start: "14", end: "13" }), "Upper · 13–14");
  assert.equal(coilSpringLabel("upper", { start: "11", end: "21" }), "Upper · 11–21");
  assert.equal(coilSpringLabel("lower", { start: "41", end: "31" }), "Lower · 41–31");
  assert.equal(coilSpringLabel("lower", { start: "33", end: "34" }), "Lower · 33–34");
  assert.equal(coilSpringFitKey("lower", { start: "44", end: "43" }), "lower:44-43");
});

test("apply, relocate, remove and repeat: one spring per arch, the other arch untouched", () => {
  let state = NO_COIL_SPRINGS;
  state = setCoilSpring(state, "upper", { start: "14", end: "13" });
  assert.deepEqual(state, { upper: { start: "14", end: "13" } });
  const same = setCoilSpring(state, "upper", { start: "14", end: "13" });
  assert.equal(same, state, "unchanged is the same object");
  state = setCoilSpring(state, "lower", { start: "44", end: "43" });
  state = setCoilSpring(state, "upper", { start: "22", end: "23" });
  assert.deepEqual(state, { upper: { start: "22", end: "23" }, lower: { start: "44", end: "43" } }, "relocated in place");
  const removed = setCoilSpring(state, "upper", null);
  assert.deepEqual(removed, { lower: { start: "44", end: "43" } });
  assert.equal(setCoilSpring(removed, "upper", null), removed);
  let cycle = removed;
  for (let i = 0; i < 20; i++) {
    cycle = setCoilSpring(cycle, "upper", COIL_SPRING_INTERVALS.upper[i % 9]);
    cycle = setCoilSpring(cycle, "upper", null);
  }
  assert.deepEqual(cycle, removed, "repeated application and removal leaves no residue");
  assert.ok(sameCoilSpring({ start: "11", end: "21" }, { start: "11", end: "21" }));
  assert.ok(!sameCoilSpring({ start: "11", end: "21" }, { start: "21", end: "22" }));
});

test("layout: a missing bracket hides the spring but keeps its assignment", () => {
  const springs = { upper: { start: "13", end: "12" }, lower: { start: "44", end: "43" } };
  assert.deepEqual(coilSpringLayout(springs, BRACKETED), springs);
  const shown = coilSpringLayout(springs, BRACKETED.filter((fdi) => fdi !== "12"));
  assert.deepEqual(shown, { lower: { start: "44", end: "43" } });
  assert.deepEqual(springs.upper, { start: "13", end: "12" }, "stored assignment unchanged");
});

test("power chains and springs never share an interval, in either direction", () => {
  const chain1323 = { upper: { start: "13", end: "23", colour: "pink" } };
  const inside = coilSpringCheck("upper", "12", "13", BRACKETED, chain1323);
  assert.equal(inside.ok, false);
  assert.match(inside.message, /power chain 13–23 already runs over 12–13: a spring needs its own interval/);
  assert.equal(coilSpringCheck("upper", "11", "21", BRACKETED, chain1323).ok, false);
  assert.equal(coilSpringCheck("upper", "22", "23", BRACKETED, chain1323).ok, false);
  assert.ok(coilSpringCheck("upper", "13", "14", BRACKETED, chain1323).ok, "13–14 is outside the chain");
  assert.ok(coilSpringCheck("upper", "23", "24", BRACKETED, chain1323).ok);
  assert.ok(coilSpringCheck("lower", "42", "43", BRACKETED, chain1323).ok, "the other arch is free");
  // A stored chain that is not drawn (bracket missing) still keeps its interval.
  assert.equal(coilSpringCheck("upper", "12", "13", BRACKETED.filter((f) => f !== "21"), chain1323).ok, false);
  // The chain side.
  const spring = { upper: { start: "13", end: "12" } };
  assert.match(chainSpringConflict("upper", { start: "13", end: "23", colour: "pink" }, spring), /coil spring sits on 12–13: a chain cannot run over it/);
  assert.match(chainSpringConflict("upper", { start: "15", end: "12", colour: "pink" }, spring), /cannot run over it/);
  assert.equal(chainSpringConflict("upper", { start: "12", end: "23", colour: "pink" }, spring), null, "ends at the spring's bracket");
  assert.equal(chainSpringConflict("upper", { start: "15", end: "13", colour: "pink" }, spring), null);
  assert.equal(chainSpringConflict("lower", { start: "45", end: "35", colour: "pink" }, spring), null, "other arch");
  assert.equal(chainSpringConflict("upper", null, spring), null);
  const settings = read("../src/PowerChainSettings.tsx");
  assert.match(settings, /chainSpringConflict\(arch, \{ start: range\.start, end: range\.end, colour: draft\.colour \}, springs\)/);
  assert.match(settings, /const proposed = range\.ok && !conflict \?/, "a conflicting chain cannot be applied");
});

// ------------------------------------------------------------------ geometry

test("nominal .010 strand around a .036 lumen at each arch's scale; every offered wire clears, corners included", () => {
  assert.deepEqual(COIL_SPRING_INCHES, { strand: 0.010, lumen: 0.036 });
  for (const reference of [0.1357, 0.1471, 0.15]) {
    const dims = coilSpringDimensions(reference);
    const perInch = (2 * reference) / 0.016;
    assert.ok(Math.abs(dims.strandRadius - 0.005 * perInch) < 1e-12);
    assert.ok(Math.abs(dims.innerRadius - 0.018 * perInch) < 1e-12);
    assert.ok(Math.abs(dims.outerRadius - dims.innerRadius - 2 * dims.strandRadius) < 1e-12);
    for (const size of ARCHWIRE_SIZE_ORDER) {
      const section = archwireSection(size, reference);
      const clearance = coilSpringLumenClearance(section, dims);
      assert.ok(clearance > 0.2 * dims.strandRadius, `${size}: lumen clearance ${clearance}`);
    }
    // The .019 x .025 rounded corner is the tightest: about .0036 in of clearance.
    const rect = archwireSection("019x025", reference);
    assert.ok(wireEnvelopeRadius(rect) > rect.halfDepth, "the corner reaches beyond the flat face");
    assert.ok(Math.abs(coilSpringLumenClearance(rect, dims) / perInch - 0.0036) < 0.0003);
  }
});

test("finish: its own neutral satin metal, not the wire, bracket or ligature finish", () => {
  assert.equal(COIL_SPRING_FINISH.name, "BM_Open_Coil_Spring");
  assert.ok(COIL_SPRING_FINISH.metalness > 0.5 && COIL_SPRING_FINISH.metalness < 0.8);
  assert.ok(COIL_SPRING_FINISH.roughness >= 0.25 && COIL_SPRING_FINISH.roughness <= 0.4);
  const viewer = read("../src/ClinicalViewer.tsx");
  assert.match(viewer, /new MeshStandardMaterial\(COIL_SPRING_FINISH\)/);
  assert.match(read("../src/archwire.ts"), /name: "BM_NiTi_Archwire", color: "#e2e6ea", metalness: 0.92, roughness: 0.1/, "NiTi unchanged");
});

for (const caseId of ["1", "0"]) {
  test(`case ${caseId}: every interval of both arches fits or is refused, never shown in an impossible fit`, () => {
    for (const arch of COIL_SPRING_ARCHES) {
      for (const { start, end } of COIL_SPRING_INTERVALS[arch]) {
        for (const size of ["016", "019x025"]) {
          const { fit, dims, set } = plan(caseId, arch, start, end, { size });
          if (!fit.ok) {
            assert.equal(fit.reason, "room", `${arch} ${start}-${end} ${size}`);
            assert.ok(fit.available < fit.required);
            continue;
          }
          const p = fit.plan;
          const strand = strandPoints(p);
          const axis = axisPoints(p);
          // Finite, wound at the mean radius around the live wire centreline.
          for (let j = 0; j < strand.length; j++) {
            assert.ok(Number.isFinite(strand[j].x + strand[j].y + strand[j].z));
            assert.ok(Math.abs(strand[j].distanceTo(axis[j]) - dims.meanRadius) < 1e-4);
          }
          // Lumen: the strand's inner surface clears the wire section everywhere.
          assert.ok(dims.meanRadius - dims.strandRadius - wireEnvelopeRadius(set.section) > 0);
          // Open, separated turns: points a turn apart are at least one strand
          // diameter apart (no overlap, even on the inside of a bend), and the
          // body pitch lies in the allowed range.
          const perTurn = 28;
          let closest = Infinity;
          for (let j = 0; j + perTurn < strand.length; j++) {
            for (let k = j + Math.round(perTurn * 0.75); k < Math.min(strand.length, j + Math.round(perTurn * 1.25)); k++) {
              closest = Math.min(closest, strand[j].distanceTo(strand[k]));
            }
          }
          assert.ok(closest > 2 * dims.strandRadius, `${arch} ${start}-${end} ${size}: turns ${closest} apart`);
          const d = 2 * dims.strandRadius;
          assert.ok(p.pitch >= COIL_SPRING_PITCH.min * d - 1e-9 && p.pitch <= COIL_SPRING_PITCH.max * d + 1e-9);
          assert.ok(p.turns >= 2.5);
          assert.ok(p.start > 0 && p.end < p.span && p.end > p.start);
        }
      }
    }
  });
}

test("seating: no strand point of any interval lies inside either frozen bracket (both cases, ligated or not)", () => {
  let checked = 0;
  for (const caseId of ["1", "0"]) {
    for (const arch of COIL_SPRING_ARCHES) {
      for (const { start, end } of COIL_SPRING_INTERVALS[arch]) {
        for (const ends of [[null, null], ["o-tie", "steel"]]) {
          const { fit, set } = plan(caseId, arch, start, end, { ends });
          if (!fit.ok) continue;
          const geometry = buildCoilSpringGeometry(fit.plan);
          const position = geometry.getAttribute("position");
          for (const fdi of [start, end]) {
            const bracket = set.brackets.find((b) => b.fdi === fdi);
            const toLocal = bracket.matrix.clone().invert();
            const glb = glbFor(fdi);
            for (let i = 0; i < position.count; i++) {
              const local = new Vector3().fromBufferAttribute(position, i).applyMatrix4(toLocal);
              if (Math.abs(local.x) > 15 || Math.abs(local.y) > 20 || local.z < -12 || local.z > 6) continue;
              assert.ok(!glb.inside(local), `case ${caseId} ${start}-${end}: vertex inside bracket ${fdi} at ${local.toArray().map((v) => v.toFixed(2))}`);
              checked++;
            }
          }
          geometry.dispose();
        }
      }
    }
  }
  assert.ok(checked > 1000, `${checked} vertices near the brackets were tested`);
});

test("seating: ligatures and chain modules at an end push the end turn outward, never through them", () => {
  for (const [arch, a, b] of [["upper", "14", "13"], ["upper", "12", "11"], ["lower", "43", "42"], ["lower", "31", "32"]]) {
    const bare = plan("1", arch, a, b).fit;
    assert.ok(bare.ok, `${a}-${b}`);
    for (const kind of ["o-tie", "steel", "chain"]) {
      const tied = plan("1", arch, a, b, { ends: [kind, kind] }).fit;
      assert.ok(tied.ok, `${a}-${b} ${kind}`);
      assert.ok(tied.plan.start >= bare.plan.start - 1e-9 && tied.plan.end <= bare.plan.end + 1e-9, `${kind} seats outside the bare bracket`);
      // The strand's surface keeps clear of every ligature or module point.
      const { set, dims } = plan("1", arch, a, b);
      const strand = strandPoints(tied.plan);
      for (const fdi of [a, b]) {
        const bracket = set.brackets.find((x) => x.fdi === fdi);
        const curve = wireOf(set);
        const points = attachment(set, bracket, curve, kind).obstacles[1];
        let closest = Infinity;
        const v = new Vector3();
        for (let i = 0; i < points.length; i += 3) {
          v.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(bracket.matrix);
          for (const s of strand) closest = Math.min(closest, s.distanceTo(v));
        }
        assert.ok(closest > dims.strandRadius, `${a}-${b} ${kind} at ${fdi}: ${closest}`);
      }
    }
  }
});

test("seated ends: the cut ends finish on the lingual side, and turn spacing adapts to the span", () => {
  const set = caseArch("1", "upper");
  for (const [a, b] of [["14", "13"], ["11", "21"], ["22", "23"]]) {
    const { fit } = plan("1", "upper", a, b);
    const strand = strandPoints(fit.plan);
    const axis = axisPoints(fit.plan);
    for (const [j, fdi] of [[0, a], [strand.length - 1, b]]) {
      const lingual = new Vector3().setFromMatrixColumn(set.brackets.find((x) => x.fdi === fdi).matrix, 2).normalize();
      const radial = strand[j].clone().sub(axis[j]).normalize();
      assert.ok(radial.dot(lingual) > 0.9, `${a}-${b} end at ${fdi} tucked lingually (${radial.dot(lingual).toFixed(3)})`);
    }
  }
  // A synthetic straight wire: longer spans take more turns at a similar
  // pitch; a span shorter than the closed ends refuses with "room".
  const dims = coilSpringDimensions(0.147);
  const line = (length) => ({ getPoint: (t, target = new Vector3()) => target.set(t * length, 0, 0) });
  const end = (x) => ({ matrix: new Matrix4().makeTranslation(x, 0, 0), obstacles: [] });
  const fits = [3, 5, 8].map((length) => planCoilSpring(line(length), 0, 1, end(0), end(length), dims, 0.147));
  fits.forEach((f) => assert.ok(f.ok));
  assert.ok(fits[0].plan.turns < fits[1].plan.turns && fits[1].plan.turns < fits[2].plan.turns);
  const d = 2 * dims.strandRadius;
  for (const f of fits) assert.ok(Math.abs(f.plan.pitch / d - COIL_SPRING_PITCH.target) < 0.6, `pitch ${f.plan.pitch / d} diameters`);
  const tight = planCoilSpring(line(0.5), 0, 1, end(0), end(0.5), dims, 0.147);
  assert.equal(tight.ok, false);
  assert.equal(tight.reason, "room");
  // An attachment reaching across the gap leaves no room at all.
  const blocking = { matrix: new Matrix4(), obstacles: [new Float32Array([2.9, 0.1, 0])] };
  assert.equal(planCoilSpring(line(3), 0, 1, blocking, end(3), dims, 0.147).ok, false);
});

test("mesh: one closed, finite, outward-facing strand with rounded ends", () => {
  const { fit } = plan("1", "upper", "14", "13");
  const geometry = buildCoilSpringGeometry(fit.plan);
  const stats = meshStats(geometry);
  assert.equal(stats.components, 1);
  assert.ok(stats.closed, "watertight: rounded caps close both cut ends");
  assert.ok(stats.finite && stats.unit);
  assert.ok(stats.outward > 0.995, `outward ${stats.outward}`);
  assert.ok(stats.vertices < 8000 && stats.triangles < 16000, `${stats.vertices} vertices`);
  // The ends do not protrude: every vertex stays within the outer radius of the wire.
  const position = geometry.getAttribute("position");
  const dims = coilSpringDimensions(caseArch("1", "upper").reference);
  const axis = axisPoints(fit.plan);
  for (let i = 0; i < position.count; i += 7) {
    const v = new Vector3().fromBufferAttribute(position, i);
    const nearest = Math.min(...axis.map((a) => a.distanceTo(v)));
    assert.ok(nearest <= dims.outerRadius + 1e-3);
  }
});

test("viewer: never picked, drawn only with its brackets and the wire, rebuilt only when its inputs change", () => {
  const viewer = read("../src/ClinicalViewer.tsx");
  assert.match(viewer, /mesh\.name = "BM_CoilSpring_" \+ arch;/);
  assert.match(viewer, /function makeCoil[\s\S]*?mesh\.raycast = \(\) => \{\};/);
  assert.match(viewer, /setup\.coils\[arch\]\.visible = brackets && archwire && fitState === "fits";/);
  assert.match(viewer, /build\.poses\[0\]\.equals\(ends\[0\]\.model\.matrix\) && build\.poses\[1\]\.equals\(ends\[1\]\.model\.matrix\)\) return build\.fit;/);
  assert.match(viewer, /setup\.coilMaterial\.dispose\(\);/);
  assert.match(viewer, /mesh\.geometry\.dispose\(\);\s*mesh\.geometry = result\.ok \? buildCoilSpringGeometry\(result\.plan\) : new BufferGeometry\(\);/);
});
