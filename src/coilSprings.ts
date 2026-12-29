// D6I open-coil spring: one illustrative continuous metallic helix per arch,
// wound around the live archwire between two neighbouring twin brackets and
// seated against the facing sides of their attachments (bracket, hooks and
// whatever ligature or power-chain module is shown there). Illustrative only:
// physical units are unverified and nothing here implies force, activation,
// compression, space opening, tooth movement or a treatment outcome.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Uint32BufferAttribute,
  Vector3,
} from "three";
import { REFERENCE_DIAMETER, type WireSection } from "./archwire";
import {
  POWER_CHAIN_SEQUENCE,
  type PowerChain,
  type PowerChainArch,
  type PowerChainAssignments,
} from "./powerChains";

// ---------------------------------------------------------------------------
// Assignments. At most one spring per arch, between two neighbouring twin
// brackets of the archwire sequence (15…11 21…25, 45…41 31…35), stored in
// that sequence's order.

export type CoilSpringArch = PowerChainArch;
export const COIL_SPRING_ARCHES: readonly CoilSpringArch[] = ["upper", "lower"];
export type CoilSpring = { start: string; end: string };
export type CoilSpringAssignments = Readonly<Partial<Record<CoilSpringArch, CoilSpring>>>;
export const NO_COIL_SPRINGS: CoilSpringAssignments = Object.freeze({});

export const COIL_SPRING_SEQUENCE: Record<CoilSpringArch, readonly string[]> = POWER_CHAIN_SEQUENCE;

// The nine neighbouring pairs of each arch, in archwire order, midline included.
export const COIL_SPRING_INTERVALS: Record<CoilSpringArch, readonly CoilSpring[]> = {
  upper: COIL_SPRING_SEQUENCE.upper.slice(1).map((end, i) => ({ start: COIL_SPRING_SEQUENCE.upper[i], end })),
  lower: COIL_SPRING_SEQUENCE.lower.slice(1).map((end, i) => ({ start: COIL_SPRING_SEQUENCE.lower[i], end })),
};

const ARCH_LABEL: Record<CoilSpringArch, string> = { upper: "Upper", lower: "Lower" };

export function coilSpringArchOf(fdi: string): CoilSpringArch | null {
  if (!/^[1-4][1-5]$/.test(fdi)) return null;
  return fdi[0] === "1" || fdi[0] === "2" ? "upper" : "lower";
}

// "12–13" within a quadrant (mesial tooth first), "11–21" / "41–31" across
// the midline.
export function coilSpringPairLabel(spring: CoilSpring): string {
  const { start, end } = spring;
  if (start[0] !== end[0]) return `${start}–${end}`;
  return Number(start) < Number(end) ? `${start}–${end}` : `${end}–${start}`;
}

// "Upper · 13–14"
export function coilSpringLabel(arch: CoilSpringArch, spring: CoilSpring): string {
  return `${ARCH_LABEL[arch]} · ${coilSpringPairLabel(spring)}`;
}

export function sameCoilSpring(a: CoilSpring | undefined, b: CoilSpring | undefined) {
  return a === b || Boolean(a && b && a.start === b.start && a.end === b.end);
}

// Applies, moves or (with null) removes one arch's spring; the other arch is
// kept. An unchanged result is the same object.
export function setCoilSpring(current: CoilSpringAssignments, arch: CoilSpringArch, spring: CoilSpring | null): CoilSpringAssignments {
  if (spring === null) {
    if (!current[arch]) return current;
    const next = { ...current };
    delete next[arch];
    return next;
  }
  if (sameCoilSpring(current[arch], spring)) return current;
  return { ...current, [arch]: { start: spring.start, end: spring.end } };
}

// Whether a neighbouring pair lies inside a chain's span (the chain then
// already occupies that stretch of wire). Uses the stored chain, so a chain
// that is temporarily not drawn still keeps its interval.
function chainCovers(arch: CoilSpringArch, chain: PowerChain, spring: CoilSpring): boolean {
  const sequence = COIL_SPRING_SEQUENCE[arch];
  const [lo, hi] = [sequence.indexOf(chain.start), sequence.indexOf(chain.end)].sort((a, b) => a - b);
  const [i, j] = [sequence.indexOf(spring.start), sequence.indexOf(spring.end)].sort((a, b) => a - b);
  return lo >= 0 && i >= lo && j <= hi;
}

