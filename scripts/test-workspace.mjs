// V1-04: the workspace's one-direction tooth movements, their history, and the
// findings it names, on both prepared cases' own frames and crowns.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-workspace.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import {
  ADJUST_AXES, CLEAR_WITHIN, ADJUST_STEP, ADJUST_STEPS, NO_OFFSET, adjustAxisLabel, adjustChoices, adjusted, isOffered,
  remember, sameOffset, stepRange, takeBack, toothName,
} from "../src/toothAdjust.ts";
import { CrownSolid, checkBite } from "../src/biteRaisers.ts";
import { borderline, choiceFindings, neighbourOverlaps, overlapping, toothFindings, withoutPhotoSupport } from "../src/viewerFindings.ts";
import { outOfView } from "../src/viewerStatus.ts";

const url = (path) => new URL(path, import.meta.url);
const QUADRANT = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const DEGREE = Math.PI / 180;

function crowns(c) {
  const buf = fs.readFileSync(url(`../public/appliance-preview/case${c}.glb`));
  const length = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + length).toString("utf8"));
  const read = (i) => {
    const accessor = json.accessors[i];
    const view = json.bufferViews[accessor.bufferView];
    const start = buf.byteOffset + 28 + length + (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const [Type, size] = accessor.componentType === 5126 ? [Float32Array, 12] : accessor.componentType === 5125 ? [Uint32Array, 4] : [Uint16Array, 2];
    return new Type(buf.buffer.slice(start, start + accessor.count * size));
  };
  const found = new Map();
  const visit = (i, parent) => {
    const node = json.nodes[i];
    const world = parent.clone().multiply(node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(
      new Vector3(...(node.translation ?? [0, 0, 0])), new Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new Vector3(...(node.scale ?? [1, 1, 1]))));
    if (node.mesh !== undefined) {
      const [part] = json.meshes[node.mesh].primitives;
      const positions = read(part.attributes.POSITION);
      const p = new Vector3();
      for (let k = 0; k < positions.length; k += 3) p.fromArray(positions, k).applyMatrix4(world).toArray(positions, k);
      found.set(node.name, { positions, index: read(part.indices) });
    }
    (node.children ?? []).forEach((child) => visit(child, world));
  };
  json.scenes[json.scene ?? 0].nodes.forEach((i) => visit(i, new Matrix4()));
  return found;
}

const cases = [0, 1].map((c) => {
  const { teeth } = JSON.parse(fs.readFileSync(url(`../public/appliance-preview/case${c}.appliance-frames.json`), "utf8"));
  const frames = new Map(teeth.map(({ fdi, frame }) => [fdi, frame]));
  const meshes = crowns(c);
  const crown = new Map([...frames.keys()].map((fdi) => [fdi, meshes.get(`${QUADRANT[fdi[0]]}-${TOOTH[fdi[1]]}`)]));
  const centre = new Map([...crown].map(([fdi, { positions }]) => {
    const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
    const p = new Vector3();
    for (let i = 0; i < positions.length; i += 3) { p.fromArray(positions, i); low.min(p); high.max(p); }
    return [fdi, low.add(high).multiplyScalar(0.5)];
  }));
  return { c, frames, crown, centre };
});
const upper = (fdi) => fdi[0] === "1" || fdi[0] === "2";
const choice = (set, fdi, axis) => adjustChoices(fdi, set.frames).find((item) => item.axis === axis);
const still = new Quaternion();
const steps = (direction, count, from = NO_OFFSET, base = still) => adjusted(from, direction, count, 5, base);

test("both cases carry all 28 teeth, on the sides their numbers say", () => {
  for (const { c, frames, centre } of cases) {
    assert.equal(frames.size, 28);
    // Seen from the front, the patient's right is on the viewer's left.
    for (const fdi of frames.keys()) {
      const x = centre.get(fdi).x;
      assert.ok(fdi[0] === "1" || fdi[0] === "4" ? x < 0.5 : x > -0.5, `case ${c} tooth ${fdi} at ${x}`);
    }
  }
});

