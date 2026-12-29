// D6G conventional individual stainless steel ligature: one fine round wire
// around the four tie wings of a twin bracket, seated in the wing undercuts,
// passing facial to the archwire mesially and distally, with its two ends
// twisted into a short pigtail that is trimmed and tucked toward the tooth.
// Illustrative only: physical units are unverified and nothing here implies
// ligation force, friction, torque, activation or fit.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { REFERENCE_DIAMETER } from "./archwire";
import {
  oTieGeometryKey,
  overTheWire,
  wireFootprint,
  type OTieCrossings,
  type OTieFamily,
  type OTieWireCrossing,
  type YZ,
} from "./oTies";

// Nominal .010 ligature wire, drawn against the arch's own nominal .016
// reference gauge (the approved D6B-4 rule, fixed per arch): edits, archwire
// changes and absent teeth never change it.
export const STEEL_LIGATURE_INCHES = 0.010;
export function steelLigatureRadius(archwireReferenceRadius: number): number {
  return (archwireReferenceRadius * STEEL_LIGATURE_INCHES) / REFERENCE_DIAMETER;
}

// Fine satin stainless steel: greyer and less mirror-like than the brackets
// (#d4d8dd, 0.68/0.24) and both archwires, clearly metallic beside the
// dielectric silver-grey O-tie. No environment map, like every appliance.
export const STEEL_LIGATURE_FINISH = {
  name: "BM_Steel_Ligature", color: "#a9b0b8", metalness: 0.78, roughness: 0.27,
} as const;

// ---------------------------------------------------------------------------
// Geometry, in the frozen GLB's own frame (patient-right variant, as in
// oTies.ts): X along the slot with +X distal (the hooks are disto-gingival),
// Y slot height (+Y gingival), Z depth (-Z facial). The mesh takes its
// bracket's live matrix, so the approved scale is applied once, by that matrix.
// Left variants are built in this frame and mirrored.
//
// Measured from cross-sections of the frozen meshes (see the D6G evidence
// README): the stem's gingival/occlusal faces at the undercut, the facial
// wings' mesiodistal extent, and the middle of the undercut between the wing
// undersides and the bonding pad.
type SteelSeat = { stemTop: number; stemBottom: number; wingX: number; depth: number };
export const STEEL_LIGATURE_SEATS: Record<OTieFamily, SteelSeat> = {
  standard: { stemTop: 10.4, stemBottom: -10.4, wingX: 12.25, depth: -2.7 },
  canine: { stemTop: 8.9, stemBottom: -8.9, wingX: 11.2, depth: -2.8 },
  premolar: { stemTop: 9.5, stemBottom: -9.5, wingX: 11.15, depth: -2.3 },
};
// The wire is pulled snug against the stem and the wing faces.
const SEAT_GAP = 0.15;
const CONTACT_GAP = 0.04;

// The loop for a wire of radius r (local units): runs tight under the wings,
// legs just outside the wing faces.
export function steelLigaturePath(family: OTieFamily, radius: number) {
  const seat = STEEL_LIGATURE_SEATS[family];
  return {
    top: seat.stemTop + radius + SEAT_GAP,
    bottom: seat.stemBottom - radius - SEAT_GAP,
    side: seat.wingX + radius + SEAT_GAP,
    depth: seat.depth,
  };
}

// Mesial and distal planes where the legs cross the archwire. Symmetric, so a
// mirrored build uses the same planes with the crossings exchanged.
export function steelCrossingPlanes(family: OTieFamily, radius: number) {
  const { side } = steelLigaturePath(family, radius);
  return { plus: side, minus: -side };
}

// Rebuild only when the wire crossing, the section or the gauge changes; the
// "steel" prefix keeps O-tie and steel shapes apart.
export function steelLigatureGeometryKey(family: OTieFamily, mirrored: boolean, radius: number, crossings: OTieCrossings) {
  return `steel|r${Math.round(radius * 200)}|${oTieGeometryKey(family, mirrored, crossings)}`;
}

