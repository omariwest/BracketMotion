// D6E: archwire catalogue, gauge scaling and swept geometry contracts.
// Runs the production module directly: node --test scripts/test-archwire.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CatmullRomCurve3, TubeGeometry, Vector3 } from "three";
import {
  ARCHWIRE_MATERIALS,
  ARCHWIRE_MATERIAL_ORDER,
  ARCHWIRE_SIZES,
  ARCHWIRE_SIZE_ORDER,
  DEFAULT_ARCHWIRES,
  FLAT_FACE_FINISH,
  REFERENCE_DIAMETER,
  archwireFinish,
  archwireGeometryKey,
  archwireLabel,
  archwireReferenceRadius,
  archwireSection,
  buildArchwireGeometry,
} from "../src/archwire.ts";

const RING = 16; // rounded-rectangle profile: 4 corners x 4 points
const RECT = ["016x022", "017x025", "019x025"];
const ROUND = ["014", "016", "018"];
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);

// Synthetic parabolic arch, anatomical order 17..11 21..27 with mixed slot axes:
// incisors/canines/premolars gingival up, molar tubes local Y occlusal (negated),
// plus tip and torque variation as on edited teeth.
function syntheticArch({ torque = 0.18, flipMolars = true, rotate = 0 } = {}) {
  const points = [];
  const axes = [];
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
  }
  return { points, axes };
}

// Real arch geometry from both prepared cases: facial centres in FDI order with
// each tooth's transferred long axis (molars negated as the tube frames are).
function caseArches(caseId) {
  const manifest = JSON.parse(fs.readFileSync(new URL(`../public/appliance-preview/case${caseId}.appliance-frames.json`, import.meta.url), "utf8"));
  const frames = new Map(manifest.teeth.map((t) => [t.fdi, t.frame]));
  return ["upper", "lower"].map((arch) => {
    const [right, left] = arch === "upper" ? ["1", "2"] : ["4", "3"];
    const order = [7, 6, 5, 4, 3, 2, 1].map((d) => right + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => left + d));
    return {
      label: `case ${caseId} ${arch}`,
      points: order.map((fdi) => new Vector3(...frames.get(fdi).facial_centre)),
      axes: order.map((fdi) => {
        const axis = new Vector3(...frames.get(fdi).long_axis).normalize();
        return Number(fdi[1]) >= 6 ? axis.negate() : axis;
      }),
    };
  });
}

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

const stepsFor = (anchors) => (anchors - 1) * Math.max(12, Math.ceil(40 / (anchors - 1)));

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

test("default .016 round reproduces the approved D6B-4 tube exactly", () => {
  const { points, axes } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  const now = buildArchwireGeometry(points, axes, archwireSection("016", reference));
  const approved = new TubeGeometry(
    new CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal"),
    Math.max(40, points.length * 12), reference, 12, false);
  assert.ok(now instanceof TubeGeometry);
  assert.deepEqual(Array.from(now.getAttribute("position").array), Array.from(approved.getAttribute("position").array));
  assert.deepEqual(Array.from(now.getIndex().array), Array.from(approved.getIndex().array));
  // Ends and anchors are on the approved centreline.
  const curve = new CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal");
  points.forEach((p, i) => close(curve.getPoint(i / (points.length - 1)).distanceTo(p), 0, 1e-9, `anchor ${i}`));
});

