// D6E archwire options: nominal clinician selections drawn at an illustrative
// relative scale. Physical model units are unverified, so nothing here implies
// manufacturing accuracy, slot fit, force, torque or biological response.
import {
  BufferGeometry,
  Curve,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
  type Matrix4,
} from "three";

export type ArchwireMaterial = "niti" | "ss";
export type ArchwireSize = "014" | "016" | "018" | "016x022" | "017x025" | "019x025";
export type ArchwireSpec = { material: ArchwireMaterial; size: ArchwireSize };
export type ArchwireSelection = Record<"upper" | "lower", ArchwireSpec>;

// NiTi keeps the approved D6B-4 polished finish exactly. Stainless steel is a
// brighter, slightly broader steel highlight in the family of the approved
// stainless appliances. No environment map reaches either.
export const ARCHWIRE_MATERIALS: Record<ArchwireMaterial, {
  label: string;
  title: string;
  finish: { name: string; color: string; metalness: number; roughness: number };
}> = {
  niti: {
    label: "NiTi",
    title: "Nickel titanium",
    finish: { name: "BM_NiTi_Archwire", color: "#e2e6ea", metalness: 0.92, roughness: 0.1 },
  },
  ss: {
    label: "SS",
    title: "Stainless steel",
    finish: { name: "BM_Stainless_Archwire", color: "#eef1f4", metalness: 0.82, roughness: 0.17 },
  },
};

// Nominal inches. Height is occlusogingival (the slot's height), depth is
// labiolingual (into the slot); a round size has a single diameter.
export const ARCHWIRE_SIZES: Record<ArchwireSize, { label: string; height: number; depth?: number }> = {
  "014": { label: ".014", height: 0.014 },
  "016": { label: ".016", height: 0.016 },
  "018": { label: ".018", height: 0.018 },
  "016x022": { label: ".016 × .022", height: 0.016, depth: 0.022 },
  "017x025": { label: ".017 × .025", height: 0.017, depth: 0.025 },
  "019x025": { label: ".019 × .025", height: 0.019, depth: 0.025 },
};
export const ARCHWIRE_SIZE_ORDER: ArchwireSize[] = ["014", "016", "018", "016x022", "017x025", "019x025"];
export const ARCHWIRE_MATERIAL_ORDER: ArchwireMaterial[] = ["niti", "ss"];

// A cylinder always holds some normal that reflects the camera-relative key
// light; a broad flat face held at the slot's roll does not, and the viewer
// deliberately has no environment to reflect. A rectangular section therefore
// uses the same alloy colour slightly less mirror-like, so its faces read as
// metal instead of black. Round wires keep the finish unchanged.
export const FLAT_FACE_FINISH = { metalness: -0.08, roughness: 0.06 } as const;

export function archwireFinish(material: ArchwireMaterial, rectangular: boolean) {
  const finish = ARCHWIRE_MATERIALS[material].finish;
  if (!rectangular) return finish;
  return {
    ...finish,
    name: `${finish.name}_Rectangular`,
    metalness: finish.metalness + FLAT_FACE_FINISH.metalness,
    roughness: finish.roughness + FLAT_FACE_FINISH.roughness,
  };
}

export const DEFAULT_ARCHWIRE: ArchwireSpec = { material: "niti", size: "016" };
export const DEFAULT_ARCHWIRES: ArchwireSelection = { upper: DEFAULT_ARCHWIRE, lower: DEFAULT_ARCHWIRE };

export function archwireLabel(spec: ArchwireSpec, compact = false): string {
  const size = ARCHWIRE_SIZES[spec.size].label;
  return `${compact ? size.replace(/ × /g, "×") : size} ${ARCHWIRE_MATERIALS[spec.material].label}`;
}

// The approved round wire at the original arrangement is the visual reference
// for nominal .016: it was never physically measured.
export const REFERENCE_DIAMETER = 0.016;

// The approved D6B-4 gauge rule, evaluated once on an arch's rest anchors (in
// FDI order) so that edits, absent teeth and camera changes never alter it.
export function archwireReferenceRadius(restAnchors: Vector3[]): number {
  const avgSpacing = restAnchors.slice(1).reduce((total, p, i) =>
    total + p.distanceTo(restAnchors[i]), 0) / Math.max(1, restAnchors.length - 1);
  return Math.max(0.002, Math.min(0.16, avgSpacing * 0.017));
}

export type WireSection =
  | { kind: "round"; radius: number }
  | { kind: "rectangular"; halfHeight: number; halfDepth: number; corner: number };

// Edge rounding of rectangular sections, as a fraction of the smaller side.
const CORNER_RATIO = 0.18;

