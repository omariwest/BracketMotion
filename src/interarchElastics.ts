// D6J interarch elastics: at most one illustrative two-hook rubber loop per
// patient side, stretched between the canine bracket's capped hook post and
// the first-molar tube's curved hook. The clinician selects each side's
// configuration. Illustrative only: physical units are unverified and nothing
// here diagnoses, recommends or implies force, wear, activation, tooth
// movement or a treatment outcome.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Uint32BufferAttribute,
  Vector3,
} from "three";
import type { Availability } from "./viewerStatus";

// ---------------------------------------------------------------------------
// Assignments. Each patient side is off, Class II or Class III, independent of
// the other side.

export type ElasticSide = "right" | "left"; // the patient's side
export type ElasticClass = "class2" | "class3";
export const ELASTIC_SIDES: readonly ElasticSide[] = ["right", "left"];
export const ELASTIC_CLASSES: readonly ElasticClass[] = ["class2", "class3"];
export type InterarchElasticAssignments = Readonly<Partial<Record<ElasticSide, ElasticClass>>>;
export const NO_INTERARCH_ELASTICS: InterarchElasticAssignments = Object.freeze({});

export type ElasticEnds = { canine: string; molar: string };
// The authorized illustrative configurations; there are no other endpoints.
export const INTERARCH_ELASTIC_ENDS: Record<ElasticSide, Record<ElasticClass, ElasticEnds>> = {
  right: { class2: { canine: "13", molar: "46" }, class3: { canine: "43", molar: "16" } },
  left: { class2: { canine: "23", molar: "36" }, class3: { canine: "33", molar: "26" } },
};

export const ELASTIC_CLASS_LABEL: Record<ElasticClass, string> = { class2: "Class II", class3: "Class III" };
export const ELASTIC_SIDE_LABEL: Record<ElasticSide, string> = { right: "Patient right", left: "Patient left" };

// "13–46", "16–43": the upper tooth first.
export function elasticEndsLabel(side: ElasticSide, elastic: ElasticClass): string {
  const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
  return elastic === "class2" ? `${canine}–${molar}` : `${molar}–${canine}`;
}

// Sets or (with null) removes one side; the other side is kept. An unchanged
// result is the same object.
export function setInterarchElastic(
  current: InterarchElasticAssignments,
  side: ElasticSide,
  elastic: ElasticClass | null,
): InterarchElasticAssignments {
  if ((current[side] ?? null) === elastic) return current;
  const next = { ...current };
  if (elastic) next[side] = elastic;
  else delete next[side];
  return next;
}

// The end teeth of a configuration that are not present (their appliance and
// hook are missing).
export function elasticMissingEnds(side: ElasticSide, elastic: ElasticClass, present: readonly string[]): string[] {
  const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
  return (elastic === "class2" ? [canine, molar] : [molar, canine]).filter((fdi) => !present.includes(fdi));
}

// What the viewer found for a configuration while both its hooks are shown:
// it can be drawn, or why it cannot be drawn credibly there.
export type ElasticFitState = "fits" | "close" | "blocked";
export type ElasticFinding = {
  fit: ElasticFitState;
  by?: string; // the one tooth without which there would be a path, once confirmed
  tight?: true; // drawn, but touching something within the planner's tolerance
  naming?: true; // blocked, and the tooth in the way is still being looked for
  checking?: true;
};
export type ElasticFitReport = Readonly<Record<string, ElasticFinding>>; // by elasticFitKey
export const elasticFitKey = (side: ElasticSide, elastic: ElasticClass) => `${side}-${elastic}`;

// V1-02: the teeth that can stand right against a hook, likeliest first. A
// blocked path is planned again without each in turn; the first that frees it
// is named, and nothing is where none does.
export function elasticSuspects({ canine, molar }: ElasticEnds): string[] {
  const beside = (fdi: string, step: number) => fdi[0] + (Number(fdi[1]) + step);
  return [beside(canine, 1), beside(molar, -1), canine, molar, beside(canine, -1), beside(molar, 1)];
}

