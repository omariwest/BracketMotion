// Same-pose frame cost: default .016 NiTi vs .019 x .025 SS on both arches, camera untouched between
// measurements (A, B, A, B). node perfpose.mjs <base>  (env W, H, DPR)
import { start, helpers } from "./d6elib.mjs";
const [base] = process.argv.slice(2);
const width = Number(process.env.W || 1920), height = Number(process.env.H || 1080), dpr = Number(process.env.DPR || 1.5);
const init = () => {
  const s = { calls: 0, tris: 0 }; window.__p = s;
  const g = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = g.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__p) {
      gl.__p = true; const o = gl.drawElements;
      gl.drawElements = function (mode, count, ...r) { s.calls += 1; s.tris += count / 3; return o.call(this, mode, count, ...r); };
    }
    return gl;
  };
};
const { browser, page } = await start({ width, height, dpr, init });
const h = helpers(page, base);
const measure = (ms) => page.evaluate((ms) => new Promise((resolve) => {
  const s = window.__p; s.calls = 0; s.tris = 0; const t = []; let last = performance.now(); const end = last + ms;
  const tick = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else {
    const n = t.length; const x = t.slice(2); resolve({ fps: +(1000 / (x.reduce((a, b) => a + b, 0) / x.length)).toFixed(1), calls: Math.round(s.calls / n), tris: Math.round(s.tris / n) }); } };
  requestAnimationFrame(tick);
}), ms);
const hasWire = (await (async () => { await h.open("1"); return page.locator(".clinical-viewer__wire-trigger").count(); })()) > 0;
for (const c of ["0", "1"]) {
  for (const [pose, cam] of [["Front", ["Front", [], 0]], ["Right orbit", ["Right", [[120, 30]], 0]], ["Upper", ["Upper", [], 0]]]) {
    await h.open(c); await h.camera(cam); await page.waitForTimeout(2500);
    const rows = [];
    for (const round of [0, 1]) {
      if (hasWire) await h.both("niti", ".016"); await page.waitForTimeout(800);
      rows.push(`A ${JSON.stringify(await measure(4000))}`);
      if (hasWire) { await h.both("ss", ".019 × .025"); await page.waitForTimeout(800); rows.push(`B ${JSON.stringify(await measure(4000))}`); }
    }
    console.log(`case ${c} ${pose} @${width}x${height}x${dpr}: ${rows.join(" | ")}`);
  }
}
await browser.close();
