// D6G: stainless steel ligature and mixed-assignment contracts.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-steel-ligatures.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Quaternion, Vector3 } from "three";
import { ARCHWIRE_MATERIALS, ARCHWIRE_SIZE_ORDER, REFERENCE_DIAMETER, archwireCurve, archwireFinish, archwireSeat, archwireSection } from "../src/archwire.ts";
import {
  LIGATURE_FDIS,
  NO_LIGATURES,
  O_TIE_ANCHOR_Z,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  O_TIE_SECTION,
  STEEL_LIGATURE,
  findOTieWireCrossings,
  ligatureEligible,
  ligatureScopeTeeth,
  ligatureSummary,
  oTieGeometryKey,
  oTieWireSection,
  setLigatures,
} from "../src/oTies.ts";
import {
  STEEL_LIGATURE_FINISH,
  STEEL_LIGATURE_INCHES,
  STEEL_TWIST,
  buildSteelLigatureGeometry,
  steelCrossingPlanes,
  steelLigatureCentreline,
  steelLigatureGeometryKey,
  steelLigaturePath,
  steelLigatureRadius,
} from "../src/steelLigatures.ts";

const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const BRACKETED = [...UPPER, ...LOWER];
const MOLARS = ["16", "17", "26", "27", "36", "37", "46", "47"];
const FAMILIES = ["standard", "canine", "premolar"];
const VARIANTS = FAMILIES.flatMap((family) => [false, true].map((mirrored) => ({ family, mirrored })));
const REFERENCE_RADIUS = 0.147; // case 1 upper .016 radius, world units
// Measured in the browser (both cases, all 20 brackets): the steel radius in
// bracket-local units runs from 0.72 (lower canine) to 1.07 (lower central
// incisor), 0.85 on the upper central. These scales reproduce that span.
const SCALES = [0.086, 0.1079, 0.127];
const steelRadius = (scale) => steelLigatureRadius(REFERENCE_RADIUS) / scale;
const pearl = { type: "o-tie", colour: "pearl" };

const wireSections = (scale) => ARCHWIRE_SIZE_ORDER.map((size) => ({
  size,
  local: oTieWireSection(archwireSection(size, REFERENCE_RADIUS), scale),
}));
const crossing = (local, extra = {}) => ({ y: 0, z: O_TIE_ANCHOR_Z, slopeY: 0, slopeZ: 0, ...local, ...extra });
// The same crossing sets as the O-tie contract: seated, the case 1 offsets
// (45: y +5.1, z -9.0, slopes -0.46 / +0.40), deep behind the slot plane, and
// one side missing at the end of an arch. The offset set is the premolar 45's
// worst real crossing, kept in proportion to each family's stem height (no
// real canine crossing exceeds |y| 1.6: D6F crossing table).
const STEM = { standard: 10.4, canine: 8.9, premolar: 9.5 };
function crossingSets(local, family = "premolar") {
  const k = STEM[family] / STEM.premolar;
  return {
    seated: { plus: crossing(local), minus: crossing(local) },
    moderate: { plus: crossing(local, { y: 1.6, z: -7.1, slopeY: 0.14, slopeZ: -0.21 }), minus: crossing(local, { y: -1.0, z: -2.2, slopeY: 0.05, slopeZ: 0.2 }) },
    offset: { plus: crossing(local, { y: -3.3 * k, z: -2.8, slopeY: -0.21, slopeZ: 0.09 }), minus: crossing(local, { y: 5.07 * k, z: -8.99, slopeY: -0.46, slopeZ: 0.4 }) },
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
  const parent = Array.from({ length: position.count }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[t + k];
      const b = index[t + (k + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) || 0) + 1);
      parent[find(a)] = find(b);
    }
  }
  const components = new Set(Array.from({ length: position.count }, (_, i) => find(i))).size;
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
  const agree = { good: 0, total: 0 };
  for (let t = 0; t < index.length; t += 3) {
    const n = new Vector3().crossVectors(p(index[t + 1]).sub(p(index[t])), p(index[t + 2]).sub(p(index[t])));
    if (n.lengthSq() < 1e-12) continue;
    agree.total++;
    if (n.dot(new Vector3().fromBufferAttribute(normal, index[t])) > 0) agree.good++;
  }
  return {
    vertices: position.count, triangles: index.length / 3, closed: [...edges.values()].every((c) => c === 2),
    components, volume, finite, unitNormals, normalAgreement: agree.good / agree.total,
  };
}

