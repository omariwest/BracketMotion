// V1-01: the bite check, the illustrative opening and the composite pads, on
// both prepared cases' crowns and the live viewer's own appliance poses.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-bite-raisers.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Quaternion, Vector3 } from "three";
import { archwireReferenceRadius, archwireSeat, archwireSection } from "../src/archwire.ts";
import {
  BITE_OPENING,
  BITE_TOUCH,
  CrownSolid,
  RAISER_LIMITS,
  RAISER_OPPOSING,
  RAISER_TEETH,
  biteHinge,
  biteOpening,
  biteWire,
  buildRaiserGeometry,
  checkBite,
  contactsByTooth,
  deepestInside,
  planRaiserPad,
} from "../src/biteRaisers.ts";
import { surfacePoints } from "../src/interarchElastics.ts";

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
  molarR: "BracketMotion_D4B_Molar_Tube_Right", molarL: "BracketMotion_D4B_Molar_Tube_Left",
};
const attachments = Object.fromEntries(Object.entries(FILES).map(([key, file]) => {
  const { positions, index } = [...loadGlb(`../public/appliances/${file}.glb`).values()][0];
  return [key, surfacePoints(positions, index, 1.1)];
}));
const QUADRANT = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = ["", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
const familyOf = (fdi) => (fdi[1] <= "2" ? "standard" : fdi[1] === "3" ? "canine" : fdi[1] <= "5" ? "premolar" : "molar");
const keyOf = (poses, fdi) => {
  const family = familyOf(fdi);
  if (family === "standard") return family;
  const step = fdi[1] === "7" ? -1 : 1;
  const beside = new Vector3().setFromMatrixPosition(poses[fdi[0] + (Number(fdi[1]) + step)]).applyMatrix4(poses[fdi].clone().invert());
  const distal = Math.sign(beside.x) * step;
  return family + ((family === "molar" ? distal > 0 : distal < 0) ? "L" : "R");
};
const ARCHES = [["upper", "1", "2"], ["lower", "4", "3"]];

// One prepared case as the viewer hands it to the check; `move` shifts teeth.
const solids = new Map();
function bite(c, move = {}) {
  const meshes = loadGlb(`../public/appliance-preview/case${c}.glb`);
  const poses = Object.fromEntries(Object.entries(POSES["case" + c]).map(([fdi, m]) => [fdi, new Matrix4().fromArray(m)]));
  const teeth = Object.keys(poses).map((fdi) => {
    const { positions, index } = meshes.get(`${QUADRANT[fdi[0]]}-${TOOTH[fdi[1]]}`);
    if (!solids.has(c + fdi)) solids.set(c + fdi, new CrownSolid(positions, index));
    const shift = new Matrix4().makeTranslation(...(move[fdi] ?? [0, 0, 0]));
    return {
      fdi, arch: fdi[0] <= "2" ? "upper" : "lower", crown: solids.get(c + fdi), crownPoints: positions, crownToArch: shift,
      attachmentPoints: attachments[keyOf(poses, fdi)], attachmentToArch: shift.clone().multiply(poses[fdi]),
    };
  });
  const at = (fdi) => teeth.find((tooth) => tooth.fdi === fdi);
  const wires = ARCHES.map(([arch, right, left]) => {
    const order = [7, 6, 5, 4, 3, 2, 1].map((d) => right + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => left + d));
    const section = archwireSection("016", archwireReferenceRadius(order.map((fdi) =>
      new Vector3(0, 0, familyOf(fdi) === "molar" ? -6.8 : -4.8).applyMatrix4(poses[fdi]))));
    return biteWire(arch, order, order.map((fdi) => archwireSeat(familyOf(fdi), at(fdi).attachmentToArch, section)), section);
  });
  // The axis as the viewer finds it, from the crowns alone.
  let front = -Infinity, back = Infinity;
  const tip = (fdi) => {
    const p = at(fdi).crownPoints;
    let best = 1;
    for (let i = 1; i < p.length; i += 3) if (p[i] > p[best]) best = i;
    return { y: p[best], z: p[best + 1] };
  };
  for (const { arch, crownPoints } of teeth) if (arch === "lower") for (let i = 2; i < crownPoints.length; i += 3) {
    front = Math.max(front, crownPoints[i]); back = Math.min(back, crownPoints[i]);
  }
  const [a, b] = [tip("31"), tip("41")];
  const hinge = biteHinge({ y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, front - back);
  return { teeth, at, wires, hinge, opening: biteOpening(hinge) };
}
const finish = (job) => { let step = job.next(); while (!step.done) step = job.next(); return step.value; };
const found = (set, opening = null) => finish(checkBite(set.teeth, set.wires, opening));
const pairs = (list) => list.map((item) => `${item.fdi ?? item.span}/${item.against}`);
const close = (actual, expected, within, what) => assert.ok(Math.abs(actual - expected) <= within, `${what}: ${actual} against ${expected}`);

// A closed box, two units wide, as a crown.
const BOX = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) BOX.push(x, y, z);
const BOX_INDEX = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