// The crowns themselves are the judge here, not the frames the feature reads.
test("mesial and distal: towards one neighbour's crown and away from the other's, on every tooth of all four quadrants", () => {
  for (const set of cases) {
    for (const fdi of set.frames.keys()) {
      const direction = choice(set, fdi, "mesiodistal");
      assert.ok(isOffered(direction), `case ${set.c} tooth ${fdi} is offered it`);
      assert.deepEqual(direction.ends, ["Mesial", "Distal"]);
      const n = Number(fdi[1]);
      const across = { 1: "2", 2: "1", 3: "4", 4: "3" }[fdi[0]];
      const at = set.centre.get(fdi);
      const mesial = set.centre.get(n === 1 ? across + "1" : fdi[0] + (n - 1)).clone().sub(at);
      const move = new Vector3(...steps(direction, -1).position);
      assert.ok(move.angleTo(mesial) < 50 * DEGREE, `case ${set.c} tooth ${fdi}: one mesial step goes to its mesial neighbour`);
      if (n < 7) {
        const distal = set.centre.get(fdi[0] + (n + 1)).clone().sub(at);
        const back = new Vector3(...steps(direction, 1).position);
        assert.ok(back.angleTo(distal) < 50 * DEGREE, `case ${set.c} tooth ${fdi}: one distal step goes to its distal neighbour`);
      }
    }
  }
});

// Which way is out of the arch at a tooth, from the neighbouring crowns alone.
// The radius from the middle of the arch is no judge of it: beside a second
// molar that radius runs back along the arch.
const ACROSS = { 1: "2", 2: "1", 3: "4", 4: "3" };
const middleOf = ({ positions }) => {
  const sum = new Vector3();
  for (let i = 0; i < positions.length; i += 3) sum.add(new Vector3().fromArray(positions, i));
  return sum.divideScalar(positions.length / 3);
};
function localOutward(set) {
  const at = new Map([...set.crown].map(([fdi, mesh]) => [fdi, middleOf(mesh)]));
  return (fdi) => {
    const n = Number(fdi[1]);
    const from = at.get(n === 1 ? ACROSS[fdi[0]] + "1" : fdi[0] + (n - 1));
    const along = at.get(n < 7 ? fdi[0] + (n + 1) : fdi).clone().sub(from);
    const out = new Vector3(along.z, 0, -along.x).normalize();
    // Away from the same tooth of the other side; forwards for the incisors.
    const away = n <= 2 ? new Vector3(0, 0, 1) : at.get(fdi).clone().sub(at.get(ACROSS[fdi[0]] + n));
    return out.dot(away) < 0 ? out.negate() : out;
  };
}
const facialSteps = (set, fdi) => {
  const direction = choice(set, fdi, "facial");
  return isOffered(direction) ? [1, -1].map((end) => new Vector3(...steps(direction, end * 2).position).multiplyScalar(end)) : [];
};

test("both ends of every offered facial direction agree with the neighbouring crowns", () => {
  const withheld = [];
  for (const set of cases) {
    const outward = localOutward(set);
    for (const fdi of set.frames.keys()) {
      const moves = facialSteps(set, fdi);
      if (!moves.length) withheld.push(`${set.c}/${fdi}`);
      for (const move of moves) {
        const angle = move.angleTo(outward(fdi));
        assert.ok(angle <= CLEAR_WITHIN, `case ${set.c} tooth ${fdi}: ${(angle / DEGREE).toFixed(1)}°`);
      }
    }
  }
  assert.deepEqual(withheld, ["0/37", "0/47"], "and no other tooth goes without it");
  assert.equal(CLEAR_WITHIN, 35 * DEGREE);
});

test("the last tooth of an arch: the other side mirrored gives the same answer for Case 1 tooth 37", () => {
  const set = cases[1];
  const outward = localOutward(set);
  // The arch is close enough to symmetrical about x for a mirrored neighbour to be a second opinion.
  const mirrored = outward("47").multiply(new Vector3(-1, 1, 1));
  for (const move of facialSteps(set, "37")) {
    assert.ok(move.angleTo(outward("37")) <= CLEAR_WITHIN);
    assert.ok(move.angleTo(mirrored) <= CLEAR_WITHIN, `${move.angleTo(mirrored) / DEGREE}`);
  }
});

test("a reversed or a sideways facial axis fails, on every tooth", () => {
  for (const set of cases) {
    const outward = localOutward(set);
    for (const [fdi, frame] of set.frames) {
      for (const facial of [frame.facial.map((value) => -value), frame.mesiodistal, frame.mesiodistal.map((value) => -value)]) {
        assert.ok(new Vector3(...facial).angleTo(outward(fdi)) > CLEAR_WITHIN, `case ${set.c} tooth ${fdi} is caught by the crowns`);
        const wrong = new Map(set.frames).set(fdi, { ...frame, facial });
        assert.ok(!isOffered(choice({ frames: wrong }, fdi, "facial")), `case ${set.c} tooth ${fdi} is not offered it`);
      }
    }
  }
});

