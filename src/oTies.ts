// D6F conventional elastomeric O-ties: one closed elastic loop per twin
// bracket, seated in the tie-wing undercuts and passing facial to the archwire
// mesially and distally. Illustrative only: physical units are unverified and
// nothing here implies ligation force, friction, fit or elastic tension.
// This module also holds the per-bracket ligature assignments shared with the
// D6G stainless steel ligature (geometry in src/steelLigatures.ts).
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Vector3,
  type Matrix4,
} from "three";

export type OTieColour = "pearl" | "silver" | "blue" | "teal" | "purple" | "pink" | "red" | "black";

// At most one ligature per eligible FDI: an elastomeric O-tie in a colour, or
// one conventional individual stainless steel ligature. Never both.
export type Ligature = { type: "o-tie"; colour: OTieColour } | { type: "steel" };
export const STEEL_LIGATURE: Ligature = Object.freeze({ type: "steel" });
export type LigatureAssignments = Readonly<Partial<Record<string, Ligature>>>;
export const NO_LIGATURES: LigatureAssignments = Object.freeze({});

// Dielectric satin elastomer: no metalness, a broad soft highlight. Pearl is a
// cool neutral, distinct from warm ivory enamel; silver grey stays rubber, not
// steel; black keeps enough albedo and gloss to show its curvature.
// The control's swatches carry matching colours in styles.css.
export const O_TIE_COLOURS: Record<OTieColour, {
  label: string;
  finish: { name: string; color: string; roughness: number; metalness: number };
}> = {
  pearl: { label: "Pearl", finish: { name: "BM_OTie_Pearl", color: "#e4e2dc", roughness: 0.4, metalness: 0 } },
  silver: { label: "Silver grey", finish: { name: "BM_OTie_Silver", color: "#a3a7ab", roughness: 0.48, metalness: 0 } },
  blue: { label: "Blue", finish: { name: "BM_OTie_Blue", color: "#2c64ad", roughness: 0.42, metalness: 0 } },
  teal: { label: "Teal", finish: { name: "BM_OTie_Teal", color: "#1a8580", roughness: 0.42, metalness: 0 } },
  purple: { label: "Purple", finish: { name: "BM_OTie_Purple", color: "#6847a3", roughness: 0.42, metalness: 0 } },
  pink: { label: "Pink", finish: { name: "BM_OTie_Pink", color: "#d8739d", roughness: 0.42, metalness: 0 } },
  red: { label: "Red", finish: { name: "BM_OTie_Red", color: "#b32b36", roughness: 0.42, metalness: 0 } },
  black: { label: "Black", finish: { name: "BM_OTie_Black", color: "#26272a", roughness: 0.36, metalness: 0 } },
};
export const O_TIE_COLOUR_ORDER: OTieColour[] = ["pearl", "silver", "blue", "teal", "purple", "pink", "red", "black"];
export const DEFAULT_O_TIE_COLOUR: OTieColour = "pearl";

// Incisor, canine and premolar twin brackets. Molar tubes take no ligature.
export function ligatureEligible(fdi: string): boolean {
  return /^[1-4][1-5]$/.test(fdi);
}
export const LIGATURE_FDIS = ["1", "2", "3", "4"].flatMap((quadrant) =>
  ["1", "2", "3", "4", "5"].map((digit) => quadrant + digit));

export type LigatureScope = "both" | "upper" | "lower" | "tooth";

// The bracketed teeth a scope addresses. A tooth scope addresses nothing
// unless the selected tooth carries an eligible bracket.
export function ligatureScopeTeeth(scope: LigatureScope, bracketed: readonly string[], selectedFdi: string | null): string[] {
  if (scope === "tooth") return selectedFdi && ligatureEligible(selectedFdi) && bracketed.includes(selectedFdi) ? [selectedFdi] : [];
  return bracketed.filter((fdi) => ligatureEligible(fdi) &&
    (scope === "both" || (scope === "upper") === (fdi[0] === "1" || fdi[0] === "2")));
}

const sameLigature = (a: Ligature | undefined, b: Ligature) =>
  a?.type === b.type && (a.type === "steel" || (b.type === "o-tie" && a.colour === b.colour));

