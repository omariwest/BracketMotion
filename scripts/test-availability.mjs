// V1-02: which springs, chains and elastics can be drawn in an arrangement, and
// what is said where one cannot, on both prepared cases' crowns and the live
// viewer's own bracket poses.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-availability.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Quaternion, Vector3 } from "three";
import { ARCHWIRE_SIZE_ORDER, archwireCurve, archwireReferenceRadius, archwireSeat, archwireSection } from "../src/archwire.ts";
import { BITE_TOUCH, CROWN_LIMIT, CrownSolid, biteHinge, biteOpening, checkPart } from "../src/biteRaisers.ts";
import { COIL_SPRING_INTERVALS, attachmentSurfacePoints, buildCoilSpringGeometry, coilSpringDimensions, planCoilSpring, wireEnvelopeRadius } from "../src/coilSprings.ts";
import { INTERARCH_ELASTIC_ENDS, elasticAvailability, elasticSuspects } from "../src/interarchElastics.ts";
import { findOTieWireCrossings, oTieWireSection } from "../src/oTies.ts";
import { POWER_CHAIN_SEQUENCE, buildPowerChainGeometry, buildPowerChainModule, chainIntervalKey, chainIntervals, powerChainCrossingPlanes } from "../src/powerChains.ts";
import { canApply, spanAvailability, spanClear } from "../src/viewerStatus.ts";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const POSES = JSON.parse(read("./test-interarch-elastics.poses.json"));

function loadGlb(path) {
  const buf = fs.readFileSync(new URL(path, import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = 20 + jsonLen + 8;
  const view = (i) => {
    const acc = json.accessors[i];
    const bv = json.bufferViews[acc.bufferView];
    const off = bin + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const [Type, size] = acc.componentType === 5126 ? [Float32Array, 12] : acc.componentType === 5125 ? [Uint32Array, 4] : [Uint16Array, 2];
    return new Type(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size));
  };
  const meshes = new Map(); // positions in the file's scene frame
  const visit = (i, parent) => {
    const node = json.nodes[i];
    const own = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(new Vector3(...(node.translation ?? [0, 0, 0])),
      new Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new Vector3(...(node.scale ?? [1, 1, 1])));
    const world = parent.clone().multiply(own);
    if (node.mesh !== undefined) {
      const [prim] = json.meshes[node.mesh].primitives;
      const positions = view(prim.attributes.POSITION);
      const p = new Vector3();
      for (let k = 0; k < positions.length; k += 3) p.fromArray(positions, k).applyMatrix4(world).toArray(positions, k);
      meshes.set(node.name, { positions, index: view(prim.indices) });
    }
    (node.children ?? []).forEach((child) => visit(child, world));
  };
  json.scenes[json.scene ?? 0].nodes.forEach((i) => visit(i, new Matrix4()));
  return meshes;
}
const FILES = {
  standard: "BracketMotion_Twin_Standard_D2R2", canineR: "Canine_Right", canineL: "Canine_Left",
  premolarR: "Premolar_Right", premolarL: "Premolar_Left",
};
const outlines = Object.fromEntries(Object.entries(FILES).map(([key, file]) => {
  const { positions, index } = [...loadGlb(`../public/appliances/${file}.glb`).values()][0];
  return [key, attachmentSurfacePoints(positions, index)];
}));
const QUADRANT = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const familyOf = (fdi) => (fdi[1] <= "2" ? "standard" : fdi[1] === "3" ? "canine" : fdi[1] <= "5" ? "premolar" : "molar");
const ORDER = Object.fromEntries([["upper", "1", "2"], ["lower", "4", "3"]].map(([arch, right, left]) =>
  [arch, [7, 6, 5, 4, 3, 2, 1].map((d) => right + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => left + d))]));
const archOf = (fdi) => (fdi[0] <= "2" ? "upper" : "lower");
const finish = (job) => { let step = job.next(); while (!step.done) step = job.next(); return step.value; };

const CROWNS = Object.fromEntries(["0", "1"].map((c) => {
  const meshes = loadGlb(`../public/appliance-preview/case${c}.glb`);
  return [c, Object.fromEntries(Object.keys(POSES["case" + c]).map((fdi) => {
    const { positions, index } = meshes.get(`${QUADRANT[fdi[0]]}-${TOOTH[fdi[1]]}`);
    return [fdi, new CrownSolid(positions, index)];
  }))];
}));

