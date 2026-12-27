// Idle cost at the pose where perf.mjs's orbit leaves the camera: node orbitidle.mjs <base> [rect]
import { start, helpers } from "./d6elib.mjs";
const [base, rect] = process.argv.slice(2);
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
const { browser, page } = await start({ width: 1920, height: 1080, dpr: 1.5, init });
const h = helpers(page, base);
const measure = (ms) => page.evaluate((ms) => new Promise((resolve) => {
  const s = window.__p; s.calls = 0; s.tris = 0; const t = []; let last = performance.now(); const end = last + ms;
  const tick = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else {
    const n = t.length; const x = t.slice(2); resolve({ fps: +(1000 / (x.reduce((a, b) => a + b, 0) / x.length)).toFixed(1), calls: Math.round(s.calls / n), tris: Math.round(s.tris / n) }); } };
  requestAnimationFrame(tick);
}), ms);
for (const c of ["0", "1"]) {
  await h.open(c);
  if (rect) await h.both("ss", ".019 × .025");
  const box = await h.box(); const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.6;
  await page.mouse.move(cx, cy); await page.mouse.down();
  for (let i = 0; i < 90; i++) { await page.mouse.move(cx + Math.sin(i / 20) * 220, cy + Math.cos(i / 27) * 60); await page.waitForTimeout(33); }
  await page.mouse.up(); await page.waitForTimeout(1500);
  const a = await measure(3000);
  await page.mouse.move(5, box.y + box.height - 5); await page.waitForTimeout(500); // pointer off the model
  const b = await measure(3000);
  console.log(`${base} ${rect ? "rect .019x.025 SS" : "default"} case ${c}: idle after orbit ${JSON.stringify(a)} | pointer moved off ${JSON.stringify(b)}`);
}
await browser.close();