export type CoilSpringCheck =
  | { ok: true; arch: CoilSpringArch; spring: CoilSpring }
  // `incomplete`: a tooth is still to be chosen (a prompt, not an error).
  | { ok: false; message: string; incomplete?: true };

// Validates a proposed pair (either order) against the arch sequence, the
// present brackets and the arch's applied power chain.
export function coilSpringCheck(
  arch: CoilSpringArch,
  first: string | null,
  second: string | null,
  bracketed: readonly string[],
  chains: PowerChainAssignments,
): CoilSpringCheck {
  const sequence = COIL_SPRING_SEQUENCE[arch];
  for (const fdi of [first, second]) {
    if (!fdi) continue;
    if (/^[1-4][6-8]$/.test(fdi)) {
      return { ok: false, message: `Tooth ${fdi} has a molar tube: springs sit between ${sequence[0]} and ${sequence[sequence.length - 1]}.` };
    }
    if (!sequence.includes(fdi)) return { ok: false, message: `Tooth ${fdi} is not on the ${arch} arch.` };
  }
  const one = first ?? second;
  if (!one) return { ok: false, message: "Choose two neighbouring teeth.", incomplete: true };
  if (!first || !second) {
    const i = sequence.indexOf(one);
    const options = [sequence[i - 1], sequence[i + 1]].filter(Boolean);
    return { ok: false, message: `Choose its neighbour: ${options.join(" or ")}.`, incomplete: true };
  }
  if (first === second) return { ok: false, message: "Choose two different neighbouring teeth." };
  const [i, j] = [sequence.indexOf(first), sequence.indexOf(second)].sort((a, b) => a - b);
  const spring = { start: sequence[i], end: sequence[j] };
  if (j - i !== 1) {
    return { ok: false, message: `${coilSpringPairLabel(spring).replace("–", " and ")} are not neighbours: a spring sits between two adjacent brackets.` };
  }
  const gap = [spring.start, spring.end].find((fdi) => !bracketed.includes(fdi));
  if (gap) return { ok: false, message: `Tooth ${gap} has no bracket: a spring needs a bracket at each end.` };
  const chain = chains[arch];
  if (chain && chainCovers(arch, chain, spring)) {
    return { ok: false, message: `The ${arch} power chain ${chain.start}–${chain.end} already runs over ${coilSpringPairLabel(spring)}: a spring needs its own interval.` };
  }
  return { ok: true, arch, spring };
}

// The other direction: a chain span (in sequence order) that would run over
// the arch's applied spring. Null when they keep to separate intervals.
export function chainSpringConflict(arch: CoilSpringArch, chain: PowerChain | null, springs: CoilSpringAssignments): string | null {
  const spring = springs[arch];
  if (!chain || !spring || !chainCovers(arch, chain, spring)) return null;
  return `The ${arch} coil spring sits on ${coilSpringPairLabel(spring)}: a chain cannot run over it. Choose a span that leaves it.`;
}

// The springs that can be shown: both brackets present. A stored spring with
// a missing bracket keeps its assignment and returns when the bracket does.
export function coilSpringLayout(springs: CoilSpringAssignments, bracketed: readonly string[]) {
  const shown: Partial<Record<CoilSpringArch, CoilSpring>> = {};
  for (const arch of COIL_SPRING_ARCHES) {
    const spring = springs[arch];
    if (spring && bracketed.includes(spring.start) && bracketed.includes(spring.end)) shown[arch] = spring;
  }
  return shown;
}

// What the viewer found for a spring it could evaluate: "fits", or too little
// room between the facing attachments to show it. Keyed by coilSpringFitKey.
export type CoilSpringFitState = "fits" | "room";
export type CoilSpringFitReport = Readonly<Record<string, CoilSpringFitState>>;
export const coilSpringFitKey = (arch: CoilSpringArch, spring: CoilSpring) => `${arch}:${spring.start}-${spring.end}`;

