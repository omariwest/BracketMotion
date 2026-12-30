// D6H elastomeric short-link power chain: one continuous moulded elastic per
// arch, with one occupied module per bracket (a closed ring seated in the
// tie-wing undercuts and passing facial to the archwire, like an O-tie) and
// one flat ribbon between each pair of neighbouring modules, continuing their
// rims and riding facially along the live archwire. Illustrative only: physical
// units are unverified and nothing here implies force, activation, anchorage, fit,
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

// V1-02: the name of one interval of a chain in what the scene reports, and the
// intervals of a span. A module and a ribbon are the same whatever the span
// they belong to, so what is found for its intervals answers for any span.
export const chainIntervalKey = (arch: PowerChainArch, start: string, end: string) => `chain ${arch}:${start}-${end}`;
export const chainIntervals = (teeth: readonly string[]) => teeth.slice(1).map((end, i) => ({ start: teeth[i], end }));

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
//
// V1-02a: the chain is one moulded ribbon, not rings joined by cords. Each
// module is a rim that keeps its seat in the tie-wing undercuts and grows
// outward from it, so that it shows all round the wings. Toward a linked
// neighbour the rim is open from its gingival to its occlusal corner, and the
// ribbon continues it from there as the same surface.

// The rim's section about its seat line, in bracket-local units: toward the
// bracket it is as slim as the undercut asks, away from it a flat flange.
export const POWER_CHAIN_RIM = {
  run: { depth: 1.35, inner: 1.8 }, // half-thickness, and reach toward the stem
  side: { depth: 1.15, inner: 1.55 },
  // Reach away from the bracket: fullest over the middle of a run and easing off
  // evenly to the end of the corner, so that the outline is an oval. The
  // middle of a side reaches less far where the wire beyond it comes steeply
  // forward.
  flange: { middle: 4.8, side: 2.4, steep: 1.2 },
  softness: 2.4, // superellipse exponent of the flange (2: ellipse)
  // Where the rim, clear of the wing's corner, starts to come forward, and over
  // what length it reaches its crest: a broad arch, not a tent on the wire.
  arch: { from: 4, over: 9.5, least: 3 },
} as const;
// What the shared control loop needs of it: the legs clear the wire over the
// flange's whole reach.
const LOOP_SECTION: ElasticSection = {
  run: { depth: POWER_CHAIN_RIM.run.depth, width: POWER_CHAIN_RIM.run.inner },
  side: { depth: POWER_CHAIN_RIM.side.depth, width: POWER_CHAIN_RIM.flange.side },
};
// The O-tie seats (D6F measurements) with the runs moved in by the thinner
// strand, in the same undercuts. The legs stand a little further off the wings
// than an O-tie's and the corners are rounder: the opening of a moulded chain.
export const POWER_CHAIN_PATHS: Record<OTieFamily, OTiePath> = {
  standard: { top: 12.4, bottom: -12.4, depth: -2.9, side: 15.0, corner: 5.5 },
  canine: { top: 10.9, bottom: -10.9, depth: -3.0, side: 13.75, corner: 5.5 },
  premolar: { top: 11.5, bottom: -11.5, depth: -2.25, side: 13.9, corner: 5.5 },
};

// The ribbon between two modules, in bracket-local units: it leaves each rim
// along the rim's own surface and flows into one flat waist at mid-span.
export const POWER_CHAIN_RIBBON = {
  // The waist's half-width; how long the ribbon follows the waist's direction, as
  // a share of the half-span; and how much sooner it comes level with the waist
  // than it narrows. Between neighbours this close there is no room for a long
  // flat waist; from one half-span to the other each eases over.
  tight: { halfSpan: 6, halfWidth: 5.5, settle: 0.8, flatten: 1.5 },
  wide: { halfSpan: 16, halfWidth: 4.9, settle: 1.3, flatten: 3.2 },
  thickness: 1, // half-thickness at the waist
  edge: 1.3, // length of its rounded edges
  wireGap: 0.12,
  leave: 0.85, // how long it follows the rim's direction, likewise
  spread: 0.3, // how steeply its faces narrow at a shoulder, of the rim's own way there
} as const;

