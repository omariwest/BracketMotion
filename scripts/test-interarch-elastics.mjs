// D6J: interarch elastic contracts, on the frozen appliances, both prepared
// cases' crowns and the live viewer's own appliance poses.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-interarch-elastics.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Quaternion, Vector3 } from "three";
import { ARCHWIRE_SIZE_ORDER, archwireObstacle, archwireReferenceRadius, archwireSeat, archwireSection, buildArchwireGeometry } from "../src/archwire.ts";
import {
  ELASTIC_CLASSES,
  ELASTIC_HOOK_SEATS,
  ELASTIC_SECTION,
  ELASTIC_SIDES,
  INTERARCH_ELASTIC_ENDS,
  INTERARCH_ELASTIC_FINISH,
  NO_INTERARCH_ELASTICS,
  buildInterarchElasticGeometry,
  elasticEndsLabel,
  elasticFitKey,
  elasticMissingEnds,
  isElasticHookPoint,
  planInterarchElastic,
  setInterarchElastic,
  surfacePoints,
} from "../src/interarchElastics.ts";
import { buildSteelLigatureGeometry, steelLigatureCentreline, steelLigatureRadius } from "../src/steelLigatures.ts";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
// World matrices of all 28 appliances at rest, read from the live viewer.
const POSES = JSON.parse(read("./test-interarch-elastics.poses.json"));
const CASES = ["1", "0"];
const COMBOS = ELASTIC_SIDES.flatMap((side) => ELASTIC_CLASSES.map((elastic) => [side, elastic]));
// Case 0 only: crown 44 and the gum beside it stand well facial to 43's hook.
const UNAVAILABLE = new Set(["0 right class3"]);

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
  // Positions in the file's scene frame, node transforms applied.
  const meshes = new Map();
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
  molarR: "BracketMotion_D4B_Molar_Tube_Right", molarL: "BracketMotion_D4B_Molar_Tube_Left",
};
const appliances = Object.fromEntries(Object.entries(FILES).map(([key, file]) => {
  const { positions, index } = [...loadGlb(`../public/appliances/${file}.glb`).values()][0];
  return [key, { positions, index, points: surfacePoints(positions, index, 0.5) }];
}));
const QUADRANT = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const crowns = Object.fromEntries(CASES.map((c) => {
  const meshes = loadGlb(`../public/appliance-preview/case${c}.glb`);
  return [c, (fdi) => meshes.get(`${QUADRANT[fdi[0]]}-${TOOTH[fdi[1]]}`)];
}));
const familyOf = (fdi) => (fdi[1] <= "2" ? "standard" : fdi[1] === "3" ? "canine" : fdi[1] <= "5" ? "premolar" : "molar");
// Left GLB variants stand on 21-27 and 41-47 or 31-37 by the live placement:
// the hook of a canine or molar must point distally.
const mirroredAt = (poses, fdi) => {
  const family = familyOf(fdi);
  if (family === "standard") return false;
  const step = fdi[1] === "7" ? -1 : 1;
  const beside = new Vector3().setFromMatrixPosition(poses[fdi[0] + (Number(fdi[1]) + step)])
    .applyMatrix4(poses[fdi].clone().invert());
  const distal = Math.sign(beside.x) * step;
  return family === "molar" ? distal > 0 : distal < 0;
};
const keyOf = (poses, fdi) => familyOf(fdi) === "standard" ? "standard" : familyOf(fdi) + (mirroredAt(poses, fdi) ? "L" : "R");