// Distance from a local point to the (straight, slanted) wire near a crossing.
function outsideWire(point, plane, wire) {
  const dx = point.x - plane;
  const stretch = Math.hypot(1, wire.slopeY, wire.slopeZ);
  const y = point.y - (wire.y + wire.slopeY * dx);
  const z = point.z - (wire.z + wire.slopeZ * dx);
  const qy = Math.abs(y) / stretch - (wire.halfHeight - wire.corner);
  const qz = Math.abs(z) / stretch - (wire.halfDepth - wire.corner);
  return Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0) - wire.corner;
}

// The twisted part of a centreline, root first: strand A is the start of the
// wire read backwards, strand B its end. The two strands are sampled at the
// same axis positions, so the pair spans exactly as long as point i and point
// n-1-i stay side by side.
function twistParts(points, radius) {
  const n = points.length;
  let k = 0;
  while (k < n / 2 && Math.abs(points[k].distanceTo(points[n - 1 - k]) / radius - 2) < 0.1) k++;
  const a = points.slice(0, k).reverse();
  const b = points.slice(n - k);
  return { a, b };
}

// ---------------------------------------------------------------- assignments

test("eligibility: the same 20 twin brackets as the O-ties, never a molar tube", () => {
  assert.deepEqual([...LIGATURE_FDIS].sort(), [...BRACKETED].sort());
  for (const fdi of MOLARS) assert.equal(ligatureEligible(fdi), false, fdi);
  assert.equal(setLigatures(NO_LIGATURES, MOLARS, STEEL_LIGATURE), NO_LIGATURES, "steel never reaches a molar");
  assert.deepEqual(ligatureScopeTeeth("tooth", BRACKETED, "46"), [], "molar tube selected");
});

test("default is no ligatures, and steel is one shared immutable value", () => {
  assert.deepEqual(NO_LIGATURES, {});
  assert.deepEqual(STEEL_LIGATURE, { type: "steel" });
  assert.ok(Object.isFrozen(STEEL_LIGATURE));
  assert.deepEqual(ligatureSummary(NO_LIGATURES, BRACKETED), { tied: 0, total: 20, steel: 0, oTies: 0, colours: [] });
});

test("steel and O-ties are mutually exclusive: applying one replaces the other", () => {
  let ligatures = setLigatures(NO_LIGATURES, ["13"], STEEL_LIGATURE);
  assert.deepEqual(ligatures, { 13: { type: "steel" } });
  ligatures = setLigatures(ligatures, ["13"], pearl);
  assert.deepEqual(ligatures, { 13: { type: "o-tie", colour: "pearl" } }, "O-tie replaces steel");
  ligatures = setLigatures(ligatures, ["13"], STEEL_LIGATURE);
  assert.deepEqual(ligatures, { 13: { type: "steel" } }, "steel replaces the O-tie, colour dropped");
  // One value per FDI by construction: a ligature is a type, never a list.
  for (const value of Object.values(ligatures)) assert.ok(!Array.isArray(value) && typeof value.type === "string");
});

test("scopes: both arches, one arch or the selected tooth, with steel", () => {
  let ligatures = setLigatures(NO_LIGATURES, ligatureScopeTeeth("both", BRACKETED, null), STEEL_LIGATURE);
  assert.equal(Object.keys(ligatures).length, 20);
  assert.ok(Object.values(ligatures).every((value) => value.type === "steel"));
  ligatures = setLigatures(NO_LIGATURES, ligatureScopeTeeth("upper", BRACKETED, null), STEEL_LIGATURE);
  assert.deepEqual(Object.keys(ligatures).sort(), [...UPPER].sort());
  ligatures = setLigatures(NO_LIGATURES, ligatureScopeTeeth("lower", BRACKETED, null), STEEL_LIGATURE);
  assert.deepEqual(Object.keys(ligatures).sort(), [...LOWER].sort());
  ligatures = setLigatures(NO_LIGATURES, ligatureScopeTeeth("tooth", BRACKETED, "44"), STEEL_LIGATURE);
  assert.deepEqual(Object.keys(ligatures), ["44"]);
  const present = BRACKETED.filter((fdi) => fdi !== "22");
  assert.ok(!ligatureScopeTeeth("both", present, null).includes("22"), "absent tooth");
});

