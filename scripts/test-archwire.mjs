// D6E: archwire catalogue, gauge scaling and swept geometry contracts.
// BFP-1: the wire is seated in every frozen slot and tube, in both cases.
// Runs the production module directly: node --test scripts/test-archwire.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CatmullRomCurve3, Matrix4, Quaternion, TubeGeometry, Vector3 } from "three";
import {
  ARCHWIRE_MATERIALS,
  ARCHWIRE_MATERIAL_ORDER,
  ARCHWIRE_SIZES,
  ARCHWIRE_SEAT_GAP,
  ARCHWIRE_SIZE_ORDER,
  ARCHWIRE_SLOTS,
  ARCHWIRE_STEPS_PER_SPAN,
  DEFAULT_ARCHWIRES,
  FLAT_FACE_FINISH,
  REFERENCE_DIAMETER,
  archwireCurve,
  archwireFinish,
  archwireGeometryKey,
  archwireLabel,
  archwireObstacle,
  archwireReferenceRadius,
  archwireSeat,
  archwireSection,
  buildArchwireGeometry,
} from "../src/archwire.ts";

const RING = 16; // rounded-rectangle profile: 4 corners x 4 points
const RECT = ["016x022", "017x025", "019x025"];
const ROUND = ["014", "016", "018"];
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);

// Synthetic parabolic arch, anatomical order 17..11 21..27 with mixed slot axes:
// incisors/canines/premolars gingival up, molar tubes local Y occlusal (negated),
// plus tip and torque variation as on edited teeth. Slots run along the arch,
// each turned a little out of it, some against it.
function syntheticArch({ torque = 0.18, flipMolars = true, rotate = 0 } = {}) {
  const points = [];
  const axes = [];
  const seats = [];
  for (let i = 0; i < 14; i++) {
    const s = (i - 6.5) / 6.5;
    const x = s * 24;
    const z = 18 * (1 - s * s);
    points.push(new Vector3(x, 0.6 * Math.sin(i * 1.3), z));
    const tangent = new Vector3(24, 0, -36 * s).normalize();
    const facial = new Vector3(tangent.z, 0, -tangent.x).normalize();
    const axis = new Vector3(0, 1, 0)
      .applyAxisAngle(tangent, torque * Math.sin(i))
      .applyAxisAngle(facial, 0.12 * Math.cos(i * 0.7) + (i === 4 ? rotate : 0));
    const molar = i < 3 || i > 10;
    axes.push(flipMolars && molar ? axis.negate() : axis);
    const along = tangent.clone().applyAxisAngle(new Vector3(0, 1, 0), 0.15 * Math.sin(i * 2.1) + (i === 4 ? rotate : 0));
    along.addScaledVector(axes[i], -along.dot(axes[i])).normalize();
    seats.push({ centre: points[i].clone(), along: i % 3 ? along : along.negate(), axis: axes[i].clone(), reach: molar ? 1.6 : 1 });
  }
  return { points, seats };
}

// World matrices of all 28 appliances of both prepared cases, read from the
// live viewer, and its rest anchors for the gauge.
const POSES = JSON.parse(fs.readFileSync(new URL("./test-interarch-elastics.poses.json", import.meta.url), "utf8"));
const familyOf = (fdi) => (fdi[1] <= "2" ? "standard" : fdi[1] === "3" ? "canine" : fdi[1] <= "5" ? "premolar" : "molar");
function caseArches(caseId, edit = {}) {
  return ["upper", "lower"].map((arch) => {
    const [right, left] = arch === "upper" ? ["1", "2"] : ["4", "3"];
    const order = [7, 6, 5, 4, 3, 2, 1].map((d) => right + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => left + d));
    const rest = order.map((fdi) => new Matrix4().fromArray(POSES["case" + caseId][fdi]));
    return {
      label: `case ${caseId} ${arch}`,
      teeth: order,
      matrices: rest.map((m, i) => edit[order[i]] ? edit[order[i]](m.clone()) : m),
      reference: archwireReferenceRadius(rest.map((m, i) =>
        new Vector3(0, 0, familyOf(order[i]) === "molar" ? -6.8 : -4.8).applyMatrix4(m))),
    };
  });
}
const seatsOf = ({ teeth, matrices }, section) => matrices.map((m, i) => archwireSeat(familyOf(teeth[i]), m, section));