const crownPoints = new Map();
function scene(c, move = {}) {
  const rest = Object.fromEntries(Object.entries(POSES["case" + c]).map(([fdi, m]) => [fdi, new Matrix4().fromArray(m)]));
  const moves = Object.fromEntries(Object.entries(move).map(([fdi, m]) => [fdi, m(rest[fdi])]));
  const poses = Object.fromEntries(Object.entries(rest).map(([fdi, m]) => [fdi, moves[fdi] ? moves[fdi].clone().multiply(m) : m]));
  return { c, rest, moves, poses };
}
// A world shift of a tooth and its appliance.
const shift = (x, y, z) => () => new Matrix4().makeTranslation(x, y, z);
const turnAbout = (axis, angle) => (pose) => {
  const at = new Vector3().setFromMatrixPosition(pose);
  return new Matrix4().makeTranslation(...at.toArray())
    .multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(axis, angle)))
    .multiply(new Matrix4().makeTranslation(...at.clone().negate().toArray()));
};
const hookOf = (set, fdi) => ({
  family: familyOf(fdi), mirrored: mirroredAt(set.rest, fdi), matrix: set.poses[fdi],
});
function bodyWithoutHook(key, family) {
  const sign = key.endsWith("L") ? -1 : 1;
  const { points } = appliances[key];
  const kept = [];
  for (let i = 0; i < points.length; i += 3) {
    if (!isElasticHookPoint(family, sign * points[i], points[i + 1], points[i + 2])) kept.push(points[i], points[i + 1], points[i + 2]);
  }
  return new Float32Array(kept);
}
// One arch's live wire: its seats at the poses shown, its gauge from the rest poses.
function wireOf(set, arch, size) {
  const order = [7, 6, 5, 4, 3, 2, 1].map((d) => arch[0] + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => arch[1] + d));
  const section = archwireSection(size, archwireReferenceRadius(order.map((fdi) =>
    new Vector3(0, 0, familyOf(fdi) === "molar" ? -6.8 : -4.8).applyMatrix4(set.rest[fdi]))));
  return { section, seats: order.map((fdi) => archwireSeat(familyOf(fdi), set.poses[fdi], section)) };
}
const ARCHES = [["1", "2"], ["4", "3"]];
function obstaclesOf(set, side, ends, size) {
  const quadrants = side === "right" ? ["1", "4"] : ["2", "3"];
  const list = [];
  for (const q of quadrants) {
    for (let d = 2; d <= 7; d++) {
      const fdi = q + d;
      const key = keyOf(set.rest, fdi);
      const hooked = fdi === ends.canine || fdi === ends.molar;
      list.push({ points: hooked ? bodyWithoutHook(key, familyOf(fdi)) : appliances[key].points, matrix: set.poses[fdi] });
      const name = set.c + fdi;
      if (!crownPoints.has(name)) {
        const { positions, index } = crowns[set.c](fdi);
        crownPoints.set(name, surfacePoints(positions, index, 0.12));
      }
      list.push({ points: crownPoints.get(name), matrix: set.moves[fdi] ?? null });
    }
  }
  for (const arch of ARCHES) {
    const { seats, section } = wireOf(set, arch, size);
    list.push({ ...archwireObstacle(seats, section), matrix: null });
  }
  return list;
}
function fitFor(c, side, elastic, move, more = [], size = "016") {
  const set = scene(c, move);
  const ends = INTERARCH_ELASTIC_ENDS[side][elastic];
  const obstacles = [...obstaclesOf(set, side, ends, size), ...more];
  return { set, ends, obstacles, fit: planInterarchElastic(hookOf(set, ends.canine), hookOf(set, ends.molar), obstacles) };
}
const rest = new Map();
const atRest = (c, side, elastic) => {
  const name = `${c} ${side} ${elastic}`;
  if (!rest.has(name)) rest.set(name, fitFor(c, side, elastic));
  return rest.get(name);
};
const drawn = CASES.flatMap((c) => COMBOS.map(([side, elastic]) => [c, side, elastic])).filter((x) => !UNAVAILABLE.has(x.join(" ")));
const stations = (plan) => Array.from({ length: plan.centreline.length / 3 }, (_, i) => new Vector3().fromArray(plan.centreline, i * 3));

// ------------------------------------------------------------------- state
test("configurations: FDI endpoints, patient sides and labels", () => {
  assert.deepEqual(INTERARCH_ELASTIC_ENDS, {
    right: { class2: { canine: "13", molar: "46" }, class3: { canine: "43", molar: "16" } },
    left: { class2: { canine: "23", molar: "36" }, class3: { canine: "33", molar: "26" } },
  });
  assert.deepEqual(COMBOS.map(([s, e]) => elasticEndsLabel(s, e)), ["13–46", "16–43", "23–36", "26–33"]);
  // The patient's right is the viewer's left: world -X.
  for (const c of CASES) for (const [side, elastic] of COMBOS) {
    const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
    for (const fdi of [canine, molar]) {
      const x = scene(c).poses[fdi].elements[12];
      assert.ok(side === "right" ? x < 0 : x > 0, `case ${c} ${fdi} is on the patient's ${side}`);
    }
  }
});

test("both sides are off by default; nine combinations; a side is replaced or removed on its own", () => {
  assert.deepEqual(NO_INTERARCH_ELASTICS, {});
  assert.ok(Object.isFrozen(NO_INTERARCH_ELASTICS));
  const seen = new Set();
  for (const right of [null, "class2", "class3"]) for (const left of [null, "class2", "class3"]) {
    const state = setInterarchElastic(setInterarchElastic(NO_INTERARCH_ELASTICS, "right", right), "left", left);
    seen.add(JSON.stringify(state));
    assert.equal(state.right ?? null, right);
    assert.equal(state.left ?? null, left);
    for (const next of [null, "class2", "class3"]) {
      const changed = setInterarchElastic(state, "right", next);
      assert.equal(changed.left ?? null, left, "the left side is untouched");
      assert.equal(changed.right ?? null, next);
      assert.equal("right" in changed, next !== null);
    }
    assert.equal(setInterarchElastic(state, "left", left), state, "no change keeps the same object");
  }
  assert.equal(seen.size, 9);
});