test("mixed arrangements, replacement and selective removal keep unrelated teeth", () => {
  let ligatures = setLigatures(NO_LIGATURES, UPPER, STEEL_LIGATURE);
  ligatures = setLigatures(ligatures, LOWER, pearl);
  assert.deepEqual(ligatureSummary(ligatures, BRACKETED), { tied: 20, total: 20, steel: 10, oTies: 10, colours: ["pearl"] });
  ligatures = setLigatures(ligatures, ["34"], { type: "o-tie", colour: "red" });
  ligatures = setLigatures(ligatures, ["43"], STEEL_LIGATURE); // individual steel replacement
  ligatures = setLigatures(ligatures, ["13"], { type: "o-tie", colour: "silver" });
  assert.equal(ligatures["43"].type, "steel");
  assert.equal(ligatures["42"].colour, "pearl");
  assert.equal(ligatures["13"].colour, "silver");
  assert.equal(ligatures["12"].type, "steel");
  assert.deepEqual(ligatureSummary(ligatures, LOWER), { tied: 10, total: 10, steel: 1, oTies: 9, colours: ["pearl", "red"] });
  // Remove one tooth, then all steel of one arch by replacing, then one arch.
  ligatures = setLigatures(ligatures, ["11"], null);
  assert.equal(ligatures["11"], undefined);
  assert.equal(ligatures["21"].type, "steel");
  ligatures = setLigatures(ligatures, LOWER, null);
  for (const fdi of LOWER) assert.equal(ligatures[fdi], undefined);
  assert.deepEqual(ligatureSummary(ligatures, UPPER), { tied: 9, total: 10, steel: 8, oTies: 1, colours: ["silver"] });
  const same = setLigatures(ligatures, ["21", "22"], STEEL_LIGATURE);
  assert.equal(same, ligatures, "an unchanged edit returns the same object (no re-render)");
  assert.deepEqual(NO_LIGATURES, {}, "never mutated");
});

test("every O-tie colour replaces and is replaced by steel", () => {
  for (const colour of O_TIE_COLOUR_ORDER) {
    let ligatures = setLigatures(NO_LIGATURES, BRACKETED, STEEL_LIGATURE);
    ligatures = setLigatures(ligatures, ["21"], { type: "o-tie", colour });
    assert.deepEqual(ligatures["21"], { type: "o-tie", colour });
    assert.deepEqual(ligatureSummary(ligatures, BRACKETED), { tied: 20, total: 20, steel: 19, oTies: 1, colours: [colour] });
    ligatures = setLigatures(ligatures, ["21"], STEEL_LIGATURE);
    assert.equal(ligatureSummary(ligatures, BRACKETED).steel, 20);
    assert.ok(O_TIE_COLOURS[colour].finish.name.startsWith("BM_OTie_"));
  }
});

// ---------------------------------------------------------------- gauge and material

