// D6F: elastomeric O-tie assignment, colour and geometry contracts.
// Runs the production module directly: node --test scripts/test-o-ties.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Quaternion, TubeGeometry, Vector3 } from "three";
import { ARCHWIRE_SIZE_ORDER, archwireCurve, archwireSeat, archwireSection, buildArchwireGeometry } from "../src/archwire.ts";
import {
  DEFAULT_O_TIE_COLOUR,
  LIGATURE_FDIS as O_TIE_FDIS,
  NO_LIGATURES,
  O_TIE_ANCHOR_Z,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  O_TIE_PATHS,
  O_TIE_SECTION,
  buildOTieGeometry,
  findOTieWireCrossings,
  ligatureEligible as oTieEligible,
  ligatureScopeTeeth as oTieScopeTeeth,
  ligatureSummary,
  oTieCrossingPlanes,
  oTieGeometryKey,
  oTieWireSection,
  setLigatures,
} from "../src/oTies.ts";

// D6G generalised the assignments to O-ties and steel ligatures; the O-tie
// flows below are unchanged and use the shared functions.
const setOTies = (current, teeth, colour) => setLigatures(current, teeth, colour ? { type: "o-tie", colour } : null);
const oTieSummary = (assignments, teeth) => {
  const { tied, total, colours } = ligatureSummary(assignments, teeth);
  return { tied, total, colours };
};

const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const MOLARS = ["16", "17", "26", "27", "36", "37", "46", "47"];
const FAMILIES = ["standard", "canine", "premolar"];
const VARIANTS = FAMILIES.flatMap((family) => [false, true].map((mirrored) => ({ family, mirrored })))
  .filter(({ family, mirrored }) => family !== "standard" || !mirrored); // the twin GLB is symmetric
const REFERENCE_RADIUS = 0.147; // case 1 upper .016 radius, world units
const SCALES = [0.09, 0.1079, 0.12]; // measured approved bracket scales span this range

// Every rendered wire size as the viewer converts it to a bracket's local units.
const wireSections = (scale) => ARCHWIRE_SIZE_ORDER.map((size) => ({
  size,
  local: oTieWireSection(archwireSection(size, REFERENCE_RADIUS), scale),
}));
const crossing = (local, extra = {}) => ({ y: 0, z: O_TIE_ANCHOR_Z, slopeY: 0, slopeZ: 0, ...local, ...extra });

// Wire crossings seen on the reconstructed cases: seated, offset and slanted
// (case 1 tooth 45: y +5.1, z -9.0, slopes -0.46 / +0.40), deep behind the
// slot plane, and one side missing at the end of an arch.
function crossingSets(local) {
  return {
    seated: { plus: crossing(local), minus: crossing(local) },
    moderate: { plus: crossing(local, { y: 1.6, z: -7.1, slopeY: 0.14, slopeZ: -0.21 }), minus: crossing(local, { y: -1.0, z: -2.2, slopeY: 0.05, slopeZ: 0.2 }) },
    offset: { plus: crossing(local, { y: -3.3, z: -2.8, slopeY: -0.21, slopeZ: 0.09 }), minus: crossing(local, { y: 5.07, z: -8.99, slopeY: -0.46, slopeZ: 0.4 }) },
    facial: { plus: crossing(local, { y: 1.3, z: -10.5, slopeY: 0.1, slopeZ: -0.47 }), minus: crossing(local, { y: -1.5, z: 1.0, slopeY: -0.12, slopeZ: 0.47 }) },
    oneSided: { plus: crossing(local), minus: null },
    none: { plus: null, minus: null },
  };
}