test("a configuration needs both its end teeth", () => {
  assert.deepEqual(elasticMissingEnds("right", "class2", ["13", "46"]), []);
  assert.deepEqual(elasticMissingEnds("right", "class2", ["13"]), ["46"]);
  assert.deepEqual(elasticMissingEnds("left", "class3", ["23", "36"]), ["26", "33"]);
  assert.equal(elasticFitKey("left", "class3"), "left-class3");
});

// ------------------------------------------------------------------- hooks
test("hook seats lie on the frozen hooks' own shafts, and the left hooks mirror the right", () => {
  for (const [family, seat] of Object.entries(ELASTIC_HOOK_SEATS)) {
    const right = appliances[family + "R"].positions;
    const left = appliances[family + "L"].positions;
    const centre = new Vector3(...seat.centre);
    const axis = new Vector3(...seat.axis).normalize();
    for (const [sign, positions] of [[1, right], [-1, left]]) {
      const points = surfacePoints(positions, appliances[family + (sign > 0 ? "R" : "L")].index, 0.15);
      // The surface level with the seat, all round it, is the shaft.
      const radii = [];
      const p = new Vector3();
      for (let i = 0; i < points.length; i += 3) {
        p.set(sign * points[i], points[i + 1], points[i + 2]).sub(centre);
        const along = p.dot(axis);
        if (Math.abs(along) < 0.2 && p.length() < 2.2) radii.push(p.addScaledVector(axis, -along).length());
      }
      assert.ok(radii.length > 40, `${family}: ${radii.length} shaft points`);
      for (const r of radii) assert.ok(Math.abs(r - seat.radius) < 0.4, `${family}: shaft radius ${r.toFixed(2)} at the seat`);
    }
  }
});

test("each elastic wraps both its hooks: the shaft passes through the loop, at the shaft's own size", () => {
  for (const [c, side, elastic] of drawn) {
    const { set, ends, fit } = atRest(c, side, elastic);
    const label = `case ${c} ${elasticEndsLabel(side, elastic)}`;
    assert.ok(fit.ok, label);
    const path = stations(fit.plan);
    for (const [fdi, part] of [[ends.canine, "canine"], [ends.molar, "molar"]]) {
      const hook = hookOf(set, fdi);
      const seat = ELASTIC_HOOK_SEATS[hook.family];
      const sign = hook.mirrored ? -1 : 1;
      const scale = new Vector3().setFromMatrixColumn(hook.matrix, 0).length();
      const centre = new Vector3(sign * seat.centre[0], seat.centre[1], seat.centre[2]).applyMatrix4(hook.matrix);
      const axis = new Vector3(sign * seat.axis[0], seat.axis[1], seat.axis[2]).transformDirection(hook.matrix);
      const [from, to] = fit.plan.parts[part];
      const reach = (seat.radius + ELASTIC_SECTION.hookThickness + 0.12) * scale;
      const flat = (v) => v.clone().sub(centre).addScaledVector(axis, -v.clone().sub(centre).dot(axis));
      let swept = 0;
      for (let i = from; i < to; i++) {
        const p = flat(path[i]);
        assert.ok(Math.abs(p.length() - reach) < 0.05 * scale, `${label} ${fdi}: bears on the shaft`);
        assert.ok(Math.abs(path[i].clone().sub(centre).dot(axis)) < 2.3 * scale, `${label} ${fdi}: stays at the seat`);
        if (i > from) swept += p.angleTo(flat(path[i - 1]));
      }
      assert.ok(swept > 1.8 && swept < 5, `${label} ${fdi}: goes round the far side (${swept.toFixed(2)} rad)`);
      // And the runs close it on the near side: the axis pierces the loop once.
      let winding = 0;
      const u = flat(path[from]).normalize();
      const w = new Vector3().crossVectors(axis, u);
      const angle = (p) => Math.atan2(flat(p).dot(w), flat(p).dot(u));
      for (let i = 0; i < path.length; i++) {
        let d = angle(path[(i + 1) % path.length]) - angle(path[i]);
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        winding += d;
      }
      assert.equal(Math.round(Math.abs(winding) / (2 * Math.PI)), 1, `${label} ${fdi}: encircled once`);
    }
  }
});

