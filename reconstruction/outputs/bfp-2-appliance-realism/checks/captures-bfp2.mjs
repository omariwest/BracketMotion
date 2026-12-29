// BFP-2 matched captures: the same viewer states and exact cameras on BFP-1 and BFP-2.
//   node captures-bfp2.mjs <case> <base url> <tag> <out> <group...>   groups: chain elastic ties steel combined
import fs from "node:fs";
import { start, helpers, relevant, settle, watchdog, STRESS, RECT } from "./d6klib.mjs";
const [c, base, tag, out, ...groups] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const { browser, page, logs } = await start({ width: 1280, height: 800, dpr: 1.5, init: watchdog }); const h = helpers(page, out);
const ONLY = process.env.ONLY && new RegExp(process.env.ONLY), want = (n) => !ONLY || ONLY.test(n); const VIEW = { x: 240, y: 100, width: 800, height: 600 }, CROP = { x: 240, y: 150, width: 760, height: 470 };
const shot = (n, clip) => page.screenshot({ path: `${out}/c${c}-${n}-${tag}.png`, clip, animations: "disabled" });
const preset = async (v, n) => { if (!want(n)) return; await h.view(v); await settle(page); await page.mouse.move(4, 740); await page.waitForTimeout(80); await shot(n, CROP); };
const frame = (f) => page.evaluate((f) => { const T = window.__T; let q = null; window.__bm3.scene.traverse((o) => { if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + f)) q = o; }); const e = q.matrixWorld.elements, u = (i) => { const n = Math.hypot(e[i], e[i + 1], e[i + 2]); return [e[i] / n, e[i + 1] / n, e[i + 2] / n]; }; return { x: u(0), y: u(4), z: u(8), slot: new T.Vector3(0, 0, -6).applyMatrix4(q.matrixWorld).toArray() }; }, String(f));
const at = async (n, fdis, dir, dist) => { if (!want(n)) return; const F = []; for (const f of fdis) F.push((await frame(f)).slot); const t = [0, 1, 2].map((k) => F.reduce((a, q) => a + q[k], 0) / F.length), m = Math.hypot(...dir); await h.camera({ target: t, position: t.map((x, i) => x + dir[i] / m * dist) }); await settle(page); await shot(n, VIEW); };
const own = async (n, f, [a, b, d], dist) => { if (!want(n)) return; const F = await frame(f); const v = [0, 1, 2].map((k) => F.x[k] * a + F.y[k] * b - F.z[k] * d); const m = Math.hypot(...v); await h.camera({ target: F.slot, position: F.slot.map((x, i) => x + v[i] / m * dist), up: F.y }); await settle(page); await shot(n, VIEW); };
const hook = async (n, f, dir, dist, up) => { if (!want(n)) return; await h.look(f, dir, dist, up); await settle(page); await shot(n, VIEW); };
if (groups.includes("chain")) {
  await h.open(c, base); await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain();
  await preset("Front", "chain-front"); await at("chain-upper", ["11", "21"], [0, 0.1, 1], 24); await at("chain-lower", ["41", "31"], [0, -0.15, 1], 24);
  await at("chain-11-21", ["11", "21"], [0, 0.1, 1], 11); await at("chain-11-21-oblique", ["11", "21"], [-0.7, 0.35, 1], 10);
  await own("chain-12-oblique", "12", [0.75, 0.3, 1], 8); await own("chain-12-obliqueM", "12", [-0.75, 0.3, 1], 8); await at("chain-41-31", ["41", "31"], [0.35, -0.3, 1], 8.5); await at("chain-13-12", ["13", "12"], [-0.6, 0.1, 1], 9);
  await own("chain-crest-12", "12", [0.9, 0.2, 1], 4.5); await own("chain-crest-21", "21", [-0.9, 0.2, 1], 4.5); await own("chain-crest-43", "43", [0.9, 0.2, 1], 5);
  if (want("chain-11-21-rect")) await h.bothWires("ss", RECT); await at("chain-11-21-rect", ["11", "21"], [-0.45, 0.6, 1], 10);
}
if (groups.includes("elastic")) {
  await h.open(c, base); await h.elastic("right", "class2"); await h.elastic("left", "class2");
  await preset("Right", "el2-right"); await preset("Left", "el2-left");
  await at("el2-route-right", ["13", "46"], [-1, 0, 0.45], 24); await at("el2-route-left", ["23", "36"], [1, 0, 0.45], 24);
  for (const [f, s] of [["13", -1], ["23", 1]]) { await hook(`el2-${f}-a`, f, [s, 0.15, 0.8], 7); await hook(`el2-${f}-b`, f, [s * 0.4, 0.9, 1], 7); }
  for (const [f, s] of [["46", -1], ["36", 1]]) { await hook(`el2-${f}-a`, f, [s, 0, 0.3], 7); await hook(`el2-${f}-b`, f, [s, -1, 0.3], 7); await hook(`el2-${f}-c`, f, [s, 0.1, 1.6], 7); }
  if (groups.includes("class3")) { await h.elastic("right", "class3"); await h.elastic("left", "class3"); await preset("Right", "el3-right"); await preset("Left", "el3-left"); for (const [f, s] of [["33", 1], ["26", 1], ["16", -1], ["43", -1]]) await hook(`el3-${f}`, f, [s, 0.1, 0.6], 7.5); }
}
for (const [g, choice] of [["ties", "Pearl"], ["steel", "steel"]]) if (groups.includes(g)) {
  await h.open(c, base); await h.lig("Both arches", choice); await h.closeLig(); await preset("Front", `${g}-front`);
  for (const f of g === "ties" ? ["43", "45", "13", "11"] : ["21", "11", "13", "43"]) { await own(`${g}-${f}-a`, f, [0.75, 0.3, 1], 8); await own(`${g}-${f}-b`, f, [-0.75, 0.3, 1], 8); await own(`${g}-${f}-side`, f, [1, 0.08, 0.35], 8); }
}
if (groups.includes("combined")) { await h.open(c, base); await h.build(STRESS); for (const v of ["Front", "Right", "Left"]) await preset(v, "stress-" + v); }
const g = await h.guard(), bad = relevant(logs); console.log(c, tag, groups.join(), `lost ${g.lost}, non-finite ${g.notFinite.length}`, bad.length ? "console: " + bad.slice(0, 3).join(" | ") : "console clean"); await browser.close();