function meshStats(geometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex().array;
  const edges = new Map();
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[t + k];
      const b = index[t + (k + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  // Signed volume (divergence theorem): positive when the faces point outward.
  let volume = 0;
  const p = (i) => new Vector3().fromBufferAttribute(position, i);
  for (let t = 0; t < index.length; t += 3) {
    volume += p(index[t]).dot(new Vector3().crossVectors(p(index[t + 1]), p(index[t + 2]))) / 6;
  }
  let finite = true;
  let unitNormals = true;
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 3; k++) if (!Number.isFinite(position.getComponent(i, k))) finite = false;
    if (Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) > 1e-4) unitNormals = false;
  }
  // Each vertex normal agrees with the faces around it.
  const faceAgree = { good: 0, total: 0 };
  for (let t = 0; t < index.length; t += 3) {
    const n = new Vector3().crossVectors(p(index[t + 1]).sub(p(index[t])), p(index[t + 2]).sub(p(index[t])));
    if (n.lengthSq() < 1e-12) continue;
    faceAgree.total++;
    if (n.dot(new Vector3().fromBufferAttribute(normal, index[t])) > 0) faceAgree.good++;
  }
  return {
    vertices: position.count,
    triangles: index.length / 3,
    closed: [...edges.values()].every((count) => count === 2),
    volume,
    finite,
    unitNormals,
    normalAgreement: faceAgree.good / faceAgree.total,
  };
}

// Distance from a local point to the wire section at that x: the wire is a
// straight, slanted segment near the crossing plane (round or rounded rectangle).
function outsideWire(point, plane, wire) {
  const dx = point.x - plane;
  const stretch = Math.hypot(1, wire.slopeY, wire.slopeZ);
  const y = point.y - (wire.y + wire.slopeY * dx);
  const z = point.z - (wire.z + wire.slopeZ * dx);
  // Perpendicular distance, conservatively, by shrinking the in-plane offset.
  const qy = Math.abs(y) / stretch - (wire.halfHeight - wire.corner);
  const qz = Math.abs(z) / stretch - (wire.halfDepth - wire.corner);
  const outside = Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0);
  return outside - wire.corner;
}

test("20 eligible twin brackets, no molar tubes", () => {
  assert.equal(O_TIE_FDIS.length, 20);
  assert.deepEqual([...O_TIE_FDIS].sort(), [...UPPER, ...LOWER].sort());
  for (const fdi of [...UPPER, ...LOWER]) assert.ok(oTieEligible(fdi), fdi);
  for (const fdi of [...MOLARS, "18", "28", "38", "48", "10", "51", "1", "111", ""]) assert.equal(oTieEligible(fdi), false, fdi);
  // Assignments never reach a molar, whatever the caller sends.
  assert.equal(setOTies(NO_LIGATURES, MOLARS, "pearl"), NO_LIGATURES);
});