// One arch of a prepared case as the viewer looks at it; `move` shifts teeth.
function arrangement(c, arch, size = "016", move = {}) {
  const at = Object.fromEntries(Object.entries(POSES["case" + c]).map(([fdi, m]) => {
    const crown = new Matrix4().makeTranslation(...(move[fdi] ?? [0, 0, 0]));
    return [fdi, { crown, bracket: crown.clone().multiply(new Matrix4().fromArray(m)), rest: new Matrix4().fromArray(m) }];
  }));
  const order = ORDER[arch];
  const reference = archwireReferenceRadius(order.map((fdi) => new Vector3(0, 0, familyOf(fdi) === "molar" ? -6.8 : -4.8).applyMatrix4(at[fdi].rest)));
  const section = archwireSection(size, reference);
  const curve = archwireCurve(order.map((fdi) => archwireSeat(familyOf(fdi), at[fdi].bracket, section)));
  const wireT = (fdi) => order.indexOf(fdi) / (order.length - 1);
  const mirrored = (fdi) => familyOf(fdi) !== "standard" &&
    new Vector3().setFromMatrixPosition(at[fdi[0] + (Number(fdi[1]) + 1)].rest).applyMatrix4(at[fdi].rest.clone().invert()).x < 0;
  const link = (fdi, linked) => {
    const matrix = at[fdi].bracket;
    const local = oTieWireSection(section, new Vector3().setFromMatrixColumn(matrix, 0).length());
    const found = findOTieWireCrossings(curve, order.indexOf(fdi), order.length, matrix.clone().invert(), powerChainCrossingPlanes(familyOf(fdi)));
    const crossings = { plus: found.plus && { ...found.plus, ...local }, minus: found.minus && { ...found.minus, ...local } };
    return { module: buildPowerChainModule(familyOf(fdi), mirrored(fdi), crossings), crossings, matrix, wireT: wireT(fdi), linked };
  };
  const chain = (teeth) => buildPowerChainGeometry(teeth.map((fdi, i) => link(fdi, i > 0)), curve,
    section.kind === "round" ? section.radius : section.halfDepth).getAttribute("position").array;
  const crowns = Object.entries(CROWNS[c]).map(([fdi, solid]) => {
    const [lo, hi] = [new Vector3(...solid.lo), new Vector3(...solid.hi)];
    return {
      fdi, arch: archOf(fdi), centre: lo.clone().add(hi).multiplyScalar(0.5).applyMatrix4(at[fdi].crown),
      radius: lo.distanceTo(hi) / 2, crownToArch: at[fdi].crown, solid: () => solid,
    };
  });
  const look = (parts) => ({ ...finish(checkPart(parts, arch, crowns, OPENING[c])), room: true });
  return {
    chain,
    chainInterval({ start, end }) {
      const points = chain([start, end]);
      const rim = link(start, false).module.positions.length;
      return look([{ at: start, points: points.subarray(0, rim) }, { at: end, points: points.subarray(rim, rim * 2) },
        { at: `${start}–${end}`, points: points.subarray(rim * 2) }]);
    },
    spring({ start, end }) {
      const seat = (fdi) => ({ matrix: at[fdi].bracket, obstacles: [outlines[familyOf(fdi) === "standard" ? "standard" : familyOf(fdi) + (mirrored(fdi) ? "L" : "R")]] });
      const fitted = planCoilSpring(curve, wireT(start), wireT(end), seat(start), seat(end), coilSpringDimensions(reference), wireEnvelopeRadius(section));
      return fitted.ok ? look([{ at: `${start}–${end}`, points: buildCoilSpringGeometry(fitted.plan).getAttribute("position").array }])
        : { own: [], original: [], raised: [], room: false };
    },
  };
}
// The opening as the viewer finds it, from the crowns alone.
const OPENING = Object.fromEntries(["0", "1"].map((c) => {
  const tip = (fdi) => {
    const p = CROWNS[c][fdi].corners;
    let best = 1;
    for (let i = 1; i < p.length; i += 3) if (p[i] > p[best]) best = i;
    return { y: p[best], z: p[best + 1] };
  };
  const lower = ORDER.lower.map((fdi) => CROWNS[c][fdi]);
  const [a, b] = [tip("31"), tip("41")];
  return [c, biteOpening(biteHinge({ y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
    Math.max(...lower.map((crown) => crown.hi[2])) - Math.min(...lower.map((crown) => crown.lo[2]))))];
}));
const pair = ({ start, end }) => `${start}-${end}`;
const INTERVALS = { upper: chainIntervals(POWER_CHAIN_SEQUENCE.upper), lower: chainIntervals(POWER_CHAIN_SEQUENCE.lower) };

// A closed box, two units wide, as a crown.
const BOX = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) BOX.push(x, y, z);
const box = new CrownSolid(BOX, [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]);
const boxCrown = (fdi, crownToArch = new Matrix4(), radius = 1.8) =>
  ({ fdi, arch: archOf(fdi), centre: new Vector3().setFromMatrixPosition(crownToArch), radius: radius * crownToArch.getMaxScaleOnAxis(), crownToArch, solid: () => box });