// The twisted pigtail, in multiples of the wire radius. The ends meet side by
// side at the mesio-gingival corner (opposite every hook and away from the
// opposing arch), twist along the outward diagonal for a short, trimmed
// length, and are bent lingually so the cut ends point at the enamel rather
// than the lip. The twist builds up over `ramp` from the corner. A twisted
// pair cannot bend tighter than its strands allow: on the inside of the tuck
// the axis is compressed by c = (bendRadius - 1) / bendRadius, and strands a
// distance d apart along it stay a wire diameter apart only while
// (c d)^2 + 4 cos^2(pi d / pitch) >= 1.9^2 for every d (units of r).
export const STEEL_TWIST = {
  root: 0.3, // corner to the start of the twist, along the diagonal
  straight: 2.4, // twisted length before the tuck
  bendRadius: 5.0,
  bendDegrees: 65, // lingual tuck
  tail: 0.2,
  pitch: 6.6, // one full turn of the pair
  ramp: 1.2,
} as const;

// ---------------------------------------------------------------------------
// Polyline construction.

type Bend = { point: Vector3; radius: number };

// Replaces each vertex of an open polyline by a circular arc of (at most) the
// requested radius. An arc shares a segment with its neighbour's arc, half
// each, or takes nearly all of it beside a sharp vertex (radius 0), so arcs
// never overlap; the arc lies inside the turn.
function filletPolyline(bends: readonly Bend[]): Vector3[] {
  const share = (neighbour: Bend) => (neighbour.radius > 0 ? 0.5 : 0.95);
  const out: Vector3[] = [bends[0].point.clone()];
  const din = new Vector3();
  const dout = new Vector3();
  const towards = new Vector3();
  for (let i = 1; i < bends.length - 1; i++) {
    const { point, radius } = bends[i];
    const before = bends[i - 1].point;
    const after = bends[i + 1].point;
    const inLength = din.subVectors(point, before).length();
    const outLength = dout.subVectors(after, point).length();
    if (inLength < 1e-6 || outLength < 1e-6) continue;
    din.divideScalar(inLength);
    dout.divideScalar(outLength);
    const turn = Math.acos(Math.max(-1, Math.min(1, din.dot(dout))));
    if (turn < 1e-3 || radius <= 0) { out.push(point.clone()); continue; }
    const tangent = Math.min(radius * Math.tan(turn / 2), share(bends[i - 1]) * inLength, share(bends[i + 1]) * outLength);
    const r = tangent / Math.tan(turn / 2);
    const start = point.clone().addScaledVector(din, -tangent);
    towards.copy(dout).addScaledVector(din, -din.dot(dout)).normalize();
    const centre = start.clone().addScaledVector(towards, r);
    const steps = Math.max(2, Math.ceil(turn / (Math.PI / 12)));
    for (let step = 0; step <= steps; step++) {
      const phi = (turn * step) / steps;
      out.push(centre.clone()
        .addScaledVector(towards, -r * Math.cos(phi))
        .addScaledVector(din, r * Math.sin(phi)));
    }
  }
  out.push(bends[bends.length - 1].point.clone());
  // Drop repeats left where an arc ends on its neighbour's start.
  return out.filter((p, i) => i === 0 || p.distanceToSquared(out[i - 1]) > 1e-10);
}

