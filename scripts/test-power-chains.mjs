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
  STEEL_LIGATURE,
  findOTieWireCrossings,
  oTieWireSection,
} from "../src/oTies.ts";
import {
  NO_POWER_CHAINS,
  POWER_CHAIN_ARCHES,
  POWER_CHAIN_BRIDGE,
  POWER_CHAIN_PATHS,
  POWER_CHAIN_SECTION,
  POWER_CHAIN_SEQUENCE,
  archPosition,
  buildPowerChainGeometry,
  buildPowerChainModule,
  legDepthAt,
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
// Geometry sizes (powerChains.ts): module 160 x 14 ring, bridge 44 x 28.
const MODULE = { vertices: 160 * 14, triangles: 160 * 14 * 2 };
const BRIDGE = { vertices: 44 * 28, triangles: 43 * 28 * 2 };
// Frozen GLB hooks (canine and premolar) start at local y 13.5 (D6H GLB scan).
const HOOK_BASE_Y = 13.5;

function meshStats(geometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex().array;
  const parent = Array.from({ length: position.count }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) parent[find(index[t + k])] = find(index[t + (k + 1) % 3]);
  }
  let finite = true;
  let unitNormals = true;
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 3; k++) if (!Number.isFinite(position.getComponent(i, k))) finite = false;
    if (Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) > 1e-3) unitNormals = false;
  }
  const p = (i) => new Vector3().fromBufferAttribute(position, i);
  const agree = { good: 0, total: 0 };
  for (let t = 0; t < index.length; t += 3) {
    const n = new Vector3().crossVectors(p(index[t + 1]).sub(p(index[t])), p(index[t + 2]).sub(p(index[t])));
    if (n.lengthSq() < 1e-14) continue;
    agree.total++;
    if (n.dot(new Vector3().fromBufferAttribute(normal, index[t])) > 0) agree.good++;
  }
  return {
    vertices: position.count, triangles: index.length / 3,
    components: new Set(Array.from({ length: position.count }, (_, i) => find(i))).size,
    finite, unitNormals, normalAgreement: agree.good / agree.total,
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

// Distance from a local point to a leg centreline, in the leg's (y, z) plane.
function legDistance(leg, p) {
  let best = Infinity;
  for (let i = 1; i < leg.ys.length; i++) {
    const ay = leg.ys[i - 1], az = leg.zs[i - 1], by = leg.ys[i], bz = leg.zs[i];
    const dy = by - ay, dz = bz - az;
    const f = Math.min(1, Math.max(0, ((p.y - ay) * dy + (p.z - az) * dz) / (dy * dy + dz * dz)));
    best = Math.min(best, Math.hypot(p.y - ay - f * dy, p.z - az - f * dz));
  }
  return best;
}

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

test("every module is a closed ring of consistent orientation, legs at both planes", () => {
  for (const family of FAMILIES) {
    for (const mirrored of [false, true]) {
      for (const [name, crossings] of Object.entries(CROSSINGS)) {
        const label = `${family}${mirrored ? " mirrored" : ""} ${name}`;
        const module = buildPowerChainModule(family, mirrored, crossings);
        assert.equal(module.key, powerChainModuleKey(family, mirrored, crossings));
        assert.equal(module.positions.length / 3, MODULE.vertices, label);
        assert.equal(module.index.length / 3, MODULE.triangles, label);
        assert.ok(module.positions.every(Number.isFinite), label);
        const { side } = POWER_CHAIN_PATHS[family];
        assert.equal(module.legs.plus.x, side);
        assert.equal(module.legs.minus.x, -side);
        for (const leg of [module.legs.plus, module.legs.minus]) {
          assert.ok(leg.ys.length > 10, `${label}: leg sampled`);
          assert.ok(leg.ys.every((y, i) => i === 0 || y > leg.ys[i - 1]), `${label}: leg ascending`);
          assert.ok(leg.ys[leg.ys.length - 1] - leg.ys[0] > 9, `${label}: leg spans the slot`);
        }
        for (const side of ["plus", "minus"]) {
          const c = crossings[side]; // crossings and legs are both in the actual frame
          const leg = module.legs[side];
          if (c) assert.ok(leg.ys[0] < c.y - 2 && leg.ys[leg.ys.length - 1] > c.y + 2, `${label} ${side}: leg spans its wire crossing`);
        }
        // Hook clearance: the ring stays below the frozen hooks' base.
        let top = -Infinity;
        for (let k = 1; k < module.positions.length; k += 3) top = Math.max(top, module.positions[k]);
        if (family !== "standard") assert.ok(top < HOOK_BASE_Y, `${label}: top ${top.toFixed(2)} clears the hook`);
      }
    }
  }
  // The chain strand is no thicker than an O-tie and its seat no wider.
  for (const family of FAMILIES) {
    assert.ok(POWER_CHAIN_PATHS[family].side <= O_TIE_PATHS[family].side + 0.5);
    assert.ok(POWER_CHAIN_PATHS[family].top <= O_TIE_PATHS[family].top + 0.5);
  }
  assert.ok(POWER_CHAIN_SECTION.side.depth > POWER_CHAIN_BRIDGE.thickness, "the band is thinner than the leg it leaves");
  assert.ok(POWER_CHAIN_BRIDGE.waistHalfWidth < POWER_CHAIN_BRIDGE.rootHalfWidth, "bridge narrows");
});

test("a module's leg passes facial to the wire at its crossing", () => {
  for (const family of FAMILIES) {
    for (const [name, crossings] of Object.entries(CROSSINGS)) {
      const module = buildPowerChainModule(family, false, crossings);
      for (const side of ["plus", "minus"]) {
        const c = crossings[side];
        if (!c) continue;
        const z = legDepthAt(module.legs[side], c.y);
        assert.ok(c.z - z >= c.halfDepth + POWER_CHAIN_SECTION.side.depth - 0.05,
          `${family} ${name} ${side}: leg z ${z.toFixed(2)} vs wire ${c.z.toFixed(2)}`);
      }
    }
  }
});

// ------------------------------------------------------- assembled chains

test("N brackets give N modules and N−1 bridges, one valid mesh per arch", () => {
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
      assert.equal(stats.triangles, n * MODULE.triangles + (n - 1) * BRIDGE.triangles, label);
      assert.equal(stats.components, 2 * n - 1, `${label}: ${n} modules + ${n - 1} bridges`);
      assert.ok(stats.finite, label);
      assert.ok(stats.unitNormals, label);
      assert.ok(stats.normalAgreement > 0.97, `${label}: normals ${stats.normalAgreement.toFixed(3)}`);
      assert.ok(geometry.boundingSphere.radius > 0 && Number.isFinite(geometry.boundingSphere.radius));
      geometry.dispose();
    }
  }
});