// Whether a configuration can be drawn between these teeth, or null until its
// path has been looked at.
export function elasticAvailability(
  side: ElasticSide, elastic: ElasticClass, present: readonly string[], found: ElasticFinding | undefined,
): Availability | null {
  const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
  const missing = elasticMissingEnds(side, elastic, present);
  if (missing.length) {
    return {
      state: "unavailable",
      reason: `No hook: ${missing.length === 1 ? "tooth" : "teeth"} ${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} absent.`,
      teeth: [canine, molar].filter((fdi) => present.includes(fdi)),
    };
  }
  if (!found) return null;
  const checking = found.checking ? { checking: true as const } : {};
  if (found.fit === "close") {
    return { state: "unavailable", reason: "Its two hooks are too close together here.", teeth: [canine, molar], ...checking };
  }
  if (found.fit === "blocked") {
    return {
      state: "unavailable",
      reason: `No clear path between its hooks ${found.by ? `while tooth ${found.by} stands where it does` : "with the teeth as they stand"}.`,
      teeth: found.by ? [found.by] : [canine, molar], ...checking,
    };
  }
  return found.tight
    ? { state: "review", reason: "Touches something along its path, too little to confirm.", teeth: [canine, molar], ...checking }
    : { state: "available", reason: null, teeth: [], ...checking };
}

// ---------------------------------------------------------------------------
// Hook seats, measured from cross-sections of the frozen GLBs in their own
// frame (patient-right variants; the left ones are exact X mirrors): X along
// the slot, Z depth (-Z facial). Each seat is where the loop bears on the
// hook: a centre on its axis, the axis itself (toward the retaining end) and
// the radius there.
// - Canine: the round post (local +Y gingival) is 1.18 in radius from its base
//   on the wing (y 12.5) to the retaining cap (y 16.9, radius 2.3).
// - Molar tube (local +Y occlusal): the shaft leaves the distal wing at
//   y -7.5, is about 1.2 in radius to y -10, then curves distally to a ball
//   tip of radius 1.55. The loop bears in that crook. The lumen anchor belongs
//   to the archwire and is not used.
export type ElasticHookFamily = "canine" | "molar";
type HookSeat = { centre: readonly [number, number, number]; axis: readonly [number, number, number]; radius: number };
export const ELASTIC_HOOK_SEATS: Record<ElasticHookFamily, HookSeat> = {
  canine: { centre: [8.66, 14, -8.2], axis: [0.06, 1, 0], radius: 1.18 },
  molar: { centre: [-7.3, -8.75, -8.0], axis: [-0.4, -1, -0.11], radius: 1.2 },
};

// Whether a point of the appliance (right-variant frame) belongs to its hook,
// which the loop surrounds, rather than to the body it must clear.
export function isElasticHookPoint(family: ElasticHookFamily, x: number, y: number, z: number): boolean {
  return family === "canine" ? y > 11.75 : y < -7.05 && x < -3 && z < -5;
}

// The stretched band's section, in appliance-local units: a flat, soft-edged
// strip lying on what it passes, gathered narrower and deeper where it bears
// on a hook. Both have the same cross-sectional area.
export const ELASTIC_SECTION = {
  halfThickness: 0.58, halfWidth: 1.4, // along the runs
  hookThickness: 0.76, hookWidth: 1.07, // round a hook
  settle: 30, // length over which it flattens out from a hook
  softness: 2.3, // superellipse exponent (2: ellipse)
} as const;

// Natural latex: warm ivory, dielectric, a broad soft highlight. Opaque, so
// it never depends on draw order.
export const INTERARCH_ELASTIC_FINISH = {
  name: "BM_Interarch_Elastic", color: "#e6c88f", metalness: 0, roughness: 0.55,
} as const;

// Routing, in appliance-local units.
export const ELASTIC_ROUTE = {
  gap: 0.12, // clearance over anything the elastic lies on
  bend: 7.5, // tightest facial bend over an edge
  // Half the spacing of the two runs in the stretched middle: close together
  // from the canine's slim post, further apart toward the molar's hook.
  gather: { canine: 1.7, molar: 2.2 },
  part: { canine: 30, molar: 36 }, // length over which they part from a hook to that spacing
  // The facial run leaves the molar hook straight along the span. The lingual
  // one has to come out from beneath the wing and tube, so it first follows the
  // tube's own line, over whichever of these lengths gives the least of facial
  // steepness at the hook (db/ds) plus `slack` times its bow from the span.
  exits: [8, 12, 16, 20, 24],
  slack: 0.9,
  lean: 0.7, // most it leans from the span there
  // Where a turned or tipped tooth leaves no way out along the tube's line,
  // it may lean by one of these instead, always to the hook's gingival side.
  detours: [0.3, 0.5, 0.7, 0.85, 1],
  // A strand pulled along a hook's axis rides toward its retaining end on the
  // far side, at most `ride`. The molar hook bends away there, so a pull that
  // would ride past `steep` also seats the loop nearer the wing, up to `lift`.
  ride: 0.5,
  steep: 0.9,
  lift: 0.7,
} as const;