test("mirrored hooks give a mirrored elastic", () => {
  const set = scene("1");
  const mirror = new Matrix4().makeScale(-1, 1, 1);
  // The right side's poses reflected in the midline, with the mirrored variant
  // (whose local X is reversed) in place of the right one.
  const reflect = (m) => mirror.clone().multiply(m).multiply(mirror);
  const right = [hookOf(set, "13"), hookOf(set, "46")];
  const left = right.map((h) => ({ family: h.family, mirrored: !h.mirrored, matrix: reflect(h.matrix) }));
  const a = planInterarchElastic(right[0], right[1], []);
  const b = planInterarchElastic(left[0], left[1], []);
  assert.ok(a.ok && b.ok);
  const pa = stations(a.plan);
  const pb = stations(b.plan);
  assert.equal(pa.length, pb.length);
  pa.forEach((p, i) => assert.ok(new Vector3(-p.x, p.y, p.z).distanceTo(pb[i]) < 1e-3));
});

// ---------------------------------------------------------------- geometry
test("every drawable configuration is one closed, finite, evenly built loop", () => {
  for (const [c, side, elastic] of drawn) {
    const { plan } = atRest(c, side, elastic).fit;
    const label = `case ${c} ${elasticEndsLabel(side, elastic)}`;
    const geometry = buildInterarchElasticGeometry(plan);
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const index = geometry.getIndex().array;
    assert.ok(position.count < 12000, "light enough");
    assert.ok([...position.array, ...normal.array].every(Number.isFinite), label);
    // Closed and consistently wound: every directed edge once, its reverse once.
    const edges = new Set();
    let volume = 0;
    const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
    for (let t = 0; t < index.length; t += 3) {
      const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
      for (const [x, y] of [[i, j], [j, k], [k, i]]) {
        const key = x * position.count + y;
        assert.ok(!edges.has(key));
        edges.add(key);
      }
      p.fromBufferAttribute(position, i);
      q.fromBufferAttribute(position, j);
      r.fromBufferAttribute(position, k);
      volume += p.dot(q.clone().cross(r)) / 6;
    }
    for (const key of edges) assert.ok(edges.has((key % position.count) * position.count + Math.floor(key / position.count)), "no open edge");
    assert.ok(volume > 0, "faces out");
    // One section throughout, no jump, no corner, at the runs' ends included.
    const path = stations(plan);
    const n = path.length;
    let length = 0;
    for (let i = 0; i < n; i++) {
      const before = path[(i + n - 1) % n];
      const after = path[(i + 1) % n];
      length += path[i].distanceTo(after);
      assert.ok(path[i].distanceTo(after) < 0.25 && path[i].distanceTo(after) > 1e-4, `${label}: even stations`);
      const turn = path[i].clone().sub(before).angleTo(after.clone().sub(path[i]));
      assert.ok(turn < 0.5, `${label}: ${(turn * 180 / Math.PI).toFixed(0)} degrees at station ${i}`);
      const width = new Vector3().fromArray(plan.widthAxis, i * 3);
      const next = new Vector3().fromArray(plan.widthAxis, ((i + 1) % n) * 3);
      assert.ok(Math.abs(width.length() - 1) < 1e-4);
      assert.ok(width.angleTo(next) < 0.45, `${label}: the section does not flip`);
    }
    // Rubber keeps its bulk: flat along the runs, gathered at the hooks, one area.
    const { softness: e } = ELASTIC_SECTION;
    let quarter = 0;
    for (let i = 0; i < 1000; i++) quarter += (1 - ((i + 0.5) / 1000) ** e) ** (1 / e) / 1000;
    const area = 4 * quarter * plan.halfThickness * plan.halfWidth;
    for (let i = 0; i < n; i++) assert.ok(Math.abs(plan.section[i * 2] * plan.section[i * 2 + 1] / (plan.halfThickness * plan.halfWidth) - 1) < 0.06);
    assert.ok(Math.abs(volume / (area * length) - 1) < 0.08, `${label}: constant section`);
    geometry.dispose();
  }
});