test("bridges: rooted inside the facing legs, narrow at the waist, facial to the wire", () => {
  for (const caseId of [0, 1]) {
    for (const size of ["016", "019x025"]) {
      for (const arch of ["upper", "lower"]) {
        const teeth = POWER_CHAIN_SEQUENCE[arch];
        const built = assemble(caseArch(caseId, arch, { size }), teeth);
        const { geometry, links, curve, halfDepth } = built;
        const dense = curve.getSpacedPoints(4000);
        for (let i = 1; i < links.length; i++) {
          const label = `case ${caseId} ${size} ${links[i - 1].fdi}–${links[i].fdi}`;
          const verts = partVertices(geometry, links, links.length + i - 1);
          // End rings lie inside the facing leg tubes (no open seam shows).
          for (const [ring, link, other] of [[verts.slice(0, 28), links[i - 1], links[i]], [verts.slice(-28), links[i], links[i - 1]]]) {
            const toLocal = link.matrix.clone().invert();
            const neighbour = curve.getPoint(other.wireT).applyMatrix4(toLocal);
            const leg = neighbour.x >= 0 ? link.module.legs.plus : link.module.legs.minus;
            for (const v of ring) {
              const p = v.clone().applyMatrix4(toLocal);
              // BFP-2: the band wraps the leg, so it starts past the crest, inside the leg's own section.
              const { depth, width } = POWER_CHAIN_SECTION.side;
              assert.ok(Math.abs(Math.abs(p.x - leg.x) - POWER_CHAIN_BRIDGE.wrap) < 0.05 && Math.abs(p.x) < Math.abs(leg.x), `${label}: root on the leg's bracket side (${p.x.toFixed(2)} vs ${leg.x})`);
              assert.ok(Math.hypot((p.x - leg.x) / width, legDistance(leg, p) / depth) <= 1.01, `${label}: root inside the leg (${legDistance(leg, p).toFixed(3)})`);
              assert.ok(p.y >= leg.ys[0] && p.y <= leg.ys[leg.ys.length - 1], `${label}: root within the leg`);
            }
          }
          // Mid-span: narrower than the root, and clear of the wire.
          const width = (ring) => Math.max(...ring.map((v) => Math.max(...ring.map((w) => v.distanceTo(w)))));
          const mid = verts.slice(22 * 28, 23 * 28);
          assert.ok(width(mid) < 0.6 * width(verts.slice(0, 28)), `${label}: waist narrower than root`);
          for (const v of verts.slice(10 * 28, 34 * 28)) {
            let best = Infinity;
            for (const q of dense) best = Math.min(best, q.distanceToSquared(v));
            assert.ok(Math.sqrt(best) >= halfDepth * 0.98, `${label}: bridge clear of the wire`);
          }
        }
        geometry.dispose();
      }
    }
  }
});