function rings(geometry, stepsPlusOne) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const out = [];
  for (let s = 0; s < stepsPlusOne; s++) {
    const verts = []; const norms = [];
    for (let j = 0; j < RING; j++) {
      verts.push(new Vector3().fromBufferAttribute(position, s * RING + j));
      norms.push(new Vector3().fromBufferAttribute(normal, s * RING + j));
    }
    const centre = verts.reduce((c, v) => c.add(v), new Vector3()).divideScalar(RING);
    // Top-face centre lies between profile vertices 3 and 4, depth-face centre between 15 and 0.
    const height = verts[3].clone().add(verts[4]).multiplyScalar(0.5).sub(centre);
    const depth = verts[15].clone().add(verts[0]).multiplyScalar(0.5).sub(centre);
    out.push({ verts, norms, centre, height, depth });
  }
  return out;
}

const stepsFor = (seats) => (seats - 1) * ARCHWIRE_STEPS_PER_SPAN;

test("catalogue offers six nominal sizes in both materials, .016 NiTi by default", () => {
  assert.deepEqual(ARCHWIRE_MATERIAL_ORDER, ["niti", "ss"]);
  assert.deepEqual(ARCHWIRE_SIZE_ORDER, [...ROUND, ...RECT]);
  assert.deepEqual(Object.keys(ARCHWIRE_SIZES).sort(), [...ROUND, ...RECT].sort());
  for (const size of ROUND) assert.equal(ARCHWIRE_SIZES[size].depth, undefined, `${size} is round`);
  for (const size of RECT) assert.ok(ARCHWIRE_SIZES[size].depth > ARCHWIRE_SIZES[size].height, `${size} is edgewise`);
  assert.deepEqual(DEFAULT_ARCHWIRES, { upper: { material: "niti", size: "016" }, lower: { material: "niti", size: "016" } });
  assert.equal(archwireLabel({ material: "ss", size: "019x025" }), ".019 × .025 SS");
  assert.equal(archwireLabel({ material: "niti", size: "016x022" }, true), ".016×.022 NiTi");
  assert.equal(archwireLabel({ material: "niti", size: "014" }), ".014 NiTi");
});

test("NiTi keeps the approved finish; stainless is a distinct, bright metal", () => {
  assert.deepEqual(ARCHWIRE_MATERIALS.niti.finish,
    { name: "BM_NiTi_Archwire", color: "#e2e6ea", metalness: 0.92, roughness: 0.1 });
  const ss = ARCHWIRE_MATERIALS.ss.finish;
  assert.notEqual(ss.name, ARCHWIRE_MATERIALS.niti.finish.name);
  assert.ok(ss.metalness >= 0.6 && ss.metalness <= 1, "reads as metal");
  assert.ok(ss.roughness > 0.05 && ss.roughness < 0.35, "polished, not plastic");
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(ss.color.slice(i, i + 2), 16));
  assert.ok(Math.min(r, g, b) > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 16, "neutral bright steel, no colour coding");
  for (const { finish } of Object.values(ARCHWIRE_MATERIALS)) {
    assert.deepEqual(Object.keys(finish).sort(), ["color", "metalness", "name", "roughness"], "no environment or extra maps");
  }
});

test("round wires use the catalogue finish; flat faces adjust only metalness and roughness", () => {
  for (const material of ARCHWIRE_MATERIAL_ORDER) {
    const base = ARCHWIRE_MATERIALS[material].finish;
    assert.equal(archwireFinish(material, false), base, "round wire uses the exact catalogue finish");
    const flat = archwireFinish(material, true);
    assert.notEqual(flat, base, "rectangular finish is a copy, never a mutation");
    assert.equal(flat.name, `${base.name}_Rectangular`);
    assert.equal(flat.color, base.color, "same colour: no colour coding");
    close(flat.metalness, base.metalness + FLAT_FACE_FINISH.metalness, 1e-12, `${material} metalness`);
    close(flat.roughness, base.roughness + FLAT_FACE_FINISH.roughness, 1e-12, `${material} roughness`);
    assert.ok(flat.metalness >= 0.6 && flat.roughness < 0.35, "flat faces still read as polished metal");
  }
  assert.deepEqual(ARCHWIRE_MATERIALS.niti.finish,
    { name: "BM_NiTi_Archwire", color: "#e2e6ea", metalness: 0.92, roughness: 0.1 }, "catalogue unchanged");
  assert.notEqual(archwireFinish("niti", true).name, archwireFinish("ss", true).name);
});