test("gauge: nominal .010 against the arch's fixed .016 reference, finer than any O-tie", () => {
  assert.equal(STEEL_LIGATURE_INCHES, 0.010);
  assert.ok(Math.abs(steelLigatureRadius(REFERENCE_RADIUS) - REFERENCE_RADIUS * 0.010 / REFERENCE_DIAMETER) < 1e-15);
  // The reference .016 round wire and the ligature keep the nominal ratio.
  const round = archwireSection("016", REFERENCE_RADIUS);
  assert.ok(Math.abs(steelLigatureRadius(REFERENCE_RADIUS) / round.radius - 10 / 16) < 1e-12);
  // Independent of the archwire selected: only the arch's reference enters.
  assert.equal(steelLigatureRadius.length, 1);
  // Distinctly finer than the elastomeric tie at every measured scale: under
  // 0.7 of its thinnest dimension, and under 0.4 of its cross-section.
  const thinnest = Math.min(O_TIE_SECTION.run.depth, O_TIE_SECTION.side.depth);
  const oTieArea = Math.PI * Math.min(O_TIE_SECTION.run.depth * O_TIE_SECTION.run.width, O_TIE_SECTION.side.depth * O_TIE_SECTION.side.width);
  for (const scale of SCALES) {
    const r = steelRadius(scale);
    assert.ok(r < 0.7 * thinnest, `scale ${scale}: diameter`);
    assert.ok(Math.PI * r * r < 0.4 * oTieArea, `scale ${scale}: section`);
  }
});

