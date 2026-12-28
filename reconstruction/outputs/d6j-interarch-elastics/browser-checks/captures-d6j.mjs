// D6J evidence captures (genuine viewer screenshots, hardware WebGL):
//   BM_D6J=<D6J dev> BM_D6I=<D6I dev> node captures-d6j.mjs <out-dir> <b1|b2|b3|b4|b5|b6>
// Cameras are settled presets or exact poses about a hook or the middle of an elastic, so Board 1 repeats them on D6I.
import fs from "node:fs";
import { start, helpers, relevant, settle, selectTooth, findColour, dragFrom, ENDS } from "./d6jlib.mjs";
const [out, board] = process.argv.slice(2); const D6J = process.env.BM_D6J || "http://localhost:5340", D6I = process.env.BM_D6I || "http://localhost:5341"; fs.mkdirSync(out, { recursive: true });
async function session({ width = 1000, height = 760, dpr = 1.5 } = {}, body) {
  const { browser, page, logs } = await start({ width, height, dpr }); const h = helpers(page, out);
  const p = { page, h, async preset(n) { await h.view(n); await settle(page); }, async shot(name, clip = { x: 0, y: 62, width, height: height - 88 }) { await page.screenshot({ path: `${out}/${name}.png`, clip, animations: "disabled" }); },
    // Middle of the assigned side's two hooks (independent of whether an elastic is drawn).
    async mid(side, cls) { return page.evaluate((ends) => { const a = ends.map((f) => { let o; window.__bm3.scene.traverse((x) => { if (/^BM_Approved_/.test(x.name) && x.name.endsWith("_" + f)) o = x; }); return new window.__T.Vector3().setFromMatrixPosition(o.matrixWorld); }); return a[0].add(a[1]).multiplyScalar(0.5).toArray(); }, ENDS[side][cls]); } };
  try { await body(p); } finally { const bad = relevant(logs); console.log(board, bad.length ? "console: " + bad.join(" | ") : "console clean"); await browser.close(); }
}
const CROP = { Front: { x: 190, y: 180, width: 620, height: 400 }, Right: { x: 130, y: 180, width: 680, height: 400 }, Left: { x: 190, y: 180, width: 680, height: 400 } };
const NEAR = { Front: { x: 140, y: 270, width: 720, height: 250 }, Right: { x: 190, y: 250, width: 590, height: 280 }, Left: { x: 220, y: 250, width: 590, height: 280 } };
const sx = (side) => (side === "right" ? -1 : 1);
const both = async (h, r, l) => { await h.elastic("right", r, true); await h.elastic("left", l); };

if (board === "b1") for (const [tag, base] of [["d6i", D6I], ["d6j", D6J]]) await session({}, async (s) => { for (const c of ["1", "0"]) { await s.h.open(c, base);
  for (const st of tag === "d6i" ? ["off"] : ["off", "on"]) { if (st === "on") await both(s.h, "class2", "class2"); for (const v of ["Front", "Right", "Left"]) { await s.preset(v); await s.shot(`b1-c${c}-${v}-${tag}-${st}`, CROP[v]); }
    await s.h.look(await s.mid("right", "class2"), [-1, 0.12, 0.8], 31); await settle(s.page); await s.shot(`b1-c${c}-oblique-${tag}-${st}`); } } });

const anatomy = async (cls, pre) => { await session({}, async (s) => { for (const c of ["1", "0"]) { await s.h.open(c, D6J); for (const side of ["right", "left"]) { if (c === "0" && side === "right" && cls === "class3") continue; await s.h.elastic(side, cls); const [can, mol] = ENDS[side][cls], x = sx(side), k = `${pre}-c${c}-${side}`; const mid = await s.mid(side, cls);
    const cam = async (n, t, d, r) => { await s.h.look(t, d, r); await settle(s.page); await s.shot(`${k}-${n}`); };
    await cam("full", mid, [x, 0.05, 0.75], 33); if (c === "1") { await cam("full-front", mid, [x * 0.45, 0.1, 1], 33); await cam("full-below", mid, [x * 0.8, -0.9, 0.7], 33); await cam("runs", mid, [x, 0.1, 0.75], 9); }
    const g = can[0] < "3" ? 1 : -1; await cam("canine", can, [x, 0.05 * g, 0.8], 3.8); await cam("canine-oblique", can, [x * 0.35, 0.8 * g, 0.9], 3.8);
    await cam("molar", mol, [x, 0.05, 0.75], 4.2); await cam("molar-oblique", mol, [x * 0.35, 0.75 * -g, 0.95], 4.2); if (c === "1") { await cam("canine-distal", can, [x * 0.9, 0.2 * g, -0.5], 3.8); await cam("molar-mesial", mol, [x * 0.35, 0, 1], 4.2); }
    await s.h.elastic(side, "off"); } } }); };
if (board === "b2") await anatomy("class2", "b2"); if (board === "b3") await anatomy("class3", "b3");