test("reference gauge is the approved rule on rest anchors and stays fixed", () => {
  const { points } = syntheticArch();
  const spacing = points.slice(1).reduce((t, p, i) => t + p.distanceTo(points[i]), 0) / (points.length - 1);
  close(archwireReferenceRadius(points), Math.max(0.002, Math.min(0.16, spacing * 0.017)), 1e-15, "approved D6B-4 rule");
  assert.equal(archwireReferenceRadius([new Vector3(), new Vector3(0, 0, 0.01)]), 0.002, "lower clamp");
  assert.equal(archwireReferenceRadius([new Vector3(), new Vector3(0, 0, 100)]), 0.16, "upper clamp");
  // The section depends only on size and the fixed reference, never on live anchors.
  const reference = archwireReferenceRadius(points);
  assert.deepEqual(archwireSection("016", reference), { kind: "round", radius: reference });
});

test("every size scales by one dimensional factor per arch", () => {
  const reference = 0.0731;
  const perInch = (2 * reference) / REFERENCE_DIAMETER;
  for (const size of ROUND) {
    const section = archwireSection(size, reference);
    assert.equal(section.kind, "round");
    close(section.radius * 2, ARCHWIRE_SIZES[size].height * perInch, 1e-12, `${size} diameter`);
  }
  close(archwireSection("018", reference).radius / archwireSection("016", reference).radius, 18 / 16, 1e-12, ".018/.016");
  close(archwireSection("014", reference).radius / archwireSection("016", reference).radius, 14 / 16, 1e-12, ".014/.016");
  for (const size of RECT) {
    const section = archwireSection(size, reference);
    assert.equal(section.kind, "rectangular");
    const { height, depth } = ARCHWIRE_SIZES[size];
    close(section.halfHeight * 2, height * perInch, 1e-12, `${size} height`);
    close(section.halfDepth * 2, depth * perInch, 1e-12, `${size} depth`);
    close(section.halfHeight / section.halfDepth, height / depth, 1e-12, `${size} ratio`);
    assert.ok(section.corner > 0 && section.corner < section.halfHeight * 0.5, "subtly rounded edges");
  }
  // .016 x .022 shares its height with round .016 on the same scale.
  close(archwireSection("016x022", reference).halfHeight, archwireSection("016", reference).radius, 1e-12, "shared scale");
});

test("round wire: the approved tube and gauge, swept along the seated centreline", () => {
  const { points, seats } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  const now = buildArchwireGeometry(seats, archwireSection("016", reference));
  assert.ok(now instanceof TubeGeometry);
  assert.equal(now.parameters.radius, reference, "approved D6B-4 gauge");
  assert.equal(now.parameters.radialSegments, 12);
  assert.ok(now.parameters.tubularSegments >= points.length * 12, "never coarser than the approved tube");
  const position = now.getAttribute("position");
  const line = archwireCurve(seats).getPoints(6000);
  const v = new Vector3();
  for (let i = 0; i < position.count; i += 7) {
    v.fromBufferAttribute(position, i);
    close(Math.min(...line.map((q) => q.distanceTo(v))), reference, reference * 0.03, `vertex ${i} on the tube`);
  }
});

test("the centreline runs straight through every slot and bends only between them", () => {
  const { seats } = syntheticArch({ rotate: 0.5 });
  const curve = archwireCurve(seats);
  const last = seats.length - 1;
  seats.forEach((seat, i) => {
    close(curve.getPoint(i / last).distanceTo(seat.centre), 0, 1e-9, `seat ${i} centre`);
    for (const side of [-1, 1]) {
      const span = side < 0 ? i - 1 : i;
      if (span < 0 || span >= last) continue;
      const share = side < 0 ? curve.seatedShares(span).end : curve.seatedShares(span).start;
      close(share * curve.seatedShares(span).distance, seat.reach, 1e-9, `seat ${i} is held for its whole reach`);
      for (const f of [0.25, 0.5, 1]) {
        const offset = curve.getPoint((i + side * share * f) / last).sub(seat.centre);
        close(offset.length(), seat.reach * f, 1e-9, `seat ${i} distance along the slot`);
        close(Math.abs(offset.dot(seat.along)), seat.reach * f, 1e-9, `seat ${i} straight in its slot`);
      }
      // No kink where the bend begins.
      const t = (i + side * share) / last;
      const before = curve.getPoint(t).sub(curve.getPoint(t - 1e-6)).normalize();
      const after = curve.getPoint(t + 1e-6).sub(curve.getPoint(t)).normalize();
      assert.ok(before.angleTo(after) < 1e-3, `seat ${i} smooth at the slot's end`);
    }
  });
  // Onward all the way, whichever sense each appliance frame has.
  for (let k = 1; k <= 400; k++) {
    const step = curve.getPoint(k / 400).sub(curve.getPoint((k - 1) / 400));
    const i = Math.min(last - 1, Math.floor(((k - 0.5) / 400) * last));
    assert.ok(step.dot(seats[i + 1].centre.clone().sub(seats[i].centre)) > 0, `step ${k} never doubles back`);
  }
});

