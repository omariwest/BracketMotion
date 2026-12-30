// V1-01 bite raisers: an illustrative composite pad on each lower first molar,
// shown together with one illustrative opening of the lower arch, and the
// checks that say what the opening does and does not change. Illustrative only:
// model units are uncalibrated, the prepared bites are unverified, and nothing
// here diagnoses, prescribes a raising height or predicts how a jaw moves.
import { Box3, BufferGeometry, Float32BufferAttribute, Matrix4, Sphere, Vector3 } from "three";
import { archwireCurve, ARCHWIRE_STEPS_PER_SPAN, type ArchwireSeat, type WireSection } from "./archwire";

export type Bite = "original" | "raised";
export type BiteArch = "upper" | "lower";

// ---------------------------------------------------------------------------
// The opening. The whole lower arch turns as one rigid body about a transverse
// axis behind and above it, so the front opens more than the back and nothing
// within the arch changes. The joints are not in the model: the axis is placed
// by average jaw proportions (Bonwill's triangle, tipped up by Balkwill's
// angle) as multiples of this arch's own depth. The amount is the same nominal
// one for every case and is never calculated from the contacts found.
export const BITE_OPENING = { degrees: 2, back: 1.8, up: 0.85 } as const;

export type BiteHinge = { y: number; z: number };

// `incisal`: the middle of the two lower central incisal edges; `depth`: from
// the front of the lower crowns to the back of the second molars.
export function biteHinge(incisal: { y: number; z: number }, depth: number): BiteHinge {
  return { y: incisal.y + BITE_OPENING.up * depth, z: incisal.z - BITE_OPENING.back * depth };
}

export function biteOpening({ y, z }: BiteHinge, degrees: number = BITE_OPENING.degrees): Matrix4 {
  return new Matrix4().makeTranslation(0, y, z)
    .multiply(new Matrix4().makeRotationX((degrees * Math.PI) / 180))
    .multiply(new Matrix4().makeTranslation(0, -y, -z));
}

// ---------------------------------------------------------------------------
// A closed crown surface that answers "is this point inside, and how deep".
// Triangles are filed in columns along Y.
const COLUMN = 0.45;

export class CrownSolid {
  readonly lo = [Infinity, Infinity, Infinity];
  readonly hi = [-Infinity, -Infinity, -Infinity];
  readonly corners: Float32Array; // nine per triangle
  private readonly nx: number;
  private readonly nz: number;
  private readonly start: Uint32Array;
  private readonly items: Uint32Array;