// The taut YZ profile of one leg between its two run-depth ends, over the
// wire's footprint (the same facial hull the O-tie legs use, at this wire's
// thickness). Ends excluded; ordered gingival to occlusal.
// The footprint's corner arcs repeat (and, with a sloped crossing, nearly
// repeat) where they meet: hull vertices closer than LEG_SPACING are merged,
// so no fillet is squeezed tighter than the wire can bend. Dropping a vertex
// of a convex hull keeps it convex; LEG_SAG covers the chord it cuts.
const LEG_SPACING = 0.35;
const LEG_SAG = 0.03;
function legProfile(top: number, bottom: number, depth: number, wire: OTieWireCrossing | null, radius: number): YZ[] {
  if (!wire) return [];
  const footprint = wireFootprint(wire, radius + CONTACT_GAP + LEG_SAG, radius + CONTACT_GAP);
  const hull = overTheWire([top, depth], [bottom, depth], footprint);
  const kept: YZ[] = [hull[0]];
  for (let i = 1; i < hull.length - 1; i++) {
    const [y, z] = hull[i];
    const [py, pz] = kept[kept.length - 1];
    if (Math.hypot(y - py, z - pz) >= LEG_SPACING * radius) kept.push(hull[i]);
  }
  return kept.slice(1);
}

// The pigtail's axis (straight, lingual bend, short tail) and the two twisted
// strands around it. `n` is the side-by-side direction of the two ends at the
// root (strand A on +n); it is normal to the bend plane, so it is the
// rotation-minimising normal all along the axis.
function twistStrands(root: Vector3, along: Vector3, n: Vector3, radius: number, handedness: number) {
  const twist = STEEL_TWIST;
  const straight = twist.straight * radius;
  const bendRadius = twist.bendRadius * radius;
  const bend = (twist.bendDegrees * Math.PI) / 180;
  const tail = twist.tail * radius;
  const length = straight + bendRadius * bend + tail;
  const lingual = new Vector3(0, 0, 1);
  // Lingual tuck: the bend turns `along` toward +Z within their common plane.
  const inPlane = lingual.clone().addScaledVector(along, -lingual.dot(along)).normalize();
  const k = (2 * Math.PI) / (twist.pitch * radius);
  const ramp = twist.ramp * radius;
  const phase = (s: number) => handedness * k * (s < ramp ? (s * s) / (2 * ramp) : s - ramp / 2);

  const axisAt = (s: number, point: Vector3, tangent: Vector3) => {
    if (s <= straight) {
      point.copy(root).addScaledVector(along, s);
      tangent.copy(along);
      return;
    }
    const bendEnd = straight + bendRadius * bend;
    const corner = root.clone().addScaledVector(along, straight);
    const centre = corner.clone().addScaledVector(inPlane, bendRadius);
    const phi = Math.min(bend, (s - straight) / bendRadius);
    point.copy(centre).addScaledVector(inPlane, -bendRadius * Math.cos(phi)).addScaledVector(along, bendRadius * Math.sin(phi));
    tangent.copy(along).multiplyScalar(Math.cos(phi)).addScaledVector(inPlane, Math.sin(phi));
    if (s > bendEnd) point.addScaledVector(tangent, s - bendEnd);
  };

  // Fine enough for the helix's curvature (about 16 samples a turn).
  const steps = Math.max(12, Math.ceil(length / (twist.pitch * radius / 16)));
  const a: Vector3[] = [];
  const b: Vector3[] = [];
  const point = new Vector3();
  const tangent = new Vector3();
  const binormal = new Vector3();
  for (let step = 0; step <= steps; step++) {
    const s = (length * step) / steps;
    axisAt(s, point, tangent);
    binormal.crossVectors(tangent, n).normalize();
    const theta = phase(s);
    const offset = n.clone().multiplyScalar(Math.cos(theta)).addScaledVector(binormal, Math.sin(theta)).multiplyScalar(radius);
    a.push(point.clone().add(offset));
    b.push(point.clone().sub(offset));
  }
  return { a, b };
}

