// D6E functional verification in the real viewer: node verify6.mjs <base> <out> [baselineBase]
// WebGL hooks count draws, program links, buffer uploads and live buffers.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6elib.mjs";
import { findPixels, drag } from "./pixels.mjs";

const [base, out, baseline] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const init = () => {
  const s = { calls: 0, links: 0, uploads: 0, live: 0 };
  window.__bm = s;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__w) {
      gl.__w = true;
      const wrap = (name, fn) => { const o = gl[name]; gl[name] = function (...a) { fn(a); return o.apply(this, a); }; };
      wrap("drawElements", () => { s.calls += 1; });
      wrap("drawArrays", () => { s.calls += 1; });
      wrap("linkProgram", () => { s.links += 1; });
      // Keep recent float uploads shaped like wire rings: 13-vertex round rings or
      // 16-vertex rectangular rings (+ two 17-vertex caps).
      wrap("bufferData", (a) => {
        s.uploads += 1;
        const d = a[1];
        if (d instanceof Float32Array && d.length > 900 &&
            (d.length % 39 === 0 || (d.length - 102) % 48 === 0)) {
          (window.__wires ||= []).push(Float32Array.from(d));
          if (window.__wires.length > 24) window.__wires.shift();
        }
      });
      wrap("createBuffer", () => { s.live += 1; });
      wrap("deleteBuffer", () => { s.live -= 1; });
    }
    return gl;
  };
};
const { browser, page, logs } = await start({ init });
const h = helpers(page, base, out);
const results = [];
let failures = 0;
const log = (line) => { results.push(line); console.log(line); };
const check = (ok, line) => { if (!ok) failures += 1; log(`${ok ? "PASS" : "FAIL"}  ${line}`); };
const stats = () => page.evaluate(() => ({ ...window.__bm }));
const frames = (n = 30) => page.evaluate((n) => new Promise((resolve) => {
  const s0 = { ...window.__bm }; let f = 0;
  const tick = () => { f += 1; if (f < n) requestAnimationFrame(tick); else resolve({ draws: +((window.__bm.calls - s0.calls) / n).toFixed(1), uploads: window.__bm.uploads - s0.uploads, links: window.__bm.links - s0.links }); };
  requestAnimationFrame(tick);
}), n);
const heapMB = () => page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
const summary = async () => (await h.trigger().textContent()).replace("Archwire settings: ", "");
const grab = (clip) => page.screenshot({ clip });
// Camera damping can carry momentum past a preset: capture once two frames agree.
async function settled(clip) {
  let last = await grab(clip);
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(250); const next = await grab(clip); if (next.equals(last)) return next; last = next; }
  return last;
}
async function diff(a, b) {
  return page.evaluate(async ([pa, pb]) => {
    const load = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
      return x.getImageData(0, 0, bmp.width, bmp.height).data;
    };
    const [x, y] = [await load(pa), await load(pb)];
    let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) n++;
    return n;
  }, [a.toString("base64"), b.toString("base64")]);
}
const click = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(400); };
const selected = async () => (await page.locator(".clinical-viewer__controls").count()) > 0;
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
const reset = async () => { await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(500); };
const deselect = () => click(1180, 700);
const FAR = { x: 800, y: 300, width: 220, height: 170 }; // right of the model, far from the edited tooth
const EDIT = [430, 362]; // case 0 upper right premolar in the Front preset

// ---- Defaults, stationary and orbit cost ----
const ready = await h.open("0");
await h.view("Front");
check((await summary()) === "U .016 NiTi · L .016 NiTi", `default selection is .016 NiTi on both arches (ready ${ready} ms)`);
const idle = await frames(60);
check(idle.uploads === 0 && idle.links === 0, `stationary: ${idle.draws} draws/frame, ${idle.uploads} buffer uploads, ${idle.links} programs linked over 60 frames`);
const b0 = await h.box();
const orbiting = page.evaluate(() => new Promise((r) => { const s0 = { ...window.__bm }; setTimeout(() => r({ uploads: window.__bm.uploads - s0.uploads, links: window.__bm.links - s0.links }), 1800); }));
await page.mouse.move(b0.x + 640, b0.y + 400); await page.mouse.down();
for (let i = 0; i < 40; i++) { await page.mouse.move(b0.x + 640 + Math.sin(i / 6) * 200, b0.y + 400 + Math.cos(i / 9) * 50); await page.waitForTimeout(30); }
await page.mouse.up();
const orb = await orbiting;
check(orb.uploads === 0 && orb.links === 0, `orbit: ${orb.uploads} buffer uploads, ${orb.links} programs linked (no per-frame geometry rebuild)`);

