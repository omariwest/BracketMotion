// D6E variant of D6D-4 perf.mjs: adds rectangular-wire orbit/idle rows when the wire popover exists.
// Load time, draw calls/triangles and frame pacing during orbit, gums on vs off.
import { launch, openPreview, setLayer, BASE } from "./lib.mjs";

const width = Number(process.env.W || 1280), height = Number(process.env.H || 800);
const dpr = Number(process.env.DPR || 1);
const { browser, context, page } = await launch({ width, height });
if (dpr !== 1) {
  await browser.close();
}
const run = dpr === 1 ? { browser, context, page } : await (async () => {
  const { chromium } = await import("playwright-core");
  const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers: "block" });
  const p = await c.newPage(); p.setDefaultTimeout(120000); p.setDefaultNavigationTimeout(120000);
  return { browser: b, context: c, page: p };
})();

await run.context.addInitScript(() => {
  const stats = { calls: 0, tris: 0, frames: [] };
  window.__bmStats = stats;
  const wrap = (gl) => {
    if (gl.__bmWrapped) return gl;
    gl.__bmWrapped = true;
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
      const original = gl[name];
      if (!original) continue;
      gl[name] = function (mode, a, b, c, d) {
        stats.calls += 1;
        const count = name.startsWith("drawElements") ? a : b;
        if (mode === gl.TRIANGLES) stats.tris += count / 3;
        return original.call(this, mode, a, b, c, d);
      };
    }
    return gl;
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    return gl && (type === "webgl2" || type === "webgl") ? wrap(gl) : gl;
  };
});

async function frameStats(p, seconds, orbit) {
  await p.evaluate(() => { window.__bmStats.calls = 0; window.__bmStats.tris = 0; });
  const box = await p.locator(".clinical-viewer canvas").boundingBox();
  const start = p.evaluate((ms) => new Promise((resolve) => {
    const times = []; let last = performance.now(); const end = last + ms;
    const tick = (now) => { times.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else resolve({ times, calls: window.__bmStats.calls, tris: window.__bmStats.tris }); };
    requestAnimationFrame(tick);
  }), seconds * 1000);
  if (orbit) {
    const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.6;
    await p.mouse.move(cx, cy); await p.mouse.down();
    const steps = seconds * 18;
    for (let i = 0; i < steps; i += 1) {
      await p.mouse.move(cx + Math.sin(i / 20) * 220, cy + Math.cos(i / 27) * 60);
      await p.waitForTimeout(33);
    }
    await p.mouse.up();
  }
  const result = await start; const times = result.times.slice(2).sort((a, b) => a - b);
  const { calls, tris } = result;
  const frames = times.length; const allFrames = result.times.length;
  const pct = (q) => times[Math.min(frames - 1, Math.floor(frames * q))];
  return { fps: +(1000 / (times.reduce((s, t) => s + t, 0) / frames)).toFixed(1), median: +pct(0.5).toFixed(1),
    p95: +pct(0.95).toFixed(1), max: +times[frames - 1].toFixed(1),
    callsPerFrame: Math.round(calls / allFrames), trisPerFrame: Math.round(tris / allFrames) };
}

const p = run.page;
const renderer = await p.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
});
console.log(`renderer: ${renderer} | viewport ${width}x${height} @${dpr}x | ${await run.browser.version()}`);
for (const caseId of ["0", "1"]) {
  const loads = [];
  for (let i = 0; i < 3; i += 1) loads.push(await openPreview(p, caseId));
  const resources = await p.evaluate(() => performance.getEntriesByType("resource")
    .filter((r) => r.name.includes("/appliance-preview/") || r.name.includes("/appliances/"))
    .map((r) => ({ name: r.name.split("/").pop(), kb: Math.round((r.encodedBodySize || r.transferSize) / 1024), ms: Math.round(r.duration) })));
  await p.route("**/*.gingiva-*.glb", (route) => route.abort());
  const noGums = [];
  for (let i = 0; i < 3; i += 1) noGums.push(await openPreview(p, caseId));
  await p.unrouteAll({ behavior: "ignoreErrors" });
  await openPreview(p, caseId);
  console.log(`case ${caseId} ready ms with tissue: ${loads.join(", ")} | tissue requests blocked: ${noGums.join(", ")}`);
  console.log("  resources:", resources.map((r) => `${r.name} ${r.kb}kB ${r.ms}ms`).join("; "));
  console.log("  idle  gums on :", JSON.stringify(await frameStats(p, 3, false)));
  console.log("  orbit gums on :", JSON.stringify(await frameStats(p, 5, true)));
  if (await p.locator(".clinical-viewer__wire-trigger").count()) {
    // D6E only: both arches .019 x .025 stainless (largest swept rectangular sections).
    for (const arch of ["Upper", "Lower"]) {
      if ((await p.locator(".clinical-viewer__wire-panel").count()) === 0) await p.locator(".clinical-viewer__wire-trigger").click();
      await p.getByRole("radiogroup", { name: `${arch} wire material` }).getByRole("radio", { name: /SS/ }).click();
      await p.getByRole("radiogroup", { name: `${arch} wire size, nominal inches` }).getByRole("radio", { name: ".019 × .025", exact: true }).click();
      await p.keyboard.press("Escape"); await p.waitForTimeout(250);
    }
    console.log("  orbit rect .019x.025 SS both:", JSON.stringify(await frameStats(p, 5, true)));
    console.log("  idle  rect .019x.025 SS both:", JSON.stringify(await frameStats(p, 3, false)));
    await openPreview(p, caseId);
  }
  await setLayer(p, "Gums", false);
  console.log("  orbit gums off:", JSON.stringify(await frameStats(p, 5, true)));
  console.log("  idle  gums off:", JSON.stringify(await frameStats(p, 3, false)));
  await setLayer(p, "Brackets", false); await setLayer(p, "Wire", false);
  console.log("  orbit crowns only:", JSON.stringify(await frameStats(p, 5, true)));
}
await run.browser.close();