  constructor(positions: ArrayLike<number>, index: ArrayLike<number> | null) {
    const count = index ? index.length : positions.length / 3;
    const corners = (this.corners = new Float32Array(count * 3));
    for (let i = 0; i < count; i++) {
      const v = (index ? index[i] : i) * 3;
      for (let a = 0; a < 3; a++) {
        const value = (corners[i * 3 + a] = positions[v + a]);
        if (value < this.lo[a]) this.lo[a] = value;
        if (value > this.hi[a]) this.hi[a] = value;
      }
    }
    this.nx = Math.floor((this.hi[0] - this.lo[0]) / COLUMN) + 1;
    this.nz = Math.floor((this.hi[2] - this.lo[2]) / COLUMN) + 1;
    const triangles = corners.length / 9;
    const each = (visit: (cell: number, t: number) => void) => {
      for (let t = 0; t < triangles; t++) {
        const o = t * 9;
        const x0 = this.column(Math.min(corners[o], corners[o + 3], corners[o + 6]), 0);
        const x1 = this.column(Math.max(corners[o], corners[o + 3], corners[o + 6]), 0);
        const z0 = this.column(Math.min(corners[o + 2], corners[o + 5], corners[o + 8]), 2);
        const z1 = this.column(Math.max(corners[o + 2], corners[o + 5], corners[o + 8]), 2);
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) visit(x * this.nz + z, t);
      }
    };
    this.start = new Uint32Array(this.nx * this.nz + 1);
    each((cell) => { this.start[cell + 1]++; });
    for (let i = 0; i < this.nx * this.nz; i++) this.start[i + 1] += this.start[i];
    this.items = new Uint32Array(this.start[this.nx * this.nz]);
    const next = this.start.slice();
    each((cell, t) => { this.items[next[cell]++] = t; });
  }

  private column(value: number, axis: 0 | 2) {
    const last = (axis === 0 ? this.nx : this.nz) - 1;
    return Math.max(0, Math.min(last, Math.floor((value - this.lo[axis]) / COLUMN)));
  }

  contains(x: number, y: number, z: number): boolean {
    if (x < this.lo[0] || y < this.lo[1] || z < this.lo[2] || x > this.hi[0] || y > this.hi[1] || z > this.hi[2]) return false;
    const c = this.corners;
    const cell = this.column(x, 0) * this.nz + this.column(z, 2);
    let above = 0;
    let below = 0;
    for (let i = this.start[cell]; i < this.start[cell + 1]; i++) {
      const o = this.items[i] * 9;
      const ax = c[o] - x, az = c[o + 2] - z, bx = c[o + 3] - x, bz = c[o + 5] - z, dx = c[o + 6] - x, dz = c[o + 8] - z;
      const u = bx * dz - bz * dx;
      const v = dx * az - dz * ax;
      const w = ax * bz - az * bx;
      if (!((u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0))) continue;
      if ((c[o + 1] * u + c[o + 4] * v + c[o + 7] * w) / (u + v + w) > y) above++;
      else below++;
    }
    // Both ways must agree, so a column that grazes an edge never counts.
    return above % 2 === 1 && below % 2 === 1;
  }

  // Distance to the surface, or 0 as soon as some of it is within `atLeast`.
  distance(x: number, y: number, z: number, atLeast = 0): number {
    let best = Infinity;
    const cx = this.column(x, 0);
    const cz = this.column(z, 2);
    const rings = Math.max(this.nx, this.nz);
    for (let ring = 0; ring < rings && (ring - 1) * COLUMN < best; ring++) {
      for (let i = cx - ring; i <= cx + ring; i++) {
        if (i < 0 || i >= this.nx) continue;
        const step = Math.abs(i - cx) === ring ? 1 : ring * 2;
        for (let k = cz - ring; k <= cz + ring; k += Math.max(1, step)) {
          if (k < 0 || k >= this.nz) continue;
          const cell = i * this.nz + k;
          for (let n = this.start[cell]; n < this.start[cell + 1]; n++) {
            const d = this.toTriangle(this.items[n] * 9, x, y, z);
            if (d < best) best = d;
            if (best <= atLeast) return 0;
          }
        }
      }
    }
    return best;
  }

  // Closest point of one triangle (Ericson, Real-Time Collision Detection 5.1.5).
  private toTriangle(o: number, x: number, y: number, z: number): number {
    const c = this.corners;
    const ax = c[o], ay = c[o + 1], az = c[o + 2];
    const ux = c[o + 3] - ax, uy = c[o + 4] - ay, uz = c[o + 5] - az;
    const vx = c[o + 6] - ax, vy = c[o + 7] - ay, vz = c[o + 8] - az;
    const px = x - ax, py = y - ay, pz = z - az;
    const at = (s: number, t: number) => Math.hypot(px - ux * s - vx * t, py - uy * s - vy * t, pz - uz * s - vz * t);
    const d1 = ux * px + uy * py + uz * pz;
    const d2 = vx * px + vy * py + vz * pz;
    if (d1 <= 0 && d2 <= 0) return at(0, 0);
    const uu = ux * ux + uy * uy + uz * uz;
    const uv = ux * vx + uy * vy + uz * vz;
    const vv = vx * vx + vy * vy + vz * vz;
    const d3 = d1 - uu, d4 = d2 - uv;
    if (d3 >= 0 && d4 <= d3) return at(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
    const d5 = d1 - uv, d6 = d2 - vv;
    if (d6 >= 0 && d5 <= d6) return at(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return at(1 - w, w);
    }
    const sum = va + vb + vc;
    return at(vb / sum, vc / sum);
  }
}

// The deepest of `points` (xyz, in the frame `toCrown` starts from) inside the
// crown, in the crown's own units; 0 when none is. The search ends at the first
// point deeper than `enough`.
export function deepestInside(points: ArrayLike<number>, toCrown: Matrix4, crown: CrownSolid, from = 0, to = points.length, enough = Infinity): number {
  const e = toCrown.elements;
  let deepest = 0;
  for (let i = from; i + 2 < to && deepest <= enough; i += 3) {
    const px = points[i], py = points[i + 1], pz = points[i + 2];
    const x = e[0] * px + e[4] * py + e[8] * pz + e[12];
    if (x < crown.lo[0] || x > crown.hi[0]) continue;
    const y = e[1] * px + e[5] * py + e[9] * pz + e[13];
    if (y < crown.lo[1] || y > crown.hi[1]) continue;
    const z = e[2] * px + e[6] * py + e[10] * pz + e[14];
    if (!crown.contains(x, y, z)) continue;
    deepest = Math.max(deepest, crown.distance(x, y, z, deepest));
  }
  return deepest;
}