test("BFP-2: each bridge is one moulded band, narrowing and thinning steadily over its own half of the span", () => {
  const tapers = [];
  for (const caseId of [0, 1]) for (const arch of ["upper", "lower"]) {
    const { geometry, links } = assemble(caseArch(caseId, arch), POWER_CHAIN_SEQUENCE[arch]);
    for (let i = 1; i < links.length; i++) {
      const label = `case ${caseId} ${links[i - 1].fdi}–${links[i].fdi}`;
      const verts = partVertices(geometry, links, links.length + i - 1);
      // Per station: the two edges, the facial and the lingual face.
      const rings = Array.from({ length: 44 }, (_, k) => [0, 14, 7, 21].map((j) => verts[k * 28 + j]));
      const width = rings.map(([upper, lower]) => upper.distanceTo(lower) / SCALE);
      const thickness = rings.map((ring) => ring[2].distanceTo(ring[3]) / SCALE);
      const along = [0];
      for (let k = 1; k < 44; k++) along.push(along[k - 1] + rings[k][2].distanceTo(rings[k - 1][2]) / SCALE);
      const waist = width.indexOf(Math.min(...width));
      for (const side of [1, -1]) {
        // From just past the leg's crest to the waist: never wider, never
        // thicker, and no sudden step (a collar or a tube would show one).
        const end = side > 0 ? 0 : 43;
        for (let k = end; k !== waist; k += side) {
          const [here, next] = [k, k + side];
          if (Math.abs(along[here] - along[end]) < 2 * POWER_CHAIN_BRIDGE.wrap) continue;
          assert.ok(width[next] <= width[here] * 1.02, `${label}: width rises at station ${next}`);
          assert.ok(thickness[next] <= thickness[here] * 1.04, `${label}: thickness rises at station ${next}`);
          assert.ok(width[here] - width[next] < 0.2 * width[here], `${label}: width steps at station ${next}`);
        }
      }
      // How far from the waist it is already a fifth wider: the open span decides.
      const wide = width.findIndex((v) => v < 1.2 * width[waist]);
      tapers.push([along[43], along[waist] - along[wide]]);
      assert.ok(width[waist] < 0.85 * width[0], `${label}: still shows a waist`);
    }
    geometry.dispose();
  }
  // Span-sensitive: the straight-looking middle never grows into a long tube.
  for (const [length, middle] of tapers) assert.ok(2 * middle < 0.62 * length, `middle ${(2 * middle).toFixed(1)} of ${length.toFixed(1)}`);
});

test("terminal modules finish the chain: no bridge past either end", () => {
  const { geometry, links } = assemble(caseArch(1, "upper"), span("upper", "13", "23"));
  assert.equal(links[0].linked, false);
  assert.ok(links.slice(1).every((l) => l.linked));
  assert.equal(meshStats(geometry).components, 11);
  geometry.dispose();
});

test("a hidden tooth inside the span leaves no floating connector", () => {
  const teeth = span("upper", "13", "23");
  const { geometry, links } = assemble(caseArch(1, "upper"), teeth, ["11"]);
  assert.deepEqual(links.map((l) => l.fdi), ["13", "12", "21", "22", "23"]);
  assert.deepEqual(links.map((l) => l.linked), [false, true, false, true, true]);
  const stats = meshStats(geometry);
  assert.equal(stats.components, 5 + 3, "five modules, three bridges, nothing across 11");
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
    // Its bridges still start inside its legs, and the chain stays one piece per part.
    const stats = meshStats(edited.geometry);
    assert.equal(stats.components, 11, name);
    assert.ok(stats.finite && stats.normalAgreement > 0.97, name);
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
  assert.equal(meshStats(rect.geometry).components, 11);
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
  for (const text of ["Power chain arch", "tooth of the ${archName} chain", "\"First\" : \"Last\"", "Colour of the", "Apply", "Update", "Remove",
    "Illustrative short-link chain · no force or activation implied"]) {
    assert.ok(control.includes(text), text);
  }
  assert.match(control, /useViewerPopover\(/);
  assert.match(control, /role="status"/);
  for (const colour of O_TIE_COLOUR_ORDER) assert.ok(O_TIE_COLOURS[colour].label);
});