test("material: satin stainless, separate from brackets, archwires and the silver-grey O-tie", () => {
  const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const distance = (a, b) => Math.hypot(...hex(a).map((v, i) => v - hex(b)[i]));
  const { color, metalness, roughness, name } = STEEL_LIGATURE_FINISH;
  assert.equal(name, "BM_Steel_Ligature");
  assert.ok(metalness >= 0.6 && metalness <= 0.9, "metallic, not chrome");
  assert.ok(roughness >= 0.2 && roughness <= 0.4, "satin highlight, neither mirror nor chalk");
  assert.ok(distance(color, "#d4d8dd") > 40, "darker than the bracket steel");
  for (const material of Object.keys(ARCHWIRE_MATERIALS)) {
    for (const rectangular of [false, true]) {
      const wire = archwireFinish(material, rectangular);
      assert.ok(distance(color, wire.color) > 40 || Math.abs(wire.roughness - roughness) > 0.05, `${wire.name}`);
    }
  }
  const silver = O_TIE_COLOURS.silver.finish;
  assert.equal(silver.metalness, 0);
  assert.ok(metalness - silver.metalness > 0.5, "steel is metal, the silver-grey O-tie is rubber");
  const viewer = fs.readFileSync(new URL("../src/ClinicalViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /STEEL_LIGATURE_FINISH : O_TIE_COLOURS\[ligature\.colour\]\.finish/);
});

// ---------------------------------------------------------------- geometry

test("closed, connected, finite, outward-facing wire for every family, handedness, size and crossing", () => {
  for (const scale of SCALES) {
    const radius = steelRadius(scale);
    for (const { size, local } of wireSections(scale)) {
      for (const { family, mirrored } of VARIANTS) {
        for (const [name, crossings] of Object.entries(crossingSets(local, family))) {
          const label = `${family}${mirrored ? "L" : "R"} ${size} ${name} @${scale}`;
          const geometry = buildSteelLigatureGeometry(family, mirrored, radius, crossings);
          const stats = meshStats(geometry);
          assert.ok(stats.finite, `${label}: finite`);
          assert.ok(stats.closed, `${label}: closed (two capped ends, no holes)`);
          assert.equal(stats.components, 1, `${label}: one connected wire`);
          assert.ok(stats.volume > 0, `${label}: outward winding`);
          assert.ok(stats.unitNormals, `${label}: unit normals`);
          assert.ok(stats.normalAgreement > 0.995, `${label}: no folds (${stats.normalAgreement})`);
          assert.ok(stats.triangles < 3600, `${label}: proportionate cost (${stats.triangles} triangles)`);
          geometry.dispose();
        }
      }
    }
  }
});

test("the wire is smooth and never passes through itself", () => {
  for (const scale of SCALES) {
    const radius = steelRadius(scale);
    for (const { size, local } of wireSections(scale)) {
      for (const family of FAMILIES) {
        for (const [name, { plus, minus }] of Object.entries(crossingSets(local, family))) {
          const label = `${family} ${size} ${name} @${scale}`;
          const points = steelLigatureCentreline(family, radius, plus, minus);
          const arc = [0];
          for (let i = 1; i < points.length; i++) arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
          let sharpest = 0;
          for (let i = 1; i < points.length - 1; i++) {
            const a = points[i].clone().sub(points[i - 1]).normalize();
            const b = points[i + 1].clone().sub(points[i]).normalize();
            sharpest = Math.max(sharpest, Math.acos(Math.min(1, a.dot(b))));
          }
          assert.ok(sharpest < (32 * Math.PI) / 180, `${label}: no kink (${(sharpest * 180 / Math.PI).toFixed(1)} deg)`);
          // Parts of the wire far apart along its length stay at least one
          // wire diameter apart (the twisted strands touch, nothing crosses).
          let closest = Infinity;
          for (let i = 0; i < points.length; i++) {
            for (let j = i + 1; j < points.length; j++) {
              if (arc[j] - arc[i] < 4 * radius) continue;
              closest = Math.min(closest, points[i].distanceTo(points[j]));
            }
          }
          assert.ok(closest > 1.9 * radius, `${label}: wire passes through itself (${(closest / radius).toFixed(2)} r)`);
        }
      }
    }
  }
});

test("twist: both ends meet in a short double-strand pigtail at the mesio-gingival corner, tucked lingually", () => {
  for (const scale of SCALES) {
    const radius = steelRadius(scale);
    for (const family of FAMILIES) {
      const { top, side } = steelLigaturePath(family, radius);
      const local = oTieWireSection(archwireSection("016", REFERENCE_RADIUS), scale);
      const { plus, minus } = crossingSets(local).seated;
      const points = steelLigatureCentreline(family, radius, plus, minus);
      const { a, b } = twistParts(points, radius);
      const label = `${family} @${scale}`;
      // The two strands lie side by side, touching, along the whole pigtail.
      const twistLength = (STEEL_TWIST.straight + STEEL_TWIST.bendRadius * STEEL_TWIST.bendDegrees * Math.PI / 180 + STEEL_TWIST.tail) * radius;
      let axisLength = 0;
      for (let i = 0; i < a.length - 1; i++) axisLength += a[i + 1].clone().add(b[i + 1]).distanceTo(a[i].clone().add(b[i])) / 2;
      // All of it, plus at most the short root where the ends come together.
      assert.ok(axisLength > 0.98 * twistLength && axisLength < twistLength + 1.5 * radius, `${label}: twisted length ${axisLength.toFixed(2)} of ${twistLength.toFixed(2)}`);
      // A real twist: the pair turns about its axis, over 1.1 turns in the
      // shorter, closer-trimmed BFP-2 pigtail.
      let turned = 0;
      for (let i = 0; i < Math.min(a.length, b.length) - 1; i++) {
        const axis = a[i + 1].clone().add(b[i + 1]).sub(a[i]).sub(b[i]).normalize();
        const d0 = a[i].clone().sub(b[i]);
        const d1 = a[i + 1].clone().sub(b[i + 1]);
        turned += Math.atan2(new Vector3().crossVectors(d0, d1).dot(axis), d0.dot(d1));
      }
      assert.ok(Math.abs(turned) > 2.2 * Math.PI, `${label}: ${(Math.abs(turned) / (2 * Math.PI)).toFixed(2)} turns`);
      // At the mesio-gingival corner (-X, +Y in the right-hand frame), short.
      const corner = new Vector3(-side, top, steelLigaturePath(family, radius).depth);
      const reach = Math.max(...[...a, ...b].map((p) => p.distanceTo(corner))) / radius;
      assert.ok(reach < 9, `${label}: compact (${reach.toFixed(2)} r from the corner)`);
      for (const p of [...a, ...b]) assert.ok(p.x < -side + 2.2 * radius && p.y > top - 2.2 * radius, `${label}: in the corner`);
      // The cut ends point at the enamel (+Z lingual), never at the lip: the
      // pigtail's axis ends tucked well past 45 degrees, and each strand,
      // leaning off that axis by the helix angle, still heads lingually.
      const ends = [[points[1], points[0]], [points[points.length - 2], points[points.length - 1]]];
      const axisEnd = points[0].clone().add(points[points.length - 1]).sub(points[1]).sub(points[points.length - 2]).normalize();
      assert.ok(axisEnd.z > 0.85, `${label}: pigtail tucked lingually (${axisEnd.z.toFixed(2)})`);
      for (const [before, end] of ends) {
        const direction = end.clone().sub(before).normalize();
        assert.ok(direction.z > 0.45, `${label}: end points lingually (${direction.z.toFixed(2)})`);
        assert.ok(end.z > steelLigaturePath(family, radius).depth, `${label}: end tucked behind the run depth`);
      }
    }
  }
});

test("each leg passes facial to the wire and touches it when seated; runs stay in the undercut", () => {
  for (const scale of SCALES) {
    const radius = steelRadius(scale);
    for (const { size, local } of wireSections(scale)) {
      for (const { family, mirrored } of VARIANTS) {
        for (const [name, crossings] of Object.entries(crossingSets(local, family))) {
          const planes = steelCrossingPlanes(family, radius);
          const geometry = buildSteelLigatureGeometry(family, mirrored, radius, crossings);
          const position = geometry.getAttribute("position");
          const point = new Vector3();
          let nearest = Infinity;
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i);
            for (const side of ["plus", "minus"]) {
              const wire = crossings[side];
              if (!wire || Math.abs(point.x - planes[side]) > 2.5 * radius) continue;
              nearest = Math.min(nearest, outsideWire(point, planes[side], wire));
            }
          }
          const label = `${family}${mirrored ? "L" : "R"} ${size} ${name} @${scale}`;
          assert.ok(nearest > -0.03, `${label}: steel enters the archwire by ${-nearest}`);
          if (name === "seated") assert.ok(nearest < 0.25, `${label}: floats ${nearest} off the wire`);
          geometry.dispose();
        }
      }
    }
  }
});