// ---------------------------------------------------------------------------
// Obstacle surfaces as points. `positions` (xyz triples) are sampled over the
// triangles so broad flat faces count, one point per cell. Whole crowns are
// sampled too, so the cells are a flat grid rather than D6I's set.
export function surfacePoints(positions: ArrayLike<number>, index: ArrayLike<number> | null, cell: number): Float32Array {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const a = i % 3;
    if (positions[i] < lo[a]) lo[a] = positions[i];
    if (positions[i] > hi[a]) hi[a] = positions[i];
  }
  const nx = Math.floor((hi[0] - lo[0]) / cell) + 2;
  const ny = Math.floor((hi[1] - lo[1]) / cell) + 2;
  const nz = Math.floor((hi[2] - lo[2]) / cell) + 2;
  const seen = new Uint8Array(nx * ny * nz);
  const kept: number[] = [];
  const count = index ? index.length : positions.length / 3;
  for (let t = 0; t + 2 < count; t += 3) {
    const ia = (index ? index[t] : t) * 3;
    const ib = (index ? index[t + 1] : t + 1) * 3;
    const ic = (index ? index[t + 2] : t + 2) * 3;
    const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2];
    const ux = positions[ib] - ax, uy = positions[ib + 1] - ay, uz = positions[ib + 2] - az;
    const vx = positions[ic] - ax, vy = positions[ic + 1] - ay, vz = positions[ic + 2] - az;
    const longest = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz,
      (vx - ux) ** 2 + (vy - uy) ** 2 + (vz - uz) ** 2);
    const n = Math.max(1, Math.ceil(Math.sqrt(longest) / cell));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const f = i / n, g = j / n;
        const x = ax + ux * f + vx * g, y = ay + uy * f + vy * g, z = az + uz * f + vz * g;
        const at = (Math.floor((x - lo[0]) / cell) * ny + Math.floor((y - lo[1]) / cell)) * nz + Math.floor((z - lo[2]) / cell);
        if (seen[at]) continue;
        seen[at] = 1;
        kept.push(x, y, z);
      }
    }
  }
  return new Float32Array(kept);
}

// Anything the elastic must stay facial to: points in the frame of `matrix`
// (world when null), each standing for a ball of world radius `radius`.
export type ElasticObstacle = { points: ArrayLike<number>; matrix: Matrix4 | null; radius?: number };
export type ElasticHook = { family: ElasticHookFamily; mirrored: boolean; matrix: Matrix4 };

export type ElasticPlan = {
  centreline: Float32Array; // closed loop, world
  widthAxis: Float32Array; // the section's broad direction at each station
  section: Float32Array; // its half-thickness and half-width there, world
  halfThickness: number; // along the runs, world
  halfWidth: number;
  // Stations [from, to) of the two runs and of the return around each hook.
  parts: { first: [number, number]; molar: [number, number]; second: [number, number]; canine: [number, number] };
  clearance: number; // closest approach of the section to an obstacle point, world (negative: inside)
};
export type ElasticFit = { ok: true; plan: ElasticPlan } | { ok: false; reason: Exclude<ElasticFitState, "fits"> };

type Placed = {
  centre: Vector3;
  axis: Vector3;
  facial: Vector3;
  along: Vector3; // mesial, along the slot or tube
  radius: number;
  scale: number;
};

function placeHook({ family, mirrored, matrix }: ElasticHook): Placed {
  const seat = ELASTIC_HOOK_SEATS[family];
  const sign = mirrored ? -1 : 1;
  const scale = new Vector3().setFromMatrixColumn(matrix, 0).length();
  return {
    centre: new Vector3(sign * seat.centre[0], seat.centre[1], seat.centre[2]).applyMatrix4(matrix),
    axis: new Vector3(sign * seat.axis[0], seat.axis[1], seat.axis[2]).transformDirection(matrix),
    facial: new Vector3(0, 0, -1).transformDirection(matrix),
    along: new Vector3(family === "canine" ? -sign : sign, 0, 0).transformDirection(matrix),
    radius: seat.radius * scale,
    scale,
  };
}

type LoopPoint = [s: number, b: number, v: number];
// Height of a unit superellipse at `off` from its middle.
const softEdge = (off: number) => (1 - off ** ELASTIC_SECTION.softness) ** (1 / ELASTIC_SECTION.softness);
const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));

