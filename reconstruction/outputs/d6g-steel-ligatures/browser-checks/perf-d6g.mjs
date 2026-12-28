// D6G performance against D6F: ready time, draw calls/triangles and frame
// pacing with ligatures off, 20 Pearl O-ties, 20 steel ligatures, and 20 steel
// with both wires .019 x .025 SS. Same method as D6E/D6F: rAF pacing during a
// scripted orbit drag, GL-counted draws. Against a D6F build only the off and
// O-tie states exist.
//   BM_BASE=http://localhost:5332 W=1280 H=800 DPR=1 node perf-d6g.mjs
import { start, helpers, BASE } from "./d6glib.mjs";

const width = Number(process.env.W || 1280), height = Number(process.env.H || 800), dpr = Number(process.env.DPR || 1);
const init = () => {
  const stats = { calls: 0, tris: 0 }; window.__bmStats = stats;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__p) {
      gl.__p = true;
      for (const name of ["drawElements", "drawArrays"]) {
        const o = gl[name];
        gl[name] = function (mode, a, b, ...r) { stats.calls += 1; if (mode === gl.TRIANGLES) stats.tris += (name === "drawElements" ? a : b) / 3; return o.call(this, mode, a, b, ...r); };
      }
    }
    return gl;
  };
};
const { browser, page } = await start({ width, height, dpr, instrument: false, init });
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
const heap = () => page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
const fmt = (s) => `${s.fps} fps (median ${s.median} ms, p95 ${s.p95} ms, max ${s.max} ms) | ${s.draws} draws, ${s.tris} tris`;
const settleFront = async () => { await h.closeLig(); await h.view("Front"); await page.waitForTimeout(700); };

const renderer = await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const e = gl.getExtension("WEBGL_debug_renderer_info"); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); });
console.log(`base ${BASE} | renderer ${renderer} | ${width}x${height} @${dpr}x | Chrome ${await browser.version()}`);
for (const c of ["0", "1"]) {
  const loads = []; for (let i = 0; i < 3; i++) loads.push(await h.open(c));
  await h.view("Front"); await page.waitForTimeout(700);
  const d6g = (await page.locator(".clinical-viewer__ties-trigger", { hasText: "Ligatures" }).count()) > 0;
  console.log(`case ${c} (${d6g ? "D6G" : "D6F"}): ready ${loads.join(", ")} ms | heap ${await heap()} MB`);
  console.log(`  idle  off            : ${fmt(await frameStats(3, false))}`);
  console.log(`  orbit off            : ${fmt(await frameStats(5, true))}`);
  await h.ties("Both arches", "Pearl"); await settleFront();
  console.log(`  idle  20 Pearl O-ties: ${fmt(await frameStats(3, false))}`);
  console.log(`  orbit 20 Pearl O-ties: ${fmt(await frameStats(5, true))} | heap ${await heap()} MB`);
  if (!d6g) continue;
  await h.lig("Both arches", "steel"); await settleFront();
  console.log(`  idle  20 steel       : ${fmt(await frameStats(3, false))}`);
  console.log(`  orbit 20 steel       : ${fmt(await frameStats(5, true))} | heap ${await heap()} MB`);
  await h.bothWires("ss", ".019 × .025"); await settleFront();
  console.log(`  orbit 20 steel + both .019x.025 SS: ${fmt(await frameStats(5, true))}`);
  console.log(`  idle  20 steel + both .019x.025 SS: ${fmt(await frameStats(3, false))}`);
}
await browser.close();