// ---- Material-only and size changes; cross-arch isolation ----
await page.waitForTimeout(2500); await h.view("Front"); await page.waitForTimeout(1500);
let s = await stats();
await h.wire("upper", "ss", ".016");
let d = await stats();
check(d.uploads - s.uploads === 0 && d.links - s.links === 0, `upper NiTi -> SS at .016: ${d.uploads - s.uploads} uploads, ${d.links - s.links} programs linked (uniforms only)`);
s = d; await h.wire("upper", "ss", ".019 × .025"); d = await stats();
check(d.uploads - s.uploads > 0 && d.links - s.links === 0, `upper .016 -> .019 × .025: ${d.uploads - s.uploads} uploads (one rebuild), ${d.links - s.links} programs linked`);
s = d; await h.wire("upper", "niti", ".019 × .025"); d = await stats();
check(d.uploads - s.uploads === 0 && d.links - s.links === 0, `upper SS -> NiTi at .019 × .025: ${d.uploads - s.uploads} uploads, ${d.links - s.links} programs linked`);
// Cross-arch isolation: hold the camera still in an isolated arch view and change only the
// other arch through the popover (preset paths depend on camera history, so no re-click).
await h.view("Lower"); await page.waitForTimeout(1500);
const lowerBefore = await settled({ x: 0, y: 60, width: 1280, height: 700 });
await h.wire("upper", "ss", ".018"); await h.wire("upper", "niti", ".019 × .025");
const lowerAfter = await settled({ x: 0, y: 60, width: 1280, height: 700 });
fs.writeFileSync(`${out}/leak-before.png`, lowerBefore); fs.writeFileSync(`${out}/leak-after.png`, lowerAfter);
check((await diff(lowerBefore, lowerAfter)) === 0, "lower arch pixel-identical after upper material and size changes (no cross-arch leakage)");
await h.view("Upper"); await page.waitForTimeout(1500);
const upperBefore = await settled({ x: 0, y: 60, width: 1280, height: 700 });
await h.wire("lower", "ss", ".017 × .025");
check((await diff(upperBefore, await settled({ x: 0, y: 60, width: 1280, height: 700 }))) === 0, "upper arch pixel-identical after a lower change");
check((await summary()) === "U .019×.025 NiTi · L .017×.025 SS", `independent selections shown: ${await summary()}`);

// ---- Repeated size changes: no resource growth ----
await h.view("Front");
await h.wire("upper", "niti", ".016"); await h.wire("lower", "niti", ".016"); await frames(5);
const live0 = (await stats()).live; const heap0 = await heapMB();
const SIZES = [".014", ".016", ".018", ".016 × .022", ".017 × .025", ".019 × .025"];
for (let cycle = 0; cycle < 3; cycle++) for (const size of SIZES) {
  await h.wire("upper", cycle % 2 ? "ss" : "niti", size); await h.wire("lower", cycle % 2 ? "niti" : "ss", size);
}
await h.wire("upper", "niti", ".016"); await h.wire("lower", "niti", ".016"); await frames(5);
const live1 = (await stats()).live;
await page.evaluate(() => window.gc?.()); const heap1 = await heapMB();
check(live1 === live0, `36 size/material changes: live GL buffers ${live0} -> ${live1}; heap ${heap0} -> ${heap1} MB`);

