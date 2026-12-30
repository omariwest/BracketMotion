import type { Vector3 } from "three";

// Where a camera preset stands so the whole model is in the part of the canvas
// that the toolbar, an open settings panel and the credit leave free.

export type Area = { left: number; top: number; right: number; bottom: number }; // CSS px in the canvas
export type Placement = { distance: number; shift: [number, number] }; // shift: CSS px, right and down

const MARGIN = 12; // CSS px kept clear on every side
const SMALLEST = 96; // an area narrower or lower than this is no place for the model

// The areas a panel leaves beside, above or below itself.
export function freeAreas(canvas: Area, panel: Area | null): Area[] {
  if (!panel) return [canvas];
  const areas = [
    { ...canvas, right: Math.min(canvas.right, panel.left) },
    { ...canvas, left: Math.max(canvas.left, panel.right) },
    { ...canvas, top: Math.max(canvas.top, panel.bottom) },
    { ...canvas, bottom: Math.min(canvas.bottom, panel.top) },
  ].filter((area) => area.right - area.left >= SMALLEST && area.bottom - area.top >= SMALLEST);
  return areas.length ? areas : [canvas];
}

// The nearest distance, not under `preferred`, at which the points fit one of
// the areas, and the shift that stands them there: in the middle from side to
// side, and moved up or down only as far as it takes to fit. `points` is
// xyz; `pad` is the room for whatever stands on their surface, in the same
// units. The camera looks at `centre` along -back.
export function placeView({ points, centre, right, up, back, fov, width, height, areas, preferred, farthest, pad }: {
  points: readonly ArrayLike<number>[];
  centre: Vector3;
  right: Vector3;
  up: Vector3;
  back: Vector3;
  fov: number; // vertical, degrees
  width: number;
  height: number;
  areas: readonly Area[];
  preferred: number;
  farthest: number;
  pad: number;
}): Placement {
  const focal = height / 2 / Math.tan((fov * Math.PI) / 360);
  const local: number[] = [];
  for (const list of points) {
    for (let i = 0; i + 2 < list.length; i += 3) {
      const x = list[i] - centre.x, y = list[i + 1] - centre.y, z = list[i + 2] - centre.z;
      local.push(x * right.x + y * right.y + z * right.z, x * up.x + y * up.y + z * up.z, x * back.x + y * back.y + z * back.z);
    }
  }
  if (!local.length || !(focal > 0)) return { distance: preferred, shift: [0, 0] };
  const seen = (distance: number, room = pad): Area => {
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let i = 0; i < local.length; i += 3) {
      const scale = focal / Math.max(1e-6, distance - local[i + 2] - room);
      box.left = Math.min(box.left, (local[i] - room) * scale);
      box.right = Math.max(box.right, (local[i] + room) * scale);
      box.top = Math.min(box.top, (-local[i + 1] - room) * scale);
      box.bottom = Math.max(box.bottom, (-local[i + 1] + room) * scale);
    }
    return { left: box.left + width / 2, right: box.right + width / 2, top: box.top + height / 2, bottom: box.bottom + height / 2 };
  };
  const atPreferred = seen(preferred);
  const fits = (box: Area, area: Area) => box.right - box.left <= area.right - area.left - 2 * MARGIN &&
    box.bottom - box.top <= area.bottom - area.top - 2 * MARGIN;
  const centred = (low: number, high: number, from: number, to: number) => (from + to - low - high) / 2;
  const slide = (low: number, high: number, from: number, to: number) =>
    high - low > to - from - 2 * MARGIN ? centred(low, high, from, to) // too large even here
      : low < from + MARGIN ? from + MARGIN - low
        : high > to - MARGIN ? to - MARGIN - high : 0;

  let best: Placement | null = null;
  for (const area of areas) {
    let distance = preferred;
    let box = atPreferred;
    if (!fits(box, area)) {
      let near = preferred;
      distance = Math.max(preferred, farthest);
      for (let pass = 0; pass < 24; pass++) {
        const middle = (near + distance) / 2;
        if (fits(seen(middle), area)) distance = middle;
        else near = middle;
      }
      box = seen(distance);
    }
    // The model itself stands in the middle: the room kept around it is a
    // little wider on the side that is nearer to the camera.
    const model = seen(distance, 0);
    const shift: [number, number] = [centred(model.left, model.right, area.left, area.right), slide(box.top, box.bottom, area.top, area.bottom)];
    if (!best || distance < best.distance - 1e-3 ||
        (distance < best.distance + 1e-3 && Math.hypot(...shift) < Math.hypot(...best.shift))) best = { distance, shift };
  }
  return best ?? { distance: preferred, shift: [0, 0] };
}