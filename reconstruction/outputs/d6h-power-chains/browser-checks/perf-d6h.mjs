// D6H performance against D6G: ready time, draw calls/triangles and frame
// pacing (rAF during a scripted orbit drag, GL-counted draws) with no chain,
// one anterior chain, both full arches, and a mixed arrangement; the longest
// frame when a chain is applied; heap and live GL buffers over repeated
// apply/recolour/remove cycles. Against a D6G build only the off and ligature
// states exist.
//   BM_BASE=<production preview> W=1280 H=800 DPR=1 node perf-d6h.mjs
import { start, helpers, BASE, findColour } from "./d6hlib.mjs";

const width = Number(process.env.W || 1280), height = Number(process.env.H || 800), dpr = Number(process.env.DPR || 1);
const init = () => {
  const stats = { calls: 0, tris: 0, live: 0, uploads: 0 }; window.__bmStats = stats;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__p) {
      gl.__p = true;
      for (const name of ["drawElements", "drawArrays"]) {
        const o = gl[name];
        gl[name] = function (mode, a, b, ...r) { stats.calls += 1; if (mode === gl.TRIANGLES) stats.tris += (name === "drawElements" ? a : b) / 3; return o.call(this, mode, a, b, ...r); };
      }
      const wrap = (name, fn) => { const o = gl[name]; gl[name] = function (...a) { fn(); return o.apply(this, a); }; };
      wrap("createBuffer", () => { stats.live += 1; });
      wrap("deleteBuffer", () => { stats.live -= 1; });
      wrap("bufferData", () => { stats.uploads += 1; });
    }
    return gl;
  };
};
const { browser, page } = await start({ width, height, dpr, instrument: false, init });
page.setDefaultTimeout(30000);
const h = helpers(page);

async function frameStats(seconds, orbit) {
  await page.evaluate(() => { window.__bmStats.calls = 0; window.__bmStats.tris = 0; });
  const box = await h.box();
  const done = page.evaluate((ms) => new Promise((resolve) => {
    const times = []; let last = performance.now(); const end = last + ms;
    const tick = (now) => { times.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else resolve({ times, calls: window.__bmStats.calls, tris: window.__bmStats.tris }); };
    requestAnimationFrame(tick);
  }), seconds * 1000);
  if (orbit) {
    const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.6;
    await page.mouse.move(cx, cy); await page.mouse.down();
    for (let i = 0; i < seconds * 18; i += 1) { await page.mouse.move(cx + Math.sin(i / 20) * 220, cy + Math.cos(i / 27) * 60); await page.waitForTimeout(33); }
    await page.mouse.up();
  }
  const r = await done; const t = r.times.slice(2).sort((a, b) => a - b); const n = t.length;
  const pct = (q) => t[Math.min(n - 1, Math.floor(n * q))];
  return { fps: +(1000 / (t.reduce((s, x) => s + x, 0) / n)).toFixed(1), median: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), max: +t[n - 1].toFixed(1),
    draws: Math.round(r.calls / r.times.length), tris: Math.round(r.tris / r.times.length) };
}
// Frame pacing while tooth 11 is dragged back and forth on the translate
// gizmo's X handle (every frame is a pose change), then Reset.
// The production preview has no scene hooks: tooth 11's Front-view crown
// point was read once from the instrumented dev server (tooth11-point.mjs).
const TOOTH_11 = { "0": { x: 574, y: 335 }, "1": { x: 587, y: 319 } };
let currentCase = "0";
async function dragStats(seconds) {
  if (width !== 1280 || height !== 800) return "not measured (crown point recorded at 1280×800 only)";
  await settleFront(); await page.waitForTimeout(400);
  await page.mouse.click(TOOTH_11[currentCase].x, TOOTH_11[currentCase].y); await page.waitForTimeout(450);
  await page.getByRole("button", { name: "Move", exact: true }).click({ timeout: 5000 }); await page.waitForTimeout(300);
  const red = await findColour(page, "r > 200 && g < 60 && b < 60");
  if (!red) throw new Error("translate gizmo not found");
  await page.evaluate(() => { window.__bmStats.calls = 0; window.__bmStats.tris = 0; window.__bmStats.uploads = 0; });
  const done = page.evaluate((ms) => new Promise((resolve) => {
    const times = []; let last = performance.now(); const end = last + ms;
    const tick = (now) => { times.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else resolve({ times, uploads: window.__bmStats.uploads }); };
    requestAnimationFrame(tick);
  }), seconds * 1000);
  await page.mouse.move(red.x, red.y); await page.mouse.down();
  for (let i = 0; i < seconds * 30; i += 1) { await page.mouse.move(red.x + Math.sin(i / 6) * 30, red.y); await page.waitForTimeout(16); }
  await page.mouse.up();
  const r = await done; const t = r.times.slice(2).sort((a, b) => a - b); const n = t.length;
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(400);
  await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
  return `${(1000 / (t.reduce((s, x) => s + x, 0) / n)).toFixed(1)} fps (median ${t[Math.floor(n * 0.5)].toFixed(1)} ms, p95 ${t[Math.floor(n * 0.95)].toFixed(1)} ms, max ${t[n - 1].toFixed(1)} ms) | ${(r.uploads / r.times.length).toFixed(1)} buffer uploads/frame`;
}
// The longest frame while a chain is applied (the one that builds it).
async function applyCost(action) {
  const watch = page.evaluate(() => new Promise((resolve) => {
    let last = performance.now(); let worst = 0; const end = last + 1500;
    const tick = (now) => { worst = Math.max(worst, now - last); last = now; if (now < end) requestAnimationFrame(tick); else resolve(+worst.toFixed(1)); };
    requestAnimationFrame(tick);
  }));
  await action();
  return watch;
}
const heap = async () => { await page.evaluate(() => window.gc?.()); return page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1)); };
const live = () => page.evaluate(() => window.__bmStats.live);
const fmt = (s) => `${s.fps} fps (median ${s.median} ms, p95 ${s.p95} ms, max ${s.max} ms) | ${s.draws} draws, ${s.tris} tris`;
const settleFront = async () => { await h.closeLig(); await h.closeChain(); await h.view("Front"); await page.waitForTimeout(700); };
// Apply one chain with the panel already set up: choose ends and colour, then time only the Apply click.
async function timedChain(arch, a, b, colour) {
  await h.chainEnds(arch, a, b); await h.chainColour(colour);
  const apply = page.locator(".clinical-viewer__chain-apply");
  return applyCost(async () => { await apply.click(); });
}