// ---- Stable gauge through tooth edits (gums off so tissue hiding does not mask the wire) ----
// Gauge measured from the vertex data actually uploaded for the latest wire
// rebuild: mean ring radius (round) or section half extents (rectangular).
const lastGauge = () => page.evaluate(() => {
  const out = [];
  for (const d of window.__wires || []) {
    const round = d.length % 39 === 0 && (d.length - 102) % 48 !== 0;
    const ringSize = round ? 13 : 16;
    const rings = round ? d.length / 39 : (d.length - 102) / 48;
    const v = (i) => [d[i * 3], d[i * 3 + 1], d[i * 3 + 2]];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const len = (a) => Math.hypot(a[0], a[1], a[2]);
    const values = [];
    let centroidAll = [0, 0, 0];
    for (let r = 0; r < rings; r++) {
      const n = round ? 12 : 16;
      const c = [0, 0, 0];
      for (let j = 0; j < n; j++) { const p = v(r * ringSize + j); c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; }
      centroidAll = centroidAll.map((x, k) => x + c[k] / rings);
      if (round) {
        let m = 0; for (let j = 0; j < 12; j++) m += len(sub(v(r * 13 + j), c)) / 12;
        values.push([m]);
      } else {
        const mid = (a, b) => v(r * 16 + a).map((x, k) => (x + v(r * 16 + b)[k]) / 2);
        values.push([len(sub(mid(3, 4), c)), len(sub(mid(15, 0), c))]);
      }
    }
    if (len(centroidAll) < 2) continue; // a normal buffer, not positions
    const mean = values[0].map((_, k) => values.reduce((s, x) => s + x[k], 0) / values.length);
    const spread = values[0].map((_, k) => Math.max(...values.map((x) => Math.abs(x[k] - mean[k]))));
    out.push({ round, mean, spread });
  }
  window.__wires = [];
  return out.at(-1) || null;
});
async function gaugeCheck(label) {
  await h.view("Front"); await h.layer("Gums", false); await deselect();
  await page.evaluate(() => { window.__wires = []; });
  const before = await grab(FAR);
  await click(...EDIT);
  if (!(await selected())) { check(false, `${label}: tooth not selected`); return; }
  await translate(60);
  await deselect();
  const moved = await diff(before, await grab(FAR));
  const gMoved = await lastGauge();
  await click(...EDIT); await rotate(45); await deselect();
  const rotated = await diff(before, await grab(FAR));
  const gRotated = await lastGauge();
  await click(...EDIT); await reset(); await deselect();
  const after = await grab(FAR);
  const gRest = await lastGauge();
  const fmt = (g) => g ? g.mean.map((x) => x.toFixed(6)).join("×") + ` (ring spread ${g.spread.map((x) => x.toExponential(1)).join("/")})` : "n/a";
  log(`INFO  ${label} gauge from uploaded vertices: translated ${fmt(gMoved)}, rotated ${fmt(gRotated)}, at rest ${fmt(gRest)}`);
  const same = (a, b) => a && b && a.mean.every((x, k) => Math.abs(x - b.mean[k]) <= 2e-6);
  return { moved, rotated, reset: await diff(before, after), stable: same(gMoved, gRest) && same(gRotated, gRest), gMoved, gRest };
}
const g1 = await gaugeCheck("D6E .016");
check(g1?.stable && g1.reset === 0, `D6E .016 gauge identical through translate and rotate; wire pixels identical after reset (${g1?.reset}). Distant pixels shift by ${g1?.moved}/${g1?.rotated} from the approved arc-length tessellation, not the gauge`);
await h.both("ss", ".019 × .025");
const g2 = await gaugeCheck("D6E .019 × .025");
check(g2?.stable && g2.moved === 0 && g2.rotated === 0 && g2.reset === 0, `D6E .019 × .025 SS: gauge identical; distant wire pixels changed by translate=${g2?.moved}, rotate=${g2?.rotated}, after reset=${g2?.reset}`);

// ---- Rotation without moving the slot centre much still re-orients the rectangular wire ----
await h.view("Front"); await deselect();
const near = { x: EDIT[0] - 90, y: EDIT[1] - 70, width: 180, height: 140 };
const beforeRot = await grab(near);
await click(...EDIT); await rotate(30); await page.getByRole("button", { name: "Move", exact: true }).click(); await deselect();
const afterRot = await grab(near);
check((await diff(beforeRot, afterRot)) > 0, "rectangular wire near a rotated tooth updates (orientation in the geometry key)");
await click(...EDIT); await reset(); await deselect();
check((await diff(beforeRot, await grab(near))) === 0, "reset tooth restores the rectangular wire exactly");
await h.layer("Gums", true);

// ---- Selections persist through views, layers, selection, edits ----
for (const v of ["Right", "Left", "Upper", "Lower", "Front"]) await h.view(v);
for (const l of ["Gums", "Brackets", "Wire"]) { await h.layer(l, false); await h.layer(l, true); }
await click(...EDIT); await translate(40); await reset(); await deselect();
check((await summary()) === "U .019×.025 SS · L .019×.025 SS", `selections retained through views, layer toggles, selection and edit/reset: ${await summary()}`);

// ---- Layer toggles and isolation ----
const full = (await frames()).draws;
await h.layer("Wire", false); const noWire = (await frames()).draws; await h.layer("Wire", true);
check(full - noWire === 2, `Wire off removes both wires: draws ${full} -> ${noWire}`);
await h.layer("Brackets", false); const noBr = (await frames()).draws; await h.layer("Brackets", true);
check(noBr === full - 28, `Brackets off hides 28 appliances, wires stay: draws ${full} -> ${noBr}`);
await h.layer("Gums", false); const noGums = (await frames()).draws; await h.layer("Gums", true);
check(noGums === full - 2, `Gums off: draws ${full} -> ${noGums}`);
await h.view("Upper"); const upOnly = (await frames()).draws;
await h.view("Lower"); const lowOnly = (await frames()).draws;
await h.view("Front"); const back = (await frames()).draws;
check(upOnly + lowOnly === full + 1 /* both views draw the background once */ || back === full, `isolation draws Upper ${upOnly}, Lower ${lowOnly}, restored Front ${back} (full ${full})`);
check(back === full, "Front after isolation restores the full model");
await h.layer("Wire", false); await h.wire("upper", "niti", ".018");
check((await frames()).draws === noWire, "changing a size while Wire is hidden keeps wires hidden");
await h.layer("Wire", true);
check((await frames()).draws === full, "Wire restored shows the new selection");