test("two slender runs: distinct, never touching, side by side in the middle, no sag", () => {
  for (const [c, side, elastic] of drawn) {
    const { set, ends, fit: { plan } } = atRest(c, side, elastic);
    const label = `case ${c} ${elasticEndsLabel(side, elastic)}`;
    const path = stations(plan);
    const first = path.slice(...plan.parts.first);
    const second = path.slice(...plan.parts.second);
    // Around a hook the runs part by the shaft; nowhere do the surfaces meet.
    for (const p of first) for (const q of second) {
      assert.ok(p.distanceTo(q) > 2 * plan.halfThickness, `${label}: runs apart`);
    }
    const mid = first[150].distanceTo(second[150]);
    assert.ok(mid > 2 * plan.halfWidth && mid < 6 * plan.halfWidth, `${label}: ${mid.toFixed(3)} apart in the middle`);
    // Taut: hardly longer than the straight way between the hooks.
    const span = first[0].distanceTo(first[first.length - 1]);
    let run = 0;
    for (let i = 1; i < first.length; i++) run += first[i].distanceTo(first[i - 1]);
    assert.ok(run / span < 1.25, `${label}: ${(run / span).toFixed(3)} of the straight way`);
    assert.ok(span > 15 && 2 * plan.halfWidth < 0.33, `${label}: slender`);
    // It lies facial to the hooks' line, never lingual of it by more than the strand at the hook.
    const facial = new Vector3(0, 0, -1).transformDirection(set.poses[ends.canine])
      .add(new Vector3(0, 0, -1).transformDirection(set.poses[ends.molar])).normalize();
    const base = first[0].clone().lerp(first[first.length - 1], 0.5);
    assert.ok(first[150].clone().sub(base).dot(facial) > -0.05, `${label}: passes buccally`);
  }
});

test("the route clears every tooth, attachment and wire, checked point by point", () => {
  for (const [c, side, elastic] of drawn) {
    const { set, obstacles, fit: { plan } } = atRest(c, side, elastic);
    const label = `case ${c} ${elasticEndsLabel(side, elastic)}`;
    const path = stations(plan);
    const limit = plan.halfWidth + 0.06;
    const cells = new Map();
    const key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
    path.forEach((p, at) => {
      const [x, y, z] = p.toArray().map((v) => Math.floor(v / 0.25));
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
        const cell = key(x + i, y + j, z + l);
        if (cells.has(cell)) cells.get(cell).push(at);
        else cells.set(cell, [at]);
      }
    });
    const width = new Vector3();
    const p = new Vector3();
    const d = new Vector3();
    let least = Infinity;
    for (const { points, matrix, radius = 0 } of obstacles) for (let k = 0; k < points.length; k += 3) {
      p.set(points[k], points[k + 1], points[k + 2]);
      if (matrix) p.applyMatrix4(matrix);
      const beside = cells.get(key(Math.floor(p.x / 0.25), Math.floor(p.y / 0.25), Math.floor(p.z / 0.25)));
      if (!beside) continue;
      for (const at of beside) {
        d.subVectors(p, path[at]);
        if (d.length() > limit + radius) continue;
        const across = d.dot(width.fromArray(plan.widthAxis, at * 3));
        const other = Math.sqrt(Math.max(0, d.lengthSq() - across * across));
        const [t, w] = [plan.section[at * 2], plan.section[at * 2 + 1]];
        const n = ELASTIC_SECTION.softness;
        least = Math.min(least, (other ** n + (Math.abs(across) * (t + radius) / (w + radius)) ** n) ** (1 / n) - t - radius);
      }
    }
    assert.ok(least > -0.015, `${label}: closest approach ${least.toFixed(4)}`);
    assert.ok(plan.clearance > -0.015, `${label}: reported ${plan.clearance.toFixed(4)}`);
    assert.ok(set);
  }
});

test("BFP-1: every wire size offers the same elastics, each clear of the wire as drawn", () => {
  for (const size of ARCHWIRE_SIZE_ORDER) for (const [c, side, elastic] of drawn) {
    const label = `case ${c} ${side} ${elastic}, ${size} wires`;
    const { set, fit } = fitFor(c, side, elastic, undefined, [], size);
    assert.ok(fit.ok, `${label}: ${fit.ok || fit.reason}`);
    // The drawn wire's own surface against the loop's section.
    const line = stations(fit.plan);
    const wide = stations({ centreline: fit.plan.widthAxis });
    const o = new Vector3();
    for (const arch of ARCHES) {
      const { seats, section } = wireOf(set, arch, size);
      const wire = buildArchwireGeometry(seats, section).getAttribute("position");
      for (let i = 0; i < wire.count; i++) {
        const at = o.fromBufferAttribute(wire, i).clone();
        let k = 0, best = Infinity;
        line.forEach((q, j) => { const d = q.distanceToSquared(at); if (d < best) { best = d; k = j; } });
        at.sub(line[k]);
        const across = at.dot(wide[k]);
        const rest = Math.sqrt(Math.max(0, at.lengthSq() - across * across));
        assert.ok(Math.hypot(across / fit.plan.section[k * 2 + 1], rest / fit.plan.section[k * 2]) > 0.7, `${label}: wire inside the elastic`);
      }
    }
  }
});