// Puts one ligature on (or with null removes the ligature from) each of the
// given teeth, replacing whatever type was there. Every other assignment is
// kept as it was; an unchanged result is returned as the same object.
export function setLigatures(current: LigatureAssignments, teeth: readonly string[], ligature: Ligature | null): LigatureAssignments {
  const next: Partial<Record<string, Ligature>> = { ...current };
  let changed = false;
  for (const fdi of teeth) {
    if (!ligatureEligible(fdi)) continue;
    if (ligature === null) {
      if (next[fdi]) { delete next[fdi]; changed = true; }
    } else if (!sameLigature(next[fdi], ligature)) {
      next[fdi] = ligature.type === "steel" ? STEEL_LIGATURE : { type: "o-tie", colour: ligature.colour };
      changed = true;
    }
  }
  return changed ? next : current;
}

// What a set of teeth carries: how many are tied, how many with steel, and the
// O-tie colours present (palette order).
export function ligatureSummary(assignments: LigatureAssignments, teeth: readonly string[]) {
  const colours = new Set<OTieColour>();
  let tied = 0;
  let steel = 0;
  for (const fdi of teeth) {
    const ligature = assignments[fdi];
    if (!ligature) continue;
    tied += 1;
    if (ligature.type === "steel") steel += 1;
    else colours.add(ligature.colour);
  }
  return {
    tied, total: teeth.length, steel, oTies: tied - steel,
    colours: O_TIE_COLOUR_ORDER.filter((colour) => colours.has(colour)),
  };
}

// ---------------------------------------------------------------------------
// Geometry. Every value below is in the frozen GLB's own frame (patient-right
// variant): X along the slot, Y slot height (+Y gingival), Z depth (-Z facial),
// wire anchor at z = -4.8. The tie mesh takes its appliance's live matrix, so
// the approved scale is applied once, by that matrix. Left variants are exact
// X mirrors of the right ones (all 30,061 canine and 9,871 premolar vertices),
// so one measured path per family serves both.

export type OTieFamily = "standard" | "canine" | "premolar";

// The front-view outline and depth of the loop, measured from cross-sections
// of the frozen meshes (see the D6F evidence README):
// - top / bottom: centreline of the gingival and occlusal runs, seated in the
//   undercut beneath the wing tips, outside the bracket stem;
// - depth: z of those runs, between the wing undersides and the bonding pad;
// - side: |x| of the mesial and distal runs, just outside the wing faces
//   (and clear of the canine and premolar hooks' inner faces), where the loop
//   comes forward over the wire;
// - corner: front-view corner radius, around the stem corners.
export type OTiePath = {
  top: number;
  bottom: number;
  depth: number;
  side: number;
  corner: number;
};

export const O_TIE_PATHS: Record<OTieFamily, OTiePath> = {
  standard: { top: 12.7, bottom: -12.7, depth: -2.9, side: 14.25, corner: 4 },
  canine: { top: 11.2, bottom: -11.2, depth: -3.0, side: 13.0, corner: 4 },
  premolar: { top: 11.8, bottom: -11.8, depth: -2.25, side: 13.15, corner: 4 },
};

// Elliptical section, local units: flattened under the wings (depth x width
// within the loop), round and slightly thinner where it is stretched across
// the wire.
export const O_TIE_SECTION = {
  run: { depth: 1.6, width: 2.2 },
  side: { depth: 1.85, width: 1.85 },
} as const;
// Semi-axes of an elastic loop's section, flattened along the runs and round
// over the wire. The D6H power-chain modules use their own.
export type ElasticSection = {
  run: { depth: number; width: number };
  side: { depth: number; width: number };
};
const CONTACT_GAP = 0.04;
export const O_TIE_ANCHOR_Z = -4.8;

// The wire where it crosses one of the loop's mesial/distal planes, in the
// bracket's local frame: centre (y, z), the section's half extents and the
// centreline's slope there (dy/dx, dz/dx). The planes lie just beyond the slot's
// ends, where the wire has begun to bend toward the next bracket, so it can
// cross them a little off the slot line; the loop follows the wire where it is.
export type OTieWireCrossing = {
  y: number;
  z: number;
  halfHeight: number;
  halfDepth: number;
  corner: number;
  slopeY: number;
  slopeZ: number;
};
export type OTieCrossings = { plus: OTieWireCrossing | null; minus: OTieWireCrossing | null };

// The mesial and distal planes (local x at the slot) where the loop crosses
// the wire, for a family and handedness.
export function oTieCrossingPlanes(family: OTieFamily, mirrored: boolean) {
  // The runs are symmetric, so a mirrored (left) variant has the same planes;
  // buildOTieGeometry exchanges which crossing belongs to which run.
  const { side } = O_TIE_PATHS[family];
  void mirrored;
  return { plus: side, minus: -side };
}