test("crowded teeth: neighbouring slots always leave the wire room to bend", () => {
  const seat = (x, y) => ({ centre: new Vector3(x, 0, 0), along: new Vector3(Math.cos(y), 0, Math.sin(y)), axis: new Vector3(0, 1, 0), reach: 1 });
  const curve = archwireCurve([seat(0, 0.2), seat(1.1, -0.4), seat(4, 0)]);
  const { start, end } = curve.seatedShares(0);
  close(start + end, 0.8, 1e-12, "shared out, never overlapping");
  for (let k = 0; k <= 200; k++) assert.ok(curve.getPoint(k / 200).toArray().every(Number.isFinite));
  // One tooth, or a missing neighbour, is not an error.
  assert.deepEqual(archwireCurve([seat(2, 0)]).getPoint(0.4).toArray(), [2, 0, 0]);
});

function checkRectangular(seats, section, label) {
  const geometry = buildArchwireGeometry(seats, section);
  const steps = stepsFor(seats.length);
  const perSpan = ARCHWIRE_STEPS_PER_SPAN;
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex();
  assert.equal(position.count, (steps + 1) * RING + 2 * (RING + 1), `${label} vertex count`);
  assert.equal(index.count, (steps * RING * 2 + 2 * RING) * 3, `${label} index count`);
  for (const value of position.array) assert.ok(Number.isFinite(value), `${label} finite position`);
  for (const value of normal.array) assert.ok(Number.isFinite(value), `${label} finite normal`);

  const curve = archwireCurve(seats);
  // Float32 vertices at arch-scale coordinates: 0.1% of the section is far below anything visible.
  const tol = 1e-3 * section.halfHeight;
  const all = rings(geometry, steps + 1);
  const aligned = seats.map((seat) => seat.axis.clone().normalize());
  for (let i = 1; i < aligned.length; i++) if (aligned[i].dot(aligned[i - 1]) < 0) aligned[i].negate();

  all.forEach((ring, s) => {
    // Rings lie at each slot's centre and end, then evenly across the bend.
    const span = Math.min(seats.length - 2, Math.floor(s / perSpan));
    const local = s - span * perSpan;
    const { start, end } = curve.seatedShares(span);
    const share = local === 0 ? 0 : local === perSpan ? 1 : start + ((local - 1) / (perSpan - 2)) * (1 - start - end);
    const t = (span + share) / (seats.length - 1);
    const tangent = curve.getTangent(t);
    close(ring.centre.distanceTo(curve.getPoint(t)), 0, tol, `${label} ring ${s} on centreline`);
    // True section: exact height and depth, perpendicular to the wire and to each other.
    close(ring.height.length(), section.halfHeight, tol, `${label} ring ${s} height`);
    close(ring.depth.length(), section.halfDepth, tol, `${label} ring ${s} depth`);
    close(ring.height.clone().normalize().dot(ring.depth.clone().normalize()), 0, 1e-4, `${label} ring ${s} square corners`);
    close(ring.height.clone().normalize().dot(tangent), 0, 1e-3, `${label} ring ${s} section normal to wire`);
    const extentH = Math.max(...ring.verts.map((v) => v.clone().sub(ring.centre).dot(ring.height.clone().normalize())));
    const extentD = Math.max(...ring.verts.map((v) => v.clone().sub(ring.centre).dot(ring.depth.clone().normalize())));
    close(extentH, section.halfHeight, tol, `${label} ring ${s} height extent`);
    close(extentD, section.halfDepth, tol, `${label} ring ${s} depth extent`);
    // Continuous roll: no flip, no sudden turn between neighbouring rings.
    if (s > 0) {
      const turn = ring.height.clone().normalize().angleTo(all[s - 1].height.clone().normalize());
      assert.ok(turn < 0.25, `${label} ring ${s} roll step ${turn.toFixed(3)} rad`);
    }
    // From one end of a slot to the other, the section's height lies along
    // that slot's height axis: its flat back stays parallel to the floor.
    if (local <= 1 || local >= perSpan - 1) {
      const slot = local <= 1 ? span : span + 1;
      close(ring.height.clone().normalize().dot(aligned[slot]), 1, 1e-5, `${label} seat ${slot} slot alignment`);
    }
  });

  // Outward faces: winding, stored normals and centre-to-surface direction agree.
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  for (let f = 0; f < index.count; f += 3) {
    const [i0, i1, i2] = [index.getX(f), index.getX(f + 1), index.getX(f + 2)];
    a.fromBufferAttribute(position, i0); b.fromBufferAttribute(position, i1); c.fromBufferAttribute(position, i2);
    const face = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    if (face.lengthSq() < 1e-24) continue;
    n.fromBufferAttribute(normal, i0).add(new Vector3().fromBufferAttribute(normal, i1)).add(new Vector3().fromBufferAttribute(normal, i2));
    assert.ok(face.dot(n) > 0, `${label} face ${f / 3} winding matches its normals`);
  }
  for (const ring of all) ring.verts.forEach((v, j) =>
    assert.ok(ring.norms[j].dot(v.clone().sub(ring.centre)) > 0, `${label} outward normal`));
  return { geometry, all };
}