test("crown solid: inside, outside and depth on a box, in any pose and size", () => {
  const box = new CrownSolid(BOX, BOX_INDEX);
  assert.equal(box.contains(0.31, 0.17, -0.23), true);
  for (const p of [[1.2, 0.1, 0.2], [0.3, 1.01, 0.2], [0.3, -4, 0.2]]) assert.equal(box.contains(...p), false);
  close(box.distance(0.1, 0.2, 0.7), 0.3, 1e-6, "to the nearest face");
  close(box.distance(3, 0, 0), 2, 1e-6, "from outside");
  const pose = new Matrix4().compose(new Vector3(5, -2, 7), new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.8), new Vector3(3, 3, 3));
  const point = new Vector3(0.1, 0.2, 0.7).applyMatrix4(pose);
  close(deepestInside([...point.toArray(), 100, 100, 100], pose.clone().invert(), box), 0.3, 1e-6, "in the crown's units");
});

test("opening: one rigid turn, the front drops more than the back, and it undoes exactly", () => {
  const motion = biteOpening({ y: 40, z: -60 });
  const at = (y, z) => new Vector3(3, y, z).applyMatrix4(motion);
  assert.ok(at(0, 20).y < at(0, -10).y && at(0, -10).y < 0, "both drop, the front more");
  assert.ok(at(0, 20).z < 20, "and swing back, as about an axis above and behind");
  assert.equal(at(0, 20).x, 3);
  close(motion.determinant(), 1, 1e-12, "no scaling or mirroring");
  const back = motion.clone().invert().multiply(motion).elements;
  new Matrix4().elements.forEach((value, i) => close(back[i], value, 1e-12, "undone"));
  assert.deepEqual(biteOpening({ y: 40, z: -60 }, 0).elements, new Matrix4().elements);
});

const sets = { 0: bite("0"), 1: bite("1") };
const originals = { 0: found(sets[0]), 1: found(sets[1]) };
const raised = { 0: found(sets[0], sets[0].opening), 1: found(sets[1], sets[1].opening) };

test("Case 0 original: names each attachment and wire span inside an opposing crown, deepest first", () => {
  const { attachments: list, wires } = originals[0];
  assert.deepEqual(pairs(list).sort(), ["31/11", "31/21", "32/21", "41/11", "42/12", "44/14", "45/15", "47/17"]);
  assert.equal(list[0].fdi, "45");
  assert.ok(list.every((item, i) => !i || item.depth <= list[i - 1].depth));
  // Against the independent Embree measurement in the V1-01 evidence.
  for (const [pair, depth] of [["45/15", 1.31], ["31/21", 1.07], ["47/17", 0.97], ["41/11", 0.95], ["42/12", 0.94]]) {
    close(list.find((item) => `${item.fdi}/${item.against}` === pair).depth, depth, 0.12, pair);
  }
  assert.deepEqual(pairs(wires).sort(), ["31–32/21", "41–31/11", "42–43/12", "44–45/14", "45–46/15"]);
  assert.deepEqual(contactsByTooth(list).find(({ fdi }) => fdi === "31").against, ["21", "11"]);
});

test("Case 1 original: crowns overlap, but no attachment or wire is inside an opposing crown", () => {
  assert.deepEqual(originals[1].attachments, []);
  assert.deepEqual(originals[1].wires, []);
  assert.ok(originals[1].crowns.length > 0);
  assert.deepEqual(originals[1].sameArch, []);
});

test("preview: no opposing contact is left in either case, by the same opening", () => {
  assert.equal(BITE_OPENING.degrees, 2);
  for (const c of [0, 1]) for (const kind of ["attachments", "wires", "crowns"]) assert.deepEqual(raised[c][kind], [], `case ${c} ${kind}`);
});

// The axis is an average, not this patient's: a nearer one drops the front less.
test("preview: with the axis a fifth nearer, farther, higher or lower, 45 in 15 alone is borderline", () => {
  for (const c of [0, 1]) {
    const { hinge, at } = sets[c];
    const y = Math.max(...["31", "41"].map((fdi) => at(fdi).crown.hi[1])), z = at("31").crown.hi[2];
    for (const [up, back] of [[0.8, 1], [1.2, 1], [1, 0.8], [1, 1.2]]) {
      const motion = biteOpening({ y: y + (hinge.y - y) * up, z: z + (hinge.z - z) * back });
      const { attachments: list, wires } = found(sets[c], motion);
      const nearer = c === 0 && back < 1;
      assert.deepEqual([pairs(list), wires], [nearer ? ["45/15"] : [], []], `case ${c}, up x${up}, back x${back}`);
      if (nearer) assert.ok(list[0].depth < 0.1);
    }
  }
});

test("43–44: the lower wire runs through 44 to exactly the same depth in both bites", () => {
  assert.deepEqual(pairs(originals[0].sameArch), ["43–44/44"]);
  assert.ok(originals[0].sameArch[0].depth > 1);
  assert.deepEqual(raised[0].sameArch, originals[0].sameArch);
});