export function powerChainCrossingPlanes(family: OTieFamily) {
  const { side } = POWER_CHAIN_PATHS[family];
  return { plus: side, minus: -side };
}

// A module is rebuilt only when its quantised wire crossings change.
export function powerChainModuleKey(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): string {
  return `chain|${oTieGeometryKey(family, mirrored, crossings)}`;
}

// The rim's grid: stations round the loop, counted by part so that every
// module's opening toward a neighbour has the same vertices, and points round
// the section (0 facial, AROUND / 4 the outer edge, AROUND / 2 lingual).
const HALF_RUN = 7;
const CORNER = 9;
const LEG = 26;
const ALONG = 4 * (HALF_RUN + CORNER) + 2 * LEG;
const RUN_SHARE = 0.52; // a half run's part of the way to the end of its corner
const AROUND = 16;
const OUTER = AROUND / 2;
// Where the rim opens into the ribbon: this many stations into each corner.
const SHOULDER = 3;
// Vertices round an opening: its facial and lingual lines and its two ends.
const LINE = 2 * (CORNER - SHOULDER) + LEG + 1;
const END = OUTER - 1;
const AROUND_OPENING = 2 * (LINE + END);

// One module's opening on one side: ring stations from its gingival shoulder
// to its occlusal one.
type Opening = { gingival: number; occlusal: number };
export type PowerChainModule = {
  key: string;
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array; // the closed rim, `AROUND` quads per station
  openings: { plus: Opening; minus: Opening };
};

const PLUS_OPENING: Opening = { gingival: HALF_RUN + SHOULDER, occlusal: HALF_RUN + 2 * CORNER + LEG - SHOULDER };
const MINUS_OPENING: Opening = { gingival: ALONG - PLUS_OPENING.gingival, occlusal: ALONG - PLUS_OPENING.occlusal };

const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
const smoothAt = (level: number) => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, level)) / 3); // its inverse

// The seat line at the rim's stations, evenly spaced in front view within each
// part of the loop: half a run, a corner, a leg, a corner and so on round the
// bracket.
function rimStations(path: OTiePath, plus: OTieWireCrossing | null, minus: OTieWireCrossing | null): Vector3[] {
  const loop = controlLoop(path, plus, minus, LOOP_SECTION);
  const curve = new CatmullRomCurve3(loop, true, "centripetal");
  // The loop's control points: a run's middle, four to each corner, and each
  // leg's own in between.
  const occlusal = loop.findIndex((p, i) => i > 0 && p.x === 0 && p.y === path.bottom);
  const marks = [0, 1, 4, occlusal - 4, occlusal - 1, occlusal, occlusal + 1, occlusal + 4, loop.length - 4, loop.length - 1, loop.length];
  const counts = [HALF_RUN, CORNER, LEG, CORNER, HALF_RUN, HALF_RUN, CORNER, LEG, CORNER, HALF_RUN];
  const stations: Vector3[] = [];
  counts.forEach((count, part) => {
    const fine = count * 6;
    const points = Array.from({ length: fine + 1 }, (_, k) =>
      curve.getPoint(((marks[part] + (marks[part + 1] - marks[part]) * (k / fine)) / loop.length) % 1));
    const run = [0];
    for (let k = 1; k <= fine; k++) run.push(run[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].y - points[k - 1].y));
    let at = 0;
    for (let k = 0; k < count; k++) {
      const want = run[fine] * (k / count);
      while (at < fine - 1 && run[at + 1] < want) at++;
      stations.push(points[at].clone().lerp(points[at + 1], (want - run[at]) / ((run[at + 1] - run[at]) || 1)));
    }
  });
  // Each side comes forward as one broad arch, sooner where the wire crosses
  // nearer a corner: never behind the taut line over the wire.
  const { from, over, least } = POWER_CHAIN_RIM.arch;
  const last = 2 * CORNER + LEG;
  for (const first of [HALF_RUN, ALONG / 2 + HALF_RUN]) {
    const taut = stations.slice(first, first + last + 1).map((p) => p.clone());
    const crest = Math.min(...taut.map((p) => p.z));
    for (const end of [0, last]) {
      const half = Array.from({ length: last / 2 + 1 }, (_, k) => Math.abs(end - k));
      let run = 0; // front-view length from this end of the side
      const lengths = half.map((k, i) => (run += i ? Math.hypot(taut[k].x - taut[half[i - 1]].x, taut[k].y - taut[half[i - 1]].y) : 0));
      const arch = (i: number, reach: number) => path.depth + (crest - path.depth) * smooth((lengths[i] - from) / reach);
      // As long as it may be and still come level with the taut line in time.
      const reach = Math.max(least, Math.min(over, ...half.map((k, i) => {
        const level = (path.depth - taut[k].z - 1e-3) / ((path.depth - crest) || 1);
        return level > 0 ? (lengths[i] - from) / smoothAt(level) : over;
      })));
      half.forEach((k, i) => { stations[first + k].z = Math.min(arch(i, reach), taut[k].z); });
    }
  }
  return stations;
}