// The ligature's centreline as one open wire, in the right-hand frame: from
// the cut end of strand A back down the twist, around the bracket (gingival
// run distally, distal leg over the wire, occlusal run mesially, mesial leg
// over the wire) and up the twist to the cut end of strand B.
export function steelLigatureCentreline(
  family: OTieFamily,
  radius: number,
  plus: OTieWireCrossing | null,
  minus: OTieWireCrossing | null,
  handedness = 1,
): Vector3[] {
  const { top, bottom, side, depth } = steelLigaturePath(family, radius);
  const corner = 1.8 * radius; // front-view bends around the wing corners
  const leg = 2.2 * radius; // where a leg leaves the undercut for the wire
  // The two ends meet at the mesio-gingival corner M = (-side, top): strand A
  // leaves the gingival run, strand B the mesial leg, each 45 degrees into the
  // outward diagonal, side by side (2r apart, touching).
  const along = new Vector3(-1, 1, 0).normalize();
  const n = new Vector3(1, 1, 0).normalize();
  const m = new Vector3(-side, top, depth);
  const root = m.clone().addScaledVector(along, STEEL_TWIST.root * radius);
  const kA = m.clone().add(new Vector3(Math.SQRT2 * radius, 0, 0));
  const kB = m.clone().add(new Vector3(0, -Math.SQRT2 * radius, 0));
  const { a, b } = twistStrands(root, along, n, radius, handedness);

  const loop: Bend[] = [];
  const at = (x: number, y: number, z: number, r: number) => loop.push({ point: new Vector3(x, y, z), radius: r });
  at(kA.x, kA.y, kA.z, 1.1 * radius);
  at(side, top, depth, corner);
  for (const [y, z] of legProfile(top, bottom, depth, plus, radius)) at(side, y, z, leg);
  at(side, bottom, depth, corner);
  at(-side, bottom, depth, corner);
  for (const [y, z] of legProfile(kB.y, bottom, depth, minus, radius).reverse()) at(-side, y, z, leg);
  at(kB.x, kB.y, kB.z, 1.1 * radius);

  // The strand vertices carry no bend of their own: the helix is already
  // smooth and its root tangent is the diagonal the K points lie on.
  const bends: Bend[] = [
    ...a.slice().reverse().map((point) => ({ point, radius: 0 })),
    ...loop,
    ...b.map((point) => ({ point, radius: 0 })),
  ];
  return filletPolyline(bends);
}

const AROUND = 10;
const CAP_RINGS = 3;