test("rectangular sections are true, outward and continuous on a synthetic arch", () => {
  const { points, seats } = syntheticArch();
  for (const size of RECT) checkRectangular(seats, archwireSection(size, archwireReferenceRadius(points)), `synthetic ${size}`);
});

test("rectangular roll follows rotated and tilted teeth without flips", () => {
  // A tooth rotated 30 degrees and strong torque variation.
  const hard = syntheticArch({ torque: 0.4, rotate: 0.52 });
  checkRectangular(hard.seats, archwireSection("019x025", archwireReferenceRadius(hard.points)), "rotated tooth");
  // Opposite slot axis conventions (molar tubes) must not twist the wire a half turn.
  const plain = syntheticArch({ flipMolars: false });
  const flipped = syntheticArch({ flipMolars: true });
  const section = archwireSection("017x025", archwireReferenceRadius(plain.points));
  const p = buildArchwireGeometry(plain.seats, section).getAttribute("position").array;
  const q = buildArchwireGeometry(flipped.seats, section).getAttribute("position").array;
  const steps = stepsFor(plain.seats.length);
  // Same surface up to the profile's half-turn symmetry: every vertex set matches as a set per ring.
  for (let s = 0; s <= steps; s++) {
    const ringP = []; const ringQ = [];
    for (let j = 0; j < RING; j++) {
      ringP.push(new Vector3(p[(s * RING + j) * 3], p[(s * RING + j) * 3 + 1], p[(s * RING + j) * 3 + 2]));
      ringQ.push(new Vector3(q[(s * RING + j) * 3], q[(s * RING + j) * 3 + 1], q[(s * RING + j) * 3 + 2]));
    }
    for (const v of ringP) close(Math.min(...ringQ.map((w) => w.distanceTo(v))), 0, 1e-5, `ring ${s} symmetric`);
  }
});

test("both prepared cases sweep cleanly in every rectangular size", () => {
  for (const caseId of ["0", "1"]) {
    for (const arch of caseArches(caseId)) {
      for (const size of RECT) {
        const section = archwireSection(size, arch.reference);
        checkRectangular(seatsOf(arch, section), section, `${arch.label} ${size}`);
      }
    }
  }
});