// One module: a closed rim in the bracket's local frame, with the same seat,
// wire clearance and corner rules as the O-tie (shared control loop).
export function buildPowerChainModule(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): PowerChainModule {
  const path = POWER_CHAIN_PATHS[family];
  const { run, side, flange, softness } = POWER_CHAIN_RIM;
  const flip = (c: OTieWireCrossing | null) => (c ? { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ } : null);
  const plus = mirrored ? flip(crossings.minus) : crossings.plus;
  const minus = mirrored ? flip(crossings.plus) : crossings.minus;
  const stations = rimStations(path, plus, minus);
  const [plusTrim, minusTrim] = [plus ? -plus.slopeZ : 0, minus ? minus.slopeZ : 0]
    .map((forward) => (flange.side - flange.steep) * smooth((forward - 0.2) / 0.3));

  const positions = new Float32Array(ALONG * AROUND * 3);
  const tangent = new Vector3();
  const depthAxis = new Vector3();
  const widthAxis = new Vector3();
  const towardFacial = new Vector3(0, 0, -1);
  for (let i = 0; i < ALONG; i++) {
    const point = stations[i];
    tangent.subVectors(stations[(i + 1) % ALONG], stations[(i + ALONG - 1) % ALONG]).normalize();
    depthAxis.copy(towardFacial).addScaledVector(tangent, -towardFacial.dot(tangent)).normalize();
    widthAxis.crossVectors(tangent, depthAxis).normalize(); // away from the bracket
    // How far this station has turned from a run (0) to a leg (1).
    const folded = Math.min(i % (ALONG / 2), ALONG / 2 - i % (ALONG / 2));
    const turned = smooth((folded - HALF_RUN) / CORNER);
    // How far along its quarter of the outline, by length: run, then corner.
    const quarter = folded <= HALF_RUN ? (folded / HALF_RUN) * RUN_SHARE
      : Math.min(1, RUN_SHARE + ((folded - HALF_RUN) / CORNER) * (1 - RUN_SHARE));
    const depth = run.depth + (side.depth - run.depth) * turned;
    const inner = run.inner + (side.inner - run.inner) * turned;
    const outer = flange.middle + (flange.side - flange.middle) * smooth(quarter)
      - (point.x >= 0 ? plusTrim : minusTrim) * smooth((folded - HALF_RUN - CORNER) / (LEG / 4));
    for (let j = 0; j < AROUND; j++) {
      const angle = (j / AROUND) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const power = 2 / (s > 0 ? softness : 2);
      const a = Math.abs(c) < 1e-9 ? 0 : depth * Math.sign(c) * Math.abs(c) ** power;
      const b = Math.abs(s) < 1e-9 ? 0 : (s > 0 ? outer : inner) * Math.sign(s) * Math.abs(s) ** power;
      const k = (i * AROUND + j) * 3;
      positions[k] = (mirrored ? -1 : 1) * (point.x + depthAxis.x * a + widthAxis.x * b);
      positions[k + 1] = point.y + depthAxis.y * a + widthAxis.y * b;
      positions[k + 2] = point.z + depthAxis.z * a + widthAxis.z * b;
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
  const normals = new Float32Array(positions.length);
  addFaceNormals(positions, index, normals);
  unitNormals(normals);
  // A mirrored module's +X side is the build frame's -X side.
  const openings = mirrored
    ? { plus: MINUS_OPENING, minus: PLUS_OPENING }
    : { plus: PLUS_OPENING, minus: MINUS_OPENING };
  return { key: powerChainModuleKey(family, mirrored, crossings), positions, normals, index, openings };
}

// Area-weighted vertex normals.
function addFaceNormals(p: ArrayLike<number>, index: ArrayLike<number>, normals: Float32Array) {
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const at of [a, b, c]) { normals[at] += nx; normals[at + 1] += ny; normals[at + 2] += nz; }
  }
}
function unitNormals(normals: Float32Array) {
  for (let k = 0; k < normals.length; k += 3) {
    const length = Math.hypot(normals[k], normals[k + 1], normals[k + 2]) || 1;
    normals[k] /= length; normals[k + 1] /= length; normals[k + 2] /= length;
  }
}