// ---------------------------------------------------------------------------
// What touches what. Every tooth is given in its arch's own frame, in which the
// lower arch never moves; `opening` is the lower arch's motion, or null.
export type BiteTooth = {
  fdi: string;
  arch: BiteArch;
  crown: CrownSolid;
  crownPoints: ArrayLike<number>; // the crown's vertices, in its own frame
  crownToArch: Matrix4;
  attachmentPoints: ArrayLike<number>; // in the bracket's or tube's own frame
  attachmentToArch: Matrix4;
};
export type BiteWire = { arch: BiteArch; teeth: readonly string[]; points: Float32Array; spans: Uint32Array };

export type BiteContact = { fdi: string; against: string; depth: number };
export type WireContact = { span: string; against: string; depth: number };
export type BiteFindings = {
  attachments: BiteContact[]; // a bracket or tube inside an opposing crown
  wires: WireContact[]; // an archwire inside an opposing crown
  crowns: BiteContact[]; // opposing crowns inside each other: lower, upper
  sameArch: WireContact[]; // an archwire inside a crown of its own arch
};

// Contact shallower than this is not reported: about a hundredth of a bracket.
export const BITE_TOUCH = 0.02;

const deepestFirst = <T extends { depth: number }>(list: T[]) => list.sort((a, b) => b.depth - a.depth);

// The archwire's surface as points of its arch's frame, eight round the section,
// `spans[i]` naming the interval between two attachments that ring i lies in.
const RING = 8;
export function biteWire(arch: BiteArch, teeth: readonly string[], seats: readonly ArchwireSeat[], section: WireSection): BiteWire {
  const spanCount = Math.max(0, seats.length - 1);
  const rings = spanCount * ARCHWIRE_STEPS_PER_SPAN;
  const points = new Float32Array(rings * RING * 3);
  const spans = new Uint32Array(rings);
  if (!rings) return { arch, teeth, points, spans };
  const curve = archwireCurve(seats);
  const halfHeight = section.kind === "round" ? section.radius : section.halfHeight;
  const halfDepth = section.kind === "round" ? section.radius : section.halfDepth;
  const p = new Vector3(), tangent = new Vector3(), height = new Vector3(), depth = new Vector3(), next = new Vector3();
  for (let r = 0; r < rings; r++) {
    const span = (spans[r] = Math.floor(r / ARCHWIRE_STEPS_PER_SPAN));
    const share = (r % ARCHWIRE_STEPS_PER_SPAN) / ARCHWIRE_STEPS_PER_SPAN;
    const t = (span + share) / spanCount;
    curve.getPoint(t, p);
    curve.getTangent(t, tangent);
    height.copy(curve.seats[span].axis);
    next.copy(curve.seats[span + 1].axis);
    if (next.dot(height) < 0) next.negate();
    height.lerp(next, share).addScaledVector(tangent, -height.dot(tangent)).normalize();
    depth.crossVectors(tangent, height);
    for (let k = 0; k < RING; k++) {
      let c = Math.cos((k * Math.PI) / 4), s = Math.sin((k * Math.PI) / 4);
      if (section.kind === "rectangular" && k % 2) { c = Math.sign(c) * 0.94; s = Math.sign(s) * 0.94; }
      next.copy(p).addScaledVector(depth, c * halfDepth).addScaledVector(height, s * halfHeight)
        .toArray(points, (r * RING + k) * 3);
    }
  }
  return { arch, teeth, points, spans };
}

// As the spring control names a pair: "43–44", and "41–31" across the midline.
const spanLabel = (a: string, b: string) => (a[0] === b[0] && Number(a) > Number(b) ? `${b}–${a}` : `${a}–${b}`);

const scaleOf = (matrix: Matrix4) => Math.hypot(matrix.elements[0], matrix.elements[1], matrix.elements[2]);