test("facial goes out of the arch and gingival towards the tooth's own gums, wherever they are offered", () => {
  for (const set of cases) {
    for (const fdi of set.frames.keys()) {
      const own = [...set.centre].filter(([id]) => upper(id) === upper(fdi)).map(([, at]) => at);
      const middle = own.reduce((sum, at) => sum.add(at), new Vector3()).divideScalar(own.length);
      const outward = set.centre.get(fdi).clone().sub(middle).setY(0);
      const facial = choice(set, fdi, "facial");
      if (isOffered(facial)) {
        assert.ok(new Vector3(...steps(facial, 1).position).dot(outward) > 0, `case ${set.c} tooth ${fdi} facial`);
        assert.deepEqual(facial.ends, [upper(fdi) ? "Palatal" : "Lingual", "Facial"]);
      }
      const vertical = choice(set, fdi, "vertical");
      if (isOffered(vertical)) {
        const up = steps(vertical, 1).position[1];
        assert.ok(upper(fdi) ? up > 0 : up < 0, `case ${set.c} tooth ${fdi} gingival`);
        assert.deepEqual(vertical.ends, [Number(fdi[1]) <= 3 ? "Incisal" : "Occlusal", "Gingival"]);
      }
    }
  }
});

test("a turn brings the mesial side out one way and in the other, without moving the crown's centre", () => {
  for (const set of cases) {
    for (const [fdi, frame] of set.frames) {
      const direction = choice(set, fdi, "turn");
      if (!isOffered(direction)) continue;
      const mesialSide = new Vector3(...frame.mesiodistal).negate();
      for (const [count, sign] of [[1, 1], [-1, -1]]) {
        const { position, rotation } = steps(direction, count);
        assert.deepEqual(position, [0, 0, 0]);
        const moved = mesialSide.clone().applyEuler(new Euler(...rotation)).sub(mesialSide);
        assert.ok(moved.dot(new Vector3(...frame.facial)) * sign > 0, `case ${set.c} tooth ${fdi}, ${direction.ends[count > 0 ? 1 : 0]}`);
      }
    }
  }
});

test("a direction the frames leave unclear is withheld with a reason; nothing else is", () => {
  const withheld = cases.map((set) => Object.fromEntries([...set.frames.keys()].flatMap((fdi) => {
    const without = adjustChoices(fdi, set.frames).filter((item) => !isOffered(item));
    without.forEach((item) => assert.match(item.withheld, /Advanced/));
    return without.length ? [[fdi, without.map(({ axis }) => axis)]] : [];
  })));
  assert.deepEqual(withheld, [
    { 37: ["facial", "turn"], 47: ["facial", "vertical", "turn"] },
    { 47: ["vertical", "turn"] },
  ]);
  // A frame that points the wrong way is never offered under its name.
  const [set] = cases;
  const turned = new Map(set.frames);
  turned.set("13", { ...set.frames.get("13"), mesiodistal: set.frames.get("13").mesiodistal.map((value) => -value) });
  assert.deepEqual(adjustChoices("13", turned).filter(isOffered).map(({ axis }) => axis), ["facial", "vertical"]);
  assert.equal(adjustChoices("13", new Map()).some(isOffered), false);
});

test("steps: equal there and back, a share of the crown's width, on top of what was kept", () => {
  const [, set] = cases;
  const base = new Quaternion().setFromEuler(new Euler(0.4, -0.7, 0.2));
  const kept = { position: [0.3, -0.1, 0.2], rotation: [0.05, 0.1, -0.08] };
  for (const axis of ADJUST_AXES) {
    const direction = choice(set, "13", axis);
    const out = steps(direction, 3, kept, base);
    assert.ok(!sameOffset(out, kept));
    assert.ok(steps(direction, -3, out, base).position.every((value, i) => Math.abs(value - kept.position[i]) < 1e-9), axis);
    assert.ok(steps(direction, -3, out, base).rotation.every((value, i) => Math.abs(value - kept.rotation[i]) < 1e-9), axis);
    assert.equal(steps(direction, 0, kept, base), kept, "no step is no change, not a copy");
    if (axis === "turn") {
      // The turn is about the named axis in the model, whatever stood before.
      const stood = base.clone().multiply(new Quaternion().setFromEuler(new Euler(...kept.rotation)));
      const now = base.clone().multiply(new Quaternion().setFromEuler(new Euler(...out.rotation)));
      assert.ok(Math.abs(stood.angleTo(now) - 3 * ADJUST_STEP.turn) < 1e-6);
      const expected = new Quaternion().setFromAxisAngle(direction.about, 3 * ADJUST_STEP.turn).multiply(stood);
      assert.ok(expected.angleTo(now) < 1e-6);
    } else {
      const moved = new Vector3(...out.position).sub(new Vector3(...kept.position));
      assert.ok(Math.abs(moved.length() - 3 * ADJUST_STEP.width * 5) < 1e-9);
      assert.ok(moved.angleTo(direction.along) < 1e-6);
      assert.equal(out.rotation, kept.rotation);
    }
  }
});

