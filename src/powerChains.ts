// D6H elastomeric short-link power chain: one continuous moulded elastic per
// arch, with one occupied module per bracket (a closed ring seated in the
// tie-wing undercuts and passing facial to the archwire, like an O-tie) and
// one narrowed solid bridge between each pair of neighbouring modules, riding
// facially along the live archwire. Illustrative only: physical units are
// unverified and nothing here implies force, activation, anchorage, fit,
// tooth movement or a treatment outcome.
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Uint32BufferAttribute,
  Vector3,
} from "three";
import {
  O_TIE_COLOURS,
  controlLoop,
  ligatureEligible,
  oTieGeometryKey,
  type ElasticSection,
  type LigatureAssignments,
  type OTieColour,
  type OTieCrossings,
  type OTieFamily,
  type OTiePath,
  type OTieWireCrossing,
} from "./oTies";

// ---------------------------------------------------------------------------
// Assignments. At most one contiguous segment per arch, stored in anatomical
// order whichever end was chosen first, in one of the eight O-tie colours.

export type PowerChainArch = "upper" | "lower";
export const POWER_CHAIN_ARCHES: readonly PowerChainArch[] = ["upper", "lower"];
export type PowerChain = { start: string; end: string; colour: OTieColour };
export type PowerChainAssignments = Readonly<Partial<Record<PowerChainArch, PowerChain>>>;
export const NO_POWER_CHAINS: PowerChainAssignments = Object.freeze({});

// Position along an arch, patient right to patient left: the archwire's own
// anatomical ordering (ClinicalViewer byArchSequence), not FDI order and not
// world X.
export function archPosition(fdi: string): number {
  return fdi[0] === "1" || fdi[0] === "4" ? 8 - Number(fdi[1]) : 8 + Number(fdi[1]);
}

// The arch a twin-bracketed tooth belongs to; molar tubes carry no module.
export function powerChainArchOf(fdi: string): PowerChainArch | null {
  if (!ligatureEligible(fdi)) return null;
  return fdi[0] === "1" || fdi[0] === "2" ? "upper" : "lower";
}

const sequenceOf = (arch: PowerChainArch) => (arch === "upper" ? ["1", "2"] : ["4", "3"])
  .flatMap((quadrant) => ["1", "2", "3", "4", "5"].map((digit) => quadrant + digit))
  .sort((a, b) => archPosition(a) - archPosition(b));
// 15…11 21…25 and 45…41 31…35.
export const POWER_CHAIN_SEQUENCE: Record<PowerChainArch, readonly string[]> = {
  upper: sequenceOf("upper"),
  lower: sequenceOf("lower"),
};

const ARCH_LABEL: Record<PowerChainArch, string> = { upper: "Upper", lower: "Lower" };

export type PowerChainRange =
  | { ok: true; arch: PowerChainArch; start: string; end: string; teeth: string[] }
  // `incomplete`: an end is still to be chosen (a prompt, not an error).
  | { ok: false; message: string; incomplete?: true };

// The brackets a chain between two chosen end teeth engages: both ends and
// every eligible bracket between them, in arch order. The ends may be chosen
// in either direction. A missing bracket inside the span is never bridged.
export function powerChainRange(
  arch: PowerChainArch,
  first: string | null,
  second: string | null,
  bracketed: readonly string[],
): PowerChainRange {
  const sequence = POWER_CHAIN_SEQUENCE[arch];
  // An end already chosen is explained first, even before the other is.
  for (const fdi of [first, second]) {
    if (!fdi) continue;
    if (/^[1-4][6-8]$/.test(fdi)) {
      return { ok: false, message: `Tooth ${fdi} has a molar tube: chains run ${sequence[0]}–${sequence[sequence.length - 1]}.` };
    }
    if (!sequence.includes(fdi)) return { ok: false, message: `Tooth ${fdi} is not on the ${arch} arch.` };
  }
  if (!first || !second) return { ok: false, message: "Choose the first and last tooth.", incomplete: true };
  if (first === second) return { ok: false, message: "Choose two different teeth: a chain joins at least two brackets." };
  const [from, to] = [sequence.indexOf(first), sequence.indexOf(second)].sort((a, b) => a - b);
  const teeth = sequence.slice(from, to + 1);
  const gap = teeth.find((fdi) => !bracketed.includes(fdi));
  if (gap) return { ok: false, message: `Tooth ${gap} has no bracket: a chain cannot bridge it.` };
  return { ok: true, arch, start: teeth[0], end: teeth[teeth.length - 1], teeth };
}