const renderer = await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const e = gl.getExtension("WEBGL_debug_renderer_info"); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); });
console.log(`base ${BASE} | renderer ${renderer} | ${width}x${height} @${dpr}x | Chrome ${await browser.version()}`);
for (const c of ["0", "1"]) {
  currentCase = c;
  const loads = []; for (let i = 0; i < 3; i++) loads.push(await h.open(c));
  await h.view("Front"); await page.waitForTimeout(700);
  const d6h = (await page.locator(".clinical-viewer__chain-trigger").count()) > 0;
  console.log(`case ${c} (${d6h ? "D6H" : "D6G"}): ready ${loads.join(", ")} ms | heap ${await heap()} MB | live GL buffers ${await live()}`);
  console.log(`  idle  off                     : ${fmt(await frameStats(3, false))}`);
  console.log(`  orbit off                     : ${fmt(await frameStats(5, true))}`);
  console.log(`  drag 11 off                   : ${await dragStats(4)}`);
  if (d6h) {
    const one = await timedChain("upper", "13", "23", "Purple"); await settleFront();
    console.log(`  apply 13–23 (6 modules): longest frame ${one} ms`);
    console.log(`  idle  one anterior chain      : ${fmt(await frameStats(3, false))}`);
    console.log(`  orbit one anterior chain      : ${fmt(await frameStats(5, true))}`);
    const up = await timedChain("upper", "15", "25", "Pink");
    const low = await timedChain("lower", "45", "35", "Pink"); await settleFront();
    console.log(`  apply 15–25 / 45–35 (10 modules each): longest frame ${up} / ${low} ms`);
    console.log(`  idle  both full arches        : ${fmt(await frameStats(3, false))}`);
    console.log(`  orbit both full arches        : ${fmt(await frameStats(5, true))} | heap ${await heap()} MB`);
    console.log(`  drag 11 in a full upper chain : ${await dragStats(4)}`);
    const recolour = await applyCost(async () => { await h.chain("upper", null, null, "Teal"); }); await settleFront();
    console.log(`  recolour 15–25 Pink -> Teal: longest frame ${recolour} ms`);
    // Mixed: ligatures on every bracket (chains removed first: a full-arch
    // chain covers every bracket), then chains over part of each arch.
    await h.removeChain("upper"); await h.removeChain("lower");
    await h.lig("Both arches", "Blue"); await h.lig("Lower", "steel");
    await h.chain("upper", "12", "22", "Purple"); await h.chain("lower", "43", "33", "Pink"); await settleFront();
    console.log(`  idle  mixed (14 ligatures + 2 chains): ${fmt(await frameStats(3, false))}`);
    console.log(`  orbit mixed (14 ligatures + 2 chains): ${fmt(await frameStats(5, true))}`);
    await h.bothWires("ss", ".019 × .025"); await settleFront();
    console.log(`  orbit mixed + both .019x.025 SS     : ${fmt(await frameStats(5, true))}`);
    // Repeated cycles.
    await h.lig("Both arches", null); await h.removeChain("upper"); await h.removeChain("lower"); await h.bothWires("niti", ".016"); await settleFront();
    const heap0 = await heap(); const live0 = await live();
    for (let i = 0; i < 10; i++) {
      await h.chain("upper", "15", "25", i % 2 ? "Black" : "Teal"); await h.chain("lower", "45", "35", "Red");
      await h.chain("upper", "13", "23", null); await h.removeChain("upper"); await h.removeChain("lower");
    }
    await settleFront(); await page.waitForTimeout(500);
    console.log(`  10 apply -> recolour -> shorten -> remove cycles, both arches: heap ${heap0} -> ${await heap()} MB, live GL buffers ${live0} -> ${await live()}`);
    console.log(`  idle  off after cycles        : ${fmt(await frameStats(3, false))}`);
  } else {
    await h.lig("Both arches", "Blue"); await h.lig("Lower", "steel"); await settleFront();
    console.log(`  idle  20 ligatures (blue/steel): ${fmt(await frameStats(3, false))}`);
    console.log(`  orbit 20 ligatures (blue/steel): ${fmt(await frameStats(5, true))}`);
  }
}
await browser.close();