test("hooks stay clear: nothing enters the disto-gingival hook of canines and premolars", () => {
  // Measured from the frozen right-hand GLBs (D6G README): the hook shaft and
  // head occupy x 7.4..10.6, y >= 11.8, z -9.3..-6.6; left variants mirror it.
  for (const scale of SCALES) {
    const radius = steelRadius(scale);
    const local = oTieWireSection(archwireSection("019x025", REFERENCE_RADIUS), scale);
    for (const family of ["canine", "premolar"]) {
      for (const mirrored of [false, true]) {
        for (const [name, crossings] of Object.entries(crossingSets(local, family))) {
          const position = buildSteelLigatureGeometry(family, mirrored, radius, crossings).getAttribute("position");
          for (let i = 0; i < position.count; i++) {
            const x = (mirrored ? -1 : 1) * position.getX(i);
            const inHook = x > 7.2 && x < 10.8 && position.getY(i) > 11.6 && position.getZ(i) > -9.5 && position.getZ(i) < -6.4;
            assert.ok(!inHook, `${family}${mirrored ? "L" : "R"} ${name}: vertex ${i} in the hook`);
          }
        }
      }
    }
  }
});

test("left variants mirror the right-hand loop; the twist keeps one handedness", () => {
  const radius = steelRadius(0.1);
  const local = oTieWireSection(archwireSection("019x025", REFERENCE_RADIUS), 0.1);
  const { offset } = crossingSets(local);
  const swap = (c) => c && { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ };
  const chirality = (points) => {
    const { a, b } = twistParts(points, radius);
    let sum = 0;
    for (let i = 0; i < a.length - 1; i++) {
      const axis = a[i + 1].clone().add(b[i + 1]).sub(a[i]).sub(b[i]);
      sum += Math.sign(new Vector3().crossVectors(a[i].clone().sub(b[i]), a[i + 1].clone().sub(b[i + 1])).dot(axis));
    }
    return Math.sign(sum);
  };
  const mirror = (points) => points.map((p) => new Vector3(-p.x, p.y, p.z));
  // Ring centres of the swept tube (1 cap pole, then rings of 10): the
  // centreline actually rendered, independent of each ring's roll.
  const AROUND = 10;
  const ringCentres = (position) => {
    const centres = [];
    for (let k = 0; 1 + (k + 1) * AROUND <= position.count - 1; k++) {
      const c = new Vector3();
      for (let j = 0; j < AROUND; j++) c.add(new Vector3().fromBufferAttribute(position, 1 + k * AROUND + j));
      centres.push(c.divideScalar(AROUND));
    }
    return centres;
  };
  for (const family of FAMILIES) {
    const left = buildSteelLigatureGeometry(family, true, radius, offset).getAttribute("position");
    const right = buildSteelLigatureGeometry(family, false, radius, { plus: swap(offset.minus), minus: swap(offset.plus) }).getAttribute("position");
    assert.equal(left.count, right.count, family);
    // The loop (everything outside the pigtail corner) is an exact mirror.
    const { side, top } = steelLigaturePath(family, radius);
    const l = ringCentres(left);
    const r = ringCentres(right);
    let compared = 0;
    for (let k = 0; k < r.length; k++) {
      if (r[k].x < -side + 3 * radius && r[k].y > top - 3 * radius) continue;
      compared++;
      assert.ok(l[k].distanceTo(new Vector3(-r[k].x, r[k].y, r[k].z)) < 1e-4, `${family} ring ${k}`);
    }
    assert.ok(compared > r.length * 0.4, `${family}: loop compared (${compared} of ${r.length})`);
    // One clinician's hand: a mirrored placement keeps the twist's handedness.
    const rightTwist = steelLigatureCentreline(family, radius, null, null, 1);
    const leftTwist = mirror(steelLigatureCentreline(family, radius, null, null, -1));
    assert.notEqual(chirality(rightTwist), 0);
    assert.equal(chirality(leftTwist), chirality(rightTwist), `${family}: same twist handedness`);
    assert.deepEqual(steelCrossingPlanes(family, radius), { plus: side, minus: -side });
  }
});