// Runs in small steps so a caller can spread it over frames: each `yield` is a
// place to stop. The two arches are compared in the frame of the crown asked.
export function* checkBite(teeth: readonly BiteTooth[], wires: readonly BiteWire[], opening: Matrix4 | null): Generator<void, BiteFindings> {
  const found: BiteFindings = { attachments: [], wires: [], crowns: [], sameArch: [] };
  const world = (tooth: BiteTooth, matrix: Matrix4) =>
    tooth.arch === "lower" && opening ? opening.clone().multiply(matrix) : matrix;
  const toCrown = new Matrix4();
  const wireIn = function* (wire: BiteWire, crown: BiteTooth, motion: Matrix4 | null): Generator<void, WireContact | null> {
    toCrown.copy(world(crown, crown.crownToArch)).invert();
    if (motion) toCrown.multiply(motion);
    const scale = scaleOf(crown.crownToArch);
    let best: WireContact | null = null;
    for (let from = 0; from < wire.spans.length; from += ARCHWIRE_STEPS_PER_SPAN) {
      const depth = deepestInside(wire.points, toCrown, crown.crown, from * RING * 3, (from + ARCHWIRE_STEPS_PER_SPAN) * RING * 3) * scale;
      if (depth > (best?.depth ?? BITE_TOUCH)) {
        const span = wire.spans[from];
        best = { span: spanLabel(wire.teeth[span], wire.teeth[span + 1]), against: crown.fdi, depth };
      }
    }
    yield;
    return best;
  };
  for (const crown of teeth) {
    const scale = scaleOf(crown.crownToArch);
    for (const other of teeth) {
      if (other.arch === crown.arch) continue;
      toCrown.copy(world(crown, crown.crownToArch)).invert().multiply(world(other, other.attachmentToArch));
      const depth = deepestInside(other.attachmentPoints, toCrown, crown.crown) * scale;
      if (depth > BITE_TOUCH) found.attachments.push({ fdi: other.fdi, against: crown.fdi, depth });
      // Crown pairs are looked at once, from both sides.
      if (crown.arch === "upper") {
        toCrown.copy(world(crown, crown.crownToArch)).invert().multiply(world(other, other.crownToArch));
        let overlap = deepestInside(other.crownPoints, toCrown, crown.crown) * scale;
        toCrown.invert();
        overlap = Math.max(overlap, deepestInside(crown.crownPoints, toCrown, other.crown) * scaleOf(other.crownToArch));
        if (overlap > BITE_TOUCH) found.crowns.push({ fdi: other.fdi, against: crown.fdi, depth: overlap });
      }
      yield;
    }
    for (const wire of wires) {
      const hit = yield* wireIn(wire, crown, wire.arch === "lower" ? opening : null);
      if (hit) (wire.arch === crown.arch ? found.sameArch : found.wires).push(hit);
    }
  }
  deepestFirst(found.attachments);
  deepestFirst(found.wires);
  deepestFirst(found.crowns);
  deepestFirst(found.sameArch);
  return found;
}

// V1-02: one spring, or one interval of a chain, against the crowns. A crown of
// its own arch keeps its place whichever bite is shown, so running into it is
// measured and settles the matter. An opposing crown is only named, in each bite.
export type PartCrown = {
  fdi: string;
  arch: BiteArch;
  centre: Vector3; // a ball round the crown, in its arch's frame
  radius: number;
  crownToArch: Matrix4;
  solid: () => CrownSolid; // filed on first use
};
export type PartContact = { at: string; against: string; depth: number };
export type PartFindings = {
  own: PartContact[]; // deepest first
  original: string[]; // opposing teeth met in the original bite
  raised: string[]; // and in the opened one
};

// Deeper than this into a crown of its own arch, a part cannot be drawn. It is
// less than the thickness of the ribbon or the strand, and several times what
// the facets and the sampling can be out by. In the prepared cases nothing
// comes near it: a part is at least 0.2 clear or more than 0.5 inside.
export const CROWN_LIMIT = 0.1;