// The hook's section in the loop plane: the ellipse where that plane cuts a
// cylinder of radius `rho` about the hook axis, whose in-plane components are
// (p, q). Returns the point where the outward normal is (ns, nb).
function hookSection(p: number, q: number, rho: number) {
  const k = 1 / Math.max(0.2, 1 - p * p - q * q);
  return (ns: number, nb: number): [number, number] => {
    const along = (p * ns + q * nb) * k;
    const x = ns + p * along;
    const y = nb + q * along;
    const scale = rho / Math.sqrt(Math.max(1e-9, x * ns + y * nb));
    return [x * scale, y * scale];
  };
}

// The loop's plane at one hook: it contains B and a direction leaning from S
// by `lean` (dv/ds), in which the hook's section is taken.
type HookPlane = { section: ReturnType<typeof hookSection>; lean: number };
function hookPlane(hook: Placed, S: Vector3, V: Vector3, B: Vector3, lean: number, rho: number): HookPlane {
  const e = S.clone().addScaledVector(V, lean).normalize();
  return { section: hookSection(hook.axis.dot(e), hook.axis.dot(B), rho), lean };
}
// A point of that section as [s, b, v] from the hook's centre.
function hookPoint({ section, lean }: HookPlane, ns: number, nb: number): [number, number, number] {
  const [e, b] = section(ns, nb);
  const cos = 1 / Math.hypot(1, lean);
  return [e * cos, b, e * cos * lean];
}
// The angle, in that plane, of a run that rises by `slope` (db/ds).
const planeAngle = (lean: number, slope: number) => Math.atan(slope / Math.hypot(1, lean));

// The taut profile b(s) of one run on the station grid. `floor` holds the
// lowest admissible b at each station; the run is the concave hull of that
// floor between the points where it leaves the two hooks. Each hook is left
// tangentially, on its facial (+1) or lingual (-1) side, so the leaving point
// follows the run's own slope.
function tautRun(
  floor: Float64Array,
  step: number,
  length: number,
  start: { plane: HookPlane; side: number },
  end: { plane: HookPlane; side: number },
) {
  let slopeStart = 0;
  let slopeEnd = 0;
  let nextStart = 0;
  let nextEnd = 0;
  let from: [number, number] = [0, 0];
  let to: [number, number] = [0, 0];
  let hull: Array<[number, number]> = [];
  for (let pass = 0; pass < 32; pass++) {
    // Full steps first, then damped: a corner beside a hook can otherwise make
    // the leaving point alternate between two answers.
    const share = pass < 3 ? 1 : 0.4;
    slopeStart += (nextStart - slopeStart) * share;
    slopeEnd += (nextEnd - slopeEnd) * share;
    // Direction (cos, sin) of the run; the hook's outward normal there is
    // perpendicular to it, on the run's side.
    const a = planeAngle(start.plane.lean, slopeStart);
    const z = planeAngle(end.plane.lean, slopeEnd);
    const f = hookPoint(start.plane, -Math.sin(a) * start.side, Math.cos(a) * start.side);
    const e = hookPoint(end.plane, -Math.sin(z) * end.side, Math.cos(z) * end.side);
    from = [f[0], f[1]];
    to = [length + e[0], e[1]];
    hull = [from];
    const push = (s: number, b: number) => {
      while (hull.length >= 2) {
        const [s0, b0] = hull[hull.length - 2];
        const [s1, b1] = hull[hull.length - 1];
        if ((b1 - b0) * (s - s0) <= (b - b0) * (s1 - s0)) hull.pop();
        else break;
      }
      hull.push([s, b]);
    };
    for (let k = 0; k < floor.length; k++) {
      const s = k * step;
      if (s <= from[0] + step * 0.5 || s >= to[0] - step * 0.5 || floor[k] === -Infinity) continue;
      push(s, floor[k]);
    }
    push(to[0], to[1]);
    nextStart = (hull[1][1] - from[1]) / (hull[1][0] - from[0]);
    const last = hull[hull.length - 2];
    nextEnd = (to[1] - last[1]) / (to[0] - last[0]);
    if (Math.abs(nextStart - slopeStart) < 1e-3 && Math.abs(nextEnd - slopeEnd) < 1e-3) break;
  }
  return { hull, from, to, slopeStart, slopeEnd };
}

const STATIONS = 300; // along a run
const RETURN_STATIONS = 22; // around a hook
// A run steeper than this where it leaves a hook has something standing right
// against that hook.
const STEEPEST = 4.5;
const SHORTEST = 24; // least hook-to-hook distance, local units

