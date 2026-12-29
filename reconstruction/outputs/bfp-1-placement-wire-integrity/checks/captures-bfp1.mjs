// BFP-1 matched captures: the same viewer states and exact cameras on the D6K baseline and the corrected build.
//   node captures-bfp1.mjs <case> <base url> <tag> <out> [group...]    groups: views close combined
import fs from "node:fs";
import { start, helpers, relevant, settle, watchdog, STRESS, RECT } from "./d6klib.mjs";
const [c, base, tag, out, ...groups] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const { browser, page, logs } = await start({ width: 1280, height: 800, dpr: 2, init: watchdog }); const h = helpers(page, out);
const CROP = { Front: { x: 270, y: 170, width: 740, height: 460 }, Right: { x: 240, y: 150, width: 740, height: 460 }, Left: { x: 300, y: 150, width: 740, height: 460 }, Upper: { x: 230, y: 90, width: 820, height: 620 }, Lower: { x: 230, y: 90, width: 820, height: 620 } };
const VIEW = { x: 240, y: 100, width: 800, height: 600 };
const shot = (n, clip) => page.screenshot({ path: `${out}/c${c}-${n}-${tag}.png`, clip, animations: "disabled" });
const preset = async (v, n = v) => { await h.view(v); await settle(page); await page.mouse.move(4, 740); await page.waitForTimeout(120); await shot(n, CROP[v]); };
// An attachment's own frame, from the live scene: X along the slot, Y slot height, -Z facial.
const frame = (f) => page.evaluate((f) => { const T = window.__T; let q = null; window.__bm3.scene.traverse((o) => { if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + f)) q = o; }); const e = q.matrixWorld.elements, u = (i) => { const n = Math.hypot(e[i], e[i + 1], e[i + 2]); return [e[i] / n, e[i + 1] / n, e[i + 2] / n]; }; return { x: u(0), y: u(4), z: u(8), slot: new T.Vector3(0, 0, -6).applyMatrix4(q.matrixWorld).toArray() }; }, String(f));
// Look at the middle of some attachments' slots from a world direction, or along one attachment's own axes.
const at = async (n, fdis, dir, dist) => { const F = []; for (const f of fdis) F.push((await frame(f)).slot); const t = [0, 1, 2].map((k) => F.reduce((a, q) => a + q[k], 0) / F.length), m = Math.hypot(...dir); await h.camera({ target: t, position: t.map((x, i) => x + dir[i] / m * dist) }); await settle(page); await shot(n, VIEW); };
const own = async (n, f, [a, b, d], dist) => { const F = await frame(f); const v = [0, 1, 2].map((k) => F.x[k] * a + F.y[k] * b - F.z[k] * d); const m = Math.hypot(...v); await h.camera({ target: F.slot, position: F.slot.map((x, i) => x + v[i] / m * dist), up: F.y }); await settle(page); await shot(n, VIEW); };
if (groups.includes("views")) { await h.open(c, base); for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) await preset(v); }
if (groups.includes("close")) {
  await h.open(c, base);
  await at("43-44", ["43", "44"], [-0.9, -0.15, 0.6], 16); await at("44-45", ["44", "45"], [-1, -0.2, 0.25], 16); await at("lower-front", ["41", "31"], [0, -0.25, 1], 20); await at("lower-front-below", ["41", "31"], [0, -1, 0.75], 20);
  await at("upper-front", ["11", "21"], [0, 0.15, 1], 20); await at("upper-right", ["13", "14"], [-0.8, 0.2, 0.7], 17); await at("upper-left", ["23", "24"], [0.8, 0.2, 0.7], 17);
  // Down into the slot from above its wings, where the wire meets the floor, and end on.
  for (const f of ["43", "13", "23", "44", "11"]) { await own(`slot-${f}`, f, [0.55, 0.55, 1], 7.5); await own(`end-${f}`, f, [1, 0.12, 0.18], 7); }
  for (const f of ["27", "16"]) { await own(`tube-${f}-a`, f, [1, 0.25, 0.75], 10); await own(`tube-${f}-b`, f, [-1, 0.25, 0.75], 10); }
  await h.bothWires("ss", RECT); for (const f of ["43", "13"]) { await own(`rect-slot-${f}`, f, [0.55, 0.55, 1], 7.5); await own(`rect-end-${f}`, f, [1, 0.12, 0.18], 7); }
}
if (groups.includes("combined")) {
  await h.open(c, base); await h.build(STRESS); for (const v of ["Front", "Right", "Left"]) await preset(v, "stress-" + v);
  await at("stress-43-44", ["43", "44"], [-0.9, -0.15, 0.6], 16);
  await h.open(c, base); for (const [a, b] of c === "1" ? [["21", "22"], ["22", "23"], ["11", "12"]] : [["12", "13"], ["43", "44"], ["44", "45"]]) { await h.coil(a[0] === "4" ? "lower" : "upper", a, b); await h.closeCoil(); const d = { 21: [0.25, 0.75, 0.8], 22: [0.55, 0.75, 0.7], 11: [-0.25, 0.75, 0.8], 12: [-0.55, 0.7, 0.7], 43: [-0.9, -0.15, 0.6], 44: [-1, -0.2, 0.25] }[a]; await at(`coil-${a}-${b}`, [a, b], d, 12); }
  await h.open(c, base); await h.lig("Both arches", "steel"); await h.closeLig(); await at("steel-21", ["21"], [0.2, 0.1, 1], 10); await at("steel-lower-right", ["43", "44"], [-0.9, -0.15, 0.6], 16);
  if (c === "0") { await h.open(c, base); await h.elastic("right", "class3"); await h.elasticPanel(); await page.waitForTimeout(500); await shot("blocked-panel", { x: 760, y: 0, width: 520, height: 300 }); await h.closeElastic(); await preset("Right", "blocked"); }
}
const g = await h.guard(), bad = relevant(logs); console.log(c, tag, groups.join(), `lost ${g.lost}, non-finite ${g.notFinite.length}`, bad.length ? "console: " + bad.join(" | ") : "console clean"); await browser.close();