// `parts` are named stretches of one surface, as points of its arch's frame.
// Runs in small steps, as `checkBite`.
export function* checkPart(
  parts: ReadonlyArray<{ at: string; points: Float32Array }>, arch: BiteArch, crowns: readonly PartCrown[], opening: Matrix4 | null,
): Generator<void, PartFindings> {
  const found: PartFindings = { own: [], original: [], raised: [] };
  const box = new Box3();
  const p = new Vector3();
  for (const { points } of parts) for (let i = 0; i < points.length; i += 3) box.expandByPoint(p.fromArray(points, i));
  const ball = box.getBoundingSphere(new Sphere());
  const toCrown = new Matrix4();
  // The crown nearby, once the part's own arch is moved by `motion`.
  const near = (crown: PartCrown, motion: Matrix4 | null) => {
    p.copy(ball.center);
    if (motion) p.applyMatrix4(motion);
    return p.distanceTo(crown.centre) < ball.radius + crown.radius;
  };
  const CHUNK = 900;
  for (const crown of crowns) {
    if (crown.arch !== arch || !near(crown, null)) continue;
    const solid = crown.solid();
    toCrown.copy(crown.crownToArch).invert();
    yield;
    for (const { at, points } of parts) {
      let depth = 0;
      for (let from = 0; from < points.length; from += CHUNK) {
        depth = Math.max(depth, deepestInside(points, toCrown, solid, from, Math.min(points.length, from + CHUNK)) * scaleOf(crown.crownToArch));
        yield;
      }
      if (depth > BITE_TOUCH) found.own.push({ at, against: crown.fdi, depth });
    }
  }
  deepestFirst(found.own);
  if (found.own.length && found.own[0].depth > CROWN_LIMIT) return found;
  for (const bite of ["original", "raised"] as const) {
    if (bite === "raised" && !opening) break;
    // The part's motion as seen from the opposing arch.
    const motion = bite === "original" ? null : arch === "lower" ? opening! : opening!.clone().invert();
    for (const crown of crowns) {
      if (crown.arch === arch || !near(crown, motion)) continue;
      const solid = crown.solid();
      toCrown.copy(crown.crownToArch).invert();
      if (motion) toCrown.multiply(motion);
      const enough = BITE_TOUCH / scaleOf(crown.crownToArch);
      yield;
      for (const { points } of parts) {
        const met = deepestInside(points, toCrown, solid, 0, points.length, enough) > enough;
        yield;
        if (!met) continue;
        found[bite].push(crown.fdi);
        break;
      }
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// The composite pad. It is modelled in the tube's own directions on the molar's
// real chewing surface: the underside is the enamel, the top is one gently
// domed table that the opposing teeth rest on, and the rim runs out onto the
// enamel all round.
export const RAISER_TEETH = ["36", "46"] as const;
export type RaiserTooth = (typeof RAISER_TEETH)[number];
export const RAISER_OPPOSING: Record<RaiserTooth, readonly string[]> = { 36: ["25", "26", "27"], 46: ["15", "16", "17"] };

// Blue bite-raiser composite: dielectric, softly polished, opaque. Its thin rim
// lightens toward the enamel beneath through the vertex colours.
export const RAISER_FINISH = {
  name: "BM_Bite_Raiser_Composite", color: "#ffffff", vertexColors: true, metalness: 0, roughness: 0.36,
} as const;
const COMPOSITE = [0.05, 0.196, 0.46]; // linear
const THIN_COMPOSITE = [0.15, 0.33, 0.56];

export const RAISER_SHAPE = {
  cover: 0.74, // share of the way from the middle of the crown to its outline that is covered
  shoulder: 0.42, // share of the pad that is table, before it curves down
  curve: 2.1, // how full the shoulder is
  sink: 0.12, // the underside and the rim lie this far inside the enamel
  film: 0.4, // least composite over a cusp within the table
  bed: 0.22, // depth to which the opposing cusps are bedded in the table
  tilt: 0.26, // steepest slope of the table against the tooth
  rings: 26,
  around: 84,
} as const;
// Believable composite: thinner under a cusp it would chip, thicker it is no pad.
export const RAISER_LIMITS = { thinnest: 0.55, thickest: 5, contact: 12 } as const;

export type RaiserPad = {
  fdi: RaiserTooth;
  positions: Float32Array; // lower arch frame; a closed surface
  colours: Float32Array;
  index: Uint32Array; // the upper surface's triangles first
  shown: number; // how many of those entries are the upper surface
  thinnest: number; // composite beneath the opposing contacts
  thickest: number;
  contacts: string[]; // the opposing teeth that rest on it
};
export type RaiserFit = { ok: true; pad: RaiserPad } | { ok: false; reason: string };

// A height map over the pad's plane: the highest (`side` 1) or lowest (-1)
// surface of the crowns at each place, and whose it is.
const MAP = 112;
function heightMap(crowns: Array<{ tooth: BiteTooth; toPad: Matrix4 }>, half: number, side: 1 | -1) {
  const heights = new Float32Array(MAP * MAP).fill(-side * Infinity);
  const owner = new Int8Array(MAP * MAP).fill(-1);
  const cell = (2 * half) / (MAP - 1);
  crowns.forEach(({ tooth, toPad }, who) => {
    const points = tooth.crown.corners;
    const flat = new Float32Array(points.length);
    const e = toPad.elements;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i], y = points[i + 1], z = points[i + 2];
      flat[i] = (e[0] * x + e[4] * y + e[8] * z + e[12] + half) / cell;
      flat[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      flat[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14] + half) / cell;
    }
    for (let a = 0; a < points.length; a += 9) {
      const b = a + 3, c = a + 6;
      const x0 = Math.max(0, Math.ceil(Math.min(flat[a], flat[b], flat[c])));
      const x1 = Math.min(MAP - 1, Math.floor(Math.max(flat[a], flat[b], flat[c])));
      const z0 = Math.max(0, Math.ceil(Math.min(flat[a + 2], flat[b + 2], flat[c + 2])));
      const z1 = Math.min(MAP - 1, Math.floor(Math.max(flat[a + 2], flat[b + 2], flat[c + 2])));
      if (x0 > x1 || z0 > z1) continue;
      const area = (flat[b] - flat[a]) * (flat[c + 2] - flat[a + 2]) - (flat[b + 2] - flat[a + 2]) * (flat[c] - flat[a]);
      if (Math.abs(area) < 1e-12) continue;
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const v = ((x - flat[a]) * (flat[c + 2] - flat[a + 2]) - (z - flat[a + 2]) * (flat[c] - flat[a])) / area;
          const w = ((flat[b] - flat[a]) * (z - flat[a + 2]) - (flat[b + 2] - flat[a + 2]) * (x - flat[a])) / area;
          if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
          const y = flat[a + 1] + v * (flat[b + 1] - flat[a + 1]) + w * (flat[c + 1] - flat[a + 1]);
          const at = x * MAP + z;
          if (side * y > side * heights[at]) { heights[at] = y; owner[at] = who; }
        }
      }
    }
  });
  const read = (x: number, z: number) => {
    const u = (x + half) / cell, v = (z + half) / cell;
    const i = Math.floor(u), k = Math.floor(v);
    if (i < 0 || k < 0 || i >= MAP - 1 || k >= MAP - 1) return -side * Infinity;
    const f = u - i, g = v - k;
    // Beside an edge of the map the nearest known height stands in.
    const h = [heights[i * MAP + k], heights[(i + 1) * MAP + k], heights[i * MAP + k + 1], heights[(i + 1) * MAP + k + 1]];
    if (h.every(Number.isFinite)) return (h[0] * (1 - f) + h[1] * f) * (1 - g) + (h[2] * (1 - f) + h[3] * f) * g;
    return h[(f > 0.5 ? 1 : 0) + (g > 0.5 ? 2 : 0)];
  };
  const whose = (x: number, z: number) => owner[Math.max(0, Math.min(MAP - 1, Math.round((x + half) / cell))) * MAP +
    Math.max(0, Math.min(MAP - 1, Math.round((z + half) / cell)))];
  return { heights, cell, read, whose };
}