function checkRectangular(points, axes, size, label) {
  const reference = archwireReferenceRadius(points);
  const section = archwireSection(size, reference);
  const geometry = buildArchwireGeometry(points, axes, section);
  const steps = stepsFor(points.length);
  const perSpan = steps / (points.length - 1);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex();
  assert.equal(position.count, (steps + 1) * RING + 2 * (RING + 1), `${label} vertex count`);
  assert.equal(index.count, (steps * RING * 2 + 2 * RING) * 3, `${label} index count`);
  for (const value of position.array) assert.ok(Number.isFinite(value), `${label} finite position`);
  for (const value of normal.array) assert.ok(Number.isFinite(value), `${label} finite normal`);

  const curve = new CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal");
  // Float32 vertices at arch-scale coordinates: 0.1% of the section is far below anything visible.
  const tol = 1e-3 * section.halfHeight;
  const all = rings(geometry, steps + 1);
  const aligned = axes.map((a) => a.clone().normalize());
  for (let i = 1; i < aligned.length; i++) if (aligned[i].dot(aligned[i - 1]) < 0) aligned[i].negate();

  all.forEach((ring, s) => {
    const t = s / steps;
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
    // Anchors: section height lies along that slot's height axis.
    if (s % perSpan === 0) {
      const axis = aligned[s / perSpan].clone();
      axis.addScaledVector(tangent, -axis.dot(tangent)).normalize();
      close(ring.height.clone().normalize().dot(axis), 1, 1e-5, `${label} anchor ${s / perSpan} slot alignment`);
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
  const { points, axes } = syntheticArch();
  for (const size of RECT) checkRectangular(points, axes, size, `synthetic ${size}`);
});

test("rectangular roll follows rotated and tilted teeth without flips", () => {
  // A tooth rotated 30 degrees about its labiolingual axis and strong torque variation.
  const { points, axes } = syntheticArch({ torque: 0.4, rotate: 0.52 });
  checkRectangular(points, axes, "019x025", "rotated tooth");
  // Opposite slot axis conventions (molar tubes) must not twist the wire a half turn.
  const plain = syntheticArch({ flipMolars: false });
  const flipped = syntheticArch({ flipMolars: true });
  const section = archwireSection("017x025", archwireReferenceRadius(plain.points));
  const p = buildArchwireGeometry(plain.points, plain.axes, section).getAttribute("position").array;
  const q = buildArchwireGeometry(flipped.points, flipped.axes, section).getAttribute("position").array;
  const steps = stepsFor(plain.points.length);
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
    for (const { label, points, axes } of caseArches(caseId)) {
      for (const size of RECT) checkRectangular(points, axes, size, `${label} ${size}`);
    }
  }
});

test("terminal ends are closed by flat caps at the end anchors", () => {
  const { points, axes } = syntheticArch();
  const section = archwireSection("019x025", archwireReferenceRadius(points));
  const geometry = buildArchwireGeometry(points, axes, section);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const curve = new CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal");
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

test("geometry key: size, anchors and slot roll invalidate; material never does", () => {
  const { points, axes } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  const round = archwireSection("016", reference);
  const rect = archwireSection("019x025", reference);
  const rolled = axes.map((a, i) => (i === 5 ? a.clone().applyAxisAngle(new Vector3(1, 0, 0), 0.2) : a.clone()));
  const moved = points.map((p, i) => (i === 5 ? p.clone().add(new Vector3(0.01, 0, 0)) : p.clone()));
  assert.equal(archwireGeometryKey(round, points, axes), archwireGeometryKey(round, points, rolled), "round ignores roll");
  assert.notEqual(archwireGeometryKey(rect, points, axes), archwireGeometryKey(rect, points, rolled), "rectangular roll invalidates");
  assert.notEqual(archwireGeometryKey(round, points, axes), archwireGeometryKey(round, moved, axes), "anchor move invalidates");
  assert.notEqual(archwireGeometryKey(round, points, axes), archwireGeometryKey(archwireSection("018", reference), points, axes), "size invalidates");
  for (const a of RECT) for (const b of RECT) if (a !== b) {
    assert.notEqual(archwireGeometryKey(archwireSection(a, reference), points, axes),
      archwireGeometryKey(archwireSection(b, reference), points, axes), `${a} vs ${b}`);
  }
  // The key is computed from geometry inputs alone: the same inputs give the same key.
  assert.equal(archwireGeometryKey(rect, points.map((p) => p.clone()), axes.map((a) => a.clone())),
    archwireGeometryKey(rect, points, axes));
});

test("repeated size changes build independent geometries that dispose cleanly", () => {
  const { points, axes } = syntheticArch();
  const reference = archwireReferenceRadius(points);
  let disposed = 0;
  for (let cycle = 0; cycle < 4; cycle++) {
    for (const size of [...ROUND, ...RECT]) {
      const geometry = buildArchwireGeometry(points, axes, archwireSection(size, reference));
      geometry.addEventListener("dispose", () => { disposed += 1; });
      geometry.dispose();
    }
  }
  assert.equal(disposed, 24);
});