export function samePowerChain(a: PowerChain | undefined, b: PowerChain | undefined) {
  return a === b || Boolean(a && b && a.start === b.start && a.end === b.end && a.colour === b.colour);
}

// Applies, changes or (with null) removes one arch's chain. The other arch is
// kept as it was; an unchanged result is the same object.
export function setPowerChain(current: PowerChainAssignments, arch: PowerChainArch, chain: PowerChain | null): PowerChainAssignments {
  if (chain === null) {
    if (!current[arch]) return current;
    const next = { ...current };
    delete next[arch];
    return next;
  }
  if (samePowerChain(current[arch], chain)) return current;
  return { ...current, [arch]: { start: chain.start, end: chain.end, colour: chain.colour } };
}

// "Upper · 13–23 · 6 brackets · Purple"
export function powerChainLabel(arch: PowerChainArch, teeth: readonly string[], colour: OTieColour): string {
  return `${ARCH_LABEL[arch]} · ${teeth[0]}–${teeth[teeth.length - 1]} · ${teeth.length} brackets · ${O_TIE_COLOURS[colour].label}`;
}

export type PowerChainLayout = {
  arches: Partial<Record<PowerChainArch, { teeth: string[]; colour: OTieColour }>>;
  covered: ReadonlySet<string>;
};

// The chains that can be shown on the present brackets, and the brackets they
// cover. A stored chain whose span is no longer complete is not drawn and
// covers nothing.
export function powerChainLayout(chains: PowerChainAssignments, bracketed: readonly string[]): PowerChainLayout {
  const arches: PowerChainLayout["arches"] = {};
  const covered = new Set<string>();
  for (const arch of POWER_CHAIN_ARCHES) {
    const chain = chains[arch];
    if (!chain) continue;
    const range = powerChainRange(arch, chain.start, chain.end, bracketed);
    if (!range.ok) continue;
    arches[arch] = { teeth: range.teeth, colour: chain.colour };
    range.teeth.forEach((fdi) => covered.add(fdi));
  }
  return { arches, covered };
}

// The individual ligatures actually shown: the stored assignments minus the
// brackets a chain covers. The stored assignments are never changed, so a
// bracket the chain leaves shows its own ligature (or nothing) again.
export function visibleLigatures(ligatures: LigatureAssignments, covered: ReadonlySet<string>): LigatureAssignments {
  if (![...covered].some((fdi) => ligatures[fdi])) return ligatures;
  const shown: Partial<Record<string, LigatureAssignments[string]>> = { ...ligatures };
  covered.forEach((fdi) => { delete shown[fdi]; });
  return shown;
}

// ---------------------------------------------------------------------------
// Geometry. Modules are built in the frozen GLB's own frame (patient-right
// variant, as the O-tie): X along the slot, Y slot height (+Y gingival), Z
// depth (-Z facial), wire anchor at z = -4.8; left variants are built in this
// frame and mirrored. Bridges span two brackets, so the assembled chain is in
// world space, each module placed by its bracket's live matrix.