test("limits: never past the correction limits or ten steps, and always a way back", () => {
  const [, set] = cases;
  const limits = { position: 0.3, rotation: 0.55 };
  for (const axis of ADJUST_AXES) {
    const direction = choice(set, "13", axis);
    const [low, high] = stepRange(NO_OFFSET, direction, 5, still, limits);
    assert.ok(low < 0 && high > 0 && low >= -ADJUST_STEPS && high <= ADJUST_STEPS, axis);
    const { position, rotation } = steps(direction, high);
    assert.ok(position.every((value) => Math.abs(value) <= 0.3 + 1e-9) && rotation.every((value) => Math.abs(value) <= 0.55 + 1e-9));
    if (axis !== "turn") {
      assert.ok(high < ADJUST_STEPS);
      const [back, further] = stepRange(steps(direction, high), direction, 5, still, limits);
      assert.ok(further === 0 && back <= -high, "at the limit only the way back is open");
    }
  }
});

test("undo takes back one tooth's own changes, newest first, and touches no other tooth", () => {
  const a = { position: [1, 0, 0], rotation: [0, 0, 0] };
  const b = { position: [2, 0, 0], rotation: [0, 0, 0] };
  let history = remember(remember(remember({}, "13", NO_OFFSET), "23", b), "13", a);
  let last = takeBack(history, "13");
  assert.equal(last.offset, a);
  last = takeBack(last.history, "13");
  assert.equal(last.offset, NO_OFFSET);
  assert.equal(takeBack(last.history, "13"), null);
  assert.equal(takeBack(last.history, "23").offset, b);
  assert.equal(takeBack(history, "13").offset, a, "nothing is changed in place");
  for (let i = 0; i < 80; i++) history = remember(history, "11", a);
  assert.equal(history["11"].length, 50);
});

test("names: every tooth, and the words for its directions, by arch and position", () => {
  assert.equal(toothName("13"), "Upper right canine");
  assert.equal(toothName("24"), "Upper left first premolar");
  assert.equal(toothName("36"), "Lower left first molar");
  assert.equal(toothName("47"), "Lower right second molar");
  assert.deepEqual(ADJUST_AXES.map((axis) => adjustAxisLabel(axis, "13")), ["Mesial – distal", "Palatal – facial", "Incisal – gingival", "Rotate"]);
  assert.deepEqual(ADJUST_AXES.map((axis) => adjustAxisLabel(axis, "46")), ["Mesial – distal", "Lingual – facial", "Occlusal – gingival", "Rotate"]);
});

const finish = (job) => { let step = job.next(); while (!step.done) step = job.next(); return step.value; };
const placed = cases.map(({ crown }) => [...crown].map(([fdi, { positions, index }]) => ({
  fdi, arch: upper(fdi) ? "upper" : "lower", crown: new CrownSolid(positions, index), crownPoints: positions, crownToArch: new Matrix4(),
  attachmentPoints: null, attachmentToArch: null,
})));
const found = placed.map((teeth) => finish(neighbourOverlaps(teeth)));
const names = (list) => list.map(({ fdi, against }) => `${fdi}/${against}`);

test("neighbouring crowns: V1-03's overlaps, deepest first, and nothing but true neighbours", () => {
  assert.deepEqual(names(overlapping(found[0])), ["13/14", "24/25", "34/35", "43/44", "11/21", "31/41", "41/42", "11/12", "31/32", "22/23"]);
  assert.equal(overlapping(found[1]).length, 17);
  const depth = (pair) => found[0].find(({ fdi, against }) => `${fdi}/${against}` === pair).depth;
  assert.ok(Math.abs(depth("13/14") - 1.32) < 0.02 && Math.abs(depth("43/44") - 0.82) < 0.02);
  for (const { fdi, against } of found.flat()) {
    assert.ok(fdi[0] === against[0] ? Math.abs(fdi - against) === 1 : ["11/21", "31/41"].includes(`${fdi}/${against}`));
  }
  for (const list of found) assert.equal(overlapping(list).length + borderline(list).length, list.length);
});