// One closed tube: the centreline swept with a round section using
// rotation-minimising frames, with a domed, trimmed cap at each cut end.
function sweepWire(points: readonly Vector3[], radius: number): { positions: number[]; normals: number[]; index: number[] } {
  const count = points.length;
  // Each chord leans off the tangent by half the angle it spans, which grows
  // with its length, so the neighbouring chords are weighted by the other's
  // length: exact on a circle however unevenly it is sampled, and the true
  // tangent where an arc meets a short straight.
  const tangents = points.map((p, i) => {
    if (i === 0) return points[1].clone().sub(p).normalize();
    if (i === count - 1) return p.clone().sub(points[i - 1]).normalize();
    const before = p.clone().sub(points[i - 1]);
    const after = points[i + 1].clone().sub(p);
    const lb = before.length();
    const la = after.length();
    return before.multiplyScalar(la / lb).add(after.multiplyScalar(lb / la)).normalize();
  });
  // Double-reflection rotation-minimising frames (Wang et al. 2008).
  const normalsAlong: Vector3[] = [];
  const first = Math.abs(tangents[0].z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  normalsAlong.push(first.addScaledVector(tangents[0], -first.dot(tangents[0])).normalize());
  for (let i = 0; i < count - 1; i++) {
    const v1 = points[i + 1].clone().sub(points[i]);
    const c1 = v1.dot(v1);
    const rL = normalsAlong[i].clone().addScaledVector(v1, (-2 / c1) * v1.dot(normalsAlong[i]));
    const tL = tangents[i].clone().addScaledVector(v1, (-2 / c1) * v1.dot(tangents[i]));
    const v2 = tangents[i + 1].clone().sub(tL);
    const c2 = v2.dot(v2);
    const next = c2 < 1e-12 ? rL : rL.addScaledVector(v2, (-2 / c2) * v2.dot(rL));
    normalsAlong.push(next.addScaledVector(tangents[i + 1], -next.dot(tangents[i + 1])).normalize());
  }

  // Every ring uses the forward frame (angle turning from the normal toward
  // tangent x normal, as in the O-tie), so one winding faces outward
  // throughout: (a, d, b), (b, d, c).
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const ring = (i: number, r: number, lift: number, tilt: number) => {
    const t = tangents[i];
    const nAxis = normalsAlong[i];
    const bAxis = new Vector3().crossVectors(t, nAxis);
    for (let j = 0; j < AROUND; j++) {
      const angle = (j / AROUND) * Math.PI * 2;
      const radial = nAxis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(bAxis, Math.sin(angle));
      const p = points[i].clone().addScaledVector(radial, r).addScaledVector(t, lift);
      const nrm = radial.multiplyScalar(Math.cos(tilt)).addScaledVector(t, Math.sign(lift) * Math.sin(tilt));
      positions.push(p.x, p.y, p.z);
      normals.push(nrm.x, nrm.y, nrm.z);
    }
  };
  const pole = (i: number, lift: number) => {
    const p = points[i].clone().addScaledVector(tangents[i], lift);
    const t = tangents[i].clone().multiplyScalar(Math.sign(lift));
    positions.push(p.x, p.y, p.z);
    normals.push(t.x, t.y, t.z);
  };
  // A dome 0.45 r high at each cut end reads as a trimmed, deburred end, not a
  // sharp point or an open tube.
  const dome = 0.45 * radius;
  const capAngles = Array.from({ length: CAP_RINGS }, (_, k) => ((CAP_RINGS - k) / (CAP_RINGS + 1)) * (Math.PI / 2));
  pole(0, -dome); // vertex 0
  capAngles.forEach((phi) => ring(0, radius * Math.cos(phi), -dome * Math.sin(phi), phi));
  points.forEach((_, i) => ring(i, radius, 0, 0));
  capAngles.slice().reverse().forEach((phi) => ring(count - 1, radius * Math.cos(phi), dome * Math.sin(phi), phi));
  const rings = CAP_RINGS + count + CAP_RINGS;
  const endPole = 1 + rings * AROUND;
  pole(count - 1, dome);
  const at = (k: number, j: number) => 1 + k * AROUND + (j % AROUND);
  for (let j = 0; j < AROUND; j++) index.push(0, at(0, j + 1), at(0, j));
  for (let k = 0; k < rings - 1; k++) {
    for (let j = 0; j < AROUND; j++) {
      const a = at(k, j), b = at(k + 1, j), c = at(k + 1, j + 1), d = at(k, j + 1);
      index.push(a, d, b, b, d, c);
    }
  }
  for (let j = 0; j < AROUND; j++) index.push(endPole, at(rings - 1, j), at(rings - 1, j + 1));
  return { positions, normals, index };
}

// The steel ligature as one closed fine-wire mesh in the appliance's local
// frame. A left (mirrored) bracket builds in the right-hand frame with the two
// crossings exchanged and their x slopes reversed, then mirrors the result;
// the twist keeps one handedness on both sides, as one clinician's hand would.
export function buildSteelLigatureGeometry(
  family: OTieFamily,
  mirrored: boolean,
  radius: number,
  crossings: OTieCrossings,
): BufferGeometry {
  const flip = (c: OTieWireCrossing | null) => (c ? { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ } : null);
  const plus = mirrored ? flip(crossings.minus) : crossings.plus;
  const minus = mirrored ? flip(crossings.plus) : crossings.minus;
  const centreline = steelLigatureCentreline(family, radius, plus, minus, mirrored ? -1 : 1);
  const { positions, normals, index } = sweepWire(centreline, radius);
  if (mirrored) {
    for (let k = 0; k < positions.length; k += 3) {
      positions[k] = -positions[k];
      normals[k] = -normals[k];
    }
    for (let t = 0; t < index.length; t += 3) {
      const swap = index[t + 1];
      index[t + 1] = index[t + 2];
      index[t + 2] = swap;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}