// A moulded chain strand is flatter than an O-tie: wider than deep along the
// runs, nearly round where a leg crosses the wire.
export const POWER_CHAIN_SECTION: ElasticSection = {
  run: { depth: 1.35, width: 1.9 },
  side: { depth: 1.55, width: 1.6 },
};
// The O-tie seats (D6F measurements) with the runs and legs moved in by the
// thinner strand: runs in the same undercuts, legs just outside the wings.
export const POWER_CHAIN_PATHS: Record<OTieFamily, OTiePath> = {
  standard: { top: 12.4, bottom: -12.4, depth: -2.9, side: 14.0, corner: 4 },
  canine: { top: 10.9, bottom: -10.9, depth: -3.0, side: 12.75, corner: 4 },
  premolar: { top: 11.5, bottom: -11.5, depth: -2.25, side: 12.9, corner: 4 },
};

// The bridge, in bracket-local units at each end. It leaves a module leg as a
// wide web following the leg's own profile, fillets (quarter ellipse) into a
// narrow waist and rides facial to the archwire. `rootThickness` stays just
// inside the leg's 1.55 depth, so the web's faces leave the leg nearly
// tangentially (no step, no crease) and never poke through it.
export const POWER_CHAIN_BRIDGE = {
  rootHalfWidth: 5.0,
  waistHalfWidth: 2.0,
  flareLength: 5.5, // measured from the leg's outer face
  rootThickness: 1.53,
  thickness: 1.25,
  thicknessLength: 3.0,
  wireGap: 0.04,
  legMargin: 0.4, // kept clear of the module corners along the leg
} as const;

export function powerChainCrossingPlanes(family: OTieFamily) {
  const { side } = POWER_CHAIN_PATHS[family];
  return { plus: side, minus: -side };
}

// A module is rebuilt only when its quantised wire crossings change.
export function powerChainModuleKey(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): string {
  return `chain|${oTieGeometryKey(family, mirrored, crossings)}`;
}

// The centreline of a module leg in the bracket's actual local frame: its
// plane x and (y ascending, z) samples, from corner to corner.
export type PowerChainLeg = { x: number; ys: number[]; zs: number[] };
export type PowerChainModule = {
  key: string;
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  legs: { plus: PowerChainLeg; minus: PowerChainLeg };
};

const ALONG = 160;
const AROUND = 14;

function legOf(samples: readonly Vector3[], x: number): Omit<PowerChainLeg, "x"> {
  const points = samples.filter((p) => Math.abs(p.x - x) < 1e-3).sort((a, b) => a.y - b.y);
  const ys: number[] = [];
  const zs: number[] = [];
  for (const p of points) {
    if (ys.length && p.y - ys[ys.length - 1] < 1e-4) continue;
    ys.push(p.y);
    zs.push(p.z);
  }
  return { ys, zs };
}

