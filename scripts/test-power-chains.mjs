// D6H: short-link elastomeric power chain contracts.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-power-chains.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Vector3 } from "three";
import { archwireCurve, archwireReferenceRadius, archwireSeat, archwireSection } from "../src/archwire.ts";
import {
  NO_LIGATURES,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  O_TIE_PATHS,
  O_TIE_SECTION,
  STEEL_LIGATURE,
  findOTieWireCrossings,
  oTieWireSection,
} from "../src/oTies.ts";
import {
  NO_POWER_CHAINS,
  POWER_CHAIN_ARCHES,
  POWER_CHAIN_PATHS,
  POWER_CHAIN_RIBBON,
  POWER_CHAIN_RIM,
  POWER_CHAIN_SEQUENCE,
  archPosition,
  buildPowerChainGeometry,
  buildPowerChainModule,
  powerChainArchOf,
  powerChainCrossingPlanes,
  powerChainLabel,
  powerChainLayout,
  powerChainModuleKey,
  powerChainRange,
  samePowerChain,
  setPowerChain,
  visibleLigatures,
} from "../src/powerChains.ts";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const BRACKETED = [...UPPER, ...LOWER];
const MOLARS = ["16", "17", "26", "27", "36", "37", "46", "47"];
const FAMILIES = ["standard", "canine", "premolar"];
const familyOf = (fdi) => (Number(fdi[1]) <= 2 ? "standard" : fdi[1] === "3" ? "canine" : "premolar");
const leftSide = (fdi) => fdi[0] === "2" || fdi[0] === "3";
// Geometry sizes (powerChains.ts): a rim of 116 stations x 16 points, of which
// 38 x 8 faces give way to the ribbon on a linked side, and a ribbon of 21 rings
// x 92 points between two openings.
const STATIONS = 116;
const AROUND = 16;
const MODULE = { vertices: STATIONS * AROUND, triangles: STATIONS * AROUND * 2, opened: 38 * 8 * 2 };
const BRIDGE = { rings: 21, around: 92, vertices: 21 * 92, triangles: 22 * 92 * 2 };

// A frozen bracket's own vertices (patient-right variant), read from its GLB.
const GLB = { standard: "BracketMotion_Twin_Standard_D2R2.glb", canine: "Canine_Right.glb", premolar: "Premolar_Right.glb" };
const brackets = {};
function bracketVertices(family) {
  return (brackets[family] ??= (() => {
    const buffer = fs.readFileSync(new URL(`../public/appliances/${GLB[family]}`, import.meta.url));
    const length = buffer.readUInt32LE(12);
    const json = JSON.parse(buffer.subarray(20, 20 + length).toString("utf8"));
    const accessor = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
    const at = 28 + length + (json.bufferViews[accessor.bufferView].byteOffset || 0) + (accessor.byteOffset || 0);
    return Array.from({ length: accessor.count }, (_, i) => [0, 4, 8].map((o) => buffer.readFloatLE(at + i * 12 + o)));
  })());
}
// Front-view extent of the tie wings, which stand facial to the undercut. They
// are as high as they are deep; the hook, beyond the gingival one, is left out.
const wingTips = (family) => {
  const wings = bracketVertices(family).filter(([, y, z]) => z < POWER_CHAIN_PATHS[family].depth - POWER_CHAIN_RIM.run.depth && y < 0);
  const bottom = Math.min(...wings.map((v) => v[1]));
  return { top: -bottom, bottom, side: Math.max(...wings.map((v) => Math.abs(v[0]))) };
};

function meshStats(geometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex().array;
  const used = [...new Set(index)];
  const parent = Array.from({ length: position.count }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const edges = new Map(); // each directed edge once, and its reverse once: closed and consistently wound
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[t + k], index[t + (k + 1) % 3]];
      parent[find(a)] = find(b);
      edges.set(a * position.count + b, (edges.get(a * position.count + b) ?? 0) + 1);
    }
  }
  const closed = [...edges].every(([key, n]) =>
    n === 1 && edges.get((key % position.count) * position.count + Math.floor(key / position.count)) === 1);
  const p = position.array;
  const q = normal.array;
  const finite = p.every(Number.isFinite);
  const unitNormals = used.every((i) => Math.abs(Math.hypot(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]) - 1) < 1e-3);
  // Faces turned away from their own vertices' normals: folds. Slivers too small
  // to see (under a twentieth of a square bracket unit) are not counted.
  let folds = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(nx, ny, nz);
    if (size / 2 < 0.05 * SCALE ** 2) continue;
    if ([a, b, c].some((k) => nx * q[k] + ny * q[k + 1] + nz * q[k + 2] <= 0)) folds++;
  }
  return {
    vertices: position.count, triangles: index.length / 3, closed, folds,
    components: new Set(used.map(find)).size, finite, unitNormals,
  };
}

// --------------------------------------------------------------- real arches
// Both prepared cases' transferred tooth frames give each bracket a live-like
// pose: local +Y the long axis (gingival), -Z facial, X along the slot, one
// uniform scale; the wire is seated in every slot (molar tubes too).
const SCALE = 0.1079;
function caseArch(caseId, arch, { size = "016", edit } = {}) {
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
    if (edit?.[fdi]) edit[fdi](matrix);
    return { fdi, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) };
  });
  const reference = archwireReferenceRadius(brackets.map((b) => b.slot));
  return { brackets, section: archwireSection(size, reference) };
}

