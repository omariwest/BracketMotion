// Case switching / repeated loading, slow tissue, narrow layouts and the generic /app route.
import { launch, openPreview, view, BASE, relevantLogs } from "./lib.mjs";
import { findPixels } from "./pixels.mjs";

const out = process.argv[2];
const { browser, context, page, logs } = await launch();
await context.addInitScript(() => {
  const s = { calls: 0 };
  window.__bm = s;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__w) {
      gl.__w = true;
      const draw = gl.drawElements;
      gl.drawElements = function (...a) { s.calls += 1; return draw.apply(this, a); };
    }
    return gl;
  };
});
const callsPerFrame = () => page.evaluate(() => new Promise((resolve) => {
  window.__bm.calls = 0; let frames = 0;
  const tick = () => { frames += 1; if (frames < 30) requestAnimationFrame(tick); else resolve((window.__bm.calls / frames).toFixed(1)); };
  requestAnimationFrame(tick);
}));

// Repeated case switching: identical draw counts each time = no stale/duplicate tissue.
const sequence = ["0", "1", "0", "1", "1", "0"];
const rows = [];
for (const [i, c] of sequence.entries()) {
  const ms = await openPreview(page, c);
  rows.push(`case ${c}: ready ${ms} ms, draws/frame ${await callsPerFrame()}`);
  if (i < 2) await page.screenshot({ path: `${out}/switch-${i}-case${c}.png` });
}
console.log("switching:\n  " + rows.join("\n  "));

// Late tissue: the viewer waits and then shows the bound tissue once.
await page.route("**/*.gingiva-*.glb", async (route) => { await new Promise((r) => setTimeout(r, 2500)); await route.continue(); });
const slow = await openPreview(page, "1");
console.log(`slow tissue (+2.5 s): ready ${slow} ms, draws/frame ${await callsPerFrame()}, notice=${await page.locator(".clinical-viewer__notice").count()}`);
await page.unrouteAll({ behavior: "ignoreErrors" });

// Narrow and tablet layouts, with a selected tooth and a notice showing.
for (const [w, h] of [[390, 844], [768, 1024]]) {
  await page.setViewportSize({ width: w, height: h });
  await openPreview(page, "0");
  await page.screenshot({ path: `${out}/narrow-${w}-front.png` });
  await page.mouse.click(Math.round(w * 0.47), Math.round(h * 0.47));
  await page.waitForTimeout(400);
  if (await page.locator(".clinical-viewer__controls").count()) {
    await page.getByRole("button", { name: "Move", exact: true }).click();
    const red = await findPixels(page, "red");
    if (red) { await page.mouse.move(red.x, red.y); await page.mouse.down(); await page.mouse.move(red.x + 30, red.y, { steps: 8 }); await page.mouse.up(); }
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${out}/narrow-${w}-edited.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log(`${w}x${h}: selected=${await page.locator(".clinical-viewer__controls").count() > 0} notice=${await page.locator(".clinical-viewer__notice").count()} horizontalOverflow=${overflow}`);
}

// Generic /app route renders as before (no research tissue, no layer toggles).
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(`${BASE}/app`);
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/app-route.png` });
console.log("/app layers group present:", await page.locator('[aria-label="Model layers"]').count());
console.log(relevantLogs(logs).filter((l) => !l.includes("Service Worker")).join("\n") || "console: clean");
await browser.close();