// One module: a closed elastic ring in the bracket's local frame, with the
// same seat, wire clearance and corner rules as the O-tie (shared control
// loop) at the chain's strand section.
export function buildPowerChainModule(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): PowerChainModule {
  const path = POWER_CHAIN_PATHS[family];
  const section = POWER_CHAIN_SECTION;
  const flip = (c: OTieWireCrossing | null) => (c ? { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ } : null);
  const plus = mirrored ? flip(crossings.minus) : crossings.plus;
  const minus = mirrored ? flip(crossings.plus) : crossings.minus;
  const curve = new CatmullRomCurve3(controlLoop(path, plus, minus, section), true, "centripetal");
  const samples = curve.getSpacedPoints(ALONG).slice(0, ALONG);

  const positions = new Float32Array(ALONG * AROUND * 3);
  const normals = new Float32Array(ALONG * AROUND * 3);
  const tangent = new Vector3();
  const depthAxis = new Vector3();
  const widthAxis = new Vector3();
  const towardFacial = new Vector3(0, 0, -1);
  for (let i = 0; i < ALONG; i++) {
    const point = samples[i];
    tangent.subVectors(samples[(i + 1) % ALONG], samples[(i + ALONG - 1) % ALONG]).normalize();
    depthAxis.copy(towardFacial).addScaledVector(tangent, -towardFacial.dot(tangent)).normalize();
    widthAxis.crossVectors(tangent, depthAxis).normalize();
    const t = Math.abs(tangent.x);
    const run = t <= 0.45 ? 0 : t >= 0.9 ? 1 : ((t - 0.45) / 0.45) ** 2 * (3 - 2 * (t - 0.45) / 0.45);
    const a = section.side.depth + (section.run.depth - section.side.depth) * run;
    const b = section.side.width + (section.run.width - section.side.width) * run;
    for (let j = 0; j < AROUND; j++) {
      const angle = (j / AROUND) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const k = (i * AROUND + j) * 3;
      const nx = depthAxis.x * c / a + widthAxis.x * s / b;
      const ny = depthAxis.y * c / a + widthAxis.y * s / b;
      const nz = depthAxis.z * c / a + widthAxis.z * s / b;
      const length = Math.hypot(nx, ny, nz) || 1;
      positions[k] = point.x + depthAxis.x * a * c + widthAxis.x * b * s;
      positions[k + 1] = point.y + depthAxis.y * a * c + widthAxis.y * b * s;
      positions[k + 2] = point.z + depthAxis.z * a * c + widthAxis.z * b * s;
      normals[k] = nx / length;
      normals[k + 1] = ny / length;
      normals[k + 2] = nz / length;
    }
  }
  if (mirrored) {
    for (let k = 0; k < positions.length; k += 3) {
      positions[k] = -positions[k];
      normals[k] = -normals[k];
    }
  }
  const index = new Uint32Array(ALONG * AROUND * 6);
  let n = 0;
  for (let i = 0; i < ALONG; i++) {
    const next = (i + 1) % ALONG;
    for (let j = 0; j < AROUND; j++) {
      const a = i * AROUND + j;
      const b = next * AROUND + j;
      const c = next * AROUND + (j + 1) % AROUND;
      const d = i * AROUND + (j + 1) % AROUND;
      if (mirrored) index.set([a, b, d, b, c, d], n);
      else index.set([a, d, b, b, d, c], n);
      n += 6;
    }
  }

  // The leg centrelines, read from the same curve, in the actual frame: a
  // mirrored module's +X leg is the build frame's -X leg.
  const dense = curve.getSpacedPoints(ALONG * 4);
  const buildPlus = legOf(dense, path.side);
  const buildMinus = legOf(dense, -path.side);
  const legs = mirrored
    ? { plus: { x: path.side, ...buildMinus }, minus: { x: -path.side, ...buildPlus } }
    : { plus: { x: path.side, ...buildPlus }, minus: { x: -path.side, ...buildMinus } };
  return { key: powerChainModuleKey(family, mirrored, crossings), positions, normals, index, legs };
}

// Leg depth at a height, interpolated along its samples (clamped at the ends).
export function legDepthAt(leg: PowerChainLeg, y: number): number {
  const { ys, zs } = leg;
  if (y <= ys[0]) return zs[0];
  if (y >= ys[ys.length - 1]) return zs[zs.length - 1];
  let lo = 0;
  let hi = ys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ys[mid] <= y) lo = mid;
    else hi = mid;
  }
  const f = (y - ys[lo]) / (ys[hi] - ys[lo]);
  return zs[lo] + (zs[hi] - zs[lo]) * f;
}

// One engaged bracket of an assembled chain.
export type PowerChainLink = {
  module: PowerChainModule;
  crossings: OTieCrossings; // local wire crossings at the module planes
  matrix: Matrix4; // the bracket's live world matrix (rotation x uniform scale)
  wireT: number; // its slot anchor's parameter on the archwire curve
  linked: boolean; // joined by a bridge to the previous link
};
type CurveLike = { getPoint(t: number, target?: Vector3): Vector3 };