const point = (...p) => [{ at: "a", points: new Float32Array(p) }];
const none = { own: [], original: [], raised: [], room: true };

test("tolerance: touching is ignored, a shallow overlap asks for review, a deeper one is refused", () => {
  assert.ok(BITE_TOUCH < CROWN_LIMIT);
  const at = (depth) => ({ ...finish(checkPart(point(1 - depth, 0.1, 0.2), "lower", [boxCrown("41")], null)), room: true });
  const state = (depth) => spanAvailability("spring", [at(depth)], "original").state;
  assert.deepEqual(at(-0.05).own, []);
  assert.deepEqual(at(BITE_TOUCH - 0.002).own, []);
  assert.equal(state(BITE_TOUCH - 0.002), "available");
  for (const depth of [BITE_TOUCH + 0.002, 0.06, CROWN_LIMIT - 0.002]) assert.equal(state(depth), "review", `${depth}`);
  assert.equal(state(CROWN_LIMIT + 0.002), "unavailable");
  assert.ok(Math.abs(at(0.4).own[0].depth - 0.4) < 1e-4);
  assert.equal(spanClear(at(CROWN_LIMIT - 0.002)), true);
  assert.equal(spanClear(at(CROWN_LIMIT + 0.002)), false);
});

test("the depth is measured in the arch, whatever the crown's own scale or place", () => {
  const pose = new Matrix4().compose(new Vector3(5, -2, 7), new Quaternion(), new Vector3(3, 3, 3));
  const found = finish(checkPart(point(5 + 3 - 0.3, -2, 7), "upper", [boxCrown("11", pose)], null));
  assert.ok(Math.abs(found.own[0].depth - 0.3) < 1e-4);
  assert.deepEqual([found.own[0].at, found.own[0].against], ["a", "11"]);
});

test("an opposing crown is only named, for each bite, and never refuses anything", () => {
  const lift = new Matrix4().makeTranslation(0, -3, 0); // the lower arch, three units down
  const crowns = [boxCrown("11"), boxCrown("41", new Matrix4().makeTranslation(9, 0, 0))];
  const lower = finish(checkPart(point(0, 0.1, 0.2), "lower", crowns, lift));
  assert.deepEqual(lower, { own: [], original: ["11"], raised: [] });
  // The same opening seen from the upper arch: what was clear may be met.
  const below = [boxCrown("41"), boxCrown("11", new Matrix4().makeTranslation(9, 0, 0))];
  assert.deepEqual(finish(checkPart(point(0, -3, 0.2), "upper", below, lift)), { own: [], original: [], raised: ["41"] });
  assert.deepEqual(finish(checkPart(point(0, -3, 0.2), "upper", below, null)).raised, []);
  assert.equal(spanAvailability("chain", [{ ...lower, room: true }], "original").state, "review");
  assert.equal(spanAvailability("chain", [{ ...lower, room: true }], "raised").state, "available");
});

test("an interval stands for itself in any longer chain, point for point", () => {
  const set = arrangement("1", "upper");
  const teeth = POWER_CHAIN_SEQUENCE.upper;
  const whole = set.chain(teeth);
  const [one, two] = [set.chain(["13", "12"]), set.chain(["12", "11"])];
  // 10 rims and 9 ribbons against 2 rims and 1 ribbon give both sizes.
  const R = (9 * one.length - whole.length) / 8, B = one.length - 2 * R;
  assert.equal(R % 3, 0);
  assert.equal(10 * R + 9 * B, whole.length);
  const i = teeth.indexOf("13");
  assert.deepEqual(one.subarray(0, R), whole.subarray(i * R, (i + 1) * R));
  assert.deepEqual(one.subarray(2 * R), whole.subarray(10 * R + i * B, 10 * R + (i + 1) * B));
  assert.deepEqual(two.subarray(2 * R), whole.subarray(10 * R + (i + 1) * B, 10 * R + (i + 2) * B));
});