test("geometry key: type, gauge and wire crossing only; never camera or colour", () => {
  const radius = steelRadius(0.1);
  const local = oTieWireSection(archwireSection("016", REFERENCE_RADIUS), 0.1);
  const base = crossingSets(local).seated;
  const key = steelLigatureGeometryKey("premolar", false, radius, base);
  assert.ok(key.startsWith("steel|"));
  assert.notEqual(key, oTieGeometryKey("premolar", false, base), "switching type rebuilds");
  assert.equal(steelLigatureGeometryKey("premolar", false, radius, structuredClone(base)), key);
  assert.equal(steelLigatureGeometryKey("premolar", false, radius + 0.001, base), key, "below quantisation");
  assert.notEqual(steelLigatureGeometryKey("premolar", false, radius * 1.1, base), key, "gauge");
  assert.notEqual(steelLigatureGeometryKey("premolar", true, radius, base), key, "handedness");
  const rect = oTieWireSection(archwireSection("019x025", REFERENCE_RADIUS), 0.1);
  assert.notEqual(steelLigatureGeometryKey("premolar", false, radius, crossingSets(rect).seated), key, "wire size rebuilds");
});

test("crossings follow the live bracket and wire: rigid transforms and resets give the same steel", () => {
  const scale = 0.105;
  const radius = steelRadius(scale);
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.15);
  const pose = new Matrix4().compose(new Vector3(), tilt, new Vector3(scale, scale, scale));
  const section = archwireSection("016", REFERENCE_RADIUS);
  // `tooth` moves the whole arch, `matrix` is the tied bracket's live pose.
  const seats = (matrix, tooth = new Matrix4()) => [-6, -3, 0, 3, 6].map((x, i) => i === 2 ? archwireSeat("canine", matrix, section) : {
    centre: new Vector3(x, 0.008 * x * x, 0.01 * x * x).applyMatrix4(tooth), along: new Vector3(1, 0, 0).transformDirection(tooth),
    axis: new Vector3(0, 1, 0).transformDirection(tooth), reach: 0.9,
  });
  const planes = steelCrossingPlanes("canine", radius);
  const local = oTieWireSection(section, scale);
  const run = (matrix, tooth) => {
    const at = findOTieWireCrossings(archwireCurve(seats(matrix, tooth)), 2, 5, matrix.clone().invert(), planes);
    return { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
  };
  const rest = steelLigatureGeometryKey("canine", false, radius, run(pose));
  const move = new Matrix4().compose(new Vector3(3.2, -1.1, 0.7), new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0.2).normalize(), 0.6), new Vector3(1, 1, 1));
  assert.equal(steelLigatureGeometryKey("canine", false, radius, run(move.clone().multiply(pose), move)), rest, "translation and rotation of the whole tooth");
  const editedPose = new Matrix4().compose(new Vector3(), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.25).multiply(tilt), new Vector3(scale, scale, scale));
  const edited = run(editedPose);
  assert.notEqual(steelLigatureGeometryKey("canine", false, radius, edited), rest, "an edit moves the crossing");
  assert.equal(steelLigatureGeometryKey("canine", false, radius, run(pose)), rest, "reset");
});