test("the check follows the teeth: a moved tooth gains or loses its contact, the rest stand", () => {
  const away = found(bite("0", { 45: [0, -2.5, 0] }));
  assert.ok(!pairs(away.attachments).includes("45/15"));
  assert.ok(pairs(away.attachments).includes("47/17"));
  const into = found(bite("1", { 41: [0, 2.5, -1] }));
  assert.ok(into.attachments.every(({ fdi, depth }) => fdi === "41" && depth > BITE_TOUCH) && into.crowns.some(({ fdi }) => fdi === "41"));
});

const pads = Object.fromEntries([0, 1].flatMap((c) => RAISER_TEETH.map((fdi) => [`${c} ${fdi}`, planRaiserPad(fdi, sets[c].teeth, sets[c].opening)])));

test("pads: one closed, outward-facing surface on each lower first molar", () => {
  for (const [name, fit] of Object.entries(pads)) {
    assert.ok(fit.ok, `${name}: ${fit.reason}`);
    const { positions, index } = fit.pad;
    assert.ok(positions.every(Number.isFinite), name);
    const edges = new Map();
    let volume = 0;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < index.length; i += 3) {
      const t = [index[i], index[i + 1], index[i + 2]];
      t.forEach((v, k) => { const key = `${v}-${t[(k + 1) % 3]}`; edges.set(key, (edges.get(key) ?? 0) + 1); });
      volume += a.fromArray(positions, t[0] * 3).dot(b.fromArray(positions, t[1] * 3).cross(c.fromArray(positions, t[2] * 3))) / 6;
    }
    for (const [key, n] of edges) assert.ok(n === 1 && edges.get(key.split("-").reverse().join("-")) === 1, `${name}: edge ${key}`);
    assert.ok(volume > 20, `${name}: volume ${volume}`);
  }
});

test("pads: bonded into the enamel, resting on real opposing cusps, inside none of them", () => {
  for (const [name, { pad }] of Object.entries(pads)) {
    const set = sets[name[0]];
    const { crown } = set.at(pad.fdi);
    const rim = Math.max(...pad.index.subarray(0, pad.shown)) + 1 - 84; // the last ring of the upper surface

    for (let n = 0; n < pad.positions.length / 3; n++) {
      const p = pad.positions.subarray(n * 3, n * 3 + 3);
      // The rim and the whole underside lie in the enamel; the top never does.
      if (n >= rim) assert.ok(crown.contains(...p), `${name}: point ${n} hangs off the enamel`);
      else if (n < rim - 84) assert.ok(!crown.contains(...p), `${name}: point ${n} sinks into the tooth`);
    }
    assert.ok(pad.thinnest >= RAISER_LIMITS.thinnest && pad.thickest <= RAISER_LIMITS.thickest, name);
    assert.ok(pad.contacts.length > 0 && pad.contacts.every((fdi) => RAISER_OPPOSING[pad.fdi].includes(fdi)), name);
    const toUpper = sets[name[0]].opening;
    for (const fdi of RAISER_OPPOSING[pad.fdi]) {
      const upper = set.at(fdi).crown;
      assert.equal(deepestInside(pad.positions, toUpper, upper), 0, `${name} inside ${fdi}`);
      if (!pad.contacts.includes(fdi)) continue;
      let nearest = Infinity;
      const p = new Vector3();
      for (let n = 0; n < rim; n++) { p.fromArray(pad.positions, n * 3).applyMatrix4(toUpper); nearest = Math.min(nearest, upper.distance(p.x, p.y, p.z)); }
      assert.ok(nearest < 0.05, `${name}: ${nearest} short of ${fdi}`);
    }
  }
});

test("pads: planned the same way every time, shaded from the upper surface", () => {
  const { pad } = pads["0 46"];
  assert.deepEqual(planRaiserPad("46", sets[0].teeth, sets[0].opening).pad, pad);
  const geometry = buildRaiserGeometry(pad);
  const normals = geometry.getAttribute("normal");
  for (let n = 0; n < normals.count; n++) assert.ok(Number.isFinite(normals.getY(n)));
  assert.ok(normals.getY(0) > 0.8, "the table faces the upper teeth");
  geometry.dispose();
});

test("pads: no pad where it could not be believed, and why", () => {
  const { teeth, opening } = sets[0];
  const without = (...ids) => teeth.filter(({ fdi }) => !ids.includes(fdi));
  const reason = (...args) => { const fit = planRaiserPad(...args); assert.equal(fit.ok, false); return fit.reason; };
  assert.match(reason("46", without("46"), opening), /46 is absent/);
  assert.match(reason("46", without("15", "16", "17"), opening), /no upper molar/);
  assert.match(reason("46", teeth, biteOpening(sets[0].hinge, 0)), /too little room/);
  assert.match(reason("46", teeth, biteOpening(sets[0].hinge, 7)), /too tall/);
});

test("the opening and the pads are never chosen by case or by the contacts found", () => {
  const source = read("../src/biteRaisers.ts").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(source, /\bcase\s*[=:"'0-9]|caseId|previewCase/i);
  assert.equal(biteHinge.length, 2);
  assert.doesNotMatch(source.split("export function* checkBite")[0], /degrees\s*[-+*]?=[^=]/);
});