// ------------------------------------------------ BFP-1: seated in the frozen appliances
const GLBS = {
  standard: ["BracketMotion_Twin_Standard_D2R2"], canine: ["Canine_Right", "Canine_Left"], premolar: ["Premolar_Right", "Premolar_Left"],
  molar: ["BracketMotion_D4B_Molar_Tube_Right", "BracketMotion_D4B_Molar_Tube_Left"],
};
// Points over the whole frozen surface around the slot or lumen, at most
// `cell` local units apart (both hands of a family).
function slotSurface(file, cell = 0.35) {
  const buf = fs.readFileSync(new URL(`../public/appliances/${file}.glb`, import.meta.url));
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString("utf8"));
  // The mesh in the file's scene frame, as the viewer places it.
  const own = ({ matrix, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) => (matrix ? new Matrix4().fromArray(matrix)
    : new Matrix4().compose(new Vector3(...translation), new Quaternion(...rotation), new Vector3(...scale)));
  const find = (i, parent) => {
    const node = json.nodes[i];
    const world = parent.clone().multiply(own(node));
    return node.mesh !== undefined ? { mesh: node.mesh, world } : (node.children ?? []).map((child) => find(child, world)).find(Boolean);
  };
  const { mesh, world } = json.scenes[json.scene ?? 0].nodes.map((i) => find(i, new Matrix4())).find(Boolean);
  const view = (i) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[i];
    const from = buf.byteOffset + 28 + jsonLength + (json.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
    const Type = componentType === 5126 ? Float32Array : componentType === 5125 ? Uint32Array : Uint16Array;
    const n = count * (type === "VEC3" ? 3 : 1);
    return new Type(buf.buffer.slice(from, from + n * Type.BYTES_PER_ELEMENT));
  };
  const [{ attributes, indices }] = json.meshes[mesh].primitives;
  const position = view(attributes.POSITION);
  const index = view(indices);
  const out = new Map(); // one point per small cell is enough
  const [a, b, c, p] = [0, 1, 2, 3].map(() => new Vector3());
  for (let f = 0; f < index.length; f += 3) {
    a.fromArray(position, index[f] * 3); b.fromArray(position, index[f + 1] * 3); c.fromArray(position, index[f + 2] * 3);
    for (const v of [a, b, c]) v.applyMatrix4(world);
    if (Math.min(a.y, b.y, c.y) > 4.5 || Math.max(a.y, b.y, c.y) < -4.5 || Math.max(a.z, b.z, c.z) < -13) continue;
    const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / cell));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      p.copy(a).multiplyScalar((n - i - j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n);
      if (Math.abs(p.y) < 4.5 && p.z > -13 && p.z < -3) out.set([p.x, p.y, p.z].map((n) => Math.round(n * 5)).join(), p.clone());
    }
  }
  return [...out.values()];
}
// Both hands together, in order along the slot.
const SURFACES = Object.fromEntries(Object.entries(GLBS).map(([family, files]) =>
  [family, files.flatMap((file) => slotSurface(file)).sort((a, b) => a.x - b.x)]));
const firstFrom = (points, x) => {
  let lo = 0, hi = points.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (points[mid].x < x) lo = mid + 1; else hi = mid; }
  return lo;
};

// Deepest frozen metal inside the wire's section around seat i, in the
// appliance's local units (0 when the wire is clear of it).
function metalInWire(arch, section, curve, i) {
  const last = arch.teeth.length - 1;
  const matrix = arch.matrices[i];
  const scale = new Vector3().setFromMatrixColumn(matrix, 0).length();
  const toLocal = matrix.clone().invert();
  const line = [];
  for (let k = -40; k <= 40; k++) {
    const u = i + (k / 40) * 0.75;
    if (u >= 0 && u <= last) line.push(curve.getPoint(u / last).applyMatrix4(toLocal));
  }
  const [hh, hd] = (section.kind === "round" ? [section.radius, section.radius] : [section.halfHeight, section.halfDepth]).map((n) => n / scale);
  const reach = Math.hypot(hh, hd);
  const surface = SURFACES[familyOf(arch.teeth[i])];
  let worst = 0;
  const ab = new Vector3(), o = new Vector3(), h = new Vector3(), d = new Vector3();
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1], b = line[k];
    ab.subVectors(b, a);
    const length = ab.length();
    if (length < 1e-9) continue;
    ab.divideScalar(length);
    h.set(0, 1, 0).addScaledVector(ab, -ab.y).normalize();
    d.crossVectors(ab, h);
    const lo = Math.min(a.x, b.x) - reach, hi = Math.max(a.x, b.x) + reach;
    for (let j = firstFrom(surface, lo); j < surface.length && surface[j].x <= hi; j++) {
      const p = surface[j];
      o.subVectors(p, a);
      const s = o.dot(ab);
      if (s < 0 || s > length) continue;
      o.addScaledVector(ab, -s);
      const depth = section.kind === "round" ? hh - o.length() : Math.min(hh - Math.abs(o.dot(h)), hd - Math.abs(o.dot(d)));
      if (depth > worst) worst = depth;
    }
  }
  return worst;
}

test("BFP-1: the slot constants are the frozen appliances' own floor and lumen", () => {
  for (const [family, slot] of Object.entries(ARCHWIRE_SLOTS)) {
    const inside = SURFACES[family].filter((p) => Math.abs(p.x) <= slot.reach);
    if (slot.kind === "floor") {
      // Metal lies at the floor all along the reach, and none stands in the channel facial to it.
      for (let x = -Math.floor(slot.reach); x <= slot.reach; x++) {
        assert.ok(inside.some((p) => Math.abs(p.x - x) < 0.6 && Math.abs(p.y) < 1 && Math.abs(p.z - slot.z) < 0.01), `${family}: floor at x ${x}`);
      }
      assert.ok(!inside.some((p) => Math.abs(p.y) < 2.25 && p.z < slot.z - 0.01), `${family}: open channel`);
    } else {
      assert.ok(!inside.some((p) => Math.abs(p.y) < 2.7 && Math.abs(p.z - slot.z) < 2.2), `${family}: open lumen`);
      for (const side of [-1, 1]) for (const axis of ["y", "z"]) {
        const centre = axis === "y" ? 0 : slot.z;
        const other = axis === "y" ? "z" : "y";
        const wall = Math.min(...inside.filter((p) => Math.abs(p.x) < 5 && Math.abs(p[other] - (other === "y" ? 0 : slot.z)) < 0.5 && side * (p[axis] - centre) > 0).map((p) => side * (p[axis] - centre)));
        close(wall, axis === "y" ? 2.8 : 3.16, 0.05, `${family}: lumen centred in ${axis}`);
      }
    }
  }
});