// ---------------------------------------------------------------- viewer and control contracts

test("viewer: one ligature mesh per twin bracket, steel material shared and disposed, never picked", () => {
  const viewer = fs.readFileSync(new URL("../src/ClinicalViewer.tsx", import.meta.url), "utf8");
  // A single mesh per bracket holds whichever ligature is assigned.
  assert.equal((viewer.match(/new Mesh\(new BufferGeometry\(\), applianceMaterial\)/g) || []).length, 1);
  assert.match(viewer, /mesh\.visible = false;\s*mesh\.matrixAutoUpdate = false;\s*mesh\.raycast = \(\) => \{\};/);
  assert.match(viewer, /tie\.mesh\.visible = brackets;/, "brackets off hides every ligature");
  assert.match(viewer, /tie\.key && tie\.type === ligature\.type && tie\.pathKey === key && tie\.pose\.equals\(item\.model\.matrix\)/, "no per-frame rebuilds");
  assert.match(viewer, /buildSteelLigatureGeometry\(tie\.family, tie\.steelMirrored, radius, crossings\)/);
  assert.match(viewer, /tie\.mesh\.geometry\.dispose\(\);\s*tie\.mesh\.geometry = next;/, "switching type disposes the old shape");
  assert.match(viewer, /function releaseTie\(tie: PlacedTie\) \{[\s\S]{0,200}geometry\.dispose\(\)[\s\S]{0,120}tie\.type = null;/);
  assert.match(viewer, /setup\.tieMaterials\.forEach\(\(material\) => material\.dispose\(\)\)/);
  assert.match(viewer, /const name = ligature\.type === "steel" \? "steel" : ligature\.colour;/, "one steel material for all");
  assert.match(viewer, /steelLigatureRadius\(wireReference\.upper\)/, "gauge from the fixed arch reference");
  assert.match(viewer, /steelMirrored: !rightHand/);
});

test("control: one unified Ligatures panel with steel, eight O-tie colours, scopes and Remove", () => {
  const control = fs.readFileSync(new URL("../src/LigatureSettings.tsx", import.meta.url), "utf8");
  assert.match(control, /role="dialog" aria-label="Ligature settings"/);
  assert.match(control, /label="Apply ligatures to"/);
  assert.match(control, /aria-label=\{`Steel ligature for \$\{target\}`\}/);
  assert.match(control, /aria-label=\{`O-tie colour for \$\{target\}`\}/);
  assert.match(control, /setLigatures\(value, teeth, STEEL_LIGATURE\)/);
  assert.match(control, /setLigatures\(value, teeth, \{ type: "o-tie", colour \}\)/);
  assert.match(control, /setLigatures\(value, teeth, null\)/);
  assert.match(control, /has a molar tube: no ligature\./);
  assert.match(fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8"),
    /Ligatures, chains, springs and elastics imply no force, activation, wear or outcome\./);
  assert.ok(!fs.existsSync(new URL("../src/OTieSettings.tsx", import.meta.url)), "no parallel O-tie control remains");
  const css = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  assert.ok(css.includes(".clinical-viewer__ties-swatch.is-steel"));
});