// Plans one loop between a canine and a molar hook. Work happens in the loop's
// own frame: S from the canine seat to the molar seat, V across the runs
// (toward the canine's gingival side), B facial.
//
// Around each hook one run is on the hook's facial side and one on its lingual
// side. Between the hooks the pair makes half a turn, so the runs lie side by
// side along V in the stretched middle. The run that is lingual at a hook is
// on that hook's gingival side, away from the wing or tube it has to come out
// past. Each run takes the shortest facial way: straight, except where
// something beneath it stands in the way, which it crosses like a taut
// string.
export function planInterarchElastic(canine: ElasticHook, molar: ElasticHook, obstacles: readonly ElasticObstacle[]): ElasticFit {
  const c = placeHook(canine);
  const m = placeHook(molar);
  const unit = (c.scale + m.scale) / 2;
  const t = ELASTIC_SECTION.halfThickness * unit;
  const w = ELASTIC_SECTION.halfWidth * unit;
  const hookT = ELASTIC_SECTION.hookThickness * unit;
  const hookW = ELASTIC_SECTION.hookWidth * unit;
  const gap = ELASTIC_ROUTE.gap * unit;
  const S = m.centre.clone().sub(c.centre);
  if (!(S.length() > SHORTEST * unit)) return { ok: false, reason: "close" };
  const pull = S.normalize().dot(m.axis);
  const ride = (Math.PI / 4) * (m.radius + hookT + gap) * pull / Math.sqrt(Math.max(0.05, 1 - pull * pull));
  const lift = Math.min(ELASTIC_ROUTE.lift * m.scale, Math.max(0, ride - ELASTIC_ROUTE.steep * m.scale));
  m.centre.addScaledVector(m.axis, -lift);
  S.subVectors(m.centre, c.centre);
  const length = S.length();
  S.divideScalar(length);
  const V = c.axis.clone().sub(m.axis);
  V.addScaledVector(S, -V.dot(S));
  if (V.lengthSq() < 0.05) return { ok: false, reason: "blocked" };
  V.normalize();
  const B = new Vector3().crossVectors(S, V);
  if (B.dot(c.facial) + B.dot(m.facial) < 0) B.negate();

  const step = length / STATIONS;
  const { gather, part, exits, lean: most, detours, slack } = ELASTIC_ROUTE;
  const flat = (s: number) => smooth(Math.min(s, length - s) / (ELASTIC_SECTION.settle * unit));
  const thickAt = (s: number) => hookT + (t - hookT) * flat(s);
  const wideAt = (s: number) => hookW + (w - hookW) * flat(s);
  const halfAt = (s: number) => (gather.canine + (gather.molar - gather.canine) * smooth(s / length)) * unit;
  const partLength = { canine: Math.min(part.canine * unit, length / 2), molar: Math.min(part.molar * unit, length / 2) };
  const turnLength = (turn: number) => Math.min(turn * unit, length / 3);
  const alongTube = Math.max(-most, Math.min(most, m.along.dot(V) / Math.min(-0.2, m.along.dot(S))));
  const canineRho = c.radius + hookT + gap;
  const molarRho = m.radius + hookT + gap;

  // Every obstacle point near the loop, in (s, b, v), with its radius; and of
  // those between the hooks only the most facial in each small cell of s and v,
  // all that a run passing over them can meet.
  const near: number[] = [];
  const tops: number[] = [];
  const reach = halfAt(length) + Math.max(...detours) * 0.26 * turnLength(exits[exits.length - 1]) + 2 * w + gap;
  const strip = 0.3 * unit;
  const rows = 2 * Math.ceil(reach / strip) + 2;
  const top = new Int32Array((STATIONS + 1) * rows).fill(-1);
  const toLoop = new Matrix4();
  const basis = new Matrix4().makeBasis(S, B, V).setPosition(c.centre).invert();
  for (const { points, matrix, radius = 0 } of obstacles) {
    toLoop.copy(basis);
    if (matrix) toLoop.multiply(matrix);
    const e = toLoop.elements;
    const limit = reach + radius;
    for (let i = 0; i + 2 < points.length; i += 3) {
      const x = points[i], y = points[i + 1], z = points[i + 2];
      const v = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (v > limit || v < -limit) continue;
      const s = e[0] * x + e[4] * y + e[8] * z + e[12];
      if (s < -limit || s > length + limit) continue;
      const b = e[1] * x + e[5] * y + e[9] * z + e[13];
      const at = near.push(s, b, v, radius) - 4;
      if (s < 0 || s > length) continue;
      if (radius) {
        tops.push(s, b, v, radius);
        continue;
      }
      const cell = Math.floor(s / step) * rows + Math.floor(v / strip) + rows / 2;
      if (top[cell] < 0 || b > near[top[cell] + 1]) top[cell] = at;
    }
  }
  for (const at of top) if (at >= 0) tops.push(near[at], near[at + 1], near[at + 2], 0);

  // One run between the hooks. Side +1 is lingual at the canine and facial at
  // the molar, -1 the opposite; `lean` is its extra lean at the molar,
  // over the length `turned`, and `extra` what else it must clear.
  const run = (side: 1 | -1, lean: number, turned: number, extra: readonly number[] = []) => {
    // Position along V.
    const across = (s: number) => {
      const back = length - s;
      const near = Math.max(0, 1 - s / partLength.canine, 1 - back / partLength.molar);
      return side * halfAt(s) * (1 - near * near) - lean * back * (1 - smooth(back / turned));
    };
    const canineLean = (side * 2 * halfAt(0)) / partLength.canine;
    const molarLean = lean - (side * 2 * halfAt(length)) / partLength.molar;
    const offset = Float64Array.from({ length: STATIONS + 2 }, (_, k) => across(Math.min(length, k * step)));

    // The lowest b at which the run clears what lies under its width, with
    // every edge rounded to the bend radius.
    const raw = new Float64Array(STATIONS + 1).fill(-Infinity);
    for (const points of [tops, extra]) {
      for (let i = 0; i < points.length; i += 4) {
        const s = points[i];
        if (s < 0 || s > length) continue;
        const r = points[i + 3];
        const at = Math.floor(s / step);
        // Nothing this low can raise the floor, even under the thickest part.
        const top = points[i + 1] + hookT + gap + r;
        if (top <= raw[at] && (at === STATIONS || top <= raw[at + 1])) continue;
        const centre = offset[at] + (offset[at + 1] - offset[at]) * (s / step - at);
        const off = Math.abs(points[i + 2] - centre) / (wideAt(s) + gap + r);
        if (off >= 1) continue;
        // The section and the obstacle are both round-edged: full height
        // under the middle, falling away at the edge.
        const b = points[i + 1] + (thickAt(s) + gap + r) * softEdge(off);
        if (b > raw[at]) raw[at] = b;
        if (at < STATIONS && b > raw[at + 1]) raw[at + 1] = b;
      }
    }
    const bend = 2 * ELASTIC_ROUTE.bend * unit;
    const floor = new Float64Array(STATIONS + 1).fill(-Infinity);
    const width = Math.ceil(bend / step);
    for (let k = 0; k <= STATIONS; k++) {
      if (raw[k] === -Infinity) continue;
      for (let j = Math.max(0, k - width); j <= Math.min(STATIONS, k + width); j++) {
        const b = raw[k] - ((j - k) * step) ** 2 / bend;
        if (b > floor[j]) floor[j] = b;
      }
    }
    const { hull, from, to, slopeStart, slopeEnd } = tautRun(floor, step, length,
      { plane: hookPlane(c, S, V, B, canineLean, canineRho), side: -side },
      { plane: hookPlane(m, S, V, B, molarLean, molarRho), side });

    // Points along the run, from the canine to the molar.
    const points: LoopPoint[] = [];
    let h = 0;
    for (let k = 0; k <= STATIONS; k++) {
      const s = from[0] + (to[0] - from[0]) * (k / STATIONS);
      while (h < hull.length - 2 && hull[h + 1][0] < s) h++;
      const [s0, b0] = hull[h];
      const [s1, b1] = hull[h + 1];
      points.push([s, b0 + (b1 - b0) * ((s - s0) / Math.max(1e-9, s1 - s0)), across(s)]);
    }
    return { points, lean, turned, canineLean, molarLean, slopeStart, slopeEnd, steepest: Math.max(Math.abs(slopeStart), Math.abs(slopeEnd)) };
  };
  type Run = ReturnType<typeof run>;
  // Until the pair has turned, the facial run passes over the lingual one.
  const below = ({ points }: Run, canineHalf: boolean) =>
    points.filter(([s]) => (s < length / 2) === canineHalf).flatMap(([s, b, v]) =>
      [-0.8, -0.4, 0, 0.4, 0.8].flatMap((f) => [s, b + thickAt(s) * softEdge(Math.abs(f)), v + f * wideAt(s), 0]));
  const straight = turnLength(exits[0]);
  let first = run(1, 0, straight);
  let second: Run | null = null;
  let least = Infinity;
  const beneath = below(first, true);
  for (const lean of [alongTube, ...detours]) {
    if (lean !== alongTube && second && second.steepest <= STEEPEST) break;
    for (const turn of exits) {
      const bow = slack * 0.26 * turn * Math.abs(lean);
      if (bow >= least) break;
      const next = run(-1, lean, turnLength(turn), beneath);
      // Any way out beats none.
      const cost = Math.abs(next.slopeEnd) + bow + (next.steepest > STEEPEST ? 100 : 0);
      if (cost < least) {
        least = cost;
        second = next;
      }
    }
  }
  if (!second) return { ok: false, reason: "blocked" };
  first = run(1, 0, straight, below(second, false));
  second = run(-1, second.lean, second.turned, below(first, true));
  if (Math.max(first.steepest, second.steepest) > STEEPEST) return { ok: false, reason: "blocked" };

  // Around a hook, from one run's leaving point to the other's by the hook's
  // far side (`outward` along S): a smooth path on the cylinder about the hook
  // axis, tangent to both runs. Vectors here are in (s, b, v).
  const around = (hook: Placed, rho: number, offset: number, outward: 1 | -1,
    arrive: { at: LoopPoint; heading: Vector3 }, leave: { at: LoopPoint; heading: Vector3 }) => {
    const axis = new Vector3(hook.axis.dot(S), hook.axis.dot(B), hook.axis.dot(V));
    const far = new Vector3(outward, 0, 0).addScaledVector(axis, -outward * axis.x).normalize();
    const facial = new Vector3().crossVectors(axis, far);
    if (facial.y < 0) facial.negate();
    const place = ({ at, heading }: typeof arrive) => {
      const p = new Vector3(at[0] - offset, at[1], at[2]);
      const along = heading.dot(axis);
      return {
        angle: Math.atan2(p.dot(facial), p.dot(far)),
        height: p.dot(axis),
        climb: rho * along / Math.sqrt(Math.max(1e-6, heading.lengthSq() - along * along)), // per radian travelled
      };
    };
    const from = place(arrive);
    const to = place(leave);
    const turned = Math.abs(to.angle - from.angle);
    const ride = Math.abs(turned * (from.climb - to.climb)) / 8;
    const eased = turned * Math.min(1, (ELASTIC_ROUTE.ride * hook.scale) / Math.max(1e-9, ride));
    const out: LoopPoint[] = [];
    for (let k = 1; k < RETURN_STATIONS; k++) {
      const q = k / RETURN_STATIONS;
      const angle = from.angle + (to.angle - from.angle) * q;
      const height = from.height * (1 - smooth(q)) + to.height * smooth(q)
        + eased * (from.climb * q * (1 - q) ** 2 - to.climb * q * q * (1 - q));
      const p = far.clone().multiplyScalar(rho * Math.cos(angle)).addScaledVector(facial, rho * Math.sin(angle)).addScaledVector(axis, height);
      out.push([offset + p.x, p.y, p.z]);
    }
    return out;
  };
  const last = STATIONS;
  const molarReturn = around(m, molarRho, length, 1,
    { at: first.points[last], heading: new Vector3(1, first.slopeEnd, first.molarLean) },
    { at: second.points[last], heading: new Vector3(-1, -second.slopeEnd, -second.molarLean) });
  const canineReturn = around(c, canineRho, 0, -1,
    { at: second.points[0], heading: new Vector3(-1, -second.slopeStart, -second.canineLean) },
    { at: first.points[0], heading: new Vector3(1, first.slopeStart, first.canineLean) });
  const loop = [...first.points, ...molarReturn, ...second.points.reverse(), ...canineReturn];
  const a = first.points.length;
  const b = a + molarReturn.length;
  const d = b + second.points.length;

  // World centreline and the section's broad direction: along each hook where
  // the loop goes round it, along V between them.
  const centreline = new Float32Array(loop.length * 3);
  const widthAxis = new Float32Array(loop.length * 3);
  const section = new Float32Array(loop.length * 2);
  const p = new Vector3();
  const tangent = new Vector3();
  const molarWidth = m.axis.clone().negate();
  const settle = turnLength(12);
  loop.forEach(([s, b, v], i) => {
    p.copy(c.centre).addScaledVector(S, s).addScaledVector(B, b).addScaledVector(V, v).toArray(centreline, i * 3);
    section[i * 2] = thickAt(s);
    section[i * 2 + 1] = wideAt(s);
  });
  const q = new Vector3();
  loop.forEach(([s], i) => {
    p.fromArray(centreline, ((i + loop.length - 1) % loop.length) * 3);
    tangent.fromArray(centreline, ((i + 1) % loop.length) * 3).sub(p).normalize();
    q.copy(V).lerp(c.axis, 1 - smooth(s / settle)).lerp(molarWidth, 1 - smooth((length - s) / settle));
    q.addScaledVector(tangent, -q.dot(tangent)).normalize().toArray(widthAxis, i * 3);
  });

  const clearance = closest(loop, near, section, step);
  if (clearance < -0.3 * t) return { ok: false, reason: "blocked" };
  return {
    ok: true,
    plan: {
      centreline, widthAxis, section, halfThickness: t, halfWidth: w, clearance,
      parts: { first: [0, a], molar: [a, b], second: [b, d], canine: [d, loop.length] },
    },
  };
}