test("BFP-1: the whole section lies on the slot floor, or centred in the tube, at every size", () => {
  for (const [family, slot] of Object.entries(ARCHWIRE_SLOTS)) {
    const matrix = new Matrix4().compose(new Vector3(3, -2, 1), new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0.4).normalize(), 0.7), new Vector3(0.1, 0.1, 0.1));
    for (const size of ARCHWIRE_SIZE_ORDER) {
      const section = archwireSection(size, 0.09);
      const seat = archwireSeat(family, matrix, section);
      const local = seat.centre.clone().applyMatrix4(matrix.clone().invert());
      const halfDepth = (section.kind === "round" ? section.radius : section.halfDepth) / 0.1;
      close(local.x, 0, 1e-9, family); close(local.y, 0, 1e-9, family);
      if (slot.kind === "lumen") close(local.z, slot.z, 1e-9, `${family} ${size} centred`);
      else close(local.z + halfDepth, slot.z - ARCHWIRE_SEAT_GAP, 1e-9, `${family} ${size}: the wire's back is at the floor`);
      close(seat.reach, slot.reach * 0.1, 1e-9, "reach in world units");
      close(seat.along.length(), 1, 1e-12, "unit direction");
    }
  }
});

test("BFP-1: no wire of any size cuts any bracket or tube, in either case", () => {
  for (const caseId of ["0", "1"]) for (const arch of caseArches(caseId)) for (const size of ARCHWIRE_SIZE_ORDER) {
    const section = archwireSection(size, arch.reference);
    const curve = archwireCurve(seatsOf(arch, section));
    arch.teeth.forEach((fdi, i) => {
      const depth = metalInWire(arch, section, curve, i);
      assert.ok(depth <= 0.02, `${arch.label} ${size} at ${fdi}: metal ${depth.toFixed(2)} local units inside the wire`);
    });
  }
});

test("BFP-1: the same check catches the single-point path it replaced", () => {
  // A smooth curve through one point per slot floor: the D6E centreline.
  for (const caseId of ["0", "1"]) {
    let cut = 0;
    for (const arch of caseArches(caseId)) {
      const section = archwireSection("016", arch.reference);
      const curve = new CatmullRomCurve3(arch.matrices.map((m, i) =>
        new Vector3(0, 0, familyOf(arch.teeth[i]) === "molar" ? -6.8 : -4.8).applyMatrix4(m)), false, "centripetal");
      cut += arch.teeth.filter((_, i) => metalInWire(arch, section, curve, i) > 0.2).length;
    }
    assert.ok(cut >= 20, `case ${caseId}: the old path cut ${cut} appliances`);
  }
});

test("BFP-1: the wire stays seated when teeth are moved, rotated and tipped", () => {
  const edit = (axis, angle, shift) => (m) => {
    const at = new Vector3().setFromMatrixPosition(m);
    return new Matrix4().makeTranslation(...at.clone().add(new Vector3(...shift)).toArray())
      .multiply(new Matrix4().makeRotationAxis(new Vector3(...axis).normalize(), angle))
      .multiply(new Matrix4().makeTranslation(...at.negate().toArray())).multiply(m);
  };
  const edits = { 12: edit([0, 1, 0], 0.3, [0, 0.8, 0]), 24: edit([0, 0, 1], 0.25, [0, -0.6, 0.4]), 33: edit([1, 0, 0], 0.3, [0.3, 0.5, 0]), 46: edit([0, 1, 0], -0.15, [0, 0.4, 0]) };
  for (const arch of caseArches("1", edits)) for (const size of ["016", "019x025"]) {
    const section = archwireSection(size, arch.reference);
    const curve = archwireCurve(seatsOf(arch, section));
    arch.teeth.forEach((fdi, i) => assert.ok(metalInWire(arch, section, curve, i) <= 0.02, `edited ${arch.label} ${size} at ${fdi}`));
  }
});