// Where one end of a bridge sits: the facing module leg, the height on it
// where the bridge is centred (the wire's crossing, kept clear of the
// corners) and the archwire parameter where the wire crosses that leg.
type BridgeEnd = {
  matrix: Matrix4;
  scale: number;
  height: Vector3; // bracket +Y, unit
  facial: Vector3; // bracket -Z, unit
  leg: PowerChainLeg;
  y: number;
  halfWidth: number; // local
  attach: Vector3; // world, on the leg centreline at y
  t: number;
};

function bridgeEnd(self: PowerChainLink, other: PowerChainLink, curve: CurveLike): BridgeEnd {
  const { matrix } = self;
  const scale = new Vector3().setFromMatrixColumn(matrix, 0).length();
  const height = new Vector3().setFromMatrixColumn(matrix, 1).normalize();
  const facial = new Vector3().setFromMatrixColumn(matrix, 2).normalize().negate();
  const toLocal = matrix.clone().invert();
  const neighbour = curve.getPoint(other.wireT, new Vector3()).applyMatrix4(toLocal);
  const sign = neighbour.x >= 0 ? 1 : -1;
  const leg = sign > 0 ? self.module.legs.plus : self.module.legs.minus;
  const crossing = sign > 0 ? self.crossings.plus : self.crossings.minus;
  const low = leg.ys[0] + POWER_CHAIN_BRIDGE.legMargin;
  const high = leg.ys[leg.ys.length - 1] - POWER_CHAIN_BRIDGE.legMargin;
  const halfWidth = Math.max(0.5, Math.min(POWER_CHAIN_BRIDGE.rootHalfWidth, (high - low) / 2));
  const y = Math.min(high - halfWidth, Math.max(low + halfWidth, crossing?.y ?? 0));
  const attach = new Vector3(leg.x, y, legDepthAt(leg, y)).applyMatrix4(matrix);
  // The archwire parameter where the wire crosses this leg's plane, walking
  // from this bracket's anchor toward the neighbour's.
  let t = self.wireT + 0.3 * (other.wireT - self.wireT);
  const steps = 64;
  const point = new Vector3();
  let previous = 0;
  for (let step = 1; step <= steps; step++) {
    const u = self.wireT + (other.wireT - self.wireT) * (step / steps);
    const x = sign * curve.getPoint(u, point).applyMatrix4(toLocal).x;
    if (x >= Math.abs(leg.x)) {
      const u0 = self.wireT + (other.wireT - self.wireT) * ((step - 1) / steps);
      const f = (Math.abs(leg.x) - previous) / ((x - previous) || 1e-9);
      t = u0 + (u - u0) * Math.min(1, Math.max(0, f));
      break;
    }
    previous = x;
  }
  return { matrix, scale, height, facial, leg, y, halfWidth, attach, t };
}

// Quarter-ellipse fillet: 1 at q = 0 (leaving the leg tangentially), 0 with
// zero slope at q = 1.
const fillet = (q: number) => (q <= 0 ? 1 : q >= 1 ? 0 : 1 - Math.sqrt(1 - (1 - q) * (1 - q)));
const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));

const STATIONS = 44;
const FLAT_STEPS = 8;
const CAP_STEPS = 6;
const RING = 2 * FLAT_STEPS + 2 * CAP_STEPS;

type Part = { positions: number[]; normals: number[]; index: number[] };

