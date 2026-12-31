// V1-05: where the assistant's answer stands: beside what it is about, over as
// little of the teeth as the free area allows. All in CSS px of the stage.
import type { Area } from "./viewerFraming";

export type Disc = { x: number; y: number; r: number }; // a crown as it is seen
export type Spot = { x: number; y: number };

const GRID = 20;
const EDGE = 8; // kept from the edges and from anything else over the model
const GAP = 14; // kept from the crown it is about
const OVER = { subject: 60, crown: 7 }; // what covering all of one costs, against 40 px of distance

const apart = (box: Area, { x, y }: Spot) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
const over = (a: Area, b: Area) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// `areas` are free, `avoid` stands in them. Without a subject it stays near
// `home`. It moves from `last` only for a place that is clearly better.
export function placeBubble({ width, height, areas, avoid, subject, crowns, home, last }: {
  width: number;
  height: number;
  areas: readonly Area[];
  avoid: readonly Area[];
  subject: readonly Disc[];
  crowns: readonly Disc[]; // all of them, the subject's too
  home: Spot;
  last: Spot | null;
}): Spot {
  const cost = (spot: Spot) => {
    const box = { left: spot.x, top: spot.y, right: spot.x + width, bottom: spot.y + height };
    let sum = avoid.some((area) => over({ left: box.left - EDGE, top: box.top - EDGE, right: box.right + EDGE, bottom: box.bottom + EDGE }, area)) ? 1000 : 0;
    for (const disc of subject) sum += OVER.subject * Math.max(0, 1 - apart(box, disc) / (disc.r + GAP));
    for (const disc of crowns) sum += OVER.crown * Math.max(0, 1 - apart(box, disc) / Math.max(1, disc.r));
    const reach = subject.length ? Math.min(...subject.map((disc) => apart(box, disc) - disc.r)) : apart(box, home);
    return sum + Math.max(0, reach) / 40;
  };
  let best: { spot: Spot; cost: number } | null = null;
  for (const area of areas) {
    const [left, top] = [area.left + EDGE, area.top + EDGE];
    const [right, bottom] = [Math.max(left, area.right - EDGE - width), Math.max(top, area.bottom - EDGE - height)];
    for (let y = top; ; y = Math.min(bottom, y + GRID)) {
      for (let x = left; ; x = Math.min(right, x + GRID)) {
        const found = cost({ x, y });
        if (!best || found < best.cost - 1e-9) best = { spot: { x, y }, cost: found };
        if (x >= right) break;
      }
      if (y >= bottom) break;
    }
    // Where it already stands, if that is still inside.
    if (last && last.x >= left && last.x <= right && last.y >= top && last.y <= bottom && best && cost(last) < best.cost + 1.5) best = { spot: last, cost: cost(last) - 1.5 };
  }
  return best?.spot ?? home;
}

// From the edge of the answer to the edge of the crown it is about; null where
// they touch.
export function leader(box: Area, { x, y, r }: Disc): { from: Spot; to: Spot } | null {
  const from = { x: Math.min(box.right, Math.max(box.left, x)), y: Math.min(box.bottom, Math.max(box.top, y)) };
  const length = Math.hypot(x - from.x, y - from.y);
  if (length < r + 6) return null;
  return { from, to: { x: x + ((from.x - x) * r) / length, y: y + ((from.y - y) * r) / length } };
}
