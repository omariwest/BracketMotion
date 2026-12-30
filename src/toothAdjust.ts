import { Euler, Quaternion, Vector3 } from "three";
import type { PhotoToothOffset } from "./photoMatch";

// V1-04: moving one tooth along one named direction at a time. The directions
// are the tooth's own clinical frame from the case's manifest, read once with
// the tooth at its original place, so equal steps there and back cancel. Steps
// are a share of the crown's own width: the model has no calibrated scale, so
// no distance is ever stated. Tip and torque are not offered: they turn a tooth
// about its root, which the model does not have.
export type AdjustAxis = "mesiodistal" | "facial" | "vertical" | "turn";
export const ADJUST_AXES: readonly AdjustAxis[] = ["mesiodistal", "facial", "vertical", "turn"];
export type ToothFrame = { long_axis: number[]; mesiodistal: number[]; facial: number[]; facial_centre: number[] };
export type AdjustDirection = {
  axis: AdjustAxis;
  ends: readonly [string, string]; // where steps below and above zero lead
  along: Vector3; // unit: the way the crown moves or, for a turn, its mesial side moves, above zero
  about: Vector3 | null; // unit axis of a turn, through the crown's centre
};
export type AdjustChoice = AdjustDirection | { axis: AdjustAxis; withheld: string };

export const ADJUST_STEP = { width: 0.02, turn: Math.PI / 90 } as const; // 2% of the crown's width, 2 degrees
export const ADJUST_STEPS = 10; // each way in one preview

// A direction further than this from what its name means in the arch is not
// offered under that name. The manifests' worst axes, all on second molars,
// are the ones it leaves out.
export const CLEAR_WITHIN = (35 * Math.PI) / 180;

const TOOTH_NAMES = ["central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar"];
const isUpper = (fdi: string) => fdi[0] === "1" || fdi[0] === "2";
export const toothName = (fdi: string) =>
  `${isUpper(fdi) ? "Upper" : "Lower"} ${fdi[0] === "1" || fdi[0] === "4" ? "right" : "left"} ${TOOTH_NAMES[Number(fdi[1]) - 1]}`;

const ACROSS: Record<string, string> = { 1: "2", 2: "1", 3: "4", 4: "3" };
// The neighbour on the mesial side of a central incisor is the other central.
const neighbours = (fdi: string) => {
  const position = Number(fdi[1]);
  return { mesial: position === 1 ? `${ACROSS[fdi[0]]}1` : `${fdi[0]}${position - 1}`, distal: `${fdi[0]}${position + 1}` };
};

export function adjustAxisLabel(axis: AdjustAxis, fdi: string): string {
  const inner = isUpper(fdi) ? "Palatal" : "Lingual";
  const edge = Number(fdi[1]) <= 3 ? "Incisal" : "Occlusal";
  return axis === "mesiodistal" ? "Mesial – distal"
    : axis === "facial" ? `${inner} – facial`
      : axis === "vertical" ? `${edge} – gingival` : "Rotate";
}