// One bridge: a lofted band from the facing leg of `from` to that of `to`.
// Each section is a stadium (flat faces, round edges) of half-width w and
// half-thickness h around a curve that, at the ends, is the leg centreline
// itself (so the root lies inside the leg tube) and flattens toward the
// waist. The centre rides facial to the wire by the wire's half-depth, a gap
// and h, and is blended onto each leg's attachment point.
function buildBridge(a: BridgeEnd, b: BridgeEnd, curve: CurveLike, wireHalfDepth: number): Part {
  const B = POWER_CHAIN_BRIDGE;
  // Brackets of one arch share their axis senses; guard the blend anyway.
  const flipB = b.height.dot(a.height) < 0 ? -1 : 1;
  const heightB = b.height.clone().multiplyScalar(flipB);
  const facialB = b.facial.dot(a.facial) < 0 ? b.facial.clone().negate() : b.facial;

  const scaleAt = (s: number) => a.scale + (b.scale - a.scale) * s;
  const frameAt = (s: number, height: Vector3, facial: Vector3) => {
    height.copy(a.height).lerp(heightB, s).normalize();
    facial.copy(a.facial).lerp(facialB, s);
    facial.addScaledVector(height, -facial.dot(height)).normalize();
  };
  // The offset is taken square to the wire, not along the brackets' facial
  // direction: between two rotated teeth the wire turns well away from it, and
  // the same offset would no longer clear the wire.
  const wirePoint = new Vector3();
  const wireAhead = new Vector3();
  const offWire = new Vector3();
  const base = (s: number, h: number, target: Vector3, height: Vector3, facial: Vector3) => {
    frameAt(s, height, facial);
    const t = a.t + (b.t - a.t) * s;
    const dt = (b.t - a.t) * 1e-3;
    curve.getPoint(t - dt, wirePoint);
    curve.getPoint(t + dt, wireAhead).sub(wirePoint).normalize();
    offWire.copy(facial).addScaledVector(wireAhead, -facial.dot(wireAhead)).normalize();
    curve.getPoint(t, wirePoint);
    return target.copy(wirePoint).addScaledVector(offWire, wireHalfDepth + B.wireGap * scaleAt(s) + h);
  };

  // Path length for the fillets, from the uncorrected path.
  const tmpH = new Vector3();
  const tmpF = new Vector3();
  const probe: Vector3[] = [];
  for (let k = 0; k <= 16; k++) probe.push(base(k / 16, B.thickness * scaleAt(k / 16), new Vector3(), tmpH, tmpF));
  let length = 0;
  for (let k = 1; k < probe.length; k++) length += probe[k].distanceTo(probe[k - 1]);
  length = Math.max(length, 1e-6);

  const rootA = B.rootThickness * a.scale;
  const rootB = B.rootThickness * b.scale;
  const thicknessAt = (s: number) => {
    const mid = B.thickness * scaleAt(s);
    const fa = fillet((s * length) / (B.thicknessLength * a.scale));
    const fb = fillet(((1 - s) * length) / (B.thicknessLength * b.scale));
    return mid + Math.max(0, fa * (rootA - mid), fb * (rootB - mid));
  };
  // The leg's outer face is POWER_CHAIN_SECTION.side.width from its centre:
  // the web keeps its root width up to there, then fillets into the waist.
  const legFace = POWER_CHAIN_SECTION.side.width;
  const widthAt = (s: number) => {
    const waist = B.waistHalfWidth * scaleAt(s);
    const fa = fillet(((s * length) / a.scale - legFace) / B.flareLength);
    const fb = fillet((((1 - s) * length) / b.scale - legFace) / B.flareLength);
    return waist + Math.max(0, fa * (a.halfWidth * a.scale - waist), fb * (b.halfWidth * b.scale - waist));
  };
  // How much of each leg's profile the section still follows.
  const legWeight = (distance: number, end: BridgeEnd) => 1 - smooth(distance / (end.scale * (legFace + B.flareLength)));
  const legOffset = (end: BridgeEnd, u: number) => {
    const z0 = legDepthAt(end.leg, end.y);
    return -(legDepthAt(end.leg, end.y + u / end.scale) - z0) * end.scale;
  };

  // What each end still needs to land on its leg, held in the wire's own frame
  // (off the wire, along it, across it) so that it turns with the wire.
  const acrossWire = new Vector3();
  const landing = (s: number, attach: Vector3) => {
    const rest = attach.clone().sub(base(s, thicknessAt(s), new Vector3(), tmpH, tmpF));
    acrossWire.crossVectors(wireAhead, offWire);
    return [rest.dot(offWire), rest.dot(wireAhead), rest.dot(acrossWire)];
  };
  const startOffset = landing(0, a.attach);
  const endOffset = landing(1, b.attach);

  const positions: number[] = [];
  const centre = new Vector3();
  const height = new Vector3();
  const facial = new Vector3();
  const along = new Vector3();
  const across = new Vector3();
  const point = new Vector3();
  for (let k = 0; k < STATIONS; k++) {
    const s = 0.5 - 0.5 * Math.cos((Math.PI * k) / (STATIONS - 1));
    const h = thicknessAt(s);
    const w = Math.max(widthAt(s), h * 1.05);
    base(s, h, centre, height, facial);
    const blend = smooth(s);
    acrossWire.crossVectors(wireAhead, offWire);
    [offWire, wireAhead, acrossWire].forEach((axis, i) =>
      centre.addScaledVector(axis, startOffset[i] * (1 - blend) + endOffset[i] * blend));
    const wa = legWeight(s * length, a);
    const wb = legWeight((1 - s) * length, b);
    const depth = (u: number) => wa * legOffset(a, u) + wb * legOffset(b, flipB * u);
    // The section curve c(u) = centre + height u + facial depth(u), its unit
    // tangent `along` and facial normal `across` at u.
    const frame = (u: number) => {
      const e = 1e-3 * w;
      const slope = (depth(u + e) - depth(u - e)) / (2 * e);
      along.copy(height).addScaledVector(facial, slope).normalize();
      across.copy(facial).addScaledVector(height, -slope).normalize();
      return point.copy(centre).addScaledVector(height, u).addScaledVector(facial, depth(u));
    };
    const flat = w - h;
    const emit = (u: number, side: number, angle: number | null) => {
      const p = frame(u);
      if (angle === null) p.addScaledVector(across, side * h);
      else p.addScaledVector(along, h * Math.cos(angle)).addScaledVector(across, h * Math.sin(angle));
      positions.push(p.x, p.y, p.z);
    };
    // Counter-clockwise in (along, across): lingual face, upper edge, facial
    // face, lower edge.
    for (let j = 0; j < FLAT_STEPS; j++) emit(-flat + (2 * flat * j) / FLAT_STEPS, -1, null);
    for (let j = 0; j < CAP_STEPS; j++) emit(flat, 0, -Math.PI / 2 + (Math.PI * j) / CAP_STEPS);
    for (let j = 0; j < FLAT_STEPS; j++) emit(flat - (2 * flat * j) / FLAT_STEPS, 1, null);
    for (let j = 0; j < CAP_STEPS; j++) emit(-flat, 0, Math.PI / 2 + (Math.PI * j) / CAP_STEPS);
  }
  const index: number[] = [];
  for (let k = 0; k < STATIONS - 1; k++) {
    for (let j = 0; j < RING; j++) {
      const p = k * RING + j;
      const q = (k + 1) * RING + j;
      const r = (k + 1) * RING + (j + 1) % RING;
      const t = k * RING + (j + 1) % RING;
      index.push(p, q, t, q, r, t);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Outward normals: the facial face (middle of the third run of the ring, at
  // mid-span) must face the lip; otherwise reverse the winding.
  const normal = geometry.getAttribute("normal");
  const mid = Math.floor(STATIONS / 2) * RING + FLAT_STEPS + CAP_STEPS + FLAT_STEPS / 2;
  frameAt(0.5, height, facial);
  if (new Vector3().fromBufferAttribute(normal, mid).dot(facial) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    geometry.setIndex(index);
    geometry.computeVertexNormals();
  }
  const normals = Array.from(geometry.getAttribute("normal").array as Float32Array);
  geometry.dispose();
  return { positions, normals, index };
}

// Bridges already built, by everything a bridge depends on, so editing one
// tooth rebuilds only the bridges next to it.
export type PowerChainBridgeCache = Map<string, Part>;

// A bridge reads its two ends (pose, the facing module leg, the height on it
// and the wire parameter there), the wire section and the archwire between
// the two anchors. A leg is sampled from its whole ring, so the module key
// stands for it. That stretch of archwire is fixed by its two seats (set by the
// poses and the wire section) and by the way the arch runs past them, read back
// from the curve one anchor step beyond each end.
function bridgeKey(from: PowerChainLink, to: PowerChainLink, a: BridgeEnd, b: BridgeEnd, curve: CurveLike, wireHalfDepth: number): string {
  const step = to.wireT - from.wireT;
  const outer = [Math.max(0, from.wireT - step), Math.min(1, to.wireT + step)]
    .flatMap((t) => curve.getPoint(t, new Vector3()).toArray());
  const side = (link: PowerChainLink, end: BridgeEnd) => (end.leg === link.module.legs.plus ? "+" : "-");
  return [
    wireHalfDepth, from.wireT, to.wireT, from.module.key, side(from, a), to.module.key, side(to, b),
    a.y, a.halfWidth, a.t, b.y, b.halfWidth, b.t,
    ...from.matrix.elements, ...to.matrix.elements, ...outer,
  ].join(",");
}

// The chain of one arch as one mesh in world space: every link's module, put
// in place by its bracket's live matrix, and a bridge between each pair of
// linked neighbours. With no wire curve (fewer than two anchors) there are no
// bridges.
export function buildPowerChainGeometry(
  links: readonly PowerChainLink[],
  curve: CurveLike | null,
  wireHalfDepth: number,
  cache?: PowerChainBridgeCache,
): BufferGeometry {
  const bridges: Part[] = [];
  const kept: PowerChainBridgeCache = new Map();
  if (curve) {
    links.forEach((link, i) => {
      if (i === 0 || !link.linked) return;
      const from = links[i - 1];
      const a = bridgeEnd(from, link, curve);
      const b = bridgeEnd(link, from, curve);
      const key = bridgeKey(from, link, a, b, curve, wireHalfDepth);
      const part = cache?.get(key) ?? buildBridge(a, b, curve, wireHalfDepth);
      kept.set(key, part);
      bridges.push(part);
    });
  }
  // The cache keeps only the bridges of this build.
  if (cache) {
    cache.clear();
    kept.forEach((part, key) => cache.set(key, part));
  }
  let vertices = 0;
  let indices = 0;
  for (const { module } of links) { vertices += module.positions.length / 3; indices += module.index.length; }
  for (const part of bridges) { vertices += part.positions.length / 3; indices += part.index.length; }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const index = new Uint32Array(indices);
  let v = 0;
  let n = 0;
  // Modules: each placed by its bracket's matrix (affine: rotation x uniform
  // scale + translation), written straight into the merged arrays.
  const normalMatrix = new Matrix3();
  for (const link of links) {
    const e = link.matrix.elements;
    const m = normalMatrix.getNormalMatrix(link.matrix).elements;
    const { positions: p, normals: q, index: local } = link.module;
    const o = v * 3;
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1], z = p[k + 2];
      positions[o + k] = e[0] * x + e[4] * y + e[8] * z + e[12];
      positions[o + k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      positions[o + k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = q[k], b = q[k + 1], c = q[k + 2];
      const nx = m[0] * a + m[3] * b + m[6] * c;
      const ny = m[1] * a + m[4] * b + m[7] * c;
      const nz = m[2] * a + m[5] * b + m[8] * c;
      const s = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      normals[o + k] = nx * s; normals[o + k + 1] = ny * s; normals[o + k + 2] = nz * s;
    }
    for (let k = 0; k < local.length; k++) index[n + k] = local[k] + v;
    v += p.length / 3;
    n += local.length;
  }
  for (const part of bridges) {
    positions.set(part.positions, v * 3);
    normals.set(part.normals, v * 3);
    for (let k = 0; k < part.index.length; k++) index[n + k] = part.index[k] + v;
    v += part.positions.length / 3;
    n += part.index.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(new Uint32BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