// The section of the rendered wire in a bracket's local units. Rectangular
// sections lie with their height along the slot (local Y), as the swept wire is.
export function oTieWireSection(
  section: { kind: "round"; radius: number } | { kind: "rectangular"; halfHeight: number; halfDepth: number; corner: number },
  bracketScale: number,
) {
  const s = 1 / bracketScale;
  return section.kind === "round"
    ? { halfHeight: section.radius * s, halfDepth: section.radius * s, corner: section.radius * s }
    : { halfHeight: section.halfHeight * s, halfDepth: section.halfDepth * s, corner: section.corner * s };
}

export type OTieCentreCrossing = { y: number; z: number; slopeY: number; slopeZ: number };

// Finds where the archwire centreline crosses this bracket's mesial and
// distal tie planes, walking out from the bracket's own anchor along the
// wire. toLocal maps world to the bracket's local frame.
export function findOTieWireCrossings(
  curve: { getPoint(t: number, target?: Vector3): Vector3 },
  anchorIndex: number,
  anchorCount: number,
  toLocal: Matrix4,
  planes: { plus: number; minus: number },
): { plus: OTieCentreCrossing | null; minus: OTieCentreCrossing | null } {
  const result: { plus: OTieCentreCrossing | null; minus: OTieCentreCrossing | null } = { plus: null, minus: null };
  if (anchorCount < 2) return result;
  const span = 1 / (anchorCount - 1);
  const t0 = anchorIndex * span;
  const steps = 32;
  const previous = new Vector3();
  const point = new Vector3();
  for (const direction of [-1, 1]) {
    const tEnd = Math.min(1, Math.max(0, t0 + direction * span));
    if (tEnd === t0) continue;
    curve.getPoint(t0, previous).applyMatrix4(toLocal);
    for (let step = 1; step <= steps; step++) {
      curve.getPoint(t0 + (tEnd - t0) * (step / steps), point).applyMatrix4(toLocal);
      const side = point.x >= planes.plus ? "plus" : point.x <= planes.minus ? "minus" : null;
      if (side) {
        const plane = planes[side];
        const dx = (point.x - previous.x) || 1e-9;
        const f = (plane - previous.x) / dx;
        if (!result[side]) {
          result[side] = {
            y: previous.y + (point.y - previous.y) * f,
            z: previous.z + (point.z - previous.z) * f,
            slopeY: (point.y - previous.y) / dx,
            slopeZ: (point.z - previous.z) / dx,
          };
        }
        break;
      }
      previous.copy(point);
    }
  }
  return result;
}

// Rebuild only when the quantised crossings change: camera movement and colour
// never enter the key.
export function oTieGeometryKey(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): string {
  const q = (n: number) => Math.round(n * 50);
  const side = (c: OTieWireCrossing | null) =>
    c ? [c.y, c.z, c.halfHeight, c.halfDepth, c.corner, c.slopeY, c.slopeZ].map(q).join(",") : "-";
  return `${family}${mirrored ? "L" : "R"}|${side(crossings.plus)}|${side(crossings.minus)}`;
}

export type YZ = [number, number];

// The elastic's path over one wire crossing, in the plane of a mesial or distal
// run: the taut, facial side of the convex hull of the run's two ends and the
// wire section offset by the elastic's half-thickness. With no wire beneath
// it the run is straight.
// The run is a tube of finite width, so the wire is covered over the run's
// whole thickness: the section (stretched by the wire's slant through the
// plane) at the plane and at either face of the run.
const RUN_REACH = O_TIE_SECTION.side.width + CONTACT_GAP;

// Shared with the steel ligature (src/steelLigatures.ts), which passes its own
// wire thickness as the reach.
export function wireFootprint(wire: OTieWireCrossing, clearance: number, reach: number = RUN_REACH): YZ[] {
  const stretch = Math.hypot(1, wire.slopeY, wire.slopeZ);
  const hy = wire.halfHeight * stretch + clearance;
  const hz = wire.halfDepth * stretch + clearance;
  const r = Math.min(wire.corner * stretch + clearance, hy, hz);
  const centres: YZ[] = [[hy - r, hz - r], [-(hy - r), hz - r], [-(hy - r), -(hz - r)], [hy - r, -(hz - r)]];
  const points: YZ[] = [];
  for (const dx of [-reach, 0, reach]) {
    const y0 = wire.y + wire.slopeY * dx;
    const z0 = wire.z + wire.slopeZ * dx;
    centres.forEach(([cy, cz], quadrant) => {
      for (let step = 0; step <= 6; step++) {
        const angle = (quadrant + step / 6) * Math.PI / 2;
        points.push([y0 + cy + r * Math.cos(angle), z0 + cz + r * Math.sin(angle)]);
      }
    });
  }
  return points;
}