test("default is no ties: the D6E appliance is unchanged until a tie is applied", () => {
  assert.deepEqual(NO_LIGATURES, {});
  assert.ok(Object.isFrozen(NO_LIGATURES));
  assert.equal(DEFAULT_O_TIE_COLOUR, "pearl");
  assert.equal(oTieSummary(NO_LIGATURES, O_TIE_FDIS).tied, 0);
  const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /useState<LigatureAssignments>\(\{\}\)/);
  const viewer = fs.readFileSync(new URL("../src/ClinicalViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /ligatures = NO_LIGATURES/);
  // Created hidden, never picked; shown only for an assignment, with its bracket.
  assert.match(viewer, /mesh\.visible = false;\s*mesh\.matrixAutoUpdate = false;\s*mesh\.raycast = \(\) => \{\};/);
  assert.match(viewer, /tie\.mesh\.visible = brackets;/);
});

test("scopes address both arches, one arch or the selected bracketed tooth", () => {
  const bracketed = [...UPPER, ...LOWER];
  assert.deepEqual(oTieScopeTeeth("both", bracketed, null), bracketed);
  assert.deepEqual(oTieScopeTeeth("upper", bracketed, null), UPPER);
  assert.deepEqual(oTieScopeTeeth("lower", bracketed, null), LOWER);
  assert.deepEqual(oTieScopeTeeth("tooth", bracketed, "34"), ["34"]);
  assert.deepEqual(oTieScopeTeeth("tooth", bracketed, null), []);
  assert.deepEqual(oTieScopeTeeth("tooth", bracketed, "36"), [], "molar tube");
  // Absent or hidden teeth are not bracketed: no scope reaches them.
  const present = bracketed.filter((fdi) => fdi !== "12" && fdi !== "44");
  assert.deepEqual(oTieScopeTeeth("tooth", present, "12"), []);
  assert.ok(!oTieScopeTeeth("both", present, null).includes("12"));
  assert.ok(!oTieScopeTeeth("lower", present, null).includes("44"));
  assert.equal(oTieScopeTeeth("both", present, null).length, 18);
});

test("required editing flows keep unrelated ties", () => {
  const bracketed = [...UPPER, ...LOWER];
  let ties = setOTies(NO_LIGATURES, oTieScopeTeeth("both", bracketed, null), "pearl");
  assert.equal(Object.keys(ties).length, 20);
  assert.ok(Object.values(ties).every((tie) => tie.type === "o-tie" && tie.colour === "pearl"));
  assert.deepEqual(NO_LIGATURES, {}, "never mutated");

  ties = setOTies(ties, oTieScopeTeeth("upper", bracketed, null), "blue");
  for (const fdi of UPPER) assert.equal(ties[fdi].colour, "blue");
  for (const fdi of LOWER) assert.equal(ties[fdi].colour, "pearl");

  ties = setOTies(ties, oTieScopeTeeth("tooth", bracketed, "34"), "red");
  assert.equal(ties["34"].colour, "red");
  assert.equal(ties["33"].colour, "pearl");
  assert.deepEqual(oTieSummary(ties, LOWER).colours, ["pearl", "red"], "mixed colours, palette order");
  assert.deepEqual(oTieSummary(ties, bracketed), { tied: 20, total: 20, colours: ["pearl", "blue", "red"] });

  ties = setOTies(ties, oTieScopeTeeth("tooth", bracketed, "12"), null);
  assert.equal(ties["12"], undefined);
  assert.equal(ties["11"].colour, "blue");

  ties = setOTies(ties, oTieScopeTeeth("lower", bracketed, null), null);
  for (const fdi of LOWER) assert.equal(ties[fdi], undefined);
  assert.equal(oTieSummary(ties, UPPER).tied, 9);

  const same = setOTies(ties, ["11"], "blue");
  assert.equal(same, ties, "an unchanged edit returns the same object (no re-render)");

  ties = setOTies(ties, oTieScopeTeeth("both", bracketed, null), null);
  assert.deepEqual(ties, {});
});

test("palette: eight named, matt-to-satin dielectric colours with matching swatches", () => {
  assert.deepEqual(O_TIE_COLOUR_ORDER, ["pearl", "silver", "blue", "teal", "purple", "pink", "red", "black"]);
  const labels = O_TIE_COLOUR_ORDER.map((colour) => O_TIE_COLOURS[colour].label);
  assert.deepEqual(labels, ["Pearl", "Silver grey", "Blue", "Teal", "Purple", "Pink", "Red", "Black"]);
  const css = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const names = new Set();
  for (const colour of O_TIE_COLOUR_ORDER) {
    const { finish } = O_TIE_COLOURS[colour];
    assert.match(finish.color, /^#[0-9a-f]{6}$/);
    assert.equal(finish.metalness, 0, `${colour}: rubber, not metal`);
    assert.ok(finish.roughness >= 0.3 && finish.roughness <= 0.6, `${colour}: satin, not glossy or chalky`);
    assert.ok(!names.has(finish.name));
    names.add(finish.name);
    assert.ok(css.includes(`.clinical-viewer__ties-dot.is-${colour}`) || css.includes(`.is-${colour}`), `${colour} swatch`);
  }
});

test("closed, finite, outward-facing loop for every family, handedness, wire size and crossing", () => {
  for (const scale of SCALES) {
    for (const { size, local } of wireSections(scale)) {
      for (const { family, mirrored } of VARIANTS) {
        for (const [name, crossings] of Object.entries(crossingSets(local))) {
          const label = `${family}${mirrored ? "L" : "R"} ${size} ${name} @${scale}`;
          const geometry = buildOTieGeometry(family, mirrored, crossings);
          const stats = meshStats(geometry);
          assert.equal(stats.vertices, 2240, label);
          assert.equal(stats.triangles, 4480, label);
          assert.ok(stats.finite, `${label}: finite`);
          assert.ok(stats.closed, `${label}: closed, every edge shared by two faces`);
          assert.ok(stats.volume > 0, `${label}: outward winding`);
          assert.ok(stats.unitNormals, `${label}: unit normals`);
          // No fold anywhere on seated or typical crossings. Where the wire
          // crosses right beside a corner (offset, facial) clearance from the
          // wire takes priority over bend radius, and a small fold on the
          // inside of the turn is tolerated (documented limitation).
          const extreme = name === "offset" || name === "facial";
          if (extreme) assert.ok(stats.normalAgreement > 0.985, `${label}: fold limited (${stats.normalAgreement})`);
          else assert.equal(stats.normalAgreement, 1, `${label}: no fold (${stats.normalAgreement})`);
          geometry.dispose();
        }
      }
    }
  }
});

test("each run passes facial to the wire, with the elastic clear of the wire surface", () => {
  for (const scale of SCALES) {
    for (const { size, local } of wireSections(scale)) {
      for (const { family, mirrored } of VARIANTS) {
        for (const [name, crossings] of Object.entries(crossingSets(local))) {
          const planes = oTieCrossingPlanes(family, mirrored);
          const geometry = buildOTieGeometry(family, mirrored, crossings);
          const position = geometry.getAttribute("position");
          const point = new Vector3();
          let nearest = Infinity;
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i);
            for (const side of ["plus", "minus"]) {
              const wire = crossings[side];
              if (!wire || Math.abs(point.x - planes[side]) > 3.5) continue;
              nearest = Math.min(nearest, outsideWire(point, planes[side], wire));
            }
          }
          assert.ok(nearest > -0.02, `${family}${mirrored ? "L" : "R"} ${size} ${name} @${scale}: elastic enters the wire by ${-nearest}`);
          // And actually wraps it: the closest approach is a contact, not a gap.
          if (name === "seated") assert.ok(nearest < 0.25, `${family} ${size}: elastic floats ${nearest} off the wire`);
          geometry.dispose();
        }
      }
    }
  }
});