// One dimensional scale per arch: every nominal inch maps through the same
// factor, so all ratios between sizes and sides are preserved.
export function archwireSection(size: ArchwireSize, referenceRadius: number): WireSection {
  const modelPerInch = (2 * referenceRadius) / REFERENCE_DIAMETER;
  const { height, depth } = ARCHWIRE_SIZES[size];
  if (depth === undefined) return { kind: "round", radius: (height * modelPerInch) / 2 };
  return {
    kind: "rectangular",
    halfHeight: (height * modelPerInch) / 2,
    halfDepth: (depth * modelPerInch) / 2,
    corner: Math.min(height, depth) * modelPerInch * CORNER_RATIO,
  };
}

// Where the wire lies in each frozen appliance, in the GLB's own frame (X along
// the slot, Y slot height, Z depth with -Z facial), measured on the meshes:
// - open slots: z of the flat slot floor, and how far that floor extends to
//   either side of the bracket's middle;
// - molar tube: z of the lumen's centre, and the tube's half length.
export type ArchwireSlotFamily = "standard" | "canine" | "premolar" | "molar";
export const ARCHWIRE_SLOTS: Record<ArchwireSlotFamily, { kind: "floor" | "lumen"; z: number; reach: number }> = {
  standard: { kind: "floor", z: -4.8, reach: 10.35 },
  canine: { kind: "floor", z: -4.8, reach: 9.4 },
  premolar: { kind: "floor", z: -4.608, reach: 9.45 },
  molar: { kind: "lumen", z: -6.8, reach: 18.75 },
};
// Clearance between the wire and the slot floor, local units (as the ligatures'
// contact gap): touching to the eye, never inside the metal.
export const ARCHWIRE_SEAT_GAP = 0.04;

// The wire's place in one live appliance, in world space: the centre of its
// section at the middle of the slot, the slot's direction and height direction,
// and how far it stays in the slot to either side.
export type ArchwireSeat = { centre: Vector3; along: Vector3; axis: Vector3; reach: number };

// The whole section rests on the slot floor, so its centre stands off by its
// own half depth: a larger wire sits further out, as it does in a bracket. In a
// tube the section is centred. The matrix carries the appliance's scale.
export function archwireSeat(family: ArchwireSlotFamily, matrix: Matrix4, section: WireSection): ArchwireSeat {
  const slot = ARCHWIRE_SLOTS[family];
  const along = new Vector3().setFromMatrixColumn(matrix, 0);
  const scale = along.length();
  const halfDepth = section.kind === "round" ? section.radius : section.halfDepth;
  const z = slot.kind === "lumen" ? slot.z : slot.z - ARCHWIRE_SEAT_GAP - halfDepth / scale;
  return {
    centre: new Vector3(0, 0, z).applyMatrix4(matrix),
    along: along.divideScalar(scale),
    axis: new Vector3().setFromMatrixColumn(matrix, 1).normalize(),
    reach: slot.reach * scale,
  };
}

// Geometry changes only with the section, the seats and, for a rectangular
// section, the slot height axes that set its roll. Material never enters the key.
export function archwireGeometryKey(section: WireSection, seats: readonly ArchwireSeat[]): string {
  const fixed = (v: Vector3) => [v.x, v.y, v.z].map((n) => n.toFixed(4)).join(",");
  const head = section.kind === "round"
    ? `r${section.radius}`
    : `x${section.halfHeight},${section.halfDepth},${section.corner}`;
  return head + "|" + seats.map((seat) => fixed(seat.centre) + "," + fixed(seat.along)).join(";") +
    (section.kind === "round" ? "" : "|" + seats.map((seat) => fixed(seat.axis)).join(";"));
}

// Two neighbouring slots never take more than this share of the distance
// between them, so crowded or edited teeth always leave the wire room to bend.
const MAX_SEATED_SHARE = 0.8;

// The wire's centreline: straight along every slot and tube it is seated in,
// and one smooth bend (a cubic that leaves each slot in its own direction) in
// each free span. A curve only required to pass through a point per slot
// crosses rotated slots at an angle and cuts through their floors and walls.
// t runs evenly over the seats in anatomical order: seat i lies at i / (n - 1).
// Ligatures, chains, springs and elastics read this same curve.
export class ArchwireCurve extends Curve<Vector3> {
  readonly seats: readonly ArchwireSeat[];