const between = (top: YZ, bottom: YZ, footprint: readonly YZ[]) =>
  footprint.filter(([y]) => y < top[0] - 0.05 && y > bottom[0] + 0.05);

export function overTheWire(top: YZ, bottom: YZ, footprint: readonly YZ[]): YZ[] {
  const points: YZ[] = [top, ...between(top, bottom, footprint), bottom];
  // Monotone chain from the gingival end to the occlusal end, keeping the hull
  // on its facial (-z) side: (-y, z) increasing in x, lower hull in z.
  points.sort((a, b) => b[0] - a[0]);
  const hull: YZ[] = [];
  for (const p of points) {
    while (hull.length >= 2) {
      const [a, b] = [hull[hull.length - 2], hull[hull.length - 1]];
      const cross = (-b[0] + a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (-p[0] + a[0]);
      if (cross <= 0) hull.pop();
      else break;
    }
    hull.push(p);
  }
  return hull;
}

// The hull's first step from one end of a run (the same vertex the chain
// above reaches), found directly: the point of least facial slope seen from
// that end, the farthest of equals.
function firstStep(from: YZ, other: YZ, footprint: readonly YZ[], downward: boolean): YZ {
  let best = other;
  let bestSlope = (other[1] - from[1]) / Math.abs(from[0] - other[0]);
  let bestReach = Math.abs(from[0] - other[0]);
  const top = downward ? from : other;
  const bottom = downward ? other : from;
  for (const p of between(top, bottom, footprint)) {
    const reach = Math.abs(from[0] - p[0]);
    const slope = (p[1] - from[1]) / reach;
    if (slope < bestSlope - 1e-9 || (Math.abs(slope - bestSlope) <= 1e-9 && reach > bestReach)) {
      best = p;
      bestSlope = slope;
      bestReach = reach;
    }
  }
  return best;
}

// Bends are kept wider than the elastic's own section, so the tube never
// folds on the inside of a turn:
// - front-view corners keep at least MIN_CORNER (> the 2.2 run half-width)
//   wherever the wire allows; a wire crossing near a corner tightens that
//   corner (moving it outward, away from the stem) so the run still passes
//   facial to the whole footprint;
// - where a run leaves the undercut to come forward over the wire it first
//   descends a short straight lead, and the turn is a circular fillet inside
//   the corner, on the side away from the wire, so rounding only adds clearance.
//   The lead is chosen per crossing for the widest fillet the wire leaves room
//   for (nominally LEAD).
const MIN_CORNER = 2.4;
const LEAD = 2.3;
const LEAD_STEP = 0.25;
const CORNER_MARGIN = 0.2;

type RunEnd = { corner: number; room: number };

// The corner radius of the gingival and occlusal ends of one run, and the
// room left between the corner and the wire footprint for the lead.
function runEnds(path: OTiePath, footprint: readonly YZ[]): [RunEnd, RunEnd] {
  // Room beside the wire is spent on the corner first; only a wire crossing
  // right beside a corner tightens it below MIN_CORNER (to a floor of 1),
  // because the elastic must never pass through the wire.
  const fit = (room: number): RunEnd => {
    const corner = room >= MIN_CORNER
      ? Math.min(path.corner, Math.max(MIN_CORNER, room - LEAD))
      : Math.max(1, room);
    return { corner, room: Math.max(0, room - corner) };
  };
  if (!footprint.length) return [fit(Infinity), fit(Infinity)];
  const ys = footprint.map(([y]) => y);
  return [fit(path.top - Math.max(...ys) - CORNER_MARGIN), fit(Math.min(...ys) - CORNER_MARGIN - path.bottom)];
}

// Circular fillet of the turn at `apex` between the straight arriving from
// `before` and the straight leaving toward `after`, of radius FILLET where the
// straights are long enough (the lead before, most of the way after). The arc
// lies inside the corner, on the side away from the wire.
const FILLET = 2.3;

function filletTurn(before: YZ, apex: YZ, after: YZ, lead: number): { points: YZ[]; radius: number } {
  const straight = { points: [apex], radius: Infinity };
  const inLength = Math.hypot(apex[0] - before[0], apex[1] - before[1]);
  const outLength = Math.hypot(after[0] - apex[0], after[1] - apex[1]);
  if (inLength < 1e-6 || outLength < 1e-6) return { points: [apex], radius: 0 };
  const din: YZ = [(apex[0] - before[0]) / inLength, (apex[1] - before[1]) / inLength];
  const dout: YZ = [(after[0] - apex[0]) / outLength, (after[1] - apex[1]) / outLength];
  const cos = Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1]));
  const turn = Math.acos(cos);
  if (turn < 0.02) return straight;
  const tangent = Math.min(FILLET * Math.tan(turn / 2), lead, inLength, outLength * 0.9);
  if (tangent < 1e-3) return { points: [apex], radius: 0 };
  const radius = tangent / Math.tan(turn / 2);
  const start: YZ = [apex[0] - din[0] * tangent, apex[1] - din[1] * tangent];
  // Centre: from the start point, perpendicular to the incoming straight,
  // toward the outgoing side.
  const side = din[0] * dout[1] - din[1] * dout[0] > 0 ? 1 : -1;
  const normal: YZ = [-din[1] * side, din[0] * side];
  const centre: YZ = [start[0] + normal[0] * radius, start[1] + normal[1] * radius];
  const a0 = Math.atan2(start[1] - centre[1], start[0] - centre[0]);
  const points: YZ[] = [];
  for (let step = 0; step <= 4; step++) {
    const a = a0 + side * turn * (step / 4);
    points.push([centre[0] + radius * Math.cos(a), centre[1] + radius * Math.sin(a)]);
  }
  return { points, radius };
}