test("seated loop stays in the family envelope, behind no wire and in front of the pad", () => {
  const local = oTieWireSection(archwireSection("016", REFERENCE_RADIUS), 0.1);
  for (const { family, mirrored } of VARIANTS) {
    const geometry = buildOTieGeometry(family, mirrored, crossingSets(local).seated);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const path = O_TIE_PATHS[family];
    const reach = path.side + O_TIE_SECTION.side.width + 0.1;
    assert.ok(max.x <= reach && min.x >= -reach, `${family}: x within ${reach}`);
    assert.ok(max.y <= path.top + O_TIE_SECTION.run.width + 0.1 && min.y >= path.bottom - O_TIE_SECTION.run.width - 0.1, `${family}: y`);
    assert.ok(max.z < 0 && min.z > -12, `${family}: z ${min.z}..${max.z}`);
    geometry.dispose();
  }
});

test("left variants are exact mirrors of the right-hand loop", () => {
  const local = oTieWireSection(archwireSection("019x025", REFERENCE_RADIUS), 0.1);
  const { offset } = crossingSets(local);
  const swap = (c) => c && { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ };
  for (const family of ["canine", "premolar"]) {
    const left = buildOTieGeometry(family, true, offset).getAttribute("position");
    const right = buildOTieGeometry(family, false, { plus: swap(offset.minus), minus: swap(offset.plus) }).getAttribute("position");
    for (let i = 0; i < left.count; i++) {
      assert.ok(Math.abs(left.getX(i) + right.getX(i)) < 1e-5 && Math.abs(left.getY(i) - right.getY(i)) < 1e-5 && Math.abs(left.getZ(i) - right.getZ(i)) < 1e-5, `${family} vertex ${i}`);
    }
    const planesL = oTieCrossingPlanes(family, true);
    const planesR = oTieCrossingPlanes(family, false);
    assert.deepEqual([planesL.plus, planesL.minus], [-planesR.minus, -planesR.plus]);
  }
});