// The viewer's frame step (ClinicalViewer), for a chain over `teeth` with
// some teeth hidden.
function assemble({ brackets, section }, teeth, hidden = []) {
  const ordered = brackets.filter((b) => !hidden.includes(b.fdi));
  const curve = archwireCurve(ordered.map((b) => archwireSeat(familyOf(b.fdi), b.matrix, section)));
  const links = ordered.filter((b) => teeth.includes(b.fdi));
  const chainLinks = links.map((item, i) => {
    const index = ordered.indexOf(item);
    const toLocal = item.matrix.clone().invert();
    const local = oTieWireSection(section, SCALE);
    const at = findOTieWireCrossings(curve, index, ordered.length, toLocal, powerChainCrossingPlanes(familyOf(item.fdi)));
    const crossings = { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
    const previous = links[i - 1];
    return {
      fdi: item.fdi,
      module: buildPowerChainModule(familyOf(item.fdi), leftSide(item.fdi), crossings),
      crossings, matrix: item.matrix,
      wireT: index / Math.max(1, ordered.length - 1),
      linked: Boolean(previous) && ordered.indexOf(previous) === index - 1 && teeth.indexOf(item.fdi) - teeth.indexOf(previous.fdi) === 1,
    };
  });
  const halfDepth = section.kind === "round" ? section.radius : section.halfDepth;
  return { curve, links: chainLinks, halfDepth, geometry: buildPowerChainGeometry(chainLinks, curve, halfDepth) };
}

const span = (arch, a, b) => {
  const range = powerChainRange(arch, a, b, BRACKETED);
  assert.ok(range.ok, `${a}–${b}`);
  return range.teeth;
};

// The vertices of the part-th part of an assembled chain (modules first).
function partVertices(geometry, links, part) {
  const position = geometry.getAttribute("position");
  const modules = links.length;
  const start = part < modules ? part * MODULE.vertices : modules * MODULE.vertices + (part - modules) * BRIDGE.vertices;
  const count = part < modules ? MODULE.vertices : BRIDGE.vertices;
  return Array.from({ length: count }, (_, i) => new Vector3().fromBufferAttribute(position, start + i));
}

// ---------------------------------------------------------------- assignments

test("default is no chain on either arch, session-local only", () => {
  assert.deepEqual(NO_POWER_CHAINS, {});
  assert.ok(Object.isFrozen(NO_POWER_CHAINS));
  assert.deepEqual(POWER_CHAIN_ARCHES, ["upper", "lower"]);
  const app = read("../src/App.tsx");
  assert.match(app, /useState<PowerChainAssignments>\(\{\}\)/);
  assert.match(app, /import type \{ PowerChainAssignments \} from "\.\/powerChains";/, "type-only: no three.js in the main bundle");
  const sources = ["../src/powerChains.ts", "../src/PowerChainSettings.tsx", "../src/App.tsx"].map(read).join("\n");
  assert.doesNotMatch(sources, /localStorage|sessionStorage|indexedDB|fetch\(/, "never persisted or sent");
  const viewer = read("../src/ClinicalViewer.tsx");
  assert.match(viewer, /powerChains = NO_POWER_CHAINS/);
});

test("sequences: patient right to left, twin brackets only, archwire order", () => {
  assert.deepEqual(POWER_CHAIN_SEQUENCE.upper, UPPER);
  assert.deepEqual(POWER_CHAIN_SEQUENCE.lower, LOWER);
  for (const arch of POWER_CHAIN_ARCHES) {
    const positions = POWER_CHAIN_SEQUENCE[arch].map(archPosition);
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  }
  for (const fdi of UPPER) assert.equal(powerChainArchOf(fdi), "upper");
  for (const fdi of LOWER) assert.equal(powerChainArchOf(fdi), "lower");
  for (const fdi of MOLARS) assert.equal(powerChainArchOf(fdi), null, `${fdi} is a molar tube`);
});

test("ranges: every bracket between the ends, either direction, across the midline", () => {
  const cases = [
    ["upper", "11", "21", ["11", "21"]],
    ["upper", "13", "23", ["13", "12", "11", "21", "22", "23"]],
    ["upper", "23", "13", ["13", "12", "11", "21", "22", "23"]],
    ["upper", "15", "25", UPPER],
    ["upper", "25", "15", UPPER],
    ["upper", "15", "13", ["15", "14", "13"]],
    ["upper", "24", "25", ["24", "25"]],
    ["lower", "43", "33", ["43", "42", "41", "31", "32", "33"]],
    ["lower", "45", "43", ["45", "44", "43"]],
    ["lower", "35", "45", LOWER],
  ];
  for (const [arch, a, b, teeth] of cases) {
    const range = powerChainRange(arch, a, b, BRACKETED);
    assert.ok(range.ok, `${a}–${b}`);
    assert.deepEqual(range.teeth, teeth, `${a}–${b}`);
    assert.equal(range.start, teeth[0]);
    assert.equal(range.end, teeth[teeth.length - 1]);
  }
  // Examples from the assignment: loop counts.
  const counts = { "11-21": 2, "13-23": 6, "23-13": 6, "15-25": 10, "43-33": 6, "45-43": 3 };
  for (const [pair, n] of Object.entries(counts)) {
    const [a, b] = pair.split("-");
    assert.equal(span(powerChainArchOf(a), a, b).length, n, pair);
  }
  // Every two-tooth-or-longer span of each arch is valid; at most 10 loops.
  for (const arch of POWER_CHAIN_ARCHES) {
    const seq = POWER_CHAIN_SEQUENCE[arch];
    for (let i = 0; i < seq.length; i++) {
      for (let j = 0; j < seq.length; j++) {
        if (i === j) continue;
        const range = powerChainRange(arch, seq[i], seq[j], BRACKETED);
        assert.ok(range.ok);
        assert.equal(range.teeth.length, Math.abs(i - j) + 1);
        assert.ok(range.teeth.length >= 2 && range.teeth.length <= 10);
      }
    }
  }
});

test("invalid ranges explain themselves", () => {
  const msg = (arch, a, b, bracketed = BRACKETED) => {
    const range = powerChainRange(arch, a, b, bracketed);
    assert.equal(range.ok, false, `${a}–${b}`);
    return range.message;
  };
  assert.equal(msg("upper", null, "21"), "Choose the first and last tooth.");
  assert.equal(msg("upper", "13", null), "Choose the first and last tooth.");
  assert.equal(powerChainRange("upper", null, null, BRACKETED).incomplete, true, "an unchosen end is a prompt, not an error");
  assert.equal(powerChainRange("upper", "13", "13", BRACKETED).incomplete, undefined);
  // An end already chosen is explained before the other end is chosen.
  assert.equal(msg("upper", "16", null), "Tooth 16 has a molar tube: chains run 15–25.");
  assert.equal(powerChainRange("upper", "16", null, BRACKETED).incomplete, undefined);
  assert.equal(msg("upper", null, "43"), "Tooth 43 is not on the upper arch.");
  assert.equal(msg("upper", "13", "13"), "Choose two different teeth: a chain joins at least two brackets.");
  assert.equal(msg("upper", "16", "13"), "Tooth 16 has a molar tube: chains run 15–25.");
  assert.equal(msg("lower", "43", "37"), "Tooth 37 has a molar tube: chains run 45–35.");
  assert.equal(msg("upper", "13", "33"), "Tooth 33 is not on the upper arch.");
  assert.equal(msg("lower", "13", "43"), "Tooth 13 is not on the lower arch.");
  // A missing bracket inside the span is never bridged; at an end it is not a bracket.
  const missing = BRACKETED.filter((fdi) => fdi !== "12");
  assert.equal(msg("upper", "13", "23", missing), "Tooth 12 has no bracket: a chain cannot bridge it.");
  assert.equal(msg("upper", "12", "21", missing), "Tooth 12 has no bracket: a chain cannot bridge it.");
  assert.ok(powerChainRange("upper", "11", "23", missing).ok, "a span that avoids the gap is fine");
});

test("one chain per arch: independent, changed in place, removed cleanly", () => {
  let chains = NO_POWER_CHAINS;
  const upper = { start: "13", end: "23", colour: "purple" };
  chains = setPowerChain(chains, "upper", upper);
  assert.deepEqual(chains, { upper });
  chains = setPowerChain(chains, "lower", { start: "43", end: "33", colour: "pink" });
  const both = chains;
  assert.equal(setPowerChain(both, "upper", { ...upper }), both, "unchanged result is the same object");
  chains = setPowerChain(chains, "upper", { start: "12", end: "22", colour: "purple" });
  assert.deepEqual(chains.lower, both.lower, "the other arch is untouched");
  assert.equal(chains.lower, both.lower);
  chains = setPowerChain(chains, "upper", { start: "12", end: "22", colour: "teal" });
  assert.equal(chains.upper.colour, "teal");
  chains = setPowerChain(chains, "upper", null);
  assert.deepEqual(chains, { lower: both.lower });
  assert.equal(setPowerChain(chains, "upper", null), chains);
  chains = setPowerChain(chains, "lower", null);
  assert.deepEqual(chains, {});
  assert.ok(samePowerChain(undefined, undefined));
  assert.ok(!samePowerChain(upper, undefined));
  assert.ok(samePowerChain(upper, { ...upper }));
});

test("labels read like the control's summary", () => {
  assert.equal(powerChainLabel("upper", span("upper", "13", "23"), "purple"), "Upper · 13–23 · 6 brackets · Purple");
  assert.equal(powerChainLabel("lower", span("lower", "33", "43"), "pink"), "Lower · 43–33 · 6 brackets · Pink");
  assert.equal(powerChainLabel("upper", span("upper", "11", "21"), "silver"), "Upper · 11–21 · 2 brackets · Silver grey");
  assert.deepEqual(O_TIE_COLOUR_ORDER, ["pearl", "silver", "blue", "teal", "purple", "pink", "red", "black"]);
});

// ------------------------------------------------------- ligature coverage

test("a chain covers its brackets without changing the stored ligatures", () => {
  // Blue O-ties on every bracket, stainless steel on the upper canines.
  const stored = Object.fromEntries(BRACKETED.map((fdi) => [fdi, { type: "o-tie", colour: "blue" }]));
  stored["13"] = STEEL_LIGATURE;
  stored["23"] = STEEL_LIGATURE;
  delete stored["44"]; // one bracket left without a ligature
  Object.freeze(stored);
  const snapshot = JSON.stringify(stored);

  const shown = (chains) => visibleLigatures(stored, powerChainLayout(chains, BRACKETED).covered);
  // No chain: exactly the stored assignments (same object, D6G unchanged).
  assert.equal(shown(NO_POWER_CHAINS), stored);

  // Purple 13–23: those six show the chain, nothing else changes.
  let chains = setPowerChain(NO_POWER_CHAINS, "upper", { start: "13", end: "23", colour: "purple" });
  let view = shown(chains);
  for (const fdi of span("upper", "13", "23")) assert.equal(view[fdi], undefined, `${fdi} is under the chain`);
  for (const fdi of ["15", "14", "24", "25", ...LOWER]) assert.deepEqual(view[fdi], stored[fdi]);

  // Shortened to 12–22: the canines' steel ligatures return.
  chains = setPowerChain(chains, "upper", { start: "12", end: "22", colour: "purple" });
  view = shown(chains);
  assert.deepEqual(view["13"], STEEL_LIGATURE);
  assert.deepEqual(view["23"], STEEL_LIGATURE);
  for (const fdi of ["12", "11", "21", "22"]) assert.equal(view[fdi], undefined);

  // A lower chain over the empty 44 leaves it empty once removed.
  chains = setPowerChain(chains, "lower", { start: "45", end: "43", colour: "pink" });
  view = shown(chains);
  for (const fdi of ["45", "44", "43"]) assert.equal(view[fdi], undefined);

  // Removed: everything as stored, the bracket that had none still has none.
  chains = setPowerChain(setPowerChain(chains, "upper", null), "lower", null);
  view = shown(chains);
  assert.deepEqual(view, stored);
  assert.equal(view["44"], undefined);
  assert.equal(JSON.stringify(stored), snapshot, "stored assignments never touched");

  // A chain over brackets with no ligatures returns the same (empty) map.
  const empty = visibleLigatures(NO_LIGATURES, powerChainLayout({ upper: { start: "15", end: "25", colour: "red" } }, BRACKETED).covered);
  assert.equal(empty, NO_LIGATURES);
});

test("layout: both arches, and a span that is no longer complete is not drawn", () => {
  const chains = { upper: { start: "23", end: "13", colour: "purple" }, lower: { start: "45", end: "43", colour: "pink" } };
  const layout = powerChainLayout(chains, BRACKETED);
  assert.deepEqual(layout.arches.upper, { teeth: ["13", "12", "11", "21", "22", "23"], colour: "purple" });
  assert.deepEqual(layout.arches.lower, { teeth: ["45", "44", "43"], colour: "pink" });
  assert.equal(layout.covered.size, 9);
  const without12 = powerChainLayout(chains, BRACKETED.filter((fdi) => fdi !== "12"));
  assert.equal(without12.arches.upper, undefined, "never bridges an absent bracket");
  assert.ok(!without12.covered.has("13"), "and covers nothing, so the ligatures show");
  assert.deepEqual(without12.arches.lower, layout.arches.lower);
});

test("Ligatures control: covered brackets leave individual and bulk editing", () => {
  const control = read("../src/LigatureSettings.tsx");
  assert.match(control, /covered = \[\]/);
  assert.match(control, /under the power chain/);
  const viewer = read("../src/ClinicalViewer.tsx");
  assert.match(viewer, /visibleLigatures\(ligatures, chainLayout\.covered\)/);
  assert.match(viewer, /ligatures=\{shownLigatures\}/);
  assert.match(viewer, /covered=\{coveredFdis\}/);
  assert.match(viewer, /<PowerChainSettings value=\{powerChains\} onChange=\{onPowerChainsChange\}/);
});

// ---------------------------------------------------------------- modules

const crossing = (extra = {}) => ({ y: 0, z: -4.8, slopeY: 0, slopeZ: 0, halfHeight: 1.36, halfDepth: 1.36, corner: 1.36, ...extra });
const CROSSINGS = {
  seated: { plus: crossing(), minus: crossing() },
  offset: { plus: crossing({ y: -3.3, z: -2.8, slopeY: -0.21, slopeZ: 0.09 }), minus: crossing({ y: 5.07, z: -8.99, slopeY: -0.46, slopeZ: 0.4 }) },
  rectangular: { plus: crossing({ halfHeight: 1.6, halfDepth: 2.1, corner: 0.2 }), minus: crossing({ halfHeight: 1.6, halfDepth: 2.1, corner: 0.2 }) },
  oneSided: { plus: crossing(), minus: null },
};

test("every module is a closed rim: seated in the undercut, clear of the hook, open to both sides alike", () => {
  for (const family of FAMILIES) {
    const path = POWER_CHAIN_PATHS[family];
    // The hook of a canine or premolar bracket stands facial to the rim, which
    // passes behind it: its back face there.
    const hookBack = family === "standard" ? null : Math.max(...bracketVertices(family).filter(([, y, z]) => y > 12.5 && z < 0).map((v) => v[2]));
    for (const mirrored of [false, true]) {
      for (const [name, crossings] of Object.entries(CROSSINGS)) {
        const label = `${family}${mirrored ? " mirrored" : ""} ${name}`;
        const module = buildPowerChainModule(family, mirrored, crossings);
        assert.equal(module.key, powerChainModuleKey(family, mirrored, crossings));
        assert.equal(module.positions.length / 3, MODULE.vertices, label);
        assert.equal(module.index.length / 3, MODULE.triangles, label);
        assert.ok(module.positions.every(Number.isFinite), label);
        const at = (station, j) => [0, 1, 2].map((k) => module.positions[(station * AROUND + j) * 3 + k]);
        for (const [run, sign] of [[0, 1], [STATIONS / 2, -1]]) {
          // Mid-run: the same seat as before, behind the wings and outside the
          // stem, with only its outer edge reaching further.
          const [facial, outer, lingual, inner] = [0, 4, 8, 12].map((j) => at(run, j));
          assert.ok(Math.abs((facial[2] + lingual[2]) / 2 - path.depth) < 0.02, `${label}: seat depth`);
          assert.ok(Math.abs(sign * inner[1] - (path.top - POWER_CHAIN_RIM.run.inner)) < 0.05, `${label}: seat beside the stem`);
          assert.ok(Math.abs(sign * outer[1] - (path.top + POWER_CHAIN_RIM.flange.middle)) < 0.05, `${label}: rim`);
        }
        for (const side of ["plus", "minus"]) {
          const { gingival, occlusal } = module.openings[side];
          assert.equal(Math.abs(gingival - occlusal), 38, label);
          const [high, low] = [at(gingival, 4), at(occlusal, 4)];
          assert.ok(high[1] > 0 && low[1] < 0, `${label} ${side}: from the gingival to the occlusal corner`);
          assert.ok([high, low].every((v) => (side === "plus") === v[0] > 0), `${label} ${side}: on its own side`);
        }
        if (hookBack !== null) {
          for (let k = 0; k < module.positions.length; k += 3) {
            if (module.positions[k + 1] > 12.2) assert.ok(module.positions[k + 2] > hookBack + 0.6, `${label}: behind the hook`);
          }
        }
      }
    }
  }
  // Where it is seated the strand is no thicker than an O-tie's.
  for (const part of ["run", "side"]) {
    assert.ok(POWER_CHAIN_RIM[part].depth < O_TIE_SECTION[part].depth);
    assert.ok(POWER_CHAIN_RIM[part].inner < O_TIE_SECTION[part].width);
  }
});

test("V1-02a: the rim shows all round the tie wings and leaves the bracket's face open", () => {
  for (const family of FAMILIES) {
    const wings = wingTips(family);
    for (const [name, crossings] of Object.entries(CROSSINGS)) {
      const { positions } = buildPowerChainModule(family, false, crossings);
      const outline = Array.from({ length: STATIONS }, (_, i) => [positions[(i * AROUND + 4) * 3], positions[(i * AROUND + 4) * 3 + 1]]);
      const beyond = (x, y) => Math.max(Math.abs(x) - wings.side, y > 0 ? y - wings.top : wings.bottom - y);
      for (const [x, y] of outline) assert.ok(beyond(x, y) > 0.9, `${family} ${name}: rim visible at (${x.toFixed(1)}, ${y.toFixed(1)}), ${beyond(x, y).toFixed(2)}`);
      // A tenth of the bracket's height above and below it (D6H and BFP-2: 1.1 units).
      for (const station of [0, STATIONS / 2]) assert.ok(beyond(...outline[station]) >= 0.13 * wings.top, `${family} ${name}: ${beyond(...outline[station]).toFixed(2)}`);
      // Nothing of the chain lies in front of the wings or the slot between them.
      for (let k = 0; k < positions.length; k += 3) {
        const [x, y, z] = [positions[k], positions[k + 1], positions[k + 2]];
        if (Math.abs(x) < wings.side && y < wings.top && y > wings.bottom) assert.ok(z > -4.6, `${family} ${name}: (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}) in front of the bracket`);
      }
    }
  }
});

test("a module's side passes facial to the wire at its crossing", () => {
  for (const family of FAMILIES) {
    for (const [name, crossings] of Object.entries(CROSSINGS)) {
      const { positions, openings } = buildPowerChainModule(family, false, crossings);
      for (const side of ["plus", "minus"]) {
        const c = crossings[side];
        if (!c) continue;
        const { gingival, occlusal } = openings[side];
        let checked = 0;
        for (let i = Math.min(gingival, occlusal); i <= Math.max(gingival, occlusal); i++) {
          for (let j = 0; j < AROUND; j++) {
            const [x, y, z] = [0, 1, 2].map((k) => positions[(i * AROUND + j) * 3 + k]);
            const dx = x - POWER_CHAIN_PATHS[family].side * Math.sign(x);
            const off = Math.abs(y - c.y - c.slopeY * dx);
            if (off > c.halfHeight) continue;
            checked++;
            // The wire's own half-depth at this height: less toward a rounded edge.
            const round = Math.max(0, off - (c.halfHeight - c.corner));
            const wire = c.halfDepth - c.corner + Math.sqrt(c.corner ** 2 - round ** 2);
            assert.ok(c.z + c.slopeZ * dx - z >= wire - 0.02, `${family} ${name} ${side}: z ${z.toFixed(2)} at y ${y.toFixed(1)}, wire ${c.z.toFixed(2)}`);
          }
        }
        assert.ok(checked >= AROUND, `${family} ${name} ${side}: over the wire`);
      }
    }
  }
});

// ------------------------------------------------------- assembled chains

test("N brackets give N modules and N−1 bridges in one closed, continuous body per arch", () => {
  for (const caseId of [0, 1]) {
    for (const [arch, a, b] of [["upper", "11", "21"], ["upper", "13", "23"], ["upper", "15", "13"], ["upper", "15", "25"],
      ["lower", "43", "33"], ["lower", "45", "43"], ["lower", "45", "35"]]) {
      const teeth = span(arch, a, b);
      const { geometry, links } = assemble(caseArch(caseId, arch), teeth);
      const label = `case ${caseId} ${a}–${b}`;
      assert.equal(links.length, teeth.length, label);
      const stats = meshStats(geometry);
      const n = teeth.length;
      assert.equal(stats.vertices, n * MODULE.vertices + (n - 1) * BRIDGE.vertices, label);
      assert.equal(stats.triangles, n * MODULE.triangles + (n - 1) * (BRIDGE.triangles - 2 * MODULE.opened), label);
      assert.equal(stats.components, 1, `${label}: rims and ribbons are one body`);
      assert.ok(stats.closed, `${label}: watertight`);
      // Of some 40,000 faces: one on the hidden side of 41–31 in case 0.
      assert.ok(stats.folds <= 1, `${label}: ${stats.folds} folded faces`);
      assert.ok(stats.finite, label);
      assert.ok(stats.unitNormals, label);
      assert.ok(geometry.boundingSphere.radius > 0 && Number.isFinite(geometry.boundingSphere.radius));
      geometry.dispose();
    }
  }
});

// The front-view outline of a bridge: its upper and lower edge at each ring, in
// the frame of the bracket it leaves, with the opening it starts from.
const edges = (vertices, ring) => {
  const points = vertices.slice(ring * BRIDGE.around, (ring + 1) * BRIDGE.around);
  return { points, width: Math.max(...points.map((v) => Math.max(...points.map((w) => v.distanceTo(w))))) / SCALE };
};

test("V1-02a: broad shoulders flow from the rim's corners into one flat waist, with no neck or step", () => {
  const { wide, tight, thickness } = POWER_CHAIN_RIBBON;
  for (const caseId of [0, 1]) for (const arch of ["upper", "lower"]) {
    const { geometry, links } = assemble(caseArch(caseId, arch), POWER_CHAIN_SEQUENCE[arch]);
    for (let i = 1; i < links.length; i++) {
      const label = `case ${caseId} ${links[i - 1].fdi}–${links[i].fdi}`;
      const verts = partVertices(geometry, links, links.length + i - 1);
      const width = Array.from({ length: BRIDGE.rings }, (_, ring) => edges(verts, ring).width);
      const middle = (BRIDGE.rings - 1) / 2;
      assert.ok(width[middle] >= 2 * wide.halfWidth * 0.98 && width[middle] <= 2 * tight.halfWidth * 1.05, `${label}: waist ${width[middle].toFixed(1)}`);
      for (const [end, link] of [[0, links[i - 1]], [BRIDGE.rings - 1, links[i]]]) {
        const rim = 2 * (POWER_CHAIN_PATHS[familyOf(link.fdi)].top + POWER_CHAIN_RIM.flange.middle);
        const step = Math.sign(middle - end);
        // Its first ring past the rim is still most of the rim's full height.
        assert.ok(width[end] > 0.7 * rim, `${label}: shoulder ${width[end].toFixed(1)} of ${rim.toFixed(1)}`);
        assert.ok(width[middle] < 0.45 * rim, `${label}: a distinct waist`);
        for (let ring = end; ring !== middle; ring += step) {
          assert.ok(width[ring + step] <= width[ring] * 1.005, `${label}: widens at ring ${ring + step}`);
          assert.ok(width[ring] - width[ring + step] < 0.2 * width[ring], `${label}: steps at ring ${ring + step}`);
        }
      }
      // Flat at the waist: far wider than thick.
      const ring = edges(verts, middle).points;
      const facialToLingual = ring[19].distanceTo(ring[65]) / SCALE;
      assert.ok(Math.abs(facialToLingual - 2 * thickness) < 0.05, `${label}: ${facialToLingual.toFixed(2)} thick`);
      assert.ok(width[middle] > 4 * facialToLingual, `${label}: a ribbon, not a cord`);
    }
    geometry.dispose();
  }
});

for (const caseId of [0, 1]) test(`case ${caseId}: ribbons stay clear of the wire and off the bracket faces`, () => {
  for (const size of ["016", "019x025"]) for (const arch of ["upper", "lower"]) {
    const { geometry, links, curve, halfDepth } = assemble(caseArch(caseId, arch, { size }), POWER_CHAIN_SEQUENCE[arch]);
    const dense = curve.getSpacedPoints(2400);
    for (let i = 1; i < links.length; i++) {
      const label = `case ${caseId} ${size} ${links[i - 1].fdi}–${links[i].fdi}`;
      const verts = partVertices(geometry, links, links.length + i - 1);
      // The vertices that face the wire, and halfway from each to the next ring.
      for (let ring = 0; ring < BRIDGE.rings; ring++) for (let m = 46; m < 85; m += 2) {
        const v = verts[ring * BRIDGE.around + m];
        const next = verts[Math.min(BRIDGE.rings - 1, ring + 1) * BRIDGE.around + m];
        for (const p of [v, v.clone().lerp(next, 0.5)]) {
          let best = Infinity;
          for (const q of dense) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (d < best) best = d; }
          assert.ok(Math.sqrt(best) >= halfDepth, `${label}: ribbon ${((Math.sqrt(best) - halfDepth) / SCALE).toFixed(2)} units from the wire at ring ${ring}`);
        }
      }
      for (const link of [links[i - 1], links[i]]) {
        const wings = wingTips(familyOf(link.fdi));
        const toLocal = link.matrix.clone().invert();
        for (const v of verts) {
          const p = v.clone().applyMatrix4(toLocal);
          assert.ok(Math.abs(p.x) > wings.side || p.y > wings.top || p.y < wings.bottom || p.z > -4.6, `${label}: over the face of ${link.fdi} (${p.toArray().map((n) => n.toFixed(1))})`);
        }
      }
    }
    geometry.dispose();
  }
});

test("rims stay clear of the wire, also where it turns away just past the end of a chain", () => {
  for (const caseId of [0, 1]) for (const size of ["016", "019x025"]) for (const [arch, a, b] of [["upper", "13", "23"], ["lower", "43", "33"], ["lower", "42", "32"]]) {
    const { geometry, links, curve, halfDepth } = assemble(caseArch(caseId, arch, { size }), span(arch, a, b));
    const dense = curve.getSpacedPoints(2400);
    const used = new Set(geometry.getIndex().array);
    for (const [i, link] of links.entries()) {
      const anchor = curve.getPoint(link.wireT);
      const near = dense.filter((q) => q.distanceTo(anchor) < 26 * SCALE);
      partVertices(geometry, links, i).forEach((v, k) => {
        if (!used.has(i * MODULE.vertices + k)) return;
        const gap = Math.min(...near.map((q) => q.distanceTo(v))) - halfDepth;
        assert.ok(gap >= 0.05 * SCALE, `case ${caseId} ${size} ${a}–${b}: rim of ${link.fdi} ${(gap / SCALE).toFixed(2)} units from the wire, station ${Math.floor(k / AROUND)}`);
      });
    }
    geometry.dispose();
  }
});

test("terminal modules finish the chain: no bridge past either end", () => {
  const { geometry, links } = assemble(caseArch(1, "upper"), span("upper", "13", "23"));
  assert.equal(links[0].linked, false);
  assert.ok(links.slice(1).every((l) => l.linked));
  const { components, closed } = meshStats(geometry);
  assert.equal(components, 1);
  assert.ok(closed, "both ends are finished rims");
  geometry.dispose();
});

test("a hidden tooth inside the span leaves no floating connector", () => {
  const teeth = span("upper", "13", "23");
  const { geometry, links } = assemble(caseArch(1, "upper"), teeth, ["11"]);
  assert.deepEqual(links.map((l) => l.fdi), ["13", "12", "21", "22", "23"]);
  assert.deepEqual(links.map((l) => l.linked), [false, true, false, true, true]);
  const stats = meshStats(geometry);
  assert.equal(stats.components, 2, "13–12 and 21–23, nothing across 11");
  assert.ok(stats.closed, "the rims beside the gap are whole");
  geometry.dispose();
});

test("modules follow their brackets: translate, rotate and reset", () => {
  const teeth = span("upper", "13", "23");
  const base = assemble(caseArch(1, "upper"), teeth);
  const move = (m) => m.premultiply(new Matrix4().makeTranslation(0.6, -0.3, 0.2));
  const turn = (m) => {
    const p = new Vector3().setFromMatrixPosition(m);
    m.premultiply(new Matrix4().makeTranslation(-p.x, -p.y, -p.z))
      .premultiply(new Matrix4().makeRotationAxis(new Vector3(0.2, 1, 0.1).normalize(), 0.25))
      .premultiply(new Matrix4().makeTranslation(p.x, p.y, p.z));
  };
  for (const [name, edit] of [["translated", move], ["rotated", turn]]) {
    const edited = assemble(caseArch(1, "upper", { edit: { "12": edit } }), teeth);
    const i = teeth.indexOf("12");
    const link = edited.links[i];
    // The 12 module is its local ring placed by the bracket's new matrix.
    const verts = partVertices(edited.geometry, edited.links, i);
    const local = link.module.positions;
    for (let k = 0; k < verts.length; k += 97) {
      const expected = new Vector3(local[k * 3], local[k * 3 + 1], local[k * 3 + 2]).applyMatrix4(link.matrix);
      assert.ok(verts[k].distanceTo(expected) < 1e-4, `${name}: module on its bracket`);
    }
    // Its ribbons still leave its rim, and the chain stays one body.
    const stats = meshStats(edited.geometry);
    assert.equal(stats.components, 1, name);
    assert.ok(stats.finite && stats.closed, name);
    assert.equal(stats.folds, 0, `${name}: no folded surface`);
    edited.geometry.dispose();
  }
  // Reset: the original poses give the original geometry, bit for bit.
  const again = assemble(caseArch(1, "upper"), teeth);
  assert.deepEqual(Array.from(again.geometry.getAttribute("position").array), Array.from(base.geometry.getAttribute("position").array));
  base.geometry.dispose();
  again.geometry.dispose();
});

test("dragging a tooth inside a chain rebuilds only the bridges it reaches, bit-identical to a fresh build", () => {
  const teeth = span("upper", "15", "25");
  const cache = new Map();
  const rest = caseArch(1, "upper");
  const before = assemble(rest, teeth);
  buildPowerChainGeometry(before.links, before.curve, before.halfDepth, cache).dispose();
  assert.equal(cache.size, 9, "one cached bridge per connection");
  const parts = new Set(cache.values());
  const move = (m) => m.premultiply(new Matrix4().makeTranslation(0.4, 0.2, -0.1));
  // The viewer sizes the wire from the rest anchors, so a drag keeps the section.
  const after = assemble({ ...caseArch(1, "upper", { edit: { "11": move } }), section: rest.section }, teeth);
  const cached = buildPowerChainGeometry(after.links, after.curve, after.halfDepth, cache);
  assert.deepEqual(Array.from(cached.getAttribute("position").array), Array.from(after.geometry.getAttribute("position").array));
  assert.deepEqual(Array.from(cached.getAttribute("normal").array), Array.from(after.geometry.getAttribute("normal").array));
  // 15-14 ... 24-25: the moved 11 reaches its own bridges, the wire spans next
  // to them and (through their modules) the next legs, never the chain's ends.
  const reused = [...cache.values()].map((part) => parts.has(part));
  assert.equal(cache.size, 9, "the cache holds only the current chain");
  assert.ok(reused[0] && reused[8], "bridges far from the moved tooth are reused");
  assert.ok(reused.filter((r) => !r).length <= 7, `bridges rebuilt for one moved tooth: ${reused.filter((r) => !r).length}`);
  // Unchanged poses reuse every bridge.
  const kept = new Set(cache.values());
  buildPowerChainGeometry(after.links, after.curve, after.halfDepth, cache).dispose();
  assert.ok([...cache.values()].every((part) => kept.has(part)));
  [before.geometry, after.geometry, cached].forEach((g) => g.dispose());
});

test("wire size and material: rectangular wires keep the bridge facial, gauge changes rebuild", () => {
  const teeth = span("lower", "43", "33");
  const round = assemble(caseArch(0, "lower", { size: "016" }), teeth);
  const rect = assemble(caseArch(0, "lower", { size: "019x025" }), teeth);
  assert.notDeepEqual(round.links.map((l) => l.module.key), rect.links.map((l) => l.module.key), "the wire section enters the module key");
  assert.equal(meshStats(rect.geometry).components, 1);
  round.geometry.dispose();
  rect.geometry.dispose();
});

// ------------------------------------------------------------- viewer wiring

test("viewer: one never-picked mesh per arch, rebuilt only on real change, disposed", () => {
  const viewer = read("../src/ClinicalViewer.tsx");
  assert.match(viewer, /mesh\.name = "BM_PowerChain_" \+ arch/);
  assert.match(viewer, /function makeChain[\s\S]{0,400}mesh\.raycast = \(\) => \{\}/, "never intercepts picking");
  assert.match(viewer, /chainMesh\.visible = brackets;/, "hidden with the brackets, independent of the wire and gums");
  assert.match(viewer, /chainMesh\.material = tieMaterial\(\{ type: "o-tie", colour: chain\.colour \}\)/, "colour is a material swap");
  assert.match(viewer, /build\.range === range && build\.pathKey === key &&\s*links\.every\(\(item, i\) => build\.poses\[i\]\.equals\(item\.model\.matrix\)\)\) continue;/,
    "no rebuild while idle, orbiting or changing colour");
  assert.match(viewer, /chainMesh\.geometry\.dispose\(\);\s*chainMesh\.geometry = next;/);
  assert.match(viewer, /setup\.chains\.upper\.geometry\.dispose\(\);\s*setup\.chains\.lower\.geometry\.dispose\(\);/);
  assert.match(viewer, /function releaseChain[\s\S]{0,300}geometry\.dispose\(\)/);
  // The approved O-tie and steel paths are not reached through the chain.
  assert.doesNotMatch(read("../src/powerChains.ts"), /renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|envMap/);
});

test("control: arch, ends, colour, apply/update, remove, honest note", () => {
  const control = read("../src/PowerChainSettings.tsx");
  for (const text of ["Power chain arch", "tooth of the ${archName} chain", "\"First\" : \"Last\"", "Colour of the", "Apply", "Update", "Remove"]) {
    assert.ok(control.includes(text), text);
  }
  // Said once for every appliance, on the Clinical Disclaimer page.
  assert.match(read("../src/App.tsx"), /Ligatures, chains, springs and elastics imply no force, activation, wear or outcome\./);
  assert.match(control, /useViewerPopover\(/);
  assert.match(control, /role="status"/);
  for (const colour of O_TIE_COLOUR_ORDER) assert.ok(O_TIE_COLOURS[colour].label);
});
