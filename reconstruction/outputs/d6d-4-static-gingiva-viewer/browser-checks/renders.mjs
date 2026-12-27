// Count full renders (clears) per animation frame: idle, hover-move, drag.
import { launch, openPreview } from "./lib.mjs";
const { browser, context, page } = await launch();
await context.addInitScript(() => {
  const s = { clears: 0, frames: 0 };
  window.__bm = s;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__w) {
      gl.__w = true;
      const clear = gl.clear;
      gl.clear = function (mask) { if (mask & gl.COLOR_BUFFER_BIT) s.clears += 1; return clear.call(this, mask); };
    }
    return gl;
  };
  const tick = () => { s.frames += 1; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
await openPreview(page, process.argv[2] || "0");
const box = await page.locator(".clinical-viewer canvas").boundingBox();
async function measure(label, action) {
  await page.evaluate(() => { window.__bm.clears = 0; window.__bm.frames = 0; });
  await action();
  const { clears, frames } = await page.evaluate(() => window.__bm);
  console.log(`${label.padEnd(12)} frames=${frames} colourClears=${clears} perFrame=${(clears / frames).toFixed(2)}`);
}
const cx = box.x + box.width / 2, cy = box.y + box.height * 0.6;
await measure("idle", () => page.waitForTimeout(2000));
await measure("hover-move", async () => { for (let i = 0; i < 60; i++) { await page.mouse.move(cx + i * 3, cy); await page.waitForTimeout(33); } });
await measure("drag", async () => { await page.mouse.move(cx, cy); await page.mouse.down(); for (let i = 0; i < 60; i++) { await page.mouse.move(cx + i * 3, cy); await page.waitForTimeout(33); } await page.mouse.up(); });
await browser.close();