// ---------------------------------------------------------------------------
// Geometry. Nominal sizes at the arch's illustrative scale: the approved
// round wire of each arch stands for .016 (archwire.ts), and the spring is a
// .010 round strand wound around a .036 lumen, a common open-coil
// combination that clears every offered wire including the corners of a
// .019 × .025. All of it is drawn in world space along the live archwire.

export const COIL_SPRING_INCHES = { strand: 0.010, lumen: 0.036 } as const;

// Neutral satin spring steel: lighter and a little more diffuse than the
// steel ligature so separate turns stay legible from every preset with no
// environment to reflect. The approved wire, bracket and ligature finishes
// are not touched.
export const COIL_SPRING_FINISH = {
  name: "BM_Open_Coil_Spring", color: "#cfd4da", metalness: 0.66, roughness: 0.3,
} as const;

export type CoilSpringDimensions = {
  strandRadius: number;
  innerRadius: number; // lumen
  meanRadius: number; // helix centreline
  outerRadius: number;
};

export function coilSpringDimensions(referenceRadius: number): CoilSpringDimensions {
  const modelPerInch = (2 * referenceRadius) / REFERENCE_DIAMETER;
  const strandRadius = (COIL_SPRING_INCHES.strand * modelPerInch) / 2;
  const innerRadius = (COIL_SPRING_INCHES.lumen * modelPerInch) / 2;
  return { strandRadius, innerRadius, meanRadius: innerRadius + strandRadius, outerRadius: innerRadius + 2 * strandRadius };
}

// The farthest the wire section reaches from its centreline: a rectangular
// section's rounded corner, whatever its roll.
export function wireEnvelopeRadius(section: WireSection): number {
  if (section.kind === "round") return section.radius;
  const r = Math.min(section.corner, section.halfHeight, section.halfDepth);
  return Math.hypot(section.halfHeight - r, section.halfDepth - r) + r;
}

export function coilSpringLumenClearance(section: WireSection, dims: CoilSpringDimensions): number {
  return dims.innerRadius - wireEnvelopeRadius(section);
}

// Turn spacing in strand diameters (closed end turns, the open body's
// smallest, preferred and largest pitch), turns in revolutions. The body's
// pitch adapts to the span only to keep the turns evenly open; it says
// nothing about compression or activation.
export const COIL_SPRING_PITCH = { closed: 1.12, min: 1.9, target: 3.0, max: 4.4 } as const;
export const COIL_SPRING_TURNS = { closedEnd: 0.6, blend: 0.9, minimum: 2.5 } as const;
// Clearance between an end turn and the attachment envelope, in strand radii.
export const COIL_SPRING_SEAT_GAP = 0.25;

const SAMPLES = 240;
const STATIONS_PER_TURN = 28;
const AROUND = 10;
const CAP_RINGS = 3;

type CurveLike = { getPoint(t: number, target?: Vector3): Vector3 };

// A triangle surface (xyz triples, optional index) as points no more than
// 0.4 units apart, one per 0.3-unit cell: broad flat faces of the frozen
// appliances carry few vertices, but an end turn must clear the whole face.
export function attachmentSurfacePoints(positions: ArrayLike<number>, index: ArrayLike<number> | null): Float32Array {
  const STEP = 0.4;
  const CELL = 0.3;
  const seen = new Set<number>();
  const kept: number[] = [];
  const keep = (x: number, y: number, z: number) => {
    const cell = ((Math.round(x / CELL) + 1024) * 2048 + (Math.round(y / CELL) + 1024)) * 2048 + (Math.round(z / CELL) + 1024);
    if (seen.has(cell)) return;
    seen.add(cell);
    kept.push(x, y, z);
  };
  const count = index ? index.length : positions.length / 3;
  for (let t = 0; t + 2 < count; t += 3) {
    const [ia, ib, ic] = index ? [index[t], index[t + 1], index[t + 2]] : [t, t + 1, t + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const ux = positions[ib * 3] - ax, uy = positions[ib * 3 + 1] - ay, uz = positions[ib * 3 + 2] - az;
    const vx = positions[ic * 3] - ax, vy = positions[ic * 3 + 1] - ay, vz = positions[ic * 3 + 2] - az;
    const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz));
    const n = Math.max(1, Math.ceil(longest / STEP));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const f = i / n, g = j / n;
        keep(ax + ux * f + vx * g, ay + uy * f + vy * g, az + uz * f + vz * g);
      }
    }
  }
  return new Float32Array(kept);
}