test("geometry key: wire crossing and size only; colour and camera never rebuild", () => {
  const local = oTieWireSection(archwireSection("016", REFERENCE_RADIUS), 0.1);
  const base = crossingSets(local).seated;
  const key = oTieGeometryKey("standard", false, base);
  assert.equal(oTieGeometryKey("standard", false, structuredClone(base)), key);
  assert.equal(oTieGeometryKey("standard", false, { ...base, plus: { ...base.plus, z: base.plus.z + 0.005 } }), key, "below quantisation");
  assert.notEqual(oTieGeometryKey("standard", false, { ...base, plus: { ...base.plus, z: base.plus.z + 0.05 } }), key);
  assert.notEqual(oTieGeometryKey("standard", false, { ...base, plus: { ...base.plus, slopeZ: 0.2 } }), key);
  const rect = oTieWireSection(archwireSection("019x025", REFERENCE_RADIUS), 0.1);
  assert.notEqual(oTieGeometryKey("standard", false, crossingSets(rect).seated), key, "wire size rebuilds");
  assert.notEqual(oTieGeometryKey("canine", true, base), oTieGeometryKey("canine", false, base));
});

test("wire section is converted to local units once, by the bracket's own scale", () => {
  const round = archwireSection("016", REFERENCE_RADIUS);
  const local = oTieWireSection(round, 0.1);
  assert.ok(Math.abs(local.halfHeight - round.radius / 0.1) < 1e-12);
  const rect = archwireSection("019x025", REFERENCE_RADIUS);
  const localRect = oTieWireSection(rect, 0.12);
  assert.ok(Math.abs(localRect.halfDepth - rect.halfDepth / 0.12) < 1e-12);
  assert.ok(Math.abs(localRect.halfHeight - rect.halfHeight / 0.12) < 1e-12);
});

// A bracket pose with the slot anchor at the origin of its local wire frame.
function bracketPose(position, quaternion, scale) {
  return new Matrix4().compose(position, quaternion, new Vector3(scale, scale, scale));
}

// Neighbouring seats along the arch, optionally moved as a whole.
const seatOn = (centre, matrix = new Matrix4()) => ({
  centre: centre.clone().applyMatrix4(matrix), along: new Vector3(1, 0, 0).transformDirection(matrix),
  axis: new Vector3(0, 1, 0).transformDirection(matrix), reach: 0.9,
});