// What the approved geometry does against its own arch, from every wire size.
// These follow from the crowns: nothing in the viewer names a tooth or a case.
for (const c of ["0", "1"]) for (const arch of ["upper", "lower"]) {
  test(`case ${c} ${arch}: every spring and chain interval, all six wires, both bites`, () => {
    for (const size of ARCHWIRE_SIZE_ORDER) {
      const set = arrangement(c, arch, size);
      const springs = Object.fromEntries(COIL_SPRING_INTERVALS[arch].map((spring) => [pair(spring), set.spring(spring)]));
      const chains = Object.fromEntries(INTERVALS[arch].map((interval) => [pair(interval), set.chainInterval(interval)]));
      const refused = (list) => Object.entries(list).filter(([, found]) => !spanClear(found)).map(([key]) => key);
      const first = c === "0" && arch === "lower";
      assert.deepEqual(refused(springs), first ? ["44-43"] : [], size);
      assert.deepEqual(refused(chains), first ? ["44-43", "43-42"] : [], size);
      for (const [key, found] of [...Object.entries(springs), ...Object.entries(chains)]) {
        // Nothing lies between clear and refused, so no answer hangs on the limit.
        assert.ok(!found.own.length || found.own[0].depth > 5 * CROWN_LIMIT, `${size} ${key} ${found.own[0]?.depth}`);
        assert.ok(found.own.every(({ against }) => against === "44"), key);
        assert.deepEqual(found.raised, [], `${size} ${key}`);
        if (c === "1") assert.deepEqual(found.original, [], `${size} ${key}`);
      }
      if (!first) continue;
      // Each beside the blocked one is judged on its own evidence.
      assert.deepEqual([springs["45-44"].original, springs["43-42"].original], [["14"], ["12"]]);
      assert.deepEqual(chains["45-44"].own, []);
      assert.deepEqual(chains["45-44"].original, ["14", "15"]);
      // The new overlap at 23: the ribbon there, not the spring.
      assert.deepEqual([chains["33-34"].original, springs["33-34"].original], [["23"], []]);
    }
  });
}

test("blocked, freed by an edit, blocked again: the answer follows the teeth", () => {
  const spring = { start: "44", end: "43" };
  const state = (move) => {
    const set = arrangement("0", "lower", "016", move);
    return [set.spring(spring), set.chainInterval(spring), set.chainInterval({ start: "43", end: "42" })].map(spanClear);
  };
  assert.deepEqual(state({}), [false, false, false]);
  assert.deepEqual(state({ 44: [1.5, 0, -2.5] }), [true, true, true]);
  assert.deepEqual(state({}), [false, false, false]);
});

test("one answer: what is said for a spring or a chain in each state", () => {
  const own = { ...none, own: [{ at: "43–44", against: "44", depth: 1.462 }, { at: "43", against: "44", depth: 0.55 }] };
  const across = { ...none, original: ["12", "11"] };
  const say = (what, list, bite = "original") => spanAvailability(what, list, bite);
  assert.equal(say("spring", []), null);
  assert.equal(say("spring", [undefined]), null);
  assert.equal(say("chain", [none, undefined]), null, "part of a chain is no answer");
  assert.deepEqual(say("spring", [none]), { state: "available", reason: null, teeth: [] });
  assert.deepEqual(say("spring", [own]), {
    state: "unavailable", teeth: ["44"],
    reason: "The spring between 43 and 44 would run 1.46 model units into tooth 44 of the same arch. Opening the bite does not change this.",
  });
  assert.match(say("chain", [none, { ...none, own: [own.own[1]] }]).reason, /^The chain at 43 would run 0\.55 /);
  // The bite changes nothing about its own arch, and the harder reason comes first.
  assert.deepEqual(say("spring", [own], "raised"), say("spring", [own]));
  assert.equal(say("chain", [across, own]).state, "unavailable");
  assert.deepEqual(say("chain", [across]), {
    state: "review", teeth: ["11", "12"], compare: true, reason: "Meets opposing teeth 11 and 12 in this bite, which is unverified.",
  });
  const opened = say("chain", [across], "raised");
  assert.deepEqual([opened.state, opened.compare, opened.reason],
    ["available", true, "Clear in this preview. Meets opposing teeth 11 and 12 in the original bite."]);
  assert.equal(say("chain", [{ ...across, raised: ["12"] }], "raised").reason, "Still meets opposing tooth 12 in this preview.");
  const tight = say("spring", [{ ...none, own: [{ at: "31–32", against: "31", depth: 0.05 }] }]);
  assert.equal(tight.state, "review");
  assert.match(tight.reason, /^Touches tooth 31 of the same arch by up to 0\.05 model units, too little to confirm\.$/);
  assert.equal(say("spring", [{ ...none, room: false }]).reason, "Too little room between the attachments.");
});