// One end of the spring: the bracket's live world matrix and the visible
// attachment there, as point sets in the bracket's local frame (the frozen
// bracket and hooks, and the shown O-tie, steel ligature or chain module).
export type CoilSpringEnd = { matrix: Matrix4; obstacles: readonly ArrayLike<number>[] };

export type CoilSpringPlan = {
  strand: Float32Array; // helix centreline, world
  axis: Float32Array; // the wire centreline point each strand station winds around
  strandRadius: number;
  turns: number;
  pitch: number; // open body pitch, world
  closedPitch: number;
  start: number; // seated end positions along the wire between the anchors, world arc length
  end: number;
  span: number; // anchor-to-anchor arc length
};

export type CoilSpringFit =
  | { ok: true; plan: CoilSpringPlan }
  | { ok: false; reason: "room" | "lumen"; available: number; required: number };

const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));

// How open the body is at angle theta (0 at the end turns, 1 in the body).
function openness(theta: number, total: number): number {
  const turns = (a: number) => (a / (2 * Math.PI) - COIL_SPRING_TURNS.closedEnd) / COIL_SPRING_TURNS.blend;
  return Math.min(smooth(turns(theta)), smooth(turns(total - theta)));
}

function openArea(total: number): number {
  const steps = 512;
  let area = 0;
  for (let k = 0; k < steps; k++) area += openness(((k + 0.5) / steps) * total, total);
  return (area * total) / steps;
}

// The farthest along the wire (from `from` toward `to` in sample indices)
// that any obstacle point within `reach` of the wire projects to, in arc
// length. Obstacles are tested in the bracket's own frame against the wire
// carried into that frame, after a bounding-box rejection.
function envelopeReach(
  end: CoilSpringEnd,
  positions: Float32Array,
  lengths: Float64Array,
  from: number,
  to: number,
  reach: number,
): number {
  const toLocal = end.matrix.clone().invert();
  const scale = new Vector3().setFromMatrixColumn(end.matrix, 0).length();
  const limit = reach / scale;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const count = hi - lo + 1;
  const local = new Float64Array(count * 3);
  const v = new Vector3();
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = 0; k < count; k++) {
    v.fromArray(positions, (lo + k) * 3).applyMatrix4(toLocal);
    local[k * 3] = v.x; local[k * 3 + 1] = v.y; local[k * 3 + 2] = v.z;
    box[0] = Math.min(box[0], v.x); box[1] = Math.min(box[1], v.y); box[2] = Math.min(box[2], v.z);
    box[3] = Math.max(box[3], v.x); box[4] = Math.max(box[4], v.y); box[5] = Math.max(box[5], v.z);
  }
  for (let a = 0; a < 3; a++) { box[a] -= limit; box[a + 3] += limit; }
  const towardTo = to >= from;
  let best = towardTo ? -Infinity : Infinity;
  const limit2 = limit * limit;
  const STRIDE = 6;
  for (const points of end.obstacles) {
    for (let p = 0; p + 2 < points.length; p += 3) {
      const x = points[p], y = points[p + 1], z = points[p + 2];
      if (x < box[0] || x > box[3] || y < box[1] || y > box[4] || z < box[2] || z > box[5]) continue;
      // Coarse nearest sample, then the segments around it.
      let near = 0;
      let nearD = Infinity;
      for (let k = 0; k < count; k += STRIDE) {
        const dx = local[k * 3] - x, dy = local[k * 3 + 1] - y, dz = local[k * 3 + 2] - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < nearD) { nearD = d; near = k; }
      }
      // Its nearest place lies between these samples: short of what is already
      // reached, it cannot change the answer. This is most of the points, on
      // every step of a drag (BFP-3).
      const least = lengths[lo + Math.max(0, near - STRIDE)];
      const most = lengths[lo + Math.min(count - 1, near + STRIDE)];
      if (towardTo ? most < best - 1e-9 : least > best + 1e-9) continue;
      let bestD = Infinity;
      let bestS = 0;
      for (let k = Math.max(0, near - STRIDE); k < Math.min(count - 1, near + STRIDE); k++) {
        const ax = local[k * 3], ay = local[k * 3 + 1], az = local[k * 3 + 2];
        const bx = local[k * 3 + 3] - ax, by = local[k * 3 + 4] - ay, bz = local[k * 3 + 5] - az;
        const len2 = bx * bx + by * by + bz * bz || 1e-12;
        const f = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / len2));
        const dx = ax + bx * f - x, dy = ay + by * f - y, dz = az + bz * f - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bestD) {
          bestD = d;
          bestS = lengths[lo + k] + (lengths[lo + k + 1] - lengths[lo + k]) * f;
        }
      }
      if (bestD >= limit2) continue;
      best = towardTo ? Math.max(best, bestS) : Math.min(best, bestS);
    }
  }
  return best;
}

