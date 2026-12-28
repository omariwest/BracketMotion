// Functional checks of the live viewer, part B: tooth editing, loss and return of a clear path,
// coexistence with ligatures, chains and coil springs, case switching, and buffer stability.
//   node verify-b.mjs <edit|coexist0|coexist1|buffers> <outdir>
import fs from "node:fs";
import { start, helpers, relevant, selectTooth, findColour, dragFrom, ENDS } from "./d6jlib.mjs";
const [part, out = "vb"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const base = process.env.BM || "http://localhost:5340";
let bad = 0; const ok = (v, n, x = "") => { if (!v) bad++; console.log(v ? "PASS" : "FAIL", n, x); };
const init = () => {
  const s = { live: 0, uploads: 0, links: 0 }; window.__gl = s; const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { const gl = get.call(this, t, ...r); if (gl && t === "webgl2" && !gl.__w) { gl.__w = true; const w = (n, f) => { const o = gl[n]; gl[n] = function (...a) { f(); return o.apply(this, a); }; }; w("createBuffer", () => s.live++); w("deleteBuffer", () => s.live--); w("bufferData", () => s.uploads++); w("linkProgram", () => s.links++); } return gl; };
};
const { browser, page, logs } = await start({ width: 1280, height: 800, init }); const h = helpers(page, out);
const snap = () => page.evaluate(() => { const o = {}; window.__bm3.scene.traverse((m) => { const k = /^BM_(OTie|PowerChain|CoilSpring|InterarchElastic)_(.+)$/.exec(m.name); if (!k) return; const p = m.geometry.getAttribute("position"); let hash = 0; if (p) for (let i = 0; i < p.array.length; i += 7) hash = (hash * 31 + Math.round(p.array[i] * 1e4)) % 2147483647; let shown = m.visible; for (let q = m.parent; q; q = q.parent) if (!q.visible) shown = false; o[k[1] + " " + k[2]] = { shown, id: m.geometry.id, n: p ? p.count : 0, hash, mat: m.material.name }; }); return o; });
const R = "InterarchElastic right", L = "InterarchElastic left";
const others = (a, b) => Object.keys(a).filter((k) => !/Elastic/.test(k) && (a[k].hash !== b[k].hash || a[k].shown !== b[k].shown || a[k].mat !== b[k].mat));
const statuses = async () => { await h.elasticPanel(); await page.waitForTimeout(700); const t = await page.locator(".clinical-viewer__elastic-status").allTextContents(); return t; };
const crown = (f) => ({ 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" })[f[0]] + "-" + ({ 3: "canine", 4: "first-premolar", 5: "second-premolar", 6: "first-molar" })[f[1]];
// Harness-only shift of a crown object, as a tooth edit would make; null restores it.
const shift = (f, d) => page.evaluate(([n, d]) => { const t = window.__bm3.scene.getObjectByName(n); window.__p0 ||= {}; window.__p0[n] ||= t.position.clone(); t.position.copy(window.__p0[n]); if (d) t.position.add(new window.__T.Vector3(...d).applyMatrix4(t.parent.matrixWorld.clone().invert()).sub(new window.__T.Vector3().applyMatrix4(t.parent.matrixWorld.clone().invert()))); t.updateMatrixWorld(true); }, [crown(f), d]);
const facial = (f) => page.evaluate((f) => { let o; window.__bm3.scene.traverse((x) => { if (/^BM_Approved_/.test(x.name) && x.name.endsWith("_" + f)) o = x; }); const e = o.matrixWorld.elements, n = Math.hypot(e[8], e[9], e[10]); return [-e[8] / n, -e[9] / n, -e[10] / n]; }, f);
const wide = { x: 0, y: 0, width: 1280, height: 800 };

if (part === "edit") {
  await h.open("1", base); await h.elastic("right", "class2"); await h.elastic("left", "class3");
  for (const [f, side, view] of [["13", R, "Right"], ["46", R, "Right"], ["45", R, "Right"], ["26", L, "Left"], ["33", L, "Left"]]) {
    const other = side === R ? L : R; await h.view(view); const a = await snap(); await selectTooth(page, f);
    await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    const y = await findColour(page, "g > 200 && r < 60 && b < 60"); ok(!!y, `${f}: gizmo present with elastics on`); if (!y) continue;
    await dragFrom(page, y, 0, 14); const b = await snap();
    ok(b[side].id !== a[side].id && (f === "45" || b[side].hash !== a[side].hash) && b[other].id === a[other].id, `move ${f}: its side ${f === "45" ? "is planned again" : "follows"}, the other side is untouched`, `shown ${b[side].shown}`);
    await h.shot(`edit-move-${f}`, wide);
    await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(250);
    const z = await findColour(page, "(b > 200 && r < 60 && g < 90) || (g > 200 && r < 60 && b < 60)");
    if (z) { await dragFrom(page, z, 6, 22); const c = await snap(); ok(c[side].id !== b[side].id && c[other].id === a[other].id, `rotate ${f}: follows`, `shown ${c[side].shown}`); await h.shot(`edit-rotate-${f}`, wide); } else ok(false, `rotate ${f}: ring not found`);
    await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(500); const d = await snap();
    ok(d[side].hash === a[side].hash && d[side].shown, `Reset ${f}: the original elastic returns`); ok(!others(a, d).length, `Reset ${f}: every other appliance as before`, others(a, d).join()); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  }
  // Path lost and restored: in Case 0 the hook of 43 stands behind 44 until 43 is brought out.
  let a, b, t; { await h.open("0", base); await h.elastic("right", "class3"); await h.elastic("left", "class3"); await h.view("Right"); a = await snap(); t = await statuses(); console.log("   status", JSON.stringify(t));
  ok(!a[R].shown && a[L].shown && /16–43 · kept, not shown/.test(t[0]), "Case 0, 16–43: assignment kept, nothing drawn, explained"); await h.shot("edit-unavailable", wide); await h.closeElastic(); const n = await facial("43");
  await shift("43", n.map((x) => 2 * x)); await page.waitForTimeout(500); b = await snap(); t = await statuses(); ok(b[R].shown && b[L].id === a[L].id && /16–43 · shown/.test(t[0]), "43 brought out: the kept assignment is drawn, the left side untouched", t[0]); await h.closeElastic(); await h.shot("edit-available", wide);
  await shift("43", null); await page.waitForTimeout(500); let e = await snap(); t = await statuses(); ok(!e[R].shown && /kept, not shown/.test(t[0]) && (await h.choice("right", "class3").getAttribute("aria-checked")) === "true", "43 back: not drawn, the choice stays selected"); await h.closeElastic();
  await shift("43", n.map((x) => 2 * x)); await page.waitForTimeout(500); e = await snap(); ok(e[R].hash === b[R].hash && e[R].shown, "43 out again: the identical elastic"); }
  await h.open("1", base); await h.elastic("right", "class3"); await h.elastic("left", "class3"); a = await snap();
  // Endpoint and intervening tooth hidden.
  const see = (f, v) => page.evaluate(([n, v]) => { window.__bm3.scene.getObjectByName(n).visible = v; }, [crown(f), v]);
  await see("16", false); await page.waitForTimeout(300); b = await snap(); ok(!b[R].shown && b[L].shown, "16 hidden: no floating elastic, left kept"); await see("16", true); await page.waitForTimeout(400); b = await snap(); ok(b[R].shown && b[R].hash === a[R].hash, "16 shown: the identical elastic returns");
  // A click on the band goes to what lies behind it.
  await h.view("Right"); await page.waitForTimeout(700); const px = await page.evaluate(() => { const m = window.__bm3.scene.getObjectByName("BM_InterarchElastic_right"), p = m.geometry.getAttribute("position"); const v = new window.__T.Vector3().fromBufferAttribute(p, Math.floor(p.count * 0.22)).project(window.__bm3.camera); const c = document.querySelector(".clinical-viewer canvas").getBoundingClientRect(); return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height }; });
  await page.mouse.click(px.x, px.y); await page.waitForTimeout(400); console.log("INFO click on the band:", (await page.getByRole("button", { name: "Reset tooth", exact: true }).count()) ? "selects the tooth or attachment behind it" : "reaches the background"); await page.keyboard.press("Escape");
  await page.goto(`${base}/appliance-preview?case=0`); await page.waitForTimeout(100); await h.open("0", base); b = await snap(); ok(!b[R].shown && !b[L].shown && b[R].n === 0 && b[L].n === 0, "case switch: both sides Off");
}
if (part.startsWith("coexist")) {
  const c = part.slice(-1); await h.open(c, base);
  const set = async (cls) => { await h.elastic("right", cls, true); await h.elastic("left", cls); };
  const states = {
    "O-ties": async () => { await h.lig("Both arches", "Pearl"); await h.closeLig(); },
    steel: async () => { await h.lig("Both arches", "steel"); await h.closeLig(); },
    "chains 13–23, 43–33": async () => { await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain(); },
    "coils 13–14, 43–44": async () => { await h.removeChain("upper"); await h.removeChain("lower"); await h.closeChain(); await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil(); },
  };
  for (const [name, go] of Object.entries(states)) {
    await go(); const before = await snap();
    for (const cls of ["class2", "class3"]) { await set(cls); const s = await snap(); const want = !(c === "0" && cls === "class3"); ok(s[R].shown === want && s[L].shown, `case ${c}, ${name}, ${cls}: elastics as with no other appliance`, want ? "" : "(16–43 unavailable in Case 0)"); ok(!others(before, s).length, `case ${c}, ${name}, ${cls}: no other appliance changed`, others(before, s).join()); if (cls === "class2") for (const v of ["Right", "Left"]) { await h.view(v); await page.waitForTimeout(600); await h.shot(`co-${c}-${name.split(" ")[0]}-${v}`, wide); } }
    await set("off"); const e = await snap(); ok(!e[R].shown && !e[L].shown && !others(before, e).length, `case ${c}, ${name}: removed, everything else as before`);
  }
  // Chain against spring conflict handling with elastics on.
  await set("class2"); const a = await snap(); await h.chainEnds("upper", "13", "23"); await page.waitForTimeout(150); await h.closeChain(); await h.chain("upper", "15", "23", "Pink"); const over = await h.chainStatus(); await h.closeChain(); const b = await snap(); console.log("INFO chain 15–23 over the 13–14 spring:", over.trim(), "| spring shown", b["CoilSpring upper"].shown, "chain shown", b["PowerChain upper"].shown); ok(!(b["CoilSpring upper"].shown && b["PowerChain upper"].shown), `case ${c}: chain and spring never share an interval`); ok(b[L].hash === a[L].hash, `case ${c}: left elastic unchanged by that`);
  await h.removeCoil("upper"); await h.removeCoil("lower"); await h.closeCoil(); await h.removeChain("upper"); await h.closeChain(); await h.lig("Both arches", "steel"); await h.closeLig(); const s0 = await snap(); await h.chain("upper", "13", "23", "Pink"); await h.closeChain(); await h.removeChain("upper"); await h.closeChain(); const s1 = await snap(); ok(!others(s0, s1).length, `case ${c}: chain removed with elastics on, steel ligatures restored`, others(s0, s1).join()); ok(s1[L].shown && s1[R].shown, `case ${c}: elastics still on`);
}
if (part === "buffers") {
  await h.open("1", base); const mem = async () => { await page.evaluate(() => window.gc?.()); await page.waitForTimeout(200); return page.evaluate(() => ({ live: window.__gl.live, links: window.__gl.links, heap: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) })); };
  const cycle = async () => { for (const cls of ["class2", "class3", "off"]) { await h.elastic("right", cls, true); await h.elastic("left", cls, true); } };
  await cycle(); const a = await mem(); for (let i = 0; i < 4; i++) await cycle(); const m = await mem(); for (let i = 0; i < 4; i++) await cycle(); const b = await mem(); console.log("   after 1, 5, 9 cycles", JSON.stringify([a, m, b])); ok(b.live === a.live && m.live === a.live, "live GL buffers do not grow over repeated change and removal"); ok(b.links === a.links, "no further shader programs"); ok(b.heap < a.heap + 6, "heap steady");
  await h.elastic("right", "class2", true); await h.elastic("left", "class2"); await page.waitForTimeout(600); const f = (fn) => page.evaluate((n) => new Promise((r) => { const u = window.__gl.uploads; let k = 0; const t = () => (++k < n ? requestAnimationFrame(t) : r(window.__gl.uploads - u)); requestAnimationFrame(t); }), fn); ok((await f(60)) === 0, "idle: no geometry uploads"); const p = f(60); await h.orbit(200, 40); ok((await p) === 0, "orbit: no geometry uploads");
  await page.goto("about:blank");
}
ok(relevant(logs).length === 0, "console clean", JSON.stringify(relevant(logs).slice(0, 4))); console.log(part, bad ? bad + " FAILED" : "ALL PASS"); await browser.close();