  constructor(seats: readonly ArchwireSeat[]) {
    super();
    const last = seats.length - 1;
    this.seats = seats.map((seat, i) => {
      // Slot directions are turned to follow the arch from the first seat on:
      // appliance frames of the two sides and of the tubes differ in sense.
      const onward = seats[Math.min(last, i + 1)].centre.clone().sub(seats[Math.max(0, i - 1)].centre);
      const along = seat.along.clone();
      if (along.dot(onward) < 0) along.negate();
      return { centre: seat.centre.clone(), along, axis: seat.axis.clone(), reach: seat.reach };
    });
  }

  // How much of the span after seat i is still in its slot, at either end, as
  // shares of the distance between the two seats.
  seatedShares(i: number): { distance: number; start: number; end: number } {
    const from = this.seats[i];
    const to = this.seats[i + 1];
    const distance = Math.max(1e-9, from.centre.distanceTo(to.centre));
    const fit = Math.min(1, (MAX_SEATED_SHARE * distance) / Math.max(1e-9, from.reach + to.reach));
    return { distance, start: (from.reach * fit) / distance, end: (to.reach * fit) / distance };
  }

  getPoint(t: number, target = new Vector3()): Vector3 {
    const spans = this.seats.length - 1;
    if (spans < 1) return target.copy(this.seats[0].centre);
    const u = Math.min(1, Math.max(0, t)) * spans;
    const i = Math.min(spans - 1, Math.floor(u));
    const s = u - i;
    const from = this.seats[i];
    const to = this.seats[i + 1];
    const { distance, start, end } = this.seatedShares(i);
    if (s <= start) return target.copy(from.centre).addScaledVector(from.along, s * distance);
    if (s >= 1 - end) return target.copy(to.centre).addScaledVector(to.along, (s - 1) * distance);
    const leave = from.centre.clone().addScaledVector(from.along, start * distance);
    const enter = to.centre.clone().addScaledVector(to.along, -end * distance);
    const pull = leave.distanceTo(enter);
    const v = (s - start) / (1 - start - end);
    const v2 = v * v;
    const v3 = v2 * v;
    return target.set(0, 0, 0)
      .addScaledVector(leave, 2 * v3 - 3 * v2 + 1)
      .addScaledVector(from.along, (v3 - 2 * v2 + v) * pull)
      .addScaledVector(enter, 3 * v2 - 2 * v3)
      .addScaledVector(to.along, (v3 - v2) * pull);
  }
}

export function archwireCurve(seats: readonly ArchwireSeat[]): ArchwireCurve {
  return new ArchwireCurve(seats);
}

// Rings or tube segments per span: enough for the bends beside each slot to
// read as smooth.
export const ARCHWIRE_STEPS_PER_SPAN = 24;

export function buildArchwireGeometry(seats: readonly ArchwireSeat[], section: WireSection): BufferGeometry {
  const curve = archwireCurve(seats);
  if (section.kind === "round") {
    return new TubeGeometry(curve, seats.length * ARCHWIRE_STEPS_PER_SPAN, section.radius, 12, false);
  }
  return sweepRectangle(curve, section);
}

// The wire as something to route around, shown or not: points standing for
// balls of `radius`. A round wire is its centreline; a rectangular one its real
// surface, since the circle around its corners reaches well past its thin side.
export function archwireObstacle(seats: readonly ArchwireSeat[], section: WireSection): { points: Float32Array; radius: number } {
  if (section.kind === "round") {
    const points = new Float32Array(1203);
    archwireCurve(seats).getPoints(400).forEach((point, i) => point.toArray(points, i * 3));
    return { points, radius: section.radius };
  }
  const surface = buildArchwireGeometry(seats, section).getAttribute("position");
  const ring = 4 * (CORNER_STEPS + 1);
  const spacing = section.halfHeight;
  const points: number[] = [];
  const [a, b, c, d, p] = [0, 1, 2, 3, 4].map(() => new Vector3());
  for (let r = 0; r < (seats.length - 1) * ARCHWIRE_STEPS_PER_SPAN; r++) {
    for (let j = 0; j < ring; j++) {
      a.fromBufferAttribute(surface, r * ring + j);
      b.fromBufferAttribute(surface, r * ring + (j + 1) % ring);
      c.fromBufferAttribute(surface, (r + 1) * ring + j);
      d.fromBufferAttribute(surface, (r + 1) * ring + (j + 1) % ring);
      const across = Math.ceil(a.distanceTo(b) / spacing);
      const along = Math.ceil(a.distanceTo(c) / spacing);
      for (let i = 0; i < across; i++) {
        for (let k = 0; k < along; k++) {
          const f = i / across;
          p.lerpVectors(a, b, f).multiplyScalar(1 - k / along)
            .addScaledVector(c, (1 - f) * (k / along)).addScaledVector(d, f * (k / along));
          points.push(p.x, p.y, p.z);
        }
      }
    }
  }
  return { points: new Float32Array(points), radius: 0 };
}