// The closest any obstacle point comes to the elastic's section, measured
// with the section's own proportions.
function closest(
  loop: readonly LoopPoint[], near: readonly number[],
  section: ArrayLike<number>, step: number,
): number {
  // Stations by s, so each point meets only the stations beside it.
  const p = ELASTIC_SECTION.softness;
  let widest = 0;
  for (let i = 0; i < section.length; i++) widest = Math.max(widest, section[i]);
  const cell = Math.max(step * 2, widest);
  const cells: number[][] = [];
  const cellOf = (s: number) => Math.floor(s / cell) + 8;
  loop.forEach((point, i) => (cells[cellOf(point[0])] ??= []).push(i));
  let best = Infinity;
  for (let i = 0; i < near.length; i += 4) {
    const s = near[i], b = near[i + 1], v = near[i + 2], r = near[i + 3];
    const key = cellOf(s);
    for (let k = key - 1; k <= key + 1; k++) {
      const stations = cells[k];
      if (!stations) continue;
      for (let j = 0; j < stations.length; j++) {
        const at = stations[j];
        const ds = loop[at][0] - s, db = loop[at][1] - b, t = section[at * 2];
        const reach = best + t + r;
        if (db > reach || db < -reach || ds > reach || ds < -reach) continue;
        // An obstacle ball grows the section by its radius on every side.
        const dv = Math.abs(loop[at][2] - v) * ((t + r) / (section[at * 2 + 1] + r));
        const beside = Math.sqrt(ds * ds + db * db);
        // The soft-edged distance is never less than either part of it.
        if (dv >= reach || beside >= reach) continue;
        const distance = (beside ** p + dv ** p) ** (1 / p) - t - r;
        if (distance < best) best = distance;
      }
    }
  }
  return best;
}

