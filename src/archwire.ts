// D6E archwire options: nominal clinician selections drawn at an illustrative
// relative scale. Physical model units are unverified, so nothing here implies
// manufacturing accuracy, slot fit, force, torque or biological response.
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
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

// Geometry changes only with the section, the anchors and, for a rectangular
// section, the slot axes that set its roll. Material never enters the key.
export function archwireGeometryKey(section: WireSection, anchors: Vector3[], slotAxes: Vector3[]): string {
  const fixed = (v: Vector3) => [v.x, v.y, v.z].map((n) => n.toFixed(4)).join(",");
  const head = section.kind === "round"
    ? `r${section.radius}`
    : `x${section.halfHeight},${section.halfDepth},${section.corner}`;
  return head + "|" + anchors.map(fixed).join(";") +
    (section.kind === "round" ? "" : "|" + slotAxes.map(fixed).join(";"));
}

// The approved centreline: a centripetal Catmull-Rom curve through the slot
// and lumen anchors in anatomical order. Ligatures read the same curve.
export function archwireCurve(points: Vector3[]): CatmullRomCurve3 {
  return new CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal");
}

// slotAxes are each appliance's slot height direction (local Y), used only by
// rectangular sections.
export function buildArchwireGeometry(points: Vector3[], slotAxes: Vector3[], section: WireSection): BufferGeometry {
  const curve = archwireCurve(points);
  if (section.kind === "round") {
    return new TubeGeometry(curve, Math.max(40, points.length * 12), section.radius, 12, false);
  }
  return sweepRectangle(curve, points.length, slotAxes, section);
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

// Swept rectangular wire. Each anchor sample lies exactly on its slot centre,
// with the section's height along that slot's height axis (projected normal
// to the wire). Between anchors the axis is interpolated and re-projected, so
// the roll changes continuously and takes the shorter way round (the section
// is symmetric under a half turn): no frame-convention twist and no flips.
function sweepRectangle(
  curve: CatmullRomCurve3,
  anchorCount: number,
  slotAxes: Vector3[],
  section: Extract<WireSection, { kind: "rectangular" }>,
): BufferGeometry {
  const spans = anchorCount - 1;
  const perSpan = Math.max(12, Math.ceil(40 / spans));
  const steps = spans * perSpan;
  const profile = rectangleProfile(section);
  const ring = profile.length;

  const axes = slotAxes.map((axis) => axis.clone().normalize());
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
    const t = step / steps;
    curve.getPoint(t, point);
    curve.getTangent(t, tangent);
    height.lerpVectors(axes[span], axes[span + 1], step / perSpan - span);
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