// The YZ profile of one mesial or distal run, from the end of its gingival
// corner to the start of its occlusal corner, over the wire.
function runProfile(top: number, bottom: number, depth: number, footprint: readonly YZ[], gingival: RunEnd, occlusal: RunEnd): YZ[] {
  const arcTop: YZ = [top - gingival.corner, depth];
  const arcBottom: YZ = [bottom + occlusal.corner, depth];
  const ends = (gLead: number, oLead: number): [YZ, YZ] => [[arcTop[0] - gLead, depth], [arcBottom[0] + oLead, depth]];
  const turns = (gLead: number, oLead: number) => {
    const [high, low] = ends(gLead, oLead);
    return {
      top: filletTurn(arcTop, high, firstStep(high, low, footprint, true), gLead),
      bottom: filletTurn(arcBottom, low, firstStep(low, high, footprint, false), oLead),
    };
  };
  // Choose each lead for the widest fillet; ties keep the nominal lead.
  const leads = (room: number) => {
    const max = Math.min(room, 3 * LEAD);
    const list = [Math.min(LEAD, max)];
    for (let lead = 0; lead <= max + 1e-9; lead += LEAD_STEP) list.push(lead);
    return list;
  };
  const pick = (candidates: number[], radiusOf: (lead: number) => number) => {
    let best = candidates[0];
    let bestRadius = Math.min(FILLET, radiusOf(best));
    for (const lead of candidates.slice(1)) {
      const radius = Math.min(FILLET, radiusOf(lead));
      if (radius > bestRadius + 1e-3) { best = lead; bestRadius = radius; }
    }
    return best;
  };
  const nominal = (room: number) => Math.min(LEAD, room);
  const gLead = pick(leads(gingival.room), (lead) => turns(lead, nominal(occlusal.room)).top.radius);
  const oLead = pick(leads(occlusal.room), (lead) => turns(gLead, lead).bottom.radius);
  const { top: topTurn, bottom: bottomTurn } = turns(gLead, oLead);
  const chain = overTheWire(...ends(gLead, oLead), footprint);
  const profile: YZ[] = [arcTop, ...topTurn.points];
  if (chain.length > 2) profile.push(...chain.slice(1, -1));
  profile.push(...bottomTurn.points.slice().reverse(), arcBottom);
  return profile;
}