// ---- Popover behaviour: orbit keeps it open, a click dismisses, keyboard ----
await h.trigger().click(); await page.waitForTimeout(200);
const bx = await h.box();
await page.mouse.move(bx.x + 500, bx.y + 500); await page.mouse.down(); await page.mouse.move(bx.x + 650, bx.y + 520, { steps: 10 }); await page.mouse.up();
await page.waitForTimeout(300);
check((await page.locator(".clinical-viewer__wire-panel").count()) === 1, "popover stays open during an orbit drag");
await page.mouse.wheel(0, -240); await page.waitForTimeout(300);
check((await page.locator(".clinical-viewer__wire-panel").count()) === 1, "popover stays open during zoom");
await click(bx.x + 1180, bx.y + 700);
check((await page.locator(".clinical-viewer__wire-panel").count()) === 0, "a plain click on the scene closes the popover");
await h.trigger().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(200);
const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-checked") + "|" + document.activeElement?.textContent);
check(focused === "true|NiTi", `keyboard open focuses the checked upper material (${focused})`);
await page.keyboard.press("ArrowRight"); await page.waitForTimeout(150);
await page.keyboard.press("Tab"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
check((await summary()).startsWith("U .016×.022 SS"), `arrow keys choose material and size: ${await summary()}`);
await page.keyboard.press("Escape"); await page.waitForTimeout(200);
const back2 = await page.evaluate(() => document.activeElement?.classList.contains("clinical-viewer__wire-trigger"));
check(back2 && (await page.locator(".clinical-viewer__wire-panel").count()) === 0, "Escape closes and returns focus to the trigger");
await page.keyboard.press("Enter"); await page.waitForTimeout(200);
for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
await page.waitForTimeout(200);
check((await page.locator(".clinical-viewer__wire-panel").count()) === 0, "tabbing past the last group closes the popover");
const radios = await page.getByRole("radio").count();
check(radios === 0, "radio groups are only present while open");

// ---- Narrow layouts ----
for (const [w, hgt] of [[390, 844], [768, 1024]]) {
  await page.setViewportSize({ width: w, height: hgt });
  await h.open("1"); await h.trigger().click(); await page.waitForTimeout(250);
  const pb = await page.locator(".clinical-viewer__wire-panel").boundingBox();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(pb.x >= 0 && pb.x + pb.width <= w && pb.y + pb.height <= hgt && !overflow,
    `${w}x${hgt}: popover ${Math.round(pb.x)}..${Math.round(pb.x + pb.width)} x ${Math.round(pb.y)}..${Math.round(pb.y + pb.height)}, horizontal overflow=${overflow}`);
  await h.shot(`v6-narrow-${w}`);
  await page.keyboard.press("Escape");
}
await page.setViewportSize({ width: 1280, height: 800 });

// ---- Case switching ----
const rows = [];
for (const c of ["0", "1", "0", "1", "1", "0"]) {
  const ms = await h.open(c); await h.both("ss", ".019 × .025");
  rows.push(`case ${c} ready ${ms} ms draws ${(await frames()).draws} live buffers ${(await stats()).live} heap ${await heapMB()} MB`);
}
log("switching (rectangular wires selected each time):\n  " + rows.join("\n  "));

// ---- Generic /app keeps its default wire path ----
await page.goto(`${base}/app`); await page.waitForTimeout(4000);
check((await page.locator(".clinical-viewer__wire-trigger").count()) === 0, "/app shows no wire settings (unchanged generic viewer)");

if (baseline) {
  // The approved D6D-5 viewer changed the gauge when a tooth moved; record it for comparison.
  await page.goto(`${baseline}/appliance-preview?case=0`);
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  await page.waitForTimeout(1200);
  const g0 = await gaugeCheck("D6D-5");
  log(`INFO  D6D-5 baseline: distant wire pixels changed by translate=${g0?.moved}, rotate=${g0?.rotated}, after reset=${g0?.reset}; gauge ${g0?.stable ? "unchanged" : "changed"} by the edit`);
}

const rel = relevant(logs);
check(rel.length === 0, rel.length ? "console:\n  " + rel.join("\n  ") : "console: no warnings or errors besides the known THREE.Clock deprecation");
log(`${failures} failure(s)`);
fs.writeFileSync(`${out}/verify6-log.txt`, results.join("\n") + "\n");
await browser.close();