test("neighbouring crowns follow the teeth as they stand, not the case as delivered", () => {
  const [teeth] = placed;
  const apart = teeth.map((tooth) => (tooth.fdi === "44" ? { ...tooth, crownToArch: new Matrix4().makeTranslation(-40, 0, 0) } : tooth));
  const now = names(finish(neighbourOverlaps(apart)));
  assert.ok(!now.includes("43/44") && !now.includes("44/45"));
  assert.ok(now.includes("13/14"));
  // Another scale and place of the whole arch is the same finding.
  const elsewhere = new Matrix4().compose(new Vector3(9, -4, 2), new Quaternion().setFromEuler(new Euler(0.3, 1, -0.4)), new Vector3(1, 1, 1));
  assert.deepEqual(names(overlapping(finish(neighbourOverlaps(teeth.map((tooth) => ({ ...tooth, crownToArch: elsewhere })))))), names(overlapping(found[0])));
});

test("findings at a tooth: each kind in its own words, from the bite on show", () => {
  const contact = (fdi, against, depth = 1) => ({ fdi, against, depth });
  const original = {
    attachments: [contact("44", "14")], wires: [{ span: "44–45", against: "14", depth: 1 }],
    crowns: [contact("44", "14"), contact("44", "13", 0.05)], sameArch: [{ span: "43–44", against: "44", depth: 0.5 }],
  };
  const empty = { attachments: [], wires: [], crowns: [], sameArch: original.sameArch };
  const report = { original, raised: { findings: empty, rests: {} }, neighbours: [contact("43", "44")] };
  assert.deepEqual(toothFindings("44", report, "original"), [
    "Attachment inside opposing tooth 14", "Wire 43–44 runs through this crown",
    "Crown overlaps its neighbour 43", "Crown overlaps opposing tooth 14",
  ]);
  assert.deepEqual(toothFindings("44", report, "raised"), ["Wire 43–44 runs through this crown", "Crown overlaps its neighbour 43"]);
  assert.deepEqual(toothFindings("14", report, "original"), [
    "Attachment of opposing tooth 44 inside this crown", "Opposing wire 44–45 runs into this crown", "Crown overlaps opposing tooth 44",
  ]);
  assert.deepEqual(toothFindings("26", report, "original"), []);
  assert.deepEqual(names(withoutPhotoSupport([contact("47", "17"), contact("46", "16"), contact("36", "27")])), ["47/17", "36/27"]);
});

test("applied choices that cannot be drawn are named, by the answer their own control gives", () => {
  const present = ["13", "14", "15", "16", "43", "44", "45", "46"];
  const base = { powerChains: {}, coilSprings: {}, elastics: {}, spanFit: {}, elasticFit: {}, bracketed: present, present, bite: "original" };
  assert.deepEqual(choiceFindings(base), []);
  const spring = { ...base, coilSprings: { upper: { start: "13", end: "14" } } };
  const key = { room: true, own: [], original: [], raised: [] };
  const withFit = (finding) => choiceFindings({ ...spring, spanFit: new Proxy({}, { get: () => finding }) });
  assert.deepEqual(withFit(key), [], "one that is drawn as usual is not a finding");
  const [blocked] = withFit({ ...key, room: false });
  assert.equal(blocked.name, "Coil spring 13–14");
  assert.equal(blocked.found.state, "unavailable");
});

test("hidden for a comparison is out of view, said first and only for that part", () => {
  const shown = { brackets: true, wire: true, isolated: null, loaded: true, hidden: ["spring"] };
  assert.equal(outOfView(shown, { arch: "upper", part: "spring" }), "hidden for comparison");
  assert.equal(outOfView(shown, { arch: "upper", part: "chain" }), null);
  assert.equal(outOfView({ ...shown, hidden: [] }, { arch: "upper", part: "spring" }), null);
  assert.equal(outOfView({ ...shown, brackets: false }, { arch: "upper", part: "chain" }), "brackets are hidden");
});

test("the bite check itself is untouched by the neighbours'", () => {
  // Same crowns, nothing bonded: no attachment or wire can be reported.
  const report = finish(checkBite(placed[0].map((tooth) => ({ ...tooth, attachmentPoints: new Float32Array(0), attachmentToArch: new Matrix4() })), [], null));
  assert.deepEqual([report.attachments, report.wires, report.sameArch], [[], [], []]);
  assert.equal(overlapping(report.crowns).length, 11);
});