// Closed control polygon of the loop in the right-hand frame, ordered
// gingival run (-X to +X), +X run over the wire, occlusal run, -X run.
// The legs clear the wire by the section's own leg thickness; the O-tie
// section is the default (shared with the D6H power-chain modules).
export function controlLoop(
  path: OTiePath,
  plus: OTieWireCrossing | null,
  minus: OTieWireCrossing | null,
  section: ElasticSection = O_TIE_SECTION,
): Vector3[] {
  const { top, bottom, depth, side: sideX } = path;
  const clearance = section.side.depth + CONTACT_GAP;
  const reach = section.side.width + CONTACT_GAP;
  const plusFootprint = plus ? wireFootprint(plus, clearance, reach) : [];
  const minusFootprint = minus ? wireFootprint(minus, clearance, reach) : [];
  const [plusTop, plusBottom] = runEnds(path, plusFootprint);
  const [minusTop, minusBottom] = runEnds(path, minusFootprint);
  const loop: Vector3[] = [];
  const arc = (cx: number, cy: number, rho: number, from: number, to: number) => {
    for (let step = 0; step <= 3; step++) {
      const angle = from + (to - from) * (step / 3);
      loop.push(new Vector3(cx + rho * Math.cos(angle), cy + rho * Math.sin(angle), depth));
    }
  };
  const side = (x: number, footprint: readonly YZ[], gingival: RunEnd, occlusal: RunEnd, downward: boolean) => {
    const profile = runProfile(top, bottom, depth, footprint, gingival, occlusal);
    const ordered = downward ? profile : profile.slice().reverse();
    // The arc ends are already in the loop; drop repeats (a zero-length
    // centripetal segment is undefined).
    let last = ordered[0];
    const end = ordered[ordered.length - 1];
    for (const [y, z] of ordered.slice(1, -1)) {
      if (Math.hypot(y - last[0], z - last[1]) < 1e-3 || Math.hypot(y - end[0], z - end[1]) < 1e-3) continue;
      loop.push(new Vector3(x, y, z));
      last = [y, z];
    }
  };
  // Gingival run, then the gingival-plus corner.
  loop.push(new Vector3(0, top, depth));
  arc(sideX - plusTop.corner, top - plusTop.corner, plusTop.corner, Math.PI / 2, 0);
  side(sideX, plusFootprint, plusTop, plusBottom, true);
  arc(sideX - plusBottom.corner, bottom + plusBottom.corner, plusBottom.corner, 0, -Math.PI / 2);
  loop.push(new Vector3(0, bottom, depth));
  arc(-sideX + minusBottom.corner, bottom + minusBottom.corner, minusBottom.corner, -Math.PI / 2, -Math.PI);
  side(-sideX, minusFootprint, minusTop, minusBottom, false);
  arc(-sideX + minusTop.corner, top - minusTop.corner, minusTop.corner, Math.PI, Math.PI / 2);
  return loop;
}

const ALONG = 160;
const AROUND = 14;

// The O-tie as one closed, seamless elastic tube in the appliance's local
// frame. The section frame is fixed by the bracket's depth axis, so the closed
// loop needs no twist correction: depth semi-axis along the depth direction
// normal to the path, width semi-axis across it.
export function buildOTieGeometry(family: OTieFamily, mirrored: boolean, crossings: OTieCrossings): BufferGeometry {
  const path = O_TIE_PATHS[family];
  // A left bracket is the mirror image: build in the right-hand frame with
  // the two crossings exchanged and their x slopes reversed (y and z are
  // unchanged by an X mirror), then mirror the result.
  const flip = (c: OTieWireCrossing | null) => (c ? { ...c, slopeY: -c.slopeY, slopeZ: -c.slopeZ } : null);
  const plus = mirrored ? flip(crossings.minus) : crossings.plus;
  const minus = mirrored ? flip(crossings.plus) : crossings.minus;
  const curve = new CatmullRomCurve3(controlLoop(path, plus, minus), true, "centripetal");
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
    // Flattened where it runs mesiodistally under the wings, round where it
    // runs gingivo-occlusally over the wire, blended around the corners.
    const t = Math.abs(tangent.x);
    const run = t <= 0.45 ? 0 : t >= 0.9 ? 1 : ((t - 0.45) / 0.45) ** 2 * (3 - 2 * (t - 0.45) / 0.45);
    const a = O_TIE_SECTION.side.depth + (O_TIE_SECTION.run.depth - O_TIE_SECTION.side.depth) * run;
    const b = O_TIE_SECTION.side.width + (O_TIE_SECTION.run.width - O_TIE_SECTION.side.width) * run;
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
  const index: number[] = [];
  for (let i = 0; i < ALONG; i++) {
    const next = (i + 1) % ALONG;
    for (let j = 0; j < AROUND; j++) {
      const a = i * AROUND + j;
      const b = next * AROUND + j;
      const c = next * AROUND + (j + 1) % AROUND;
      const d = i * AROUND + (j + 1) % AROUND;
      // Section angle turns from the depth axis toward tangent x depth, so
      // (a, d, b) faces outward; mirroring reverses it.
      if (mirrored) index.push(a, b, d, b, c, d);
      else index.push(a, d, b, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}
