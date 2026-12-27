// D6D-5 functional verification in the real viewer: node verify5.mjs <baseUrl> <outDir> <repoRoot>
// Edits, reset, tissue hiding, Gums-off persistence, isolation, toggles, shader
// programs and heap during selection, case switching, narrow layouts, legacy routes.
import fs from "node:fs";
import { chromium } from "playwright-core";
import { findPixels, drag } from "./pixels.mjs";

const [base, out, repo] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
await context.addInitScript(() => {
  const s = { calls: 0, links: 0 };
  window.__bm = s;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__w) {
      gl.__w = true;
      const draw = gl.drawElements; const link = gl.linkProgram;
      gl.drawElements = function (...a) { s.calls += 1; return draw.apply(this, a); };
      gl.linkProgram = function (...a) { s.links += 1; return link.apply(this, a); };
    }
    return gl;
  };
});
const page = await context.newPage();
page.setDefaultTimeout(120000);
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
const results = [];
const log = (line) => { results.push(line); console.log(line); };

async function open(c) {
  const t0 = Date.now();
  await page.goto(`${base}/appliance-preview?case=${c}`);
  await page.waitForSelector(".clinical-viewer canvas");
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  const ms = Date.now() - t0;
  await page.waitForTimeout(1200);
  return ms;
}
const view = async (name) => { await page.getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(500); };
async function layer(label, on) {
  const b = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: label, exact: true });
  if (((await b.getAttribute("aria-pressed")) === "true") !== on) await b.click();
  await page.waitForTimeout(250);
}
const draws = () => page.evaluate(() => new Promise((resolve) => {
  window.__bm.calls = 0; let frames = 0;
  const tick = () => { frames += 1; if (frames < 20) requestAnimationFrame(tick); else resolve(+(window.__bm.calls / frames).toFixed(1)); };
  requestAnimationFrame(tick);
}));
const links = () => page.evaluate(() => window.__bm.links);
const heapMB = () => page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
const notice = async () => (await page.locator(".clinical-viewer__notice").count())
  ? (await page.locator(".clinical-viewer__notice").textContent()).slice(0, 34) : "(none)";
const selected = async () => (await page.locator(".clinical-viewer__controls").count()) > 0;
const state = async (label) => log(`${label.padEnd(46)} selected=${await selected()} notice=${await notice()} draws=${await draws()}`);
const click = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(400); };
async function translate(dx) {
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  const red = await findPixels(page, "red"); if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, dx, 0);
}
async function rotate(dy) {
  await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
  const ring = await findPixels(page, "blue"); if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, 0, dy);
}
const reset = async () => { await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(400); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });

const T = { upper: [575, 360], lower: [440, 455] };
// --- Case 0: edit/reset/tissue/isolation/toggles ---
await open("0"); await view("Front");
const linksLoaded = await links(); const heapLoaded = await heapMB();
await state("case 0 loaded (front)");
await click(T.upper); await shot("v-c0-upper-selected"); await state("upper tooth selected");
await translate(70); await shot("v-c0-upper-translated"); await state("upper translated (upper gums hidden)");
await reset(); await state("upper reset (gums restored)");
await click(T.lower); await rotate(50); await shot("v-c0-lower-rotated"); await state("lower rotated (lower gums hidden)");
await reset(); await state("lower reset");
await click(T.upper); await translate(-50); await click(T.lower); await rotate(40); await state("both arches edited");
await click(T.upper); await reset(); await state("upper reset, lower still edited");
await click(T.lower); await reset(); await state("all reset");
await click(T.lower); await rotate(40); await layer("Gums", false); await state("lower edited, Gums off");
await reset(); await state("reset while Gums off (stays off)");
const gumsPressed = await page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: "Gums", exact: true }).getAttribute("aria-pressed");
log(`Gums button after reset: aria-pressed=${gumsPressed}`);
await layer("Gums", true); await state("Gums on again");
// Selection churn: no shader programs may be linked by selecting/deselecting.
const linksBefore = await links();
for (let i = 0; i < 15; i++) { await click(T.upper); await click([1180, 700]); }
await page.waitForTimeout(500);
log(`selection churn x15: programs linked ${linksBefore} -> ${await links()} (load linked ${linksLoaded}); heap ${heapLoaded} -> ${await heapMB()} MB`);
// Isolation
await click(T.lower); await view("Upper"); await state("upper view: hidden lower selection cleared");
await click(T.lower); await state("upper view: click where lower tooth was");
await view("Lower"); await click([638, 640]); await shot("v-c0-lower-view-selected"); await state("lower view: lower incisor selected");
await view("Front"); await click(T.upper); await page.mouse.click(640, 230); await page.waitForTimeout(300);
await state("tissue click deselects");
for (const [label, name] of [["Gums", "gums"], ["Brackets", "brackets"], ["Wire", "wire"]]) {
  await layer(label, false); const off = await draws(); await layer(label, true); const on = await draws();
  log(`toggle ${name}: draws off=${off} on=${on}`);
}
// Evidence: the full interactive viewer with a selected tooth and its controls.
await click(T.upper); await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(400);
await shot("v-full-viewer-controls");
await page.mouse.click(1180, 700); await page.waitForTimeout(300);

// --- Case 1 quick edit/reset ---
await open("1"); await view("Front");
await click([640, 360]); await state("case 1 tooth selected");
if (await selected()) { await translate(60); await state("case 1 translated"); await reset(); await state("case 1 reset"); }

// --- Case switching x6 ---
const rows = [];
for (const c of ["0", "1", "0", "1", "1", "0"]) rows.push(`case ${c} ready ${await open(c)} ms draws ${await draws()} heap ${await heapMB()} MB`);
log("switching:\n  " + rows.join("\n  "));

// --- Narrow layouts ---
for (const [w, h] of [[390, 844], [768, 1024]]) {
  await page.setViewportSize({ width: w, height: h });
  await open("0"); await shot(`v-narrow-${w}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  log(`${w}x${h}: horizontalOverflow=${overflow}`);
}
await page.setViewportSize({ width: 1280, height: 800 });

// --- Legacy routes: generic /app and research correction with an uploaded research GLB ---
await page.goto(`${base}/app`); await page.waitForTimeout(4000); await shot("v-legacy-app");
log(`/app layer toggles present: ${await page.locator('[aria-label="Model layers"]').count()}`);
await page.goto(`${base}/research-correction`); await page.waitForTimeout(1500);
await page.locator('input[type=file][accept=".glb,model/gltf-binary"]').setInputFiles(`${repo}/public/appliance-preview/case1.glb`);
await page.waitForSelector(".clinical-viewer canvas");
await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
await page.waitForTimeout(2500);
await page.locator(".clinical-viewer").scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
await page.locator(".clinical-viewer").screenshot({ path: `${out}/v-legacy-research-correction.png` });
log("research-correction loaded with uploaded case1.glb");

const relevant = logs.filter((l) => !l.includes("[vite]") && !l.includes("React DevTools") &&
  !l.includes("THREE.Clock") && !l.includes("Service Worker") && !/^\[(log|debug|info)\]/.test(l));
log(relevant.length ? "console:\n  " + relevant.join("\n  ") : "console: no warnings or errors (besides the known THREE.Clock deprecation)");
fs.writeFileSync(`${out}/verify-log.txt`, results.join("\n") + "\n");
await browser.close();