test("Case 0 16–43 is reported, not drawn: 44 stands facial to 43's hook", () => {
  const { set, fit } = atRest("0", "right", "class3");
  assert.deepEqual(fit, { ok: false, reason: "blocked" });
  const toHook = set.poses["43"].clone().invert();
  const { positions } = crowns["0"]("44");
  const p = new Vector3();
  let facial = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    p.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(toHook);
    if (Math.abs(p.y - 14) < 4) facial = Math.min(facial, p.z);
  }
  assert.ok(facial < ELASTIC_HOOK_SEATS.canine.centre[2] - 10, `crown 44 reaches ${facial.toFixed(1)} beside a hook at -8.2`);
});

test("an attachment standing in the way is passed over, not through", () => {
  const { set, ends, obstacles, fit } = atRest("1", "right", "class2");
  const mid = stations(fit.plan)[150];
  const facial = new Vector3(0, 0, -1).transformDirection(set.poses["14"]);
  const block = [];
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) block.push(...mid.clone().addScaledVector(facial, 0.4).add(new Vector3(0, i * 0.08, j * 0.08)).toArray());
  const next = planInterarchElastic(hookOf(set, ends.canine), hookOf(set, ends.molar), [...obstacles, { points: block, matrix: null }]);
  assert.ok(next.ok);
  assert.ok(next.plan.clearance > -0.015);
  assert.ok(stations(next.plan)[150].clone().sub(mid).dot(facial) > 0.3);
});

test("BFP-1: a steel tie blocks along its whole strand, not only at its vertices", () => {
  for (const family of ["canine", "premolar"]) {
    const { attributes, index } = buildSteelLigatureGeometry(family, false, 0.6, { plus: null, minus: null });
    const vertices = attributes.position.array;
    const seen = surfacePoints(vertices, index.array, 0.5);
    // The widest stretch of drawn strand an obstacle point does not reach.
    const gap = (points) => {
      let widest = 0;
      const at = new Vector3();
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(attributes.position, index.getX(t + k)));
        if (Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) < 1) continue;
        at.copy(a).add(b).add(c).divideScalar(3);
        let near = Infinity;
        for (let i = 0; i < points.length; i += 3) near = Math.min(near, Math.hypot(points[i] - at.x, points[i + 1] - at.y, points[i + 2] - at.z));
        widest = Math.max(widest, near);
      }
      return widest;
    };
    assert.ok(gap(vertices) > 1, `${family}: vertices alone leave ${gap(vertices).toFixed(2)}`);
    assert.ok(gap(seen) < 0.87, `${family}: sampled surface leaves ${gap(seen).toFixed(2)}`);
  }
  // The viewer samples each tie's current shape once, and again when it is rebuilt.
  const viewer = read("../src/ClinicalViewer.tsx").replace(/\r\n/g, "\n");
  assert.match(viewer, /item\.tie\.surface \?\?= surfacePoints\(attributes\.position\.array, index \? index\.array : null, 0\.5\);\n\s+list\.push\(\{ points: item\.tie\.surface, matrix: world\(item\) \}\);/);
  assert.match(viewer, /tie\.key = geometryKey;\n\s+tie\.surface = null;/);
  assert.match(viewer, /tie\.key = "";\n\s+tie\.surface = null;/);
});

test("BFP-2: a soft flat band along the runs, gathered at the hooks, the runs opening toward the molar", () => {
  for (const [c, side, elastic] of drawn) {
    const { plan } = atRest(c, side, elastic).fit;
    const label = `case ${c} ${elasticEndsLabel(side, elastic)}`;
    const shape = (i) => plan.section[i * 2 + 1] / plan.section[i * 2];
    const { first, second, molar, canine } = plan.parts;
    assert.ok(shape(first[0] + 150) > 2.2, `${label}: flat in the middle`);
    for (const [from, to] of [molar, canine]) for (let i = from; i < to; i++) assert.ok(shape(i) < 1.6, `${label}: gathered round the hook`);
    const path = stations(plan);
    const apart = (share) => {
      const at = Math.round(share * 300);
      return path[first[0] + at].distanceTo(path[second[1] - 1 - at]);
    };
    // The edges stay clear of each other wherever the runs lie side by side.
    for (const share of [0.35, 0.5, 0.65]) assert.ok(apart(share) > 2.1 * plan.halfWidth, `${label}: ${share} along`);
    assert.ok(apart(0.65) > apart(0.35), `${label}: opens toward the molar`);
  }
});