test("BFP-1: what others route around is the wire's real section, not a circle around it", () => {
  const { points, seats } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  const round = archwireSection("016", reference);
  assert.equal(archwireObstacle(seats, round).radius, round.radius);
  const line = archwireCurve(seats).getPoints(3000);
  for (const size of RECT) {
    const section = archwireSection(size, reference);
    const { points: solid, radius } = archwireObstacle(seats, section);
    assert.equal(radius, 0);
    let least = Infinity, most = 0;
    const v = new Vector3();
    for (let i = 0; i < solid.length; i += 3 * 7) {
      v.fromArray(solid, i);
      const d = Math.min(...line.map((q) => q.distanceTo(v)));
      least = Math.min(least, d); most = Math.max(most, d);
    }
    close(least, section.halfHeight, section.halfHeight * 0.06, `${size} thin side`);
    assert.ok(most <= Math.hypot(section.halfHeight, section.halfDepth), `${size} corners`);
  }
});

test("terminal ends are closed by flat caps at the end anchors", () => {
  const { points, seats } = syntheticArch();
  const section = archwireSection("019x025", archwireReferenceRadius(points));
  const geometry = buildArchwireGeometry(seats, section);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const curve = archwireCurve(seats);
  const capStart = (stepsFor(points.length) + 1) * RING;
  for (const [cap, anchor, t, sign] of [[capStart, points[0], 0, -1], [capStart + RING + 1, points.at(-1), 1, 1]]) {
    close(new Vector3().fromBufferAttribute(position, cap).distanceTo(anchor), 0, 1e-5, "cap centre on end anchor");
    const outward = curve.getTangent(t).multiplyScalar(sign);
    for (let j = 0; j <= RING; j++) {
      close(new Vector3().fromBufferAttribute(normal, cap + j).dot(outward), 1, 1e-6, "flat cap normal");
      const v = new Vector3().fromBufferAttribute(position, cap + j).sub(anchor);
      close(v.dot(outward), 0, 1e-5, "cap is planar");
      assert.ok(v.length() <= Math.hypot(section.halfDepth, section.halfHeight) + 1e-5, "cap within section");
    }
  }
});

test("geometry key: size, seats and slot roll invalidate; material never does", () => {
  const { points, seats } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  const round = archwireSection("016", reference);
  const rect = archwireSection("019x025", reference);
  const change = (edit) => seats.map((seat, i) => (i === 5 ? { ...seat, ...edit(seat) } : seat));
  const rolled = change((seat) => ({ axis: seat.axis.clone().applyAxisAngle(seat.along, 0.2) }));
  const moved = change((seat) => ({ centre: seat.centre.clone().add(new Vector3(0.01, 0, 0)) }));
  const turned = change((seat) => ({ along: seat.along.clone().applyAxisAngle(seat.axis, 0.2) }));
  assert.equal(archwireGeometryKey(round, seats), archwireGeometryKey(round, rolled), "round ignores roll");
  assert.notEqual(archwireGeometryKey(rect, seats), archwireGeometryKey(rect, rolled), "rectangular roll invalidates");
  assert.notEqual(archwireGeometryKey(round, seats), archwireGeometryKey(round, moved), "seat move invalidates");
  assert.notEqual(archwireGeometryKey(round, seats), archwireGeometryKey(round, turned), "a turned slot invalidates, though its centre stays");
  assert.notEqual(archwireGeometryKey(round, seats), archwireGeometryKey(archwireSection("018", reference), seats), "size invalidates");
  for (const a of RECT) for (const b of RECT) if (a !== b) {
    assert.notEqual(archwireGeometryKey(archwireSection(a, reference), seats), archwireGeometryKey(archwireSection(b, reference), seats), `${a} vs ${b}`);
  }
  // The key is computed from geometry inputs alone: the same inputs give the same key.
  assert.equal(archwireGeometryKey(rect, seats.map((s) => ({ ...s, centre: s.centre.clone(), along: s.along.clone(), axis: s.axis.clone() }))),
    archwireGeometryKey(rect, seats));
});

test("repeated size changes build independent geometries that dispose cleanly", () => {
  const { points, seats } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  let disposed = 0;
  for (let cycle = 0; cycle < 4; cycle++) {
    for (const size of [...ROUND, ...RECT]) {
      const geometry = buildArchwireGeometry(seats, archwireSection(size, reference));
      geometry.addEventListener("dispose", () => { disposed += 1; });
      geometry.dispose();
    }
  }
  assert.equal(disposed, 24);
});