// What is left between the pad and a cusp that rests on it: touching to the eye.
const CONTACT_GAP = 0.012;

const smoothstep = (value: number, low: number, high: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
// The larger of two heights, rounded where they cross.
const softMax = (a: number, b: number, round: number) => {
  const h = Math.max(round - Math.abs(a - b), 0) / round;
  return Math.max(a, b) + (h * h * round) / 4;
};
// Keeps the mean and the first harmonics of a closed list: a flowing outline.
function harmonics(values: number[], keep: number): number[] {
  const n = values.length;
  const out = new Array<number>(n).fill(values.reduce((sum, v) => sum + v, 0) / n);
  for (let k = 1; k <= keep; k++) {
    let c = 0, s = 0;
    values.forEach((v, i) => { c += v * Math.cos((2 * Math.PI * k * i) / n); s += v * Math.sin((2 * Math.PI * k * i) / n); });
    for (let i = 0; i < n; i++) out[i] += (2 / n) * (c * Math.cos((2 * Math.PI * k * i) / n) + s * Math.sin((2 * Math.PI * k * i) / n));
  }
  return out;
}

export function planRaiserPad(fdi: RaiserTooth, teeth: readonly BiteTooth[], opening: Matrix4): RaiserFit {
  const molar = teeth.find((tooth) => tooth.fdi === fdi);
  if (!molar) return { ok: false, reason: `tooth ${fdi} is absent` };
  const facing = teeth.filter((tooth) => RAISER_OPPOSING[fdi].includes(tooth.fdi));
  if (!facing.length) return { ok: false, reason: `no upper molar stands over ${fdi}` };

  // The pad's frame: the tube's directions (Y toward the chewing surface) at
  // the middle of the crown, in model units.
  const e = molar.attachmentToArch.elements;
  const [x, y, z] = [0, 4, 8].map((o) => new Vector3(e[o], e[o + 1], e[o + 2]).normalize());
  const centre = new Vector3(...molar.crown.lo.map((v, a) => (v + molar.crown.hi[a]) / 2) as [number, number, number])
    .applyMatrix4(molar.crownToArch);
  const frame = new Matrix4().makeBasis(x, y, z).setPosition(centre);
  const toPad = frame.clone().invert();
  const size = molar.crown.hi.map((v, a) => v - molar.crown.lo[a]);
  const half = Math.hypot(...size) * 0.5 * scaleOf(molar.crownToArch);
  const enamel = heightMap([{ tooth: molar, toPad: toPad.clone().multiply(molar.crownToArch) }], half, 1);
  const closed = toPad.clone().multiply(opening.clone().invert());
  const above = heightMap(facing.map((tooth) => ({ tooth, toPad: closed.clone().multiply(tooth.crownToArch) })), half, -1);

  const S = RAISER_SHAPE;
  let cx = 0, cz = 0, cells = 0;
  for (let i = 0; i < MAP; i++) for (let k = 0; k < MAP; k++) {
    if (!Number.isFinite(enamel.heights[i * MAP + k])) continue;
    cx += i * enamel.cell - half; cz += k * enamel.cell - half; cells++;
  }
  cx /= cells; cz /= cells;

  const angle = (j: number) => (2 * Math.PI * j) / S.around;
  // A plain rounded outline that follows the crown's own, seen from the biting
  // side, and leaves a border of enamel all round.
  const reach = harmonics(Array.from({ length: S.around }, (_, j) => {
    let r = half * 1.2;
    while (r > 0 && !Number.isFinite(enamel.read(cx + r * Math.cos(angle(j)), cz + r * Math.sin(angle(j))))) r -= enamel.cell * 0.5;
    return r;
  }), 3).map((r) => r * S.cover);

  // Rings close up toward the rim, where the surface curves most.
  const ringAt = (i: number) => 1 - (1 - i / S.rings) ** 1.35;
  type Place = { px: number; pz: number; share: number; enamel: number; above: number; who: number };
  const places: Place[] = [];
  const place = (share: number, j: number) => {
    const px = cx + share * reach[j] * Math.cos(angle(j));
    const pz = cz + share * reach[j] * Math.sin(angle(j));
    places.push({ px, pz, share, enamel: enamel.read(px, pz), above: above.read(px, pz), who: above.whose(px, pz) });
  };
  place(0, 0);
  for (let i = 1; i <= S.rings; i++) for (let j = 0; j < S.around; j++) place(ringAt(i), j);
  if (places.some((p) => !Number.isFinite(p.enamel))) return { ok: false, reason: `the chewing surface of ${fdi} is incomplete` };

  // The table: of all gentle slopes, the one that the opposing cusps rest on
  // most broadly when it is raised until they are bedded in it.
  const table = places.filter((p) => p.share <= S.shoulder + 0.12);
  const opposed = table.filter((p) => Number.isFinite(p.above));
  if (opposed.length < table.length * 0.4) return { ok: false, reason: `too little of ${fdi} is opposed` };
  let level = { a: 0, b: 0, c: 0, support: -1 };
  for (let a = -S.tilt; a <= S.tilt + 1e-9; a += S.tilt / 6) {
    for (let b = -S.tilt; b <= S.tilt + 1e-9; b += S.tilt / 6) {
      if (Math.hypot(a, b) > S.tilt + 1e-9) continue;
      let c = Infinity;
      for (const p of opposed) c = Math.min(c, p.above - a * p.px - b * p.pz);
      let support = 0;
      for (const p of opposed) support += Math.exp(-(p.above - a * p.px - b * p.pz - c) / (S.bed * 1.5)) * p.share;
      support *= 1 - 0.8 * Math.hypot(a, b);
      if (support > level.support) level = { a, b, c, support };
    }
  }
  const tableAt = (p: Place) => level.a * p.px + level.b * p.pz + level.c + S.bed;

  const rim = harmonics(places.slice(-S.around).map((p) => p.enamel), 5);
  const top = places.map((p, n) => {
    const base = p.share === 0 ? rim.reduce((sum, v) => sum + v, 0) / S.around : rim[(n - 1) % S.around];
    const out = Math.max(0, (p.share - S.shoulder) / (1 - S.shoulder));
    const dome = base + (tableAt(p) - base) * (1 - out ** S.curve);
    const over = p.enamel + S.film * (1 - smoothstep(p.share, 0.7, 1)) - S.sink * smoothstep(p.share, 0.9, 1);
    return p.share === 1 ? p.enamel - S.sink : softMax(dome, over, 0.5);
  });
  // Smoothed along and across the rings, then never into the opposing teeth.
  const at = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * S.around + ((j + S.around) % S.around));
  for (let pass = 0; pass < 3; pass++) {
    const was = top.slice();
    for (let i = 1; i < S.rings; i++) for (let j = 0; j < S.around; j++) {
      top[at(i, j)] = was[at(i, j)] * 0.5 + (was[at(i, j - 1)] + was[at(i, j + 1)] + was[at(i - 1, j)] + was[at(i + 1, j)]) * 0.125;
    }
  }
  const rests = new Set<string>();
  let thinnest = Infinity;
  let thickest = 0;
  let resting = 0;
  let worn = 0;
  places.forEach((p, n) => {
    if (p.share === 1) return;
    const limit = p.above - CONTACT_GAP;
    if (top[n] >= limit) {
      resting++;
      if (p.who >= 0) rests.add(facing[p.who].fdi);
      if (p.share <= 0.85) thinnest = Math.min(thinnest, limit - p.enamel);
      if (limit < p.enamel) worn++;
    }
    // Bedded with a soft edge, as composite takes a cusp before it is cured.
    if (Number.isFinite(limit)) top[n] = -softMax(-top[n], -limit, 0.35);
    thickest = Math.max(thickest, top[n] - p.enamel);
  });
  const L = RAISER_LIMITS;
  if (worn || thinnest < L.thinnest) return { ok: false, reason: `too little room over ${fdi} for a composite pad` };
  if (resting < L.contact || !rests.size) return { ok: false, reason: `the upper teeth would not rest on a pad on ${fdi}` };
  if (thickest > L.thickest) return { ok: false, reason: `the pad on ${fdi} would be too tall to be believable` };

  // Upper surface, then the underside beneath the same places; they share the rim.
  const count = places.length;
  const under = count - S.around;
  const positions = new Float32Array((count + under) * 3);
  const colours = new Float32Array((count + under) * 3);
  const p3 = new Vector3();
  places.forEach((p, n) => {
    p3.set(p.px, top[n], p.pz).applyMatrix4(frame).toArray(positions, n * 3);
    const body = smoothstep(top[n] - p.enamel, 0, 0.45);
    for (let a = 0; a < 3; a++) colours[n * 3 + a] = THIN_COMPOSITE[a] + (COMPOSITE[a] - THIN_COMPOSITE[a]) * body;
    if (n < under) {
      p3.set(p.px, p.enamel - S.sink, p.pz).applyMatrix4(frame).toArray(positions, (count + n) * 3);
      colours.set(COMPOSITE, (count + n) * 3);
    }
  });
  const index: number[] = [];
  const underside: number[] = [];
  const below = (n: number) => (n < under ? count + n : n);
  // Each triangle and, facing the other way, the one beneath it.
  const face = (a: number, b: number, c: number) => {
    index.push(a, b, c);
    underside.push(below(a), below(c), below(b));
  };
  for (let j = 0; j < S.around; j++) {
    face(0, at(1, j + 1), at(1, j));
    for (let i = 1; i < S.rings; i++) {
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      face(a, b, c); face(a, c, d);
    }
  }
  return {
    ok: true,
    pad: {
      fdi, positions, colours, index: new Uint32Array([...index, ...underside]), shown: index.length,
      thinnest, thickest, contacts: [...rests].sort(),
    },
  };
}

export function buildRaiserGeometry(pad: RaiserPad): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(pad.positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(pad.colours, 3));
  // Shaded from the upper surface alone, so the rim does not round under; the
  // underside lies inside the enamel and is never seen.
  geometry.setIndex(Array.from(pad.index.subarray(0, pad.shown)));
  geometry.computeVertexNormals();
  geometry.setIndex(Array.from(pad.index));
  return geometry;
}

// ---------------------------------------------------------------------------
// What the control says.
export type RaiserRests = Record<RaiserTooth, string[]>; // the opposing teeth each pad meets
export type BiteReport = {
  original: BiteFindings;
  // The preview, or why it cannot be shown.
  raised: { findings: BiteFindings; rests: RaiserRests } | { reason: string };
};

// One entry per tooth, deepest first, naming every opposing tooth it is inside.
export function contactsByTooth(contacts: readonly BiteContact[]): Array<{ fdi: string; against: string[] }> {
  const teeth = new Map<string, string[]>();
  for (const { fdi, against } of contacts) teeth.set(fdi, [...(teeth.get(fdi) ?? []), against]);
  return [...teeth].map(([fdi, against]) => ({ fdi, against }));
}