// The four choices for a tooth, or why one is withheld. Each axis is compared
// with the arch it stands in: the line through its neighbours, the horizontal
// outward from it, and the vertical towards its own gums.
export function adjustChoices(fdi: string, frames: ReadonlyMap<string, ToothFrame>): AdjustChoice[] {
  const withheld = (axis: AdjustAxis, why: string) => ({ axis, withheld: why });
  const frame = frames.get(fdi);
  const { mesial, distal } = neighbours(fdi);
  const from = frames.get(mesial) ?? frame;
  const to = frames.get(distal) ?? frame;
  if (!frame || !from || !to || from === to) {
    return ADJUST_AXES.map((axis) => withheld(axis, "This tooth's directions are not known."));
  }
  const toward = new Vector3(...to.facial_centre).sub(new Vector3(...from.facial_centre)).setY(0).normalize();
  const archTeeth = [...frames].filter(([id]) => isUpper(id) === isUpper(fdi));
  const middle = archTeeth.reduce((sum, [, item]) => sum.add(new Vector3(...item.facial_centre)), new Vector3()).divideScalar(archTeeth.length);
  const outward = new Vector3(toward.z, 0, -toward.x);
  if (outward.dot(new Vector3(...frame.facial_centre).sub(middle)) < 0) outward.negate();
  const gingival = new Vector3(0, isUpper(fdi) ? 1 : -1, 0);

  const md = new Vector3(...frame.mesiodistal).normalize();
  const facial = new Vector3(...frame.facial).normalize();
  const long = new Vector3(...frame.long_axis).normalize();
  const clear = {
    mesiodistal: md.angleTo(toward) <= CLEAR_WITHIN,
    facial: facial.angleTo(outward) <= CLEAR_WITHIN,
    vertical: long.angleTo(gingival) <= CLEAR_WITHIN,
  };
  const unclear = `This tooth leans too far in the model for the direction to be clear. Use the 3D handles under Advanced.`;
  return ADJUST_AXES.map((axis): AdjustChoice => {
    const ends = adjustAxisLabel(axis, fdi).split(" – ");
    if (axis === "turn") {
      if (!clear.mesiodistal || !clear.facial || !clear.vertical) return withheld(axis, unclear);
      // Turned so that, above zero, the mesial side of the crown comes outward.
      const about = long.clone();
      if (new Vector3().crossVectors(about, md.clone().negate()).dot(facial) < 0) about.negate();
      return { axis, ends: ["Mesial side in", "Mesial side out"], along: facial, about };
    }
    if (!clear[axis]) return withheld(axis, unclear);
    return {
      axis, ends: [ends[0], ends[1][0].toUpperCase() + ends[1].slice(1)],
      along: axis === "mesiodistal" ? md : axis === "facial" ? facial : long, about: null,
    };
  });
}

export const isOffered = (choice: AdjustChoice | undefined): choice is AdjustDirection => Boolean(choice && "along" in choice);

export type AdjustLimits = { position: number; rotation: number }; // the correction limits, per component
export const NO_OFFSET: PhotoToothOffset = { position: [0, 0, 0], rotation: [0, 0, 0] };
export const sameOffset = (a: PhotoToothOffset, b: PhotoToothOffset) =>
  [...a.position, ...a.rotation].every((value, i) => Math.abs(value - [...b.position, ...b.rotation][i]) < 1e-9);

// The offset `steps` along a direction from another. `base` is the crown's
// original orientation, which the stored rotation follows.
export function adjusted(from: PhotoToothOffset, direction: AdjustDirection, steps: number, crownWidth: number, base: Quaternion): PhotoToothOffset {
  if (!steps) return from;
  if (!direction.about) {
    const shift = direction.along.clone().multiplyScalar(steps * ADJUST_STEP.width * crownWidth);
    return { position: [from.position[0] + shift.x, from.position[1] + shift.y, from.position[2] + shift.z], rotation: from.rotation };
  }
  const turned = new Quaternion().setFromAxisAngle(direction.about, steps * ADJUST_STEP.turn)
    .multiply(base).multiply(new Quaternion().setFromEuler(new Euler(...from.rotation)));
  const local = new Euler().setFromQuaternion(base.clone().invert().multiply(turned), "XYZ");
  return { position: from.position, rotation: [local.x, local.y, local.z] };
}

// How many steps each way stay within the correction limits.
export function stepRange(from: PhotoToothOffset, direction: AdjustDirection, crownWidth: number, base: Quaternion, limits: AdjustLimits): [number, number] {
  const within = (steps: number) => {
    const { position, rotation } = adjusted(from, direction, steps, crownWidth, base);
    return position.every((value) => Math.abs(value) <= limits.position + 1e-9) &&
      rotation.every((value) => Math.abs(value) <= limits.rotation + 1e-9);
  };
  const reach = (sign: 1 | -1) => {
    let steps = 0;
    while (steps < ADJUST_STEPS && within(sign * (steps + 1))) steps++;
    return steps && sign * steps;
  };
  return [reach(-1), reach(1)];
}

// The kept changes of each tooth, newest last. Nothing here is stored.
export type AdjustHistory = Readonly<Record<string, readonly PhotoToothOffset[]>>;
export const remember = (history: AdjustHistory, fdi: string, before: PhotoToothOffset): AdjustHistory =>
  ({ ...history, [fdi]: [...(history[fdi] ?? []), before].slice(-50) });
export function takeBack(history: AdjustHistory, fdi: string): { history: AdjustHistory; offset: PhotoToothOffset } | null {
  const kept = history[fdi];
  if (!kept?.length) return null;
  return { history: { ...history, [fdi]: kept.slice(0, -1) }, offset: kept[kept.length - 1] };
}
