// What one tooth-edit step costs with each appliance applied, and which functions the time goes to.
//   node drag-cost.mjs <case> <base> [tooth] [only]   (dev server, so function names are readable)
import { start, helpers, settle, findColour, STRESS } from "./d6klib.mjs";
const [c = "1", base = "http://localhost:5350", tooth = "14", only] = process.argv.slice(2);
const T = STRESS.ties, sets = {
  nothing: {}, "ligatures": { ties: T }, "chains": { chain: STRESS.chain }, "springs": { coil: STRESS.coil }, "elastics": { elastic: STRESS.elastic },
  "ligatures+chains": { ties: T, chain: STRESS.chain }, "chains+elastics": { chain: STRESS.chain, elastic: STRESS.elastic }, "springs+elastics": { coil: STRESS.coil, elastic: STRESS.elastic },
  "all but elastics": { ...STRESS, elastic: undefined }, "all, round .016": { ...STRESS, wires: undefined }, "all (demanding)": STRESS };
const { browser, page } = await start({ width: 1280, height: 800, dpr: 1 }); const h = helpers(page); const cdp = await page.context().newCDPSession(page); await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
for (const [name, set] of Object.entries(sets)) { if (only && !name.includes(only)) continue;
  await h.open(c, base); await h.build(set); await h.deselect(); await h.pick(tooth); await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(300); const g = await findColour(page, "g > 200 && r < 60 && b < 60"); if (!g) { console.log(name, "no gizmo"); continue; }
  await page.mouse.move(g.x, g.y); await page.mouse.down();
  await page.evaluate(() => { const t = (window.__t = []); let last = performance.now(); window.__run = true; const f = (n) => { t.push(n - last); last = n; if (window.__run) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await cdp.send("Profiler.start"); const N = 40; for (let i = 0; i < N; i++) { await page.mouse.move(g.x, g.y + Math.sin(i / 6) * 14); await page.waitForTimeout(16); }
  const { profile } = await cdp.send("Profiler.stop"); const t = await page.evaluate(() => { window.__run = false; return window.__t.slice(2); }); await page.mouse.up();
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map(); for (const n of profile.nodes) for (const k of n.children || []) parent.set(k, n.id);
  const self = {}, total = {}; profile.samples.forEach((id, i) => { const dt = profile.timeDeltas[i] / 1000; const top = byId.get(id).callFrame.functionName || "(anon)"; self[top] = (self[top] || 0) + dt; const seen = new Set(); for (let q = id; q; q = parent.get(q)) { const fn = byId.get(q).callFrame.functionName; if (fn && !seen.has(fn)) { seen.add(fn); total[fn] = (total[fn] || 0) + dt; } } });
  const pick = ["planInterarchElastic", "buildInterarchElasticGeometry", "surfacePoints", "crownFacialSurface", "buildPowerChainGeometry", "buildPowerChainModule", "planCoilSpring", "buildCoilSpringGeometry", "buildOTieGeometry", "buildSteelLigatureGeometry", "buildArchwireGeometry", "findOTieWireCrossings", "archwireCurve", "(garbage collector)"];
  const s = t.slice().sort((a, b) => a - b); console.log(`\n${name.padEnd(18)} drag ${tooth}: ${(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1)} fps, longest ${s.at(-1).toFixed(0)} ms, p90 ${s[Math.floor(s.length * .9)].toFixed(0)} ms, ${N} pointer steps`);
  console.log("  total ms: " + pick.map((k) => [k, total[k] || 0]).filter(([, v]) => v > 8).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", "));
  console.log("  self ms:  " + Object.entries(self).filter(([k]) => !/idle|program/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", "));
  if (process.env.LINES) { const L = {}; const per = {}; for (const n of profile.nodes) for (const k of n.positionTicks || []) { const f = n.callFrame; if (/ClinicalViewer|interarch|coilSpr|powerCh/.test(f.url)) { const key = f.url.split("/").pop().split("?")[0] + ":" + k.line + " " + f.functionName; L[key] = (L[key] || 0) + k.ticks; } } console.log(Object.entries(L).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => "    " + v + " ticks " + k).join("\n")); } }
await browser.close();