test("crossings follow the live bracket and wire: rigid transforms and resets give the same loop", () => {
  // Five seats along a gentle arch; the tie belongs to the middle bracket.
  const scale = 0.105;
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.15);
  const pose = bracketPose(new Vector3(0, 0, 0), tilt, scale);
  const section = archwireSection("016", REFERENCE_RADIUS);
  // `tooth` moves the whole arch, `matrix` is the tied bracket's live pose.
  const seats = (matrix, tooth) => [-6, -3, 0, 3, 6].map((x, i) => i === 2 ? archwireSeat("canine", matrix, section)
    : seatOn(new Vector3(x, 0.008 * x * x, 0.01 * x * x), tooth));
  const planes = oTieCrossingPlanes("canine", false);
  const local = oTieWireSection(section, scale);
  const run = (matrix, tooth) => {
    const at = findOTieWireCrossings(archwireCurve(seats(matrix, tooth)), 2, 5, matrix.clone().invert(), planes);
    return { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
  };
  const rest = run(pose);
  assert.ok(rest.plus && rest.minus, "both crossings found");
  // The wire leaves the slot it is seated in, so crossings lie near its height.
  assert.ok(Math.abs(rest.plus.y) < 1.5 && Math.abs(rest.minus.y) < 1.5);
  const restKey = oTieGeometryKey("canine", false, rest);

  // Move the whole tooth group (translate + rotate): nothing changes locally.
  const move = new Matrix4().compose(new Vector3(3.2, -1.1, 0.7), new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0.2).normalize(), 0.6), new Vector3(1, 1, 1));
  const moved = run(move.clone().multiply(pose), move);
  assert.equal(oTieGeometryKey("canine", false, moved), restKey);

  // Rotate only this bracket (an edit): the wire now crosses elsewhere, so the
  // loop rebuilds; resetting the edit restores the original loop exactly.
  const edit = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.25).multiply(tilt);
  const editedPose = bracketPose(new Vector3(0, 0, 0), edit, scale);
  const edited = run(editedPose);
  assert.notEqual(oTieGeometryKey("canine", false, edited), restKey);
  assert.equal(oTieGeometryKey("canine", false, run(pose)), restKey, "reset");

  // At the end of an arch the missing neighbour leaves a straight run.
  const end = findOTieWireCrossings(archwireCurve(seats(pose)), 0, 5, pose.clone().invert(), planes);
  assert.ok(end.plus === null || end.minus === null);
  const single = findOTieWireCrossings(archwireCurve(seats(pose).slice(0, 1)), 0, 1, pose.clone().invert(), planes);
  assert.deepEqual(single, { plus: null, minus: null });
});

test("disposal: each build returns its own geometry and the viewer disposes replaced ones", () => {
  const local = oTieWireSection(archwireSection("016", REFERENCE_RADIUS), 0.1);
  const a = buildOTieGeometry("premolar", false, crossingSets(local).seated);
  const b = buildOTieGeometry("premolar", false, crossingSets(local).seated);
  assert.notEqual(a, b);
  assert.notEqual(a.getAttribute("position"), b.getAttribute("position"));
  let disposed = 0;
  a.addEventListener("dispose", () => { disposed += 1; });
  a.dispose();
  assert.equal(disposed, 1);
  const viewer = fs.readFileSync(new URL("../src/ClinicalViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /tie\.mesh\.geometry\.dispose\(\);\s*tie\.mesh\.geometry = next;/, "rebuild disposes the previous loop");
  assert.match(viewer, /function releaseTie\(tie: PlacedTie\) \{[\s\S]{0,200}geometry\.dispose\(\)/, "removal disposes");
  assert.match(viewer, /item\.tie\?\.mesh\.geometry\.dispose\(\)/, "unmount disposes loops");
  assert.match(viewer, /setup\.tieMaterials\.forEach\(\(material\) => material\.dispose\(\)\)/, "unmount disposes materials");
});

test("the curve the ties read is the one the wire is swept along", () => {
  const seats = [new Vector3(-5, 0, 0), new Vector3(-2, 0.3, 2), new Vector3(2, 0.2, 2.2), new Vector3(5, -0.1, 0)].map((p) => seatOn(p));
  const curve = archwireCurve(seats);
  const drawn = buildArchwireGeometry(seats, archwireSection("016", REFERENCE_RADIUS));
  assert.ok(drawn instanceof TubeGeometry);
  for (let t = 0; t <= 1; t += 0.125) assert.ok(curve.getPoint(t).distanceTo(drawn.parameters.path.getPoint(t)) < 1e-12);
  seats[0].centre.x = 99;
  assert.ok(curve.getPoint(0).x !== 99, "archwireCurve copies its seats");
});