test("BFP-2: a round wire beside the band is measured where it is, not as contact", () => {
  const { set, ends, obstacles, fit } = atRest("1", "right", "class2");
  const path = stations(fit.plan);
  const [a, b] = [path[150], path[fit.plan.parts.second[1] - 151]];
  const outward = a.clone().sub(b).normalize();
  for (const radius of [0.05, 0.12]) {
    const beside = a.clone().addScaledVector(outward, fit.plan.halfWidth + radius + 0.02);
    const next = planInterarchElastic(hookOf(set, ends.canine), hookOf(set, ends.molar), [...obstacles, { points: beside.toArray(), matrix: null, radius }]);
    assert.ok(next.ok && next.plan.clearance > 0, `radius ${radius}: ${next.ok ? next.plan.clearance.toFixed(4) : next.reason}`);
  }
});

test("BFP-2: every steel tie's trimmed ends stand off the enamel of its own tooth", () => {
  const p = new Vector3();
  for (const c of CASES) {
    const set = scene(c);
    for (const arch of ARCHES) {
      const { section } = wireOf(set, arch, "016");
      for (const q of arch) for (let d = 1; d <= 5; d++) {
        const fdi = q + d;
        const pose = set.poses[fdi];
        const toLocal = pose.clone().invert();
        const scale = new Vector3().setFromMatrixColumn(pose, 0).length();
        const radius = steelLigatureRadius(section.radius) / scale;
        // Mesial at +X, as the viewer decides it.
        const mesial = d === 1 ? (q === arch[0] ? arch[1] : arch[0]) + 1 : q + (d - 1);
        const mirrored = p.setFromMatrixPosition(set.poses[mesial]).applyMatrix4(toLocal).x > 0;
        const line = steelLigatureCentreline(familyOf(fdi), radius, null, null, mirrored ? -1 : 1);
        const { positions, index } = crowns[c](fdi);
        const enamel = surfacePoints(positions, index, 0.03);
        for (let i = 0; i < enamel.length; i += 3) p.fromArray(enamel, i).applyMatrix4(toLocal).toArray(enamel, i);
        for (const end of [line[0], line[line.length - 1]]) {
          const x = mirrored ? -end.x : end.x;
          let surface = Infinity;
          for (let i = 0; i < enamel.length; i += 3) {
            if (Math.hypot(enamel[i] - x, enamel[i + 1] - end.y) < 0.45) surface = Math.min(surface, enamel[i + 2]);
          }
          const gap = (surface - end.z - radius) * scale;
          assert.ok(gap > 0.02, `case ${c} ${fdi}: ${gap.toFixed(3)} off the enamel`);
        }
      }
    }
  }
});

// ------------------------------------------------------------- live edits
test("moving or turning an end tooth carries its end; reset restores the exact loop", () => {
  const before = atRest("1", "left", "class2").fit.plan;
  for (const move of [{ 23: shift(0.15, -0.2, 0.1) }, { 36: shift(0, 0.2, 0.15) }, { 23: turnAbout(new Vector3(0, 1, 0), 0.15) }]) {
    const { set, ends, fit } = fitFor("1", "left", "class2", move);
    assert.ok(fit.ok);
    const [fdi] = Object.keys(move);
    const part = fdi === ends.canine ? "canine" : "molar";
    const at = fit.plan.parts[part][0] + 10;
    const seat = ELASTIC_HOOK_SEATS[part].centre;
    const { mirrored, matrix } = hookOf(set, fdi);
    const centre = new Vector3(mirrored ? -seat[0] : seat[0], seat[1], seat[2]).applyMatrix4(matrix);
    assert.ok(stations(fit.plan)[at].distanceTo(centre) < 0.45, `${fdi}: still on the hook`);
    assert.notDeepEqual([...fit.plan.centreline], [...before.centreline]);
  }
  assert.deepEqual([...fitFor("1", "left", "class2").fit.plan.centreline], [...before.centreline]);
});

test("ordinary tipping and rotation of either end tooth never loses the elastic", () => {
  for (const [c, side, elastic] of drawn) {
    for (const fdi of Object.values(INTERARCH_ELASTIC_ENDS[side][elastic])) {
      for (const column of [0, 1, 2]) for (const degrees of [-12, 12]) {
        const { fit } = fitFor(c, side, elastic, { [fdi]: (pose) =>
          turnAbout(new Vector3().setFromMatrixColumn(pose, column).normalize(), degrees * Math.PI / 180)(pose) });
        const label = `case ${c} ${elasticEndsLabel(side, elastic)}: ${fdi} turned ${degrees} degrees about its ${"XYZ"[column]}`;
        assert.ok(fit.ok, label);
        assert.ok(fit.plan.clearance > -0.03, `${label}: ${fit.plan.clearance.toFixed(4)}`);
      }
    }
  }
});