if (board === "b4") await session({ dpr: 2 }, async (s) => { for (const c of ["1", "0"]) { await s.h.open(c, D6J); for (const [r, l] of [["class2", "off"], ["off", "class2"], ["class3", "off"], ["off", "class3"], ["class2", "class2"], ["class3", "class3"], ["class2", "class3"], ["class3", "class2"]]) { if (c === "0" && (r === "off" || l === "off") && r !== "class3") continue; await both(s.h, r, l); const k = `b4-c${c}-${r}-${l}`; await s.preset("Front"); await s.shot(k + "-Front", NEAR.Front); if (r !== "off") { await s.preset("Right"); await s.shot(k + "-Right", NEAR.Right); } if (l !== "off") { await s.preset("Left"); await s.shot(k + "-Left", NEAR.Left); } } } });

if (board === "b5") await session({}, async (s) => { for (const c of ["1", "0"]) { await s.h.open(c, D6J); const h = s.h;
  const steps = [["ties", async () => { await h.lig("Both arches", "Blue"); await h.closeLig(); }], ["steel", async () => { await h.lig("Both arches", null); await h.lig("Both arches", "steel"); await h.closeLig(); }], ["chains", async () => { await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain(); }], ["coils", async () => { await h.removeChain("upper"); await h.removeChain("lower"); await h.closeChain(); await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil(); }]];
  for (const [n, go] of steps) { await go(); for (const cls of ["class2", "class3"]) { await both(h, cls, cls); const side = c === "0" && cls === "class3" ? "left" : "right"; const x = sx(side), [can, mol] = ENDS[side][cls]; const mid = await s.mid(side, cls); const k = `b5-c${c}-${n}-${cls}`; await h.look(mid, [x, 0.05, 0.8], 33); await settle(s.page); await s.shot(k + "-full"); await h.look(can, [x * 0.8, 0.1, 1], 6); await settle(s.page); await s.shot(k + "-canine"); if (n === "ties" || n === "coils") { await h.look(mid, [x, 0.4, 0.8], 11); await settle(s.page); await s.shot(k + "-mid"); } } }
  if (c === "0") { await h.look("43", [-1, 0.05, 0.6], 7); await settle(s.page); await s.shot("b5-c0-43-behind-44-buccal"); await h.look("43", [-0.5, -0.9, 0.5], 7); await settle(s.page); await s.shot("b5-c0-43-behind-44-below"); await h.layer("Gums", false); await h.look("43", [-0.7, 1, 0.5], 9); await settle(s.page); await s.shot("b5-c0-43-behind-44-above"); await h.layer("Gums", true); } } });

if (board === "b6") { const full = { x: 0, y: 0, width: 1280, height: 800 }, top = { x: 760, y: 0, width: 520, height: 330 };
  const near = { x: 300, y: 200, width: 690, height: 340 };
  await session({ width: 1280, height: 800, dpr: 2 }, async (s) => { const { h, page } = s; await h.open("1", D6J); await s.preset("Right"); await s.shot("b6-toolbar", { x: 480, y: 0, width: 800, height: 60 });
    await h.elasticPanel(); await page.waitForTimeout(500); await s.shot("b6-panel-off", top); await h.elastic("right", "class2", true); await page.waitForTimeout(300); await s.shot("b6-panel-right2", top); await h.elastic("left", "class3", true); await page.waitForTimeout(300); await s.shot("b6-panel-both", top); await s.shot("b6-full-open", full); await s.shot("b6-both", near);
    await h.elastic("right", "class3", true); await page.waitForTimeout(300); await s.shot("b6-panel-replaced", top); await s.shot("b6-replaced", near); await h.elastic("right", "off", true); await page.waitForTimeout(300); await s.shot("b6-panel-removed", top); await h.closeElastic(); await s.shot("b6-removed", near);
    await h.elastic("right", "class2"); await s.shot("b6-edit-before", near); await selectTooth(page, "13"); await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    const g = await findColour(page, "g > 200 && r < 60 && b < 60"); if (!g) throw new Error("gizmo"); await dragFrom(page, g, 0, 26); await s.shot("b6-edit-move", near); await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
    const r = await findColour(page, "g > 200 && r < 60 && b < 60"); if (!r) throw new Error("ring"); await dragFrom(page, r, 30, 8); await s.shot("b6-edit-rotate", near); await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600); await s.shot("b6-edit-reset", near); await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    await h.layer("Brackets", false); await s.shot("b6-no-brackets", near); await h.layer("Brackets", true); await h.layer("Wire", false); await s.shot("b6-no-wire", near); await h.layer("Wire", true); await s.preset("Upper"); await h.elasticPanel(); await page.waitForTimeout(400); await s.shot("b6-upper", full); await h.closeElastic(); await s.preset("Lower"); await s.shot("b6-lower", full); await s.preset("Front"); await s.shot("b6-restored", near);
    await h.open("0", D6J); await h.elastic("right", "class3", true); await page.waitForTimeout(700); await s.shot("b6-c0-status", top); });
  for (const [w, hh] of [[390, 844], [768, 1024]]) await session({ width: w, height: hh, dpr: 2 }, async (s) => { await s.h.open("1", D6J); await s.h.view("Right"); await s.h.elastic("right", "class2", true); await s.h.elastic("left", "class3", true); await s.page.waitForTimeout(400); const f = { x: 0, y: 0, width: w, height: hh }; await s.shot(`b6-narrow-${w}-panel`, f); await s.h.closeElastic(); await s.page.waitForTimeout(300); await s.shot(`b6-narrow-${w}`, f); }); }
console.log(board, "done");