test("a new choice needs a current answer; no earlier one stands in for it", () => {
  assert.equal(canApply(null), false);
  assert.equal(canApply(spanAvailability("spring", [none], "original")), true);
  assert.equal(canApply(spanAvailability("spring", [{ ...none, checking: true }], "original")), false);
  assert.equal(canApply(spanAvailability("chain", [none, { ...none, checking: true }], "original")), false);
  assert.equal(canApply(spanAvailability("chain", [{ ...none, original: ["12"] }], "original")), true, "review never refuses");
  assert.equal(spanClear(undefined), false, "never looked at is not drawn");
  assert.equal(spanClear({ ...none, room: false }), false);
});

test("elastics: a missing hook, close hooks and a blocked path, with the cause only where it is proven", () => {
  const all = ["13", "16", "43", "46", "44"];
  const say = (fit, present = all) => elasticAvailability("right", "class3", present, fit);
  assert.equal(say(undefined), null);
  assert.deepEqual(say({ fit: "fits" }), { state: "available", reason: null, teeth: [] });
  assert.deepEqual(say({ fit: "blocked", by: "44" }), {
    state: "unavailable", reason: "No clear path between its hooks while tooth 44 stands where it does.", teeth: ["44"],
  });
  assert.deepEqual(say({ fit: "blocked" }), {
    state: "unavailable", reason: "No clear path between its hooks with the teeth as they stand.", teeth: ["43", "16"],
  });
  assert.equal(say({ fit: "close" }).reason, "Its two hooks are too close together here.");
  assert.equal(say({ fit: "fits", tight: true }).state, "review");
  assert.equal(canApply(say({ fit: "fits", checking: true })), false);
  // Hidden layers are not asked about here; an absent tooth is known at once.
  assert.deepEqual(say(undefined, ["16"]), { state: "unavailable", reason: "No hook: tooth 43 is absent.", teeth: ["16"] });
  assert.match(say(undefined, []).reason, /^No hook: teeth .* are absent\.$/);
  for (const ends of Object.values(INTERARCH_ELASTIC_ENDS).flatMap(Object.values)) {
    const suspects = elasticSuspects(ends);
    assert.equal(new Set(suspects).size, 6);
    assert.ok(suspects.includes(ends.canine) && suspects.includes(ends.molar));
    assert.ok(suspects.every((fdi) => /^[1-4][2-7]$/.test(fdi)));
  }
});

test("viewer wiring: asked in every control, drawn only when clear, never decided by case or tooth", () => {
  const viewer = read("../src/ClinicalViewer.tsx");
  const [spring, chain, elastic, bite, wire, popover, status] = ["CoilSpringSettings.tsx", "PowerChainSettings.tsx", "ElasticSettings.tsx",
    "BiteSettings.tsx", "ArchwireSettings.tsx", "ViewerPopover.tsx", "viewerStatus.ts"].map((file) => read("../src/" + file));
  assert.equal(chainIntervalKey("lower", "44", "43"), "chain lower:44-43");
  // Refused at the button and again where the choice is made.
  for (const source of [spring, chain]) assert.equal(source.split("canApply(found)").length, 3);
  assert.match(elastic, /disabled: elastic !== chosen && !canApply\(option\)/);
  assert.match(popover, /if \(!option\.disabled\) onChange\(option\.value\)/);
  // Withheld means not drawn at all: no spring mesh, no chain, and its ties back.
  assert.match(viewer, /const clear = spring && spanClear\(/);
  assert.match(viewer, /chainIntervals\(arches\[arch\]\?\.teeth \?\? \[\]\)\s*\.every\(\(\{ start, end \}\) => spanClear\(/);
  assert.match(viewer, /visibleLigatures\(ligatures, chainLayout\.covered\)/);
  // Out of date is marked, and work waits for the teeth to rest.
  assert.match(viewer, /known\.stamp === stamp \? \{\} : \{ checking: true \}/);
  assert.match(viewer, /while \(rested && due\.length && performance\.now\(\) - began < BITE_CHECK_BUDGET_MS\)/);
  // Every wire stays available, and the bite count says what it counts.
  assert.doesNotMatch(wire, /disabled/);
  assert.match(bite, /"1 attachment conflict" : `\$\{count\} attachment conflicts`/);
  const looking = viewer.slice(viewer.indexOf("const spanSteps = "), viewer.indexOf("// D6J interarch elastics, last"));
  assert.ok(looking.length > 2000);
  for (const source of [looking, spring, chain, elastic, wire, popover, status]) {
    assert.ok(!/["'`][1-4][1-7]["'`]/.test(source), "no tooth is singled out");
    assert.ok(!/caseId|case\s?[01]\b/i.test(source), "no case is singled out");
  }
});