const CORNER_STEPS = 3;

// Rounded-rectangle profile, counter-clockwise in (depth, height): flat faces
// span the gap between corner arcs and share one normal, so they shade flat.
function rectangleProfile({ halfHeight: b, halfDepth: a, corner }: Extract<WireSection, { kind: "rectangular" }>) {
  const r = Math.min(corner, a, b);
  const centres = [[a - r, b - r], [r - a, b - r], [r - a, r - b], [a - r, r - b]];
  return centres.flatMap(([cx, cy], quadrant) => Array.from({ length: CORNER_STEPS + 1 }, (_, step) => {
    const angle = (quadrant + step / CORNER_STEPS) * Math.PI / 2;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    return { x: cx + r * nx, y: cy + r * ny, nx, ny };
  }));
}

// Swept rectangular wire. A ring lies exactly at every slot centre and slot
// end. While seated, the section's height keeps that slot's height axis
// (projected normal to the wire), so its flat back stays parallel to the slot
// floor. In the free span the axis is interpolated and re-projected, so the
// roll changes continuously and takes the shorter way round (the section is
// symmetric under a half turn): no frame-convention twist and no flips.
function sweepRectangle(
  curve: ArchwireCurve,
  section: Extract<WireSection, { kind: "rectangular" }>,
): BufferGeometry {
  const spans = curve.seats.length - 1;
  const perSpan = ARCHWIRE_STEPS_PER_SPAN;
  const steps = spans * perSpan;
  const profile = rectangleProfile(section);
  const ring = profile.length;

  const axes = curve.seats.map((seat) => seat.axis.clone().normalize());
  for (let i = 1; i < axes.length; i++) if (axes[i].dot(axes[i - 1]) < 0) axes[i].negate();

  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const point = new Vector3();
  const tangent = new Vector3();
  const height = new Vector3();
  const depth = new Vector3();
  const previous = new Vector3();
  const frames: Array<{ point: Vector3; tangent: Vector3 }> = [];

  for (let step = 0; step <= steps; step++) {
    const span = Math.min(spans - 1, Math.floor(step / perSpan));
    const local = step - span * perSpan;
    const { start, end } = curve.seatedShares(span);
    const roll = Math.min(1, Math.max(0, (local - 1) / (perSpan - 2)));
    const share = local === 0 ? 0 : local === perSpan ? 1 : start + roll * (1 - start - end);
    const t = (span + share) / spans;
    curve.getPoint(t, point);
    curve.getTangent(t, tangent);
    height.lerpVectors(axes[span], axes[span + 1], roll);
    height.addScaledVector(tangent, -height.dot(tangent));
    if (height.lengthSq() > 1e-12) height.normalize();
    else height.copy(previous);
    previous.copy(height);
    depth.crossVectors(tangent, height);
    for (const p of profile) {
      positions.push(
        point.x + depth.x * p.x + height.x * p.y,
        point.y + depth.y * p.x + height.y * p.y,
        point.z + depth.z * p.x + height.z * p.y,
      );
      normals.push(
        depth.x * p.nx + height.x * p.ny,
        depth.y * p.nx + height.y * p.ny,
        depth.z * p.nx + height.z * p.ny,
      );
    }
    if (step === 0 || step === steps) frames.push({ point: point.clone(), tangent: tangent.clone() });
    if (step < steps) {
      for (let j = 0; j < ring; j++) {
        const a = step * ring + j;
        const b = a + ring;
        const c = (step + 1) * ring + ((j + 1) % ring);
        const d = step * ring + ((j + 1) % ring);
        index.push(a, b, d, b, c, d);
      }
    }
  }

  // Flat end caps: the terminal ends are solid metal, not an open tube.
  frames.forEach(({ point: end, tangent: along }, cap) => {
    const sign = cap === 0 ? -1 : 1;
    const source = (cap === 0 ? 0 : steps) * ring;
    const centre = positions.length / 3;
    positions.push(end.x, end.y, end.z);
    normals.push(along.x * sign, along.y * sign, along.z * sign);
    for (let j = 0; j < ring; j++) {
      positions.push(positions[(source + j) * 3], positions[(source + j) * 3 + 1], positions[(source + j) * 3 + 2]);
      normals.push(along.x * sign, along.y * sign, along.z * sign);
    }
    for (let j = 0; j < ring; j++) {
      const p = centre + 1 + j;
      const q = centre + 1 + ((j + 1) % ring);
      if (sign < 0) index.push(centre, p, q);
      else index.push(centre, q, p);
    }
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}