// The ring vertices round an opening, in one order for every module: along the
// facial line from the first shoulder to the last, round the last end, back
// along the lingual line and round the first end.
function openingVertices({ gingival, occlusal }: Opening, fromOcclusal = false): number[] {
  const [first, last] = fromOcclusal ? [occlusal, gingival] : [gingival, occlusal];
  const step = Math.sign(last - first);
  const line = Array.from({ length: LINE }, (_, k) => first + step * k);
  const end = Array.from({ length: END }, (_, k) => k + 1);
  return [
    ...line.map((i) => i * AROUND),
    ...end.map((j) => last * AROUND + j),
    ...line.slice().reverse().map((i) => i * AROUND + OUTER),
    ...end.slice().reverse().map((j) => first * AROUND + j),
  ];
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

// Where one end of a bridge sits: the module side that faces the neighbour and
// the archwire parameter where the wire crosses that side's plane.
type BridgeEnd = {
  matrix: Matrix4;
  scale: number;
  height: Vector3; // bracket +Y, unit
  facial: Vector3; // bracket -Z, unit
  module: PowerChainModule;
  side: "plus" | "minus";
  t: number;
};

function bridgeEnd(self: PowerChainLink, other: PowerChainLink, curve: CurveLike): BridgeEnd {
  const { matrix, module } = self;
  const scale = new Vector3().setFromMatrixColumn(matrix, 0).length();
  const height = new Vector3().setFromMatrixColumn(matrix, 1).normalize();
  const facial = new Vector3().setFromMatrixColumn(matrix, 2).normalize().negate();
  const toLocal = matrix.clone().invert();
  const neighbour = curve.getPoint(other.wireT, new Vector3()).applyMatrix4(toLocal);
  const sign = neighbour.x >= 0 ? 1 : -1;
  const side = sign > 0 ? "plus" : "minus";
  // The leg's plane, read from the rim: the facial crest at mid-leg.
  const { gingival, occlusal } = module.openings[side];
  const plane = Math.abs(module.positions[((gingival + occlusal) / 2) * AROUND * 3]);
  // The archwire parameter where the wire crosses it, walking from this
  // bracket's anchor toward the neighbour's.
  let t = self.wireT + 0.3 * (other.wireT - self.wireT);
  const steps = 64;
  const point = new Vector3();
  let previous = 0;
  for (let step = 1; step <= steps; step++) {
    const u = self.wireT + (other.wireT - self.wireT) * (step / steps);
    const x = sign * curve.getPoint(u, point).applyMatrix4(toLocal).x;
    if (x >= plane) {
      const u0 = self.wireT + (other.wireT - self.wireT) * ((step - 1) / steps);
      const f = (plane - previous) / ((x - previous) || 1e-9);
      t = u0 + (u - u0) * Math.min(1, Math.max(0, f));
      break;
    }
    previous = x;
  }
  return { matrix, scale, height, facial, module, side, t };
}

// Rings of a bridge between the two openings, the waist in the middle.
const HALF_RINGS = 11;
const RINGS = 2 * HALF_RINGS - 1;
// How finely the wire's frame is tabulated along a bridge, and how far past
// its ends (the shoulders reach back beside the wings).
const FRAMES = 72;
const BEYOND = 0.4;

// A bridge's own vertices. Its index names the vertices of the two openings it
// joins first (those of `from`, then those of `to`), then its own; `seam` is
// how its surface faces at those openings.
type Part = { positions: Float32Array; normals: Float32Array; seam: Float32Array; index: Uint32Array };

// One bridge: the ribbon that continues the rim of `a` into that of `b`. Every
// vertex of an opening starts a line that leaves the rim within the rim's own
// surface and flows into its place on the waist's flat section. The lines are
// drawn in the wire's frame (along it, across it, off it facially), so that the
// ribbon turns with the wire and rides over it.
function buildBridge(a: BridgeEnd, b: BridgeEnd, curve: CurveLike, wireHalfDepth: number): Part {
  const R = POWER_CHAIN_RIBBON;
  const M = AROUND_OPENING;
  // Brackets of one arch share their axis senses; guard the blend anyway.
  const opposed = b.height.dot(a.height) < 0;
  const heightB = b.height.clone().multiplyScalar(opposed ? -1 : 1);
  const facialB = b.facial.dot(a.facial) < 0 ? b.facial.clone().negate() : b.facial;

  // The wire's frame along the bridge: s is 0 and 1 at the two leg planes. The
  // facial axis is square to the wire: between two rotated teeth the wire turns
  // well away from the brackets' own facial direction.
  const table = Array.from({ length: FRAMES + 1 }, (_, k) => {
    const s = -BEYOND + (1 + 2 * BEYOND) * (k / FRAMES);
    const at = (u: number) => Math.min(1, Math.max(0, a.t + (b.t - a.t) * u));
    const origin = curve.getPoint(at(s), new Vector3());
    const along = curve.getPoint(at(s + 1e-3), new Vector3()).sub(curve.getPoint(at(s - 1e-3), new Vector3())).normalize();
    const facial = a.facial.clone().lerp(facialB, smooth(s));
    facial.addScaledVector(along, -facial.dot(along)).normalize();
    const height = new Vector3().crossVectors(along, facial);
    if (height.dot(a.height.clone().lerp(heightB, smooth(s))) < 0) height.negate();
    return { origin, along, facial, height };
  });
  let length = 0;
  for (let k = 1; k <= FRAMES; k++) {
    const s = -BEYOND + (1 + 2 * BEYOND) * ((k - 0.5) / FRAMES);
    if (s > 0 && s < 1) length += table[k].origin.distanceTo(table[k - 1].origin);
  }
  length = Math.max(length, 1e-6);
  const frame = { origin: new Vector3(), along: new Vector3(), facial: new Vector3(), height: new Vector3() };
  const frameAt = (s: number) => {
    const x = Math.min(FRAMES - 1e-6, Math.max(0, ((s + BEYOND) / (1 + 2 * BEYOND)) * FRAMES));
    const k = Math.floor(x);
    for (const axis of ["origin", "along", "facial", "height"] as const) frame[axis].copy(table[k][axis]).lerp(table[k + 1][axis], x - k);
    return frame;
  };

  // The waist, a flat strip with rounded edges just facial to the wire.
  const scale = (a.scale + b.scale) / 2;
  const halfSpan = length / scale / 2;
  const room = smooth((halfSpan - R.tight.halfSpan) / (R.wide.halfSpan - R.tight.halfSpan));
  const [halfWidth, settling, flatten] = (["halfWidth", "settle", "flatten"] as const).map((k) => R.tight[k] + (R.wide[k] - R.tight[k]) * room);
  const waist = scale * halfWidth;
  const thickness = R.thickness * scale;
  const edge = R.edge * scale;
  const floor = wireHalfDepth + R.wireGap * scale;

  // Opening vertex m on the waist: [across the wire, off it].
  const flat = waist - edge;
  const onWaist = (m: number, across: number): [number, number] => {
    if (m < LINE) return [flat * across, floor + 2 * thickness];
    if (m >= LINE + END && m < 2 * LINE + END) return [flat * across, floor];
    const last = m < LINE + END;
    const angle = ((last ? m - LINE + 1 : 2 * LINE + 2 * END - m) / OUTER) * Math.PI;
    return [(last ? -1 : 1) * (flat + edge * Math.sin(angle)), floor + thickness * (1 + Math.cos(angle))];
  };

  // A line of the ribbon: its place in the wire's frame [along (s), across, off]
  // at the rim and at the waist, and its directions there. It comes off the wire
  // sooner than it narrows, so the ribbon is flat before its waist.
  const hermite = (x: number) => [(1 + 2 * x) * (1 - x) ** 2, x * (1 - x) ** 2, x * x * (3 - 2 * x), x * x * (x - 1)];
  type Line = { from: number[]; to: number[]; leave: number[]; settle: number };
  // One half: every opening vertex's line, from the rim to the waist.
  const half = (end: BridgeEnd, first: boolean) => {
    const { positions, normals, openings } = end.module;
    const opening = openings[end.side];
    const vertices = openingVertices(opening, !first && opposed);
    const place = (v: number) => new Vector3().fromArray(positions, v * 3).applyMatrix4(end.matrix);
    const offset = new Vector3();
    const locate = (point: Vector3) => {
      let s = first ? 0 : 1;
      for (let pass = 0; pass < 3; pass++) s += offset.copy(point).sub(frameAt(s).origin).dot(frame.along) / length;
      offset.copy(point).sub(frameAt(s).origin);
      return [s, offset.dot(frame.height), offset.dot(frame.facial)];
    };
    const from = vertices.map((v) => locate(place(v)));
    const middle = (opening.gingival + opening.occlusal) / 2;
    const forward = first ? 1 : -1;
    // How the rim itself is heading, per unit along the wire: [across, off].
    const carryOn = (m: number) => {
      const v = vertices[m];
      const inward = Math.sign(middle - Math.floor(v / AROUND)) * AROUND;
      const heading = place(v + inward).sub(place(v - inward));
      frameAt(from[m][0]);
      const along = Math.max(0.2 * heading.length(), forward * heading.dot(frame.along));
      return [heading.dot(frame.height) / along, heading.dot(frame.facial) / along];
    };
    const line = (m: number, across: number, narrows: number, off: number): Line => {
      const distance = Math.max(0.25 * scale, Math.abs(0.5 - from[m][0]) * length);
      return {
        from: from[m], to: [0.5, ...onWaist(m, across)],
        leave: [forward / length, narrows, off].map((v) => v * distance * R.leave),
        settle: (forward * distance * settling) / length,
      };
    };
    // What a line's direction off the wire must be to lie in the rim's surface.
    const normal = new Vector3();
    const within = (m: number, narrows: number) => {
      normal.fromArray(normals, vertices[m] * 3).transformDirection(end.matrix);
      frameAt(from[m][0]);
      const facing = normal.dot(frame.facial);
      return -(forward * normal.dot(frame.along) + narrows * normal.dot(frame.height)) / (Math.sign(facing) * Math.max(0.35, Math.abs(facing)));
    };
    // The four corners of the opening, where its lines meet its ends, lead: the
    // facial and lingual surfaces lie between them. They narrow less steeply than
    // the rim's outer edge, or they would run back over the edge beside them.
    const leads = [0, LINE - 1, 2 * LINE + END - 1, LINE + END].map((m) => {
      const narrows = carryOn(m)[0] * R.spread;
      const lead = line(m, Math.sign(from[m][1]), narrows, within(m, narrows));
      const steps = 48;
      const at = Array.from({ length: steps + 1 }, (_, k) => {
        const [p, l, w, e] = hermite(k / steps);
        return [p * lead.from[0] + l * lead.leave[0] + w * 0.5 + e * lead.settle, p * lead.from[1] + l * lead.leave[1] + w * lead.to[1]];
      });
      // Its height at a place along the wire, and how it narrows there.
      const height = (s: number): [number, number] => {
        let k = 0;
        while (k < steps - 1 && forward * (at[k + 1][0] - s) < 0) k++;
        const slope = (at[k + 1][1] - at[k][1]) / ((at[k + 1][0] - at[k][0]) || forward * 1e-9);
        return [at[k][1] + slope * (s - at[k][0]), (slope * forward) / length];
      };
      return { m, lead, height };
    });
    return from.map((start, m): Line & { height?: (s: number) => number } => {
      const own = leads.find((l) => l.m === m);
      if (own) return own.lead;
      const facialLine = m < LINE;
      if (facialLine || (m >= LINE + END && m < 2 * LINE + END)) {
        // Always the same share of its lead's height at that place, so no two
        // ever cross; and never heading toward the wire.
        const { height } = leads[(facialLine ? 0 : 2) + (start[1] >= 0 ? 0 : 1)];
        const [there, slope] = height(start[0]);
        const share = start[1] / there;
        return { ...line(m, Math.sign(start[1]) * share, 0, Math.max(0, within(m, slope * share))), height: (s) => height(s)[0] * share };
      }
      // Round an end: from the leads' way to the outer edge's own.
      const [rim, off] = carryOn(m);
      const slope = R.spread + (1 - R.spread) * Math.sin(((vertices[m] % AROUND) / OUTER) * Math.PI);
      return line(m, 1, rim * slope, slope < 1 ? off + within(m, rim * slope) - within(m, rim) : off);
    });
  };
  const lines = [half(a, true), half(b, false)];

  const positions = new Float32Array(RINGS * M * 3);
  const point = new Vector3();
  for (let ring = 0; ring < RINGS; ring++) {
    const first = ring < HALF_RINGS;
    const q = (first ? ring + 1 : RINGS - ring) / HALF_RINGS;
    const plan = hermite(q);
    const depth = hermite(1 - (1 - q) ** flatten);
    for (let m = 0; m < M; m++) {
      const { from, to, leave, settle, height: shared } = lines[first ? 0 : 1][m];
      const s = plan[0] * from[0] + plan[1] * leave[0] + plan[2] * to[0] + plan[3] * settle;
      const h = shared ? shared(s) : plan[0] * from[1] + plan[1] * leave[1] + plan[2] * to[1];
      const f = depth[0] * from[2] + depth[1] * leave[2] / flatten + depth[2] * to[2];
      const { origin, height, facial } = frameAt(s);
      point.copy(origin).addScaledVector(height, h).addScaledVector(facial, f).toArray(positions, (ring * M + m) * 3);
    }
  }
  // Rings joined in turn: the opening of `a`, the bridge's own, that of `b`.
  const ringAt = (ring: number, m: number) => (ring < 0 ? m : ring === RINGS ? M + m : (2 + ring) * M + m);
  const index = new Uint32Array((RINGS + 1) * M * 6);
  let n = 0;
  for (let ring = -1; ring < RINGS; ring++) {
    for (let m = 0; m < M; m++) {
      const [p, q] = [ringAt(ring, m), ringAt(ring + 1, m)];
      const [r, t] = [ringAt(ring + 1, (m + 1) % M), ringAt(ring, (m + 1) % M)];
      index.set([p, q, t, q, r, t], n);
      n += 6;
    }
  }
  const all = new Float32Array((RINGS + 2) * M * 3);
  [a, b].forEach((end, which) => openingVertices(end.module.openings[end.side], which === 1 && opposed).forEach((v, m) =>
    point.fromArray(end.module.positions, v * 3).applyMatrix4(end.matrix).toArray(all, (which * M + m) * 3)));
  all.set(positions, 2 * M * 3);
  // Outward: at the waist the facial line faces the lip.
  const normals = new Float32Array(all.length);
  addFaceNormals(all, index, normals);
  const mid = (2 + HALF_RINGS - 1) * M + (LINE - 1) / 2;
  if (point.fromArray(normals, mid * 3).dot(frameAt(0.5).facial) < 0) {
    for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
    for (let k = 0; k < normals.length; k++) normals[k] = -normals[k];
  }
  unitNormals(normals);
  return { positions, normals: normals.slice(2 * M * 3), seam: normals.slice(0, 2 * M * 3), index };
}

// Bridges already built, by everything a bridge depends on, so editing one
// tooth rebuilds only the bridges next to it.
export type PowerChainBridgeCache = Map<string, Part>;

// A bridge reads its two ends (pose, the facing side of the module and the wire
// parameter there), the wire section and the archwire between the two anchors.
// The module key stands for its rim. That stretch of archwire is fixed by its
// two seats (set by the poses and the wire section) and by the way the arch
// runs past them, read back from the curve one anchor step beyond each end.
function bridgeKey(from: PowerChainLink, to: PowerChainLink, a: BridgeEnd, b: BridgeEnd, curve: CurveLike, wireHalfDepth: number): string {
  const step = to.wireT - from.wireT;
  const outer = [Math.max(0, from.wireT - step), Math.min(1, to.wireT + step)]
    .flatMap((t) => curve.getPoint(t, new Vector3()).toArray());
  return [
    wireHalfDepth, from.wireT, to.wireT, from.module.key, a.side, to.module.key, b.side, a.t, b.t,
    ...from.matrix.elements, ...to.matrix.elements, ...outer,
  ].join(",");
}

// The chain of one arch as one mesh in world space: every link's module, put
// in place by its bracket's live matrix, and a bridge between each pair of
// linked neighbours, sharing the vertices of the openings it joins. With no
// wire curve (fewer than two anchors) there are no bridges.
export function buildPowerChainGeometry(
  links: readonly PowerChainLink[],
  curve: CurveLike | null,
  wireHalfDepth: number,
  cache?: PowerChainBridgeCache,
): BufferGeometry {
  const bridges: { part: Part; at: number; ends: [number[], number[]] }[] = [];
  const open: Opening[][] = links.map(() => []); // the openings in use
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
      const sides = [a.module.openings[a.side], b.module.openings[b.side]] as const;
      open[i - 1].push(sides[0]);
      open[i].push(sides[1]);
      bridges.push({ part, at: i, ends: [openingVertices(sides[0]), openingVertices(sides[1], a.height.dot(b.height) < 0)] });
    });
  }
  // The cache keeps only the bridges of this build.
  if (cache) {
    cache.clear();
    kept.forEach((part, key) => cache.set(key, part));
  }
  const ring = ALONG * AROUND;
  const openQuads = Math.abs(PLUS_OPENING.occlusal - PLUS_OPENING.gingival) * OUTER;
  let vertices = links.length * ring;
  let indices = links.length * ring * 6 - open.reduce((sum, sides) => sum + sides.length, 0) * openQuads * 6;
  for (const { part } of bridges) { vertices += part.positions.length / 3; indices += part.index.length; }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const index = new Uint32Array(indices);
  let v = 0;
  let n = 0;
  // Modules: each placed by its bracket's matrix (affine: rotation x uniform
  // scale + translation), written straight into the merged arrays, without the
  // faces a ribbon takes over.
  const normalMatrix = new Matrix3();
  links.forEach((link, i) => {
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
    for (let station = 0; station < ALONG; station++) {
      const opened = open[i].some(({ gingival, occlusal }) =>
        station >= Math.min(gingival, occlusal) && station < Math.max(gingival, occlusal));
      for (let k = (station * AROUND + (opened ? OUTER : 0)) * 6; k < (station + 1) * AROUND * 6; k++) index[n++] = local[k] + v;
    }
    v += ring;
  });
  for (const { part, at, ends } of bridges) {
    positions.set(part.positions, v * 3);
    normals.set(part.normals, v * 3);
    const M = AROUND_OPENING;
    const opening = (k: number) => (k < M ? (at - 1) * ring + ends[0][k] : at * ring + ends[1][k - M]);
    for (const k of part.index) index[n++] = k < 2 * M ? opening(k) : v + k - 2 * M;
    // Shaded across the join as the one surface it is.
    for (let k = 0; k < 2 * M; k++) {
      const o = opening(k) * 3;
      const facing = [0, 1, 2].map((axis) => normals[o + axis] + part.seam[k * 3 + axis]);
      const size = Math.hypot(facing[0], facing[1], facing[2]) || 1;
      facing.forEach((value, axis) => { normals[o + axis] = value / size; });
    }
    v += part.positions.length / 3;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(new Uint32BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
