// V1-02a matched chain pictures: the same states and cameras on any build.
//   node shots-chain.mjs <case> <base url> <tag> <out> <group,group>
// groups: front close oblique side rect spans combined
import fs from "node:fs";
import { start, helpers, relevant, settle, watchdog, STRESS, RECT } from "./v1lib.mjs";
const [c, base, tag, out, list = "front"] = process.argv.slice(2); const groups = list.split(","); fs.mkdirSync(out, { recursive: true });
const { browser, page, logs } = await start({ width: 1280, height: 800, dpr: 1.5, init: watchdog }); const h = helpers(page, out);
const VIEW = { x: 240, y: 100, width: 800, height: 600 }, CROP = { x: 240, y: 150, width: 800, height: 500 };
const shot = (n, clip = VIEW) => page.screenshot({ path: `${out}/c${c}-${n}-${tag}.png`, clip, animations: "disabled" });
const preset = async (v, n) => { await h.view(v); await settle(page); await page.mouse.move(4, 740); await page.waitForTimeout(80); await shot(n, CROP); };
const frame = (f) => page.evaluate((f) => { const T = window.__T; let q = null; window.__bm3.scene.traverse((o) => { if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + f)) q = o; }); const e = q.matrixWorld.elements, u = (i) => { const n = Math.hypot(e[i], e[i + 1], e[i + 2]); return [e[i] / n, e[i + 1] / n, e[i + 2] / n]; }; return { x: u(0), y: u(4), z: u(8), slot: new T.Vector3(0, 0, -6).applyMatrix4(q.matrixWorld).toArray() }; }, String(f));
const at = async (n, fdis, dir, dist) => { const F = []; for (const f of fdis) F.push((await frame(f)).slot); const t = [0, 1, 2].map((k) => F.reduce((a, q) => a + q[k], 0) / F.length), m = Math.hypot(...dir); await h.camera({ target: t, position: t.map((x, i) => x + dir[i] / m * dist) }); await settle(page); await shot(n); };
const own = async (n, f, [a, b, d], dist) => { const F = await frame(f); const v = [0, 1, 2].map((k) => F.x[k] * a + F.y[k] * b - F.z[k] * d); const m = Math.hypot(...v); await h.camera({ target: F.slot, position: F.slot.map((x, i) => x + v[i] / m * dist), up: F.y }); await settle(page); await shot(n); };
await h.open(c, base); await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain();
if (groups.includes("front")) { await preset("Front", "front"); await at("upper", ["11", "21"], [0, 0.1, 1], 24); await at("lower", ["41", "31"], [0, -0.15, 1], 24); }
if (groups.includes("close")) { await at("11-21", ["11", "21"], [0, 0.1, 1], 11); await at("41-31", ["41", "31"], [0.35, -0.3, 1], 8.5); await at("13-12", ["13", "12"], [-0.6, 0.1, 1], 9); }
if (groups.includes("oblique")) { await at("11-21-oblique", ["11", "21"], [-0.7, 0.35, 1], 10); await own("12-oblique", "12", [0.75, 0.3, 1], 8); await own("12-obliqueM", "12", [-0.75, 0.3, 1], 8); }
if (groups.includes("side")) { await own("12-side", "12", [1, 0.08, 0.12], 8); await own("21-side", "21", [-1, 0.08, 0.12], 8); await own("13-side", "13", [-1, 0.1, 0.3], 8); await own("12-top", "12", [0.05, 1, 0.35], 9); await preset("Right", "right"); await preset("Left", "left"); }
if (groups.includes("spans")) { await h.chain("upper", "15", "25", "Teal"); await h.chain("lower", "45", "35", "Purple"); await h.closeChain(); await preset("Front", "full-front"); await preset("Right", "full-right"); await preset("Left", "full-left"); }
if (groups.includes("rect")) { await h.bothWires("ss", RECT); await at("11-21-rect", ["11", "21"], [-0.45, 0.6, 1], 10); await preset("Front", "rect-front"); }
if (groups.includes("combined")) { await h.open(c, base); await h.build(STRESS); for (const b of ["original", "raised"]) { await h.bite(b); await page.waitForTimeout(500); for (const v of ["Front", "Right", "Left"]) await preset(v, `all-${v}-${b}`); } }
const g = await h.guard(), bad = relevant(logs); console.log(c, tag, list, `lost ${g.lost}, non-finite ${g.notFinite.length}`, bad.length ? "console: " + bad.slice(0, 3).join(" | ") : "console clean"); await browser.close();