const AROUND = 18;

// The loop as one closed, seamless band with a flat, soft-edged section.
export function buildInterarchElasticGeometry(plan: ElasticPlan): BufferGeometry {
  const { centreline, widthAxis, section } = plan;
  const power = 2 / ELASTIC_SECTION.softness;
  const ring = Array.from({ length: AROUND }, (_, j) => {
    const angle = (j / AROUND) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [Math.sign(c) * Math.abs(c) ** power, Math.sign(s) * Math.abs(s) ** power,
      Math.sign(c) * Math.abs(c) ** (2 - power), Math.sign(s) * Math.abs(s) ** (2 - power)];
  });
  const count = centreline.length / 3;
  const positions = new Float32Array(count * AROUND * 3);
  const normals = new Float32Array(count * AROUND * 3);
  const index = new Uint32Array(count * AROUND * 6);
  const p = new Vector3();
  const tangent = new Vector3();
  const width = new Vector3();
  const thickness = new Vector3();
  const v = new Vector3();
  const n = new Vector3();
  let o = 0;
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    p.fromArray(centreline, i * 3);
    tangent.fromArray(centreline, next * 3).sub(v.fromArray(centreline, ((i + count - 1) % count) * 3)).normalize();
    width.fromArray(widthAxis, i * 3);
    thickness.crossVectors(tangent, width).normalize();
    const t = section[i * 2];
    const w = section[i * 2 + 1];
    for (let j = 0; j < AROUND; j++) {
      const [x, y, nx, ny] = ring[j];
      const k = (i * AROUND + j) * 3;
      v.copy(p).addScaledVector(thickness, t * x).addScaledVector(width, w * y).toArray(positions, k);
      n.copy(thickness).multiplyScalar(nx / t).addScaledVector(width, ny / w).normalize().toArray(normals, k);
      // The angle turns from tangent x width toward width: (a, b, d) faces out.
      const a = i * AROUND + j;
      const b = next * AROUND + j;
      const c = next * AROUND + (j + 1) % AROUND;
      const d = i * AROUND + (j + 1) % AROUND;
      index[o++] = a; index[o++] = b; index[o++] = d;
      index[o++] = b; index[o++] = c; index[o++] = d;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(new Uint32BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