// Where the spring can sit between two neighbouring brackets and how it is
// wound there, or why it cannot be shown. tStart/tEnd are the two slot
// anchors' parameters on the archwire curve; the wire itself is never moved.
export function planCoilSpring(
  curve: CurveLike,
  tStart: number,
  tEnd: number,
  start: CoilSpringEnd,
  end: CoilSpringEnd,
  dims: CoilSpringDimensions,
  wireRadius: number,
): CoilSpringFit {
  const { strandRadius: r, meanRadius, outerRadius } = dims;
  const diameter = 2 * r;
  if (dims.innerRadius - wireRadius < 0.1 * r) {
    return { ok: false, reason: "lumen", available: dims.innerRadius, required: wireRadius + 0.1 * r };
  }

  // The wire between the two anchors: positions, arc lengths, tangents.
  const positions = new Float32Array((SAMPLES + 1) * 3);
  const lengths = new Float64Array(SAMPLES + 1);
  const point = new Vector3();
  const previous = new Vector3();
  for (let k = 0; k <= SAMPLES; k++) {
    curve.getPoint(tStart + (tEnd - tStart) * (k / SAMPLES), point);
    point.toArray(positions, k * 3);
    lengths[k] = k ? lengths[k - 1] + point.distanceTo(previous) : 0;
    previous.copy(point);
  }
  const span = lengths[SAMPLES];
  const tangents = new Float32Array((SAMPLES + 1) * 3);
  const a = new Vector3();
  const b = new Vector3();
  for (let k = 0; k <= SAMPLES; k++) {
    a.fromArray(positions, Math.max(0, k - 1) * 3);
    b.fromArray(positions, Math.min(SAMPLES, k + 1) * 3);
    b.sub(a).normalize().toArray(tangents, k * 3);
  }

  // Seat each end turn just clear of everything at its attachment within the
  // spring's outer radius.
  const seat = r * (1 + COIL_SPRING_SEAT_GAP);
  const reach = outerRadius + r * COIL_SPRING_SEAT_GAP;
  // Each attachment is projected onto the whole span, so one that reaches
  // past the other (crowding) leaves no room rather than being missed.
  const startReach = envelopeReach(start, positions, lengths, 0, SAMPLES, reach);
  const endReach = envelopeReach(end, positions, lengths, SAMPLES, 0, reach);
  const sStart = Math.max(0, Number.isFinite(startReach) ? startReach : 0) + seat;
  const sEnd = Math.min(span, Number.isFinite(endReach) ? endReach : span) - seat;
  const length = sEnd - sStart;

  // Turns on the inside of a bend come closer by (1 - curvature x radius).
  let bend = 0;
  for (let k = 1; k < SAMPLES; k++) {
    if (lengths[k] < sStart || lengths[k] > sEnd) continue;
    a.fromArray(tangents, (k - 1) * 3);
    b.fromArray(tangents, (k + 1) * 3);
    bend = Math.max(bend, (b.distanceTo(a) / Math.max(1e-9, lengths[k + 1] - lengths[k - 1])) * outerRadius);
  }
  const squeeze = 1 / (1 - Math.min(0.45, bend));
  const closedPitch = COIL_SPRING_PITCH.closed * diameter * squeeze;
  const minPitch = COIL_SPRING_PITCH.min * diameter * squeeze;
  const maxPitch = Math.max(minPitch, COIL_SPRING_PITCH.max * diameter);
  const targetPitch = Math.min(maxPitch, Math.max(minPitch, COIL_SPRING_PITCH.target * diameter));

  // A stable frame along the wire: the start bracket's slot height, carried
  // along by projection (no flips or twist), and the lingual phase of each
  // bracket so both cut ends finish tucked toward the tooth.
  const normals = new Float32Array((SAMPLES + 1) * 3);
  const n = new Vector3().setFromMatrixColumn(start.matrix, 1).normalize();
  const t = new Vector3();
  for (let k = 0; k <= SAMPLES; k++) {
    t.fromArray(tangents, k * 3);
    n.addScaledVector(t, -n.dot(t));
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0).addScaledVector(t, -t.y);
    n.normalize().toArray(normals, k * 3);
  }
  const centre = new Vector3();
  const normal = new Vector3();
  const binormal = new Vector3();
  const frameAt = (s: number) => {
    let lo = 0;
    let hi = SAMPLES;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] <= s) lo = mid;
      else hi = mid;
    }
    const f = Math.max(0, Math.min(1, (s - lengths[lo]) / Math.max(1e-12, lengths[hi] - lengths[lo])));
    centre.fromArray(positions, lo * 3).lerp(a.fromArray(positions, hi * 3), f);
    t.fromArray(tangents, lo * 3).lerp(a.fromArray(tangents, hi * 3), f).normalize();
    normal.fromArray(normals, lo * 3).lerp(a.fromArray(normals, hi * 3), f);
    normal.addScaledVector(t, -normal.dot(t)).normalize();
    binormal.crossVectors(t, normal);
  };
  const lingualPhase = (matrix: Matrix4, s: number) => {
    frameAt(s);
    const lingual = new Vector3().setFromMatrixColumn(matrix, 2).normalize();
    return Math.atan2(lingual.dot(binormal), lingual.dot(normal));
  };
  const phaseStart = lingualPhase(start.matrix, Math.max(0, sStart));
  const phaseEnd = lingualPhase(end.matrix, Math.min(span, sEnd));
  const remainder = (((phaseEnd - phaseStart) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

  // Whole turns plus the lingual remainder, choosing the count whose open
  // pitch is nearest the preferred one within the allowed range.
  const minimumLength = (() => {
    const total = 2 * Math.PI * COIL_SPRING_TURNS.minimum;
    const area = openArea(total);
    return (closedPitch * (total - area) + minPitch * area) / (2 * Math.PI);
  })();
  let chosen: { total: number; pitch: number } | null = null;
  if (length > 0) {
    for (let whole = 1; whole < 400; whole++) {
      const total = 2 * Math.PI * whole + remainder;
      if (total < 2 * Math.PI * COIL_SPRING_TURNS.minimum) continue;
      const area = openArea(total);
      if (area <= 1e-6) continue;
      const pitch = (2 * Math.PI * length - closedPitch * (total - area)) / area;
      if (pitch < minPitch) break;
      if (pitch > maxPitch) continue;
      if (!chosen || Math.abs(pitch - targetPitch) < Math.abs(chosen.pitch - targetPitch)) chosen = { total, pitch };
    }
  }
  if (!chosen) return { ok: false, reason: "room", available: Math.max(0, length), required: minimumLength };

  // The helix: stations evenly spaced in angle, advanced along the wire by
  // the local pitch, rescaled so the last station lands on the far seat.
  const stations = Math.ceil((chosen.total / (2 * Math.PI)) * STATIONS_PER_TURN);
  const advance = new Float64Array(stations + 1);
  const step = chosen.total / stations;
  const pitchAt = (theta: number) => closedPitch + (chosen!.pitch - closedPitch) * openness(theta, chosen!.total);
  for (let j = 1; j <= stations; j++) {
    advance[j] = advance[j - 1] + ((pitchAt((j - 1) * step) + pitchAt(j * step)) / 2) * (step / (2 * Math.PI));
  }
  const strand = new Float32Array((stations + 1) * 3);
  const axis = new Float32Array((stations + 1) * 3);
  for (let j = 0; j <= stations; j++) {
    const s = sStart + (advance[j] / advance[stations]) * length;
    frameAt(s);
    const phase = phaseStart + j * step;
    centre.toArray(axis, j * 3);
    point.copy(centre).addScaledVector(normal, meanRadius * Math.cos(phase)).addScaledVector(binormal, meanRadius * Math.sin(phase));
    point.toArray(strand, j * 3);
  }
  return {
    ok: true,
    plan: {
      strand, axis, strandRadius: r, turns: chosen.total / (2 * Math.PI), pitch: chosen.pitch, closedPitch,
      start: sStart, end: sEnd, span,
    },
  };
}

// The strand as one closed tube: a round section swept along the helix,
// oriented by the radial direction from the wire (never parallel to the
// strand, so no flips), with rounded (hemispherical) cut ends.
export function buildCoilSpringGeometry(plan: CoilSpringPlan): BufferGeometry {
  const { strand, axis, strandRadius: r } = plan;
  const count = strand.length / 3;
  const ringCount = count + 2 * CAP_RINGS;
  const vertices = ringCount * AROUND + 2;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const p = new Vector3();
  const tangent = new Vector3();
  const radial = new Vector3();
  const across = new Vector3();
  const dir = new Vector3();
  const a = new Vector3();
  let v = 0;
  const frame = (j: number) => {
    p.fromArray(strand, j * 3);
    tangent.fromArray(strand, Math.min(count - 1, j + 1) * 3).sub(a.fromArray(strand, Math.max(0, j - 1) * 3)).normalize();
    radial.copy(p).sub(a.fromArray(axis, j * 3));
    radial.addScaledVector(tangent, -radial.dot(tangent)).normalize();
    across.crossVectors(tangent, radial);
  };
  const ring = (centreShift: number, radius: number, normalTilt: number) => {
    for (let k = 0; k < AROUND; k++) {
      const psi = (k / AROUND) * 2 * Math.PI;
      dir.copy(radial).multiplyScalar(Math.cos(psi)).addScaledVector(across, Math.sin(psi));
      a.copy(p).addScaledVector(dir, radius).addScaledVector(tangent, centreShift);
      a.toArray(positions, v * 3);
      dir.multiplyScalar(Math.cos(normalTilt)).addScaledVector(tangent, Math.sin(normalTilt)).normalize();
      dir.toArray(normals, v * 3);
      v++;
    }
  };
  // Start cap (from its pole outward), body, end cap; then the two poles.
  frame(0);
  for (let c = CAP_RINGS; c >= 1; c--) {
    const beta = (c / (CAP_RINGS + 1)) * (Math.PI / 2);
    ring(-r * Math.sin(beta), r * Math.cos(beta), -beta);
  }
  for (let j = 0; j < count; j++) { frame(j); ring(0, r, 0); }
  frame(count - 1);
  for (let c = 1; c <= CAP_RINGS; c++) {
    const beta = (c / (CAP_RINGS + 1)) * (Math.PI / 2);
    ring(r * Math.sin(beta), r * Math.cos(beta), beta);
  }
  const poleStart = v;
  frame(0);
  a.copy(p).addScaledVector(tangent, -r).toArray(positions, v * 3);
  a.copy(tangent).negate().toArray(normals, v * 3);
  v++;
  const poleEnd = v;
  frame(count - 1);
  a.copy(p).addScaledVector(tangent, r).toArray(positions, v * 3);
  tangent.toArray(normals, v * 3);

  const index: number[] = [];
  for (let i = 0; i < ringCount - 1; i++) {
    for (let k = 0; k < AROUND; k++) {
      const q = i * AROUND + k;
      const w = (i + 1) * AROUND + k;
      const x = (i + 1) * AROUND + ((k + 1) % AROUND);
      const y = i * AROUND + ((k + 1) % AROUND);
      // (along, around) runs radial -> tangent x radial: (q, y, w) faces out.
      index.push(q, y, w, w, y, x);
    }
  }
  const last = (ringCount - 1) * AROUND;
  for (let k = 0; k < AROUND; k++) {
    const k1 = (k + 1) % AROUND;
    index.push(poleStart, k1, k);
    index.push(poleEnd, last + k, last + k1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(new Uint32BufferAttribute(new Uint32Array(index), 1));
  geometry.computeBoundingSphere();
  return geometry;
}
