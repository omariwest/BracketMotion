// Reproducer: does editing a tooth on one side re-plan the elastic of the other side?
// Counts how often each elastic mesh gets a new geometry during one drag, and whether its shape changed at all.
//   node replan-d6k.mjs <case> <base>
import { start, helpers, relevant, findColour, watchdog, STRESS } from "./d6klib.mjs";
const [c = "1", base = "http://localhost:5350"] = process.argv.slice(2);
const { browser, page, logs } = await start({ width: 1280, height: 800, dpr: 1, init: watchdog }); const h = helpers(page); let fails = 0;
const say = (ok, t) => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", `case ${c} · ${t}`); };
const track = async (on) => page.evaluate((on) => { if (!on) { window.__tr = false; return window.__cnt; } const cnt = (window.__cnt = {}); window.__tr = true; const last = {}; const hash = (g) => { const p = g.getAttribute("position"); if (!p) return 0; let x = 0; for (let i = 0; i < p.array.length; i++) x = (x * 31 + Math.round(p.array[i] * 1e5)) | 0; return x; };
  const f = () => { for (const s of ["right", "left"]) { const m = window.__bm3.scene.getObjectByName("BM_InterarchElastic_" + s), g = m.geometry; if (last[s] && last[s].id !== g.id) { cnt[s] ||= { rebuilt: 0, changed: 0 }; cnt[s].rebuilt++; const n = hash(g); if (n !== last[s].h) cnt[s].changed++; last[s] = { id: g.id, h: n }; } else if (!last[s]) last[s] = { id: g.id, h: hash(g) }; cnt[s] ||= { rebuilt: 0, changed: 0 }; } if (window.__tr) requestAnimationFrame(f); }; f(); }, on);
const E = STRESS.elastic, sets = [["elastics only", { elastic: E }], ["+ upper chain 13–23", { elastic: E, chain: { upper: STRESS.chain.upper } }], ["+ upper spring 13–14", { elastic: E, coil: { upper: ["13", "14"] } }], ["demanding", { ...STRESS, ties: [["Upper", "Blue"], ["Lower", "steel"]] }]];
for (const [name, set] of sets) { await h.open(c, base); await h.watch(); await h.build(set);
  for (const tooth of name === "demanding" ? ["14", "24", "34"] : ["14"]) { await h.deselect(); await h.pick(tooth); await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250); const g = await findColour(page, "g > 200 && r < 60 && b < 60"); if (!g) { say(false, name + ": gizmo not found"); continue; }
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await track(true); for (let i = 1; i <= 24; i++) { await page.mouse.move(g.x, g.y + Math.sin(i / 4) * 12); await page.waitForTimeout(30); } await page.waitForTimeout(200); const n = await track(false); await page.mouse.up();
    const own = tooth[0] === "1" || tooth[0] === "4" ? "right" : "left", other = own === "right" ? "left" : "right";
    say(n[other].rebuilt === 0 && n[own].rebuilt > 0, `${name}, dragging ${tooth}: ${own} elastic rebuilt ${n[own].rebuilt}×; ${other} elastic rebuilt ${n[other].rebuilt}× (shape actually changed ${n[other].changed}×)`); await h.reset(); } }
const g = await h.guard(); say(!g.blank && !g.lost && !g.glErrors && !g.notFinite.length && !relevant(logs).length, `no blank frame, lost context, GL error, bad vertex or console message (${g.drawn} frames read back)`);
console.log(fails ? `${fails} FAILED` : "all passed"); await browser.close();