test("moving a tooth between the hooks re-routes the loop facially over it", () => {
  const { set, fit } = fitFor("1", "right", "class2", { 14: (pose) => new Matrix4().makeTranslation(...new Vector3(0, 0, -1).transformDirection(pose).multiplyScalar(0.6).toArray()) });
  assert.ok(fit.ok && fit.plan.clearance > -0.015);
  assert.ok(set);
  assert.notDeepEqual([...fit.plan.centreline], [...atRest("1", "right", "class2").fit.plan.centreline]);
});

test("hooks brought together are reported; a hook freed or trapped by an edit gains or loses its elastic", () => {
  const set = scene("1");
  const near = { ...hookOf(set, "46"), matrix: hookOf(set, "46").matrix.clone().setPosition(new Vector3().setFromMatrixPosition(set.poses["13"])) };
  assert.deepEqual(planInterarchElastic(hookOf(set, "13"), near, []), { ok: false, reason: "close" });
  const facially = (by) => (pose) => new Matrix4().makeTranslation(...new Vector3(0, 0, -1).transformDirection(pose).multiplyScalar(by).toArray());
  // Bringing 43 out from behind 44 in Case 0 frees its hook; part of the way does not.
  assert.equal(fitFor("0", "right", "class3", { 43: facially(0.3) }).fit.ok, false);
  assert.equal(fitFor("0", "right", "class3", { 43: facially(2) }).fit.ok, true);
});

test("the same input always gives the same loop", () => {
  const a = fitFor("0", "left", "class3").fit.plan;
  const b = atRest("0", "left", "class3").fit.plan;
  assert.deepEqual([...a.centreline], [...b.centreline]);
  assert.deepEqual([...a.widthAxis], [...b.widthAxis]);
});

// ------------------------------------------------------- finish and wiring
test("one warm ivory, dielectric, opaque rubber", () => {
  const { color, metalness, roughness } = INTERARCH_ELASTIC_FINISH;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  assert.ok(r > g && g > b && r < 245 && b < 200, "warm, below white");
  assert.equal(metalness, 0);
  assert.ok(roughness >= 0.35 && roughness <= 0.6, "soft highlight");
});

test("viewer wiring: off by default, never picked, rebuilt only on change, disposed, session-local", () => {
  const viewer = read("../src/ClinicalViewer.tsx").replace(/\r\n/g, "\n");
  const app = read("../src/App.tsx");
  const panel = read("../src/ElasticSettings.tsx");
  const module = read("../src/interarchElastics.ts");
  assert.match(viewer, /elastics = NO_INTERARCH_ELASTICS/);
  assert.match(app, /useState<InterarchElasticAssignments>\(\{\}\)/);
  assert.match(viewer, /mesh\.name = "BM_InterarchElastic_" \+ side;\n  mesh\.visible = false;\n  mesh\.matrixAutoUpdate = false;\n  mesh\.raycast = \(\) => \{\};/);
  assert.match(viewer, /build\.key === layout &&\n\s+nearby\.every\(\(item, i\) => build\.poses\[i\]\.equals\(world\(item\)\)\)\) return build\.fit;/);
  // The appliance's own matrix, turned with the lower arch in the V1-01 preview only.
  assert.match(viewer, /const world = \(item: PlacedAppliance\) =>\n\s+opening && item\.arch === "lower" \? opening\.clone\(\)\.multiply\(item\.model\.matrix\) : item\.model\.matrix;/);
  assert.match(viewer, /mesh\.geometry\.dispose\(\);\n\s+mesh\.geometry = result\.ok \? buildInterarchElasticGeometry\(result\.plan\) : new BufferGeometry\(\);/);
  assert.match(viewer, /setup\.elastics\[side\]\.visible = brackets && state === "fits";/);
  for (const line of ["setup.elastics.right.geometry.dispose();", "setup.elastics.left.geometry.dispose();", "setup.elasticMaterial.dispose();"]) assert.ok(viewer.includes(line), line);
  assert.doesNotMatch(module, /renderOrder|depthTest|depthWrite|transparent|polygonOffset|opacity/);
  assert.doesNotMatch(module + panel, /localStorage|sessionStorage|indexedDB/);
  // No tooth- or case-specific numbers in the geometry.
  assert.doesNotMatch(module.slice(module.indexOf("// Hook seats")), /["'][1-4][1-7]["']|case\s*[01]/i);
});
