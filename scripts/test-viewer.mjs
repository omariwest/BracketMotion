// BFP-3: preset framing, what the settings say about hidden choices, and how
// far a reused ligature or chain shape may stand from a fresh one.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-viewer.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { freeAreas, placeView } from "../src/viewerFraming.ts";
import { BITE_MS, swingAt, swingOn } from "../src/viewerMotion.ts";
import { outOfView } from "../src/viewerStatus.ts";
import { buildOTieGeometry, oTieGeometryKey } from "../src/oTies.ts";
import { buildPowerChainModule } from "../src/powerChains.ts";

const FOV = 35;
// A block the size of the research dentition: wider than it is tall.
const BLOCK = [];
for (const x of [-32, 0, 32]) for (const y of [-19, 0, 19]) for (const z of [-26, 26]) BLOCK.push(x, y, z);
const place = (width, height, areas, extra = {}) => placeView({
  points: [BLOCK], centre: new Vector3(), right: new Vector3(1, 0, 0), up: new Vector3(0, 1, 0), back: new Vector3(0, 0, 1),
  fov: FOV, width, height, areas, preferred: 116, farthest: 320, pad: 1.5, ...extra,
});
// The block's box on the canvas once placed, in CSS px.
const seen = (width, height, { distance, shift }, from = 0) => {
  const focal = height / 2 / Math.tan((FOV * Math.PI) / 360);
  const xs = [], ys = [];
  for (let i = 0; i < BLOCK.length; i += 3) {
    const scale = focal / (distance - BLOCK[i + 2]);
    xs.push(width / 2 + (BLOCK[i] - from) * scale + shift[0]);
    ys.push(height / 2 - BLOCK[i + 1] * scale + shift[1]);
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
const inside = (box, area) => box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom;

test("framing: a model that already fits keeps its distance and place", () => {
  const canvas = { left: 0, top: 38, right: 1280, bottom: 778 };
  assert.deepEqual(place(1280, 800, freeAreas(canvas, null)), { distance: 116, shift: [0, 0] });
});

test("framing: portrait and phone canvases hold the whole model", () => {
  for (const [width, height, top] of [[768, 1024, 104], [390, 844, 166], [844, 390, 116], [320, 568, 166]]) {
    const canvas = { left: 0, top, right: width, bottom: height - 16 };
    const placed = place(width, height, freeAreas(canvas, null));
    assert.ok(placed.distance >= 116);
    assert.ok(inside(seen(width, height, placed), canvas), `${width}x${height}`);
  }
});

test("framing: the model stands in the middle of the area from side to side, whatever is open", () => {
  for (const [width, height] of [[1918, 829], [1366, 768], [2558, 1105], [390, 844]]) {
    for (const panel of [null, { left: width - 300, top: 0, right: width, bottom: height }, { left: 0, top: height * 0.6, right: width, bottom: height }]) {
      const canvas = { left: 0, top: 40, right: width, bottom: height };
      const areas = freeAreas(canvas, panel);
      // Off to one side in the model's own frame, as a dentition seen askew is.
      const box = seen(width, height, place(width, height, areas, { centre: new Vector3(7, 0, 0), pad: 0 }), 7);
      const middle = (box.left + box.right) / 2;
      assert.ok(areas.some((area) => Math.abs(middle - (area.left + area.right) / 2) < 1e-6 && inside(box, area)), `${width}x${height}`);
    }
  }
});

test("framing: an open panel moves the model up or down only as far as it must, to its roomiest side", () => {
  const canvas = { left: 0, top: 38, right: 1280, bottom: 778 };
  const panel = { left: 974, top: 44, right: 1270, bottom: 460 };
  const beside = place(1280, 800, freeAreas(canvas, panel), { preferred: 125 });
  assert.equal(beside.distance, 125, "still fits beside the panel: only moved aside");
  assert.ok(beside.shift[0] < 0 && beside.shift[1] === 0);
  assert.ok(inside(seen(1280, 800, beside), { ...canvas, right: panel.left }));
  const phone = { left: 0, top: 166, right: 390, bottom: 828 };
  const sheet = { left: 8, top: 460, right: 382, bottom: 818 };
  assert.ok(inside(seen(390, 844, place(390, 844, freeAreas(phone, sheet))), { ...phone, bottom: sheet.top }));
  // No room anywhere: the canvas itself, never an empty answer.
  assert.deepEqual(freeAreas(phone, { left: 0, top: 170, right: 390, bottom: 828 }), [phone]);
});

test("framing: never beyond the zoom limit, and centred where even that is too near", () => {
  const canvas = { left: 0, top: 0, right: 200, bottom: 800 };
  const placed = place(200, 800, [canvas]);
  assert.ok(Math.abs(placed.distance - 320) < 1e-3);
  assert.ok(Math.abs(placed.shift[0]) < 1e-6);
});

test("motion: the bite opens, turns back from where it is and ends exactly at either end", () => {
  let swing = swingAt(0);
  let now = 1000;
  const run = (to, ms, still = false) => { for (const until = now + ms; now < until; now += 16) swing = swingOn(swing, to, now, still); };
  assert.equal(swingOn(swing, 0, now, false), swing, "nothing asked, nothing changes");
  run(1, BITE_MS / 2);
  assert.ok(swing.at > 0.2 && swing.at < 0.8);
  const turned = swing.at;
  swing = swingOn(swing, 0, now, false);
  assert.equal(swing.at, turned, "no jump when it turns back");
  run(0, BITE_MS * 1.2);
  assert.deepEqual(swing, swingAt(0));
  for (let i = 0; i < 25; i++) run(i % 2 ? 0 : 1, 40);
  run(1, BITE_MS * 1.2);
  assert.deepEqual(swing, swingAt(1), "no drift after many changes of mind");
  let last = 1;
  for (let i = 0; i < 60; i++) { run(0, 16); assert.ok(swing.at <= last && swing.at >= 0); last = swing.at; }
  assert.deepEqual(swingOn(swingAt(0), 1, now, true), swingAt(1), "at once where less motion is asked for");
});

test("status: what hides a choice is named, and a choice in view is not called hidden", () => {
  const shown = { brackets: true, wire: true, isolated: null, loaded: true };
  assert.equal(outOfView(shown, { arch: "upper", wire: true }), null);
  assert.equal(outOfView({ ...shown, brackets: false }, { arch: "upper" }), "brackets are hidden");
  assert.equal(outOfView({ ...shown, brackets: false }, { arch: "upper", brackets: false, wire: true }), null, "a wire is not carried by the bracket layer");
  assert.equal(outOfView({ ...shown, wire: false }, { arch: "lower" }), null);
  assert.equal(outOfView({ ...shown, wire: false }, { arch: "lower", wire: true }), "the wire is hidden");
  assert.equal(outOfView({ ...shown, isolated: "upper" }, { arch: "upper" }), null);
  assert.equal(outOfView({ ...shown, isolated: "upper" }, { arch: "lower" }), "only the upper arch is in view");
  assert.equal(outOfView({ ...shown, isolated: "lower" }, {}), "only the lower arch is in view", "an interarch elastic needs both arches");
  assert.match(outOfView({ ...shown, loaded: false }, { arch: "upper" }), /not loaded/);
});

// A shape is reused while every wire-crossing figure stays in the same 1/50
// step, so an edited tooth can keep a shape made up to one step away from its
// present pose. The lead of an O-tie also comes in steps of 0.25, and a change
// that small can tip it to the next. In the bracket's own units the vertices
// may therefore slide by up to about one lead step plus the change itself
// along the elastic, while the surface stays within a small fraction of that.
// A bracket is 26.4 of these units tall.
const TRAVEL = 0.4;
const SURFACE = 0.08;

function distanceToTriangle(p, a, b, c) {
  const ab = b.clone().sub(a), ac = c.clone().sub(a), n = ab.clone().cross(ac);
  const q = p.clone().sub(a);
  const area = n.lengthSq();
  if (area > 1e-18) {
    const v = q.clone().cross(ac).dot(n) / area, w = ab.clone().cross(q).dot(n) / area;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(q.dot(n)) / Math.sqrt(area);
  }
  const edge = (s, e) => {
    const d = e.clone().sub(s);
    const f = Math.max(0, Math.min(1, p.clone().sub(s).dot(d) / Math.max(1e-18, d.lengthSq())));
    return p.distanceTo(d.multiplyScalar(f).add(s));
  };
  return Math.min(edge(a, b), edge(b, c), edge(c, a));
}

test("a reused O-tie or chain shape stays within the measured tolerance of a fresh one", () => {
  let seed = 11;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const between = (low, high) => low + (high - low) * random();
  const crossing = () => ({
    y: between(-1.5, 1.5), z: between(-5.4, -4.2), slopeY: between(-0.35, 0.35), slopeZ: between(-0.35, 0.35),
    halfHeight: between(0.9, 2.5), halfDepth: between(0.9, 2.9), corner: between(0.35, 0.85),
  });
  const sameStep = (figures) => Object.fromEntries(Object.entries(figures)
    .map(([name, value]) => [name, (Math.round(value * 50) + between(-0.499, 0.499)) / 50]));
  const make = {
    "O-tie": (...figures) => {
      const geometry = buildOTieGeometry(...figures);
      return { positions: geometry.getAttribute("position").array, index: geometry.index.array };
    },
    chain: buildPowerChainModule,
  };
  for (const [kind, build] of Object.entries(make)) {
    for (let k = 0; k < 150; k++) {
      const family = ["standard", "canine", "premolar"][k % 3];
      const mirrored = k % 2 === 1;
      const drawn = { plus: crossing(), minus: crossing() };
      const fresh = { plus: sameStep(drawn.plus), minus: sameStep(drawn.minus) };
      assert.equal(oTieGeometryKey(family, mirrored, drawn), oTieGeometryKey(family, mirrored, fresh));
      const a = build(family, mirrored, drawn);
      const b = build(family, mirrored, fresh);
      assert.deepEqual(Array.from(a.index), Array.from(b.index), `${kind}: same triangles`);
      const at = (list, i) => new Vector3().fromArray(list, i * 3);
      for (let i = 0; i < a.positions.length / 3; i++) {
        const moved = at(a.positions, i).distanceTo(at(b.positions, i));
        assert.ok(moved <= TRAVEL, `${kind} ${family}: vertex ${i} slid ${moved}`);
        // The surface distance is costly: every 20th pair, on a sample of its vertices.
        if (k % 20 || i % 40 || moved <= SURFACE) continue;
        const p = at(a.positions, i);
        let nearest = moved;
        for (let t = 0; t < b.index.length; t += 3) {
          const corner = at(b.positions, b.index[t]);
          if (corner.distanceTo(p) > nearest + 3) continue;
          nearest = Math.min(nearest, distanceToTriangle(p, corner, at(b.positions, b.index[t + 1]), at(b.positions, b.index[t + 2])));
        }
        assert.ok(nearest <= SURFACE, `${kind} ${family}: surface ${nearest} away at vertex ${i}`);
      }
    }
  }
});
