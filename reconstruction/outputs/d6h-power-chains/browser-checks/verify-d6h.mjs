// D6H functional verification in the real viewer (hardware WebGL):
//   node verify-d6h.mjs <out-dir>
// Drives the Power chain and Ligatures controls and the model the way a
// clinician does, and reads the scene (exposed read-only by d6flib) plus
// WebGL hooks to check state, rebuilds, uploads, program links and buffers.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6hlib.mjs";

const [out = "verify-out"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const init = () => {
  const s = { calls: 0, links: 0, uploads: 0, live: 0 };
  window.__gl = s;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__w) {
      gl.__w = true;
      const wrap = (name, fn) => { const o = gl[name]; gl[name] = function (...a) { fn(a); return o.apply(this, a); }; };
      wrap("drawElements", () => { s.calls += 1; });
      wrap("drawArrays", () => { s.calls += 1; });
      wrap("linkProgram", () => { s.links += 1; });
      wrap("bufferData", () => { s.uploads += 1; });
      wrap("createBuffer", () => { s.live += 1; });
      wrap("deleteBuffer", () => { s.live -= 1; });
    }
    return gl;
  };
};

const lines = [];
let failures = 0;
const log = (line) => { lines.push(line); console.log(line); };
const check = (ok, line) => { if (!ok) failures += 1; log(`${ok ? "PASS" : "FAIL"}  ${line}`); };

const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const ALL = [...UPPER, ...LOWER];
const NAMES = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = { 1: "central-incisor", 2: "lateral-incisor", 3: "canine", 4: "first-premolar", 5: "second-premolar", 6: "first-molar", 7: "second-molar" };
const crownName = (fdi) => `${NAMES[fdi[0]]}-${TOOTH[fdi[1]]}`;
const STEEL = "BM_Steel_Ligature";
const MODULE = 2240;
const BRIDGE = 1232;
const verticesFor = (n, bridges = n - 1) => n * MODULE + bridges * BRIDGE;
const without = (list, drop) => list.filter((fdi) => !drop.includes(fdi));

async function run(width, height, caseId, body) {
  const { browser, page, logs } = await start({ width, height, init });
  const h = helpers(page, out);
  const ready = await h.open(caseId);
  try { await body(page, h, ready); } finally {
    const bad = relevant(logs);
    check(bad.length === 0, `console clean (${width}x${height}, case ${caseId})${bad.length ? ": " + bad.slice(0, 4).join(" | ") : ""}`);
    await browser.close();
  }
}

// Scene state of every ligature mesh and both chain meshes.
const scene = (page) => page.evaluate(() => {
  const { scene } = window.__bm3;
  const brackets = {};
  scene.traverse((o) => { if (/^BM_Approved_/.test(o.name)) brackets[o.name.split("_").pop()] = o; });
  const shownOf = (o) => { let v = o.visible; for (let p = o.parent; p; p = p.parent) if (!p.visible) v = false; return v; };
  const hash = (pos) => { if (!pos) return 0; let h = 0; const a = pos.array; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1e4)) % 2147483647; return h; };
  const ties = {}; const chains = {};
  scene.traverse((o) => {
    if (o.name.startsWith("BM_OTie_")) {
      const fdi = o.name.slice(8); const pos = o.geometry.getAttribute("position");
      ties[fdi] = { visible: shownOf(o), geometry: o.geometry.uuid, material: o.material.name, vertices: pos ? pos.count : 0, hash: hash(pos),
        followsBracket: brackets[fdi] ? o.matrix.equals(brackets[fdi].matrix) : null };
    }
    if (o.name.startsWith("BM_PowerChain_")) {
      const pos = o.geometry.getAttribute("position");
      chains[o.name.slice(14)] = { visible: shownOf(o), geometry: o.geometry.uuid, material: o.material.name, materialId: o.material.uuid,
        vertices: pos ? pos.count : 0, hash: hash(pos), raycasts: (() => { const hits = []; o.raycast(new window.__T.Raycaster(), hits); return hits.length; })() };
    }
  });
  return { ties, chains };
});
const shownTies = (s) => Object.keys(s.ties).filter((fdi) => s.ties[fdi].visible).sort();
const gl = (page) => page.evaluate(() => ({ ...window.__gl }));
const frames = (page, n = 60) => page.evaluate((n) => new Promise((resolve) => {
  const s0 = { ...window.__gl }; let f = 0; const t0 = performance.now();
  const tick = () => { f += 1; if (f < n) requestAnimationFrame(tick); else resolve({ draws: +((window.__gl.calls - s0.calls) / n).toFixed(1), uploads: window.__gl.uploads - s0.uploads, links: window.__gl.links - s0.links, fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1) }); };
  requestAnimationFrame(tick);
}), n);
const chainOpen = async (page) => (await page.locator(".clinical-viewer__chain-panel").count()) === 1;
const chainStatus = async (page) => (await page.locator(".clinical-viewer__chain-status").textContent()).trim();
const ligStatus = async (page) => (await page.locator(".clinical-viewer__ties-foot [role=status]").textContent()).trim();
const visibleText = (locator) => locator.evaluate((b) => {
  const c = b.cloneNode(true); c.querySelectorAll(".clinical-viewer__sr-only").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " ").trim();
});
const applyButton = (page) => page.locator(".clinical-viewer__chain-apply");
const removeButton = (page) => page.locator(".clinical-viewer__chain-remove");

async function crownPoint(page, fdi) {
  return page.evaluate((name) => {
    const { scene, camera } = window.__bm3; const T = window.__T;
    const tooth = scene.getObjectByName(name); if (!tooth) return null;
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    const box = new T.Box3().setFromObject(tooth); const ray = new T.Raycaster();
    const pickable = []; scene.traverse((o) => {
      if (!o.isMesh) return;
      let a = o; while (a && !/^BM_Approved_|^BM_Stationary_Gingiva$/.test(a.name)) a = a.parent;
      if (o.userData.bmBase || a) pickable.push(o);
    });
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    for (const fy of [0.75, 0.25, 0.85, 0.15, 0.65, 0.35]) for (const fx of [0.5, 0.35, 0.65]) {
      const p = new T.Vector3(box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, (box.min.z + box.max.z) / 2);
      const ndc = p.clone().project(camera);
      if (Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      ray.setFromCamera({ x: ndc.x, y: ndc.y }, camera);
      const hit = ray.intersectObjects(pickable, false).find((h) => shown(h.object) && !/^BM_(OTie|PowerChain)_/.test(h.object.name) && h.object.type === "Mesh" && !(h.object.parent && /Transform|Gizmo/.test(h.object.parent.type || "")));
      if (hit && hit.object === tooth) return { x: canvas.left + (ndc.x + 1) / 2 * canvas.width, y: canvas.top + (1 - ndc.y) / 2 * canvas.height };
    }
    return null;
  }, crownName(fdi));
}
async function settle(page) {
  await page.evaluate(() => new Promise((resolve) => {
    let last = ""; let same = 0;
    const tick = () => {
      const c = window.__bm3.camera; const key = [...c.position.toArray(), ...c.quaternion.toArray()].map((v) => v.toFixed(5)).join();
      same = key === last ? same + 1 : 0; last = key;
      if (same >= 4) resolve(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}
async function select(page, fdi) {
  await settle(page);
  const p = await crownPoint(page, fdi);
  if (!p) throw new Error("no clickable crown point for " + fdi);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(450);
}
// Screen point of the middle of a chain bridge (between two chained brackets).
async function bridgePoint(page, arch) {
  return page.evaluate((arch) => {
    const { scene, camera } = window.__bm3;
    const mesh = scene.getObjectByName("BM_PowerChain_" + arch); const pos = mesh.geometry.getAttribute("position");
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    // Modules first; the first bridge's middle station follows them.
    const modules = (pos.count - 1232 * Math.round((pos.count - 2240) / (2240 + 1232))) / 2240;
    const v = new window.__T.Vector3().fromBufferAttribute(pos, modules * 2240 + 22 * 28 + 18).project(camera);
    return { x: canvas.left + (v.x + 1) / 2 * canvas.width, y: canvas.top + (1 - v.y) / 2 * canvas.height };
  }, arch);
}
async function findColour(page, test) {
  const png = await page.screenshot();
  return page.evaluate(async ([b64, test]) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, bmp.width, bmp.height).data; const f = new Function("r", "g", "b", "return " + test);
    const pts = []; for (let y = 60; y < bmp.height; y += 2) for (let X = 0; X < bmp.width; X += 2) { const i = (y * bmp.width + X) * 4; if (f(d[i], d[i + 1], d[i + 2])) pts.push([X, y]); }
    if (pts.length < 6) return null;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    pts.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
    return { x: pts[0][0], y: pts[0][1], n: pts.length };
  }, [png.toString("base64"), test]);
}
async function drag(page, p, dx, dy) {
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 14 }); await page.mouse.up(); await page.waitForTimeout(500);
}
// Choose ends in the panel (already open on the right arch).
async function ends(page, arch, first, last) {
  if (first) await page.getByRole("radiogroup", { name: `First tooth of the ${arch} chain` }).getByRole("radio", { name: new RegExp(`^Tooth ${first}`) }).click();
  if (last) await page.getByRole("radiogroup", { name: `Last tooth of the ${arch} chain` }).getByRole("radio", { name: new RegExp(`^Tooth ${last}`) }).click();
  await page.waitForTimeout(120);
}

// ---------------------------------------------------------------- case 1
await run(1280, 800, "1", async (page, h, ready) => {
  await h.view("Front");
  let s = await scene(page);
  check(Object.keys(s.chains).sort().join() === "lower,upper", `one chain mesh per arch (BM_PowerChain_upper/lower); ready ${ready} ms`);
  check(Object.values(s.chains).every((c) => !c.visible && c.vertices === 0), "default: no chain shown, no chain geometry built");
  check(Object.values(s.chains).every((c) => c.raycasts === 0), "chain meshes never raycast (picking and the gizmo unaffected)");
  check((await visibleText(h.chainTrigger())) === "Power chain" && (await page.getByRole("button", { name: "Power chain settings: Power chain (none)", exact: true }).count()) === 1,
    `trigger "${await visibleText(h.chainTrigger())}"; accessible name "Power chain settings: Power chain (none)"`);
  const idle0 = await frames(page);
  check(idle0.uploads === 0 && idle0.links === 0, `idle, no chains: ${idle0.draws} draws/frame, ${idle0.uploads} uploads, ${idle0.links} links`);

  // Keyboard: open, arch radios, tooth rows, colours, Escape.
  await h.chainTrigger().focus();
  await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await chainOpen(page) && (await page.getByRole("dialog", { name: "Power chain settings" }).count()) === 1, "Enter on the trigger opens the Power chain settings dialog");
  const focusName = () => page.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim() + "|" + (document.activeElement?.getAttribute("aria-checked") ?? document.activeElement?.getAttribute("aria-pressed") ?? ""));
  let focused = await focusName();
  check(focused === "Upper|true", `focus moves to the checked arch (${focused})`);
  check((await chainStatus(page)) === "Choose the first and last tooth." && (await page.locator(".clinical-viewer__chain-status.is-invalid").count()) === 0, `empty draft status: "${await chainStatus(page)}" (a prompt, not styled as an error)`);
  check(await applyButton(page).isDisabled() && await removeButton(page).isDisabled(), "nothing chosen: Apply and Remove unavailable");
  await page.keyboard.press("Tab"); await page.waitForTimeout(100);
  focused = await focusName();
  check(/^Tooth 15\|false$/.test(focused) || /^15\|false$/.test(focused), `Tab reaches the first-tooth row at its first tooth (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120);
  focused = await focusName();
  check(/13\|true$/.test(focused), `arrow keys choose the first tooth (${focused})`);
  await page.keyboard.press("Tab"); await page.waitForTimeout(100);
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(120);
  focused = await focusName();
  check(/23\|true$/.test(focused), `Tab, then arrows, choose the last tooth (${focused})`);
  check((await chainStatus(page)) === "Proposed · Upper · 13–23 · 6 brackets · Pearl", `proposed before applying: "${await chainStatus(page)}"`);
  s = await scene(page);
  check(!s.chains.upper.visible, "a proposal alone draws nothing");
  await page.keyboard.press("Tab"); await page.waitForTimeout(100);
  focused = await focusName();
  check(focused === "Pearl|true", `Tab reaches the colours at one stop (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(100);
  focused = await focusName();
  check(focused === "Silver grey|true" && (await chainStatus(page)).endsWith("Silver grey"), `arrow keys move the colour and the proposal follows (${focused})`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  check(!(await chainOpen(page)) && await page.evaluate(() => document.activeElement?.classList.contains("clinical-viewer__chain-trigger")), "Escape closes without applying and returns focus to the trigger");
  s = await scene(page);
  check(!s.chains.upper.visible && s.chains.upper.vertices === 0, "Escape discarded the proposal: no chain");

  // Ligatures first: blue O-ties everywhere, stainless steel on 13 and 23.
  await h.lig("Both arches", "Blue"); await h.closeLig();
  await select(page, "13"); await h.lig(null, "steel"); await h.closeLig();
  await select(page, "23"); await h.lig(null, "steel"); await h.closeLig();
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  const lig0 = (await scene(page)).ties;
  check(shownTies({ ties: lig0 }).length === 20 && lig0["13"].material === STEEL && lig0["23"].material === STEEL && lig0["12"].material === "BM_OTie_Blue",
    "ligatures: 18 blue O-ties, stainless steel on 13 and 23");
  await h.view("Front"); await h.shot("r0-ligatures");

  // Purple 23 -> 13 (chosen right to left).
  const g0 = await gl(page);
  await h.chainArch("upper");
  await ends(page, "upper", "23", "13");
  await h.chainColour("Purple");
  check((await chainStatus(page)) === "Proposed · Upper · 13–23 · 6 brackets · Purple", `either direction: "${await chainStatus(page)}"`);
  check((await visibleText(applyButton(page))) === "Apply" && await applyButton(page).isEnabled(), "Apply offered for a valid new chain");
  await applyButton(page).click(); await page.waitForTimeout(400);
  const g1 = await gl(page);
  check((await chainStatus(page)) === "Applied · Upper · 13–23 · 6 brackets · Purple" && await applyButton(page).isDisabled() && (await visibleText(applyButton(page))) === "Update",
    `after Apply: "${await chainStatus(page)}"; Update unavailable until something changes`);
  s = await scene(page);
  check(s.chains.upper.visible && s.chains.upper.vertices === verticesFor(6) && s.chains.upper.material === "BM_OTie_Purple",
    `upper chain: 6 modules + 5 bridges (${s.chains.upper.vertices} vertices), O-tie Purple material`);
  check(!s.chains.lower.visible && s.chains.lower.vertices === 0, "lower arch untouched: no chain");
  const covered = ["13", "12", "11", "21", "22", "23"];
  check(covered.every((fdi) => !s.ties[fdi].visible) && without(ALL, covered).every((fdi) => s.ties[fdi].visible && s.ties[fdi].geometry === lig0[fdi].geometry),
    "the six chained brackets show the chain instead of their ligatures; the other 14 keep theirs, unrebuilt");
  log(`INFO  applying a 6-bracket chain: ${g1.uploads - g0.uploads} buffer uploads, ${g1.links - g0.links} program links`);
  check((await visibleText(h.chainTrigger())) === "Power chain 6" && (await page.getByRole("button", { name: "Power chain settings: Power chain 6 brackets engaged", exact: true }).count()) === 1,
    `trigger "${await visibleText(h.chainTrigger())}"`);
  await h.closeChain();
  await h.view("Front"); await h.shot("r1-purple-13-23");

  // Ligatures control: covered brackets out of every edit, counts explained.
  await h.ligPanel();
  await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Upper" }).click(); await page.waitForTimeout(150);
  let ls = await ligStatus(page);
  check(ls.endsWith("· 6 under power chain") && ls.startsWith("4 of 4 tied"), `Ligatures, upper: "${ls}"`);
  await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Both arches" }).click(); await page.waitForTimeout(150);
  ls = await ligStatus(page);
  check(ls.startsWith("14 of 14 tied") && ls.endsWith("· 6 under power chain"), `Ligatures, both arches: "${ls}"`);
  check((await visibleText(h.ligTrigger())).endsWith("14"), `Ligatures trigger counts the individually tied brackets: "${await visibleText(h.ligTrigger())}"`);
  // A bulk edit skips the chained brackets: their stored ligatures are kept.
  await h.lig("Upper", "Teal");
  s = await scene(page);
  check(["15", "14", "24", "25"].every((fdi) => s.ties[fdi].material === "BM_OTie_Teal") && covered.every((fdi) => !s.ties[fdi].visible), "bulk Teal on the upper arch changes only the 4 uncovered brackets");
  await h.lig("Upper", "Blue");
  await h.closeLig();
  await select(page, "13");
  await h.ligPanel(); await page.waitForTimeout(150);
  ls = await ligStatus(page);
  check(ls === "Tooth 13 is under the power chain; its stainless steel ligature returns when the chain is removed.", `covered tooth: "${ls}"`);
  check(await page.locator(".clinical-viewer__ties-steel").isDisabled() && await page.locator(".clinical-viewer__ties-colours button").first().isDisabled(), "covered tooth: steel and colours unavailable");
  await h.closeLig();
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  await h.ligPanel(); await h.shot("r1b-ligatures-panel"); await h.closeLig();

  // Shorten to 12–22: the canines' steel returns, identical.
  const before = await scene(page);
  await h.chain("upper", "12", "22", null);
  check((await chainStatus(page)) === "Applied · Upper · 12–22 · 4 brackets · Purple", `update in place: "${await chainStatus(page)}"`);
  s = await scene(page);
  check(s.chains.upper.vertices === verticesFor(4) && s.chains.upper.geometry !== before.chains.upper.geometry, "shortened chain rebuilt: 4 modules + 3 bridges");
  check(s.ties["13"].visible && s.ties["23"].visible && s.ties["13"].material === STEEL && s.ties["13"].hash === lig0["13"].hash && s.ties["23"].hash === lig0["23"].hash,
    "13 and 23 show their stainless steel ligatures again, identical in shape");
  await h.closeChain(); await h.view("Front"); await h.shot("r2-purple-12-22");

  // Colour change: material swap only.
  const c0 = await scene(page); const gc0 = await gl(page);
  await h.chain("upper", null, null, "Pink");
  const c1 = await scene(page); const gc1 = await gl(page);
  check(c1.chains.upper.geometry === c0.chains.upper.geometry && c1.chains.upper.material === "BM_OTie_Pink" && gc1.uploads - gc0.uploads === 0,
    `colour change Purple -> Pink: same geometry, new material, ${gc1.uploads - gc0.uploads} uploads`);
  await h.chain("upper", null, null, "Purple");
  // The lower chain is independent.
  await h.chain("lower", "43", "33", "Pink");
  s = await scene(page);
  check(s.chains.lower.visible && s.chains.lower.vertices === verticesFor(6) && s.chains.upper.geometry === c0.chains.upper.geometry && s.chains.lower.material === "BM_OTie_Pink",
    "lower Pink 43–33 applied; upper chain untouched");
  check(s.chains.upper.materialId !== s.chains.lower.materialId, "different colours per arch use separate shared materials");

  // Invalid choices never disturb an applied chain.
  const applied = await scene(page);
  await h.chainArch("upper");
  await ends(page, "upper", "13", "13");
  check((await chainStatus(page)) === "Choose two different teeth: a chain joins at least two brackets." && await applyButton(page).isDisabled(),
    `same tooth twice: "${await chainStatus(page)}", Apply unavailable`);
  check(await page.locator(".clinical-viewer__chain-status.is-invalid").count() === 1, "invalid status styled as such (text, not colour alone)");
  s = await scene(page);
  check(s.chains.upper.geometry === applied.chains.upper.geometry && s.chains.upper.visible, "the applied 12–22 chain stays as it was");
  await h.shot("r3-invalid-same");
  // A molar picked in the model is explained.
  await h.closeChain(); await h.view("Right"); await h.chainArch("upper");
  await select(page, "16");
  check((await chainStatus(page)) === "Tooth 16 has a molar tube: chains run 15–25." && await applyButton(page).isDisabled(), `molar picked: "${await chainStatus(page)}"`);
  await h.shot("r3-invalid-molar");
  // Picking two teeth in the model proposes their span.
  await h.closeChain(); await h.view("Front"); await h.chainArch("upper");
  await select(page, "14"); await select(page, "24");
  check((await chainStatus(page)) === "Proposed · Upper · 14–24 · 8 brackets · Purple", `two model picks: "${await chainStatus(page)}"`);
  await select(page, "33");
  check(await page.getByRole("radiogroup", { name: "Power chain arch" }).getByRole("radio", { name: "Lower", exact: true }).getAttribute("aria-checked") === "true"
    && (await chainStatus(page)) === "Choose the first and last tooth.", `a pick on the other arch switches to it and starts a span ("${await chainStatus(page)}")`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  s = await scene(page);
  check(s.chains.upper.geometry === applied.chains.upper.geometry && s.chains.lower.geometry === applied.chains.lower.geometry, "Escape: both applied chains unchanged");
  await h.chainPanel();
  check((await chainStatus(page)) === "Applied · Upper · 12–22 · 4 brackets · Purple" || (await chainStatus(page)) === "Applied · Lower · 43–33 · 6 brackets · Pink",
    `reopening starts from the applied chain: "${await chainStatus(page)}"`);
  await h.closeChain();
  // Outside click (page header) closes; a canvas click keeps it open.
  await h.chainPanel();
  await page.mouse.click(640, 790); await page.waitForTimeout(200);
  log(`INFO  click on the footer line: panel ${(await chainOpen(page)) ? "stays open" : "closes"}`);
  await h.closeChain();

  // Orbit: no rebuild.
  const o0 = await scene(page); const go0 = await gl(page);
  await h.orbit(160, 40);
  const o1 = await scene(page); const go1 = await gl(page);
  check(o1.chains.upper.geometry === o0.chains.upper.geometry && o1.chains.lower.geometry === o0.chains.lower.geometry && go1.uploads === go0.uploads && go1.links === go0.links,
    `camera orbit: no chain regeneration (${go1.uploads - go0.uploads} uploads, ${go1.links - go0.links} links)`);
  await h.view("Front");
  const idle1 = await frames(page);
  check(idle1.uploads === 0 && idle1.links === 0, `idle with two chains: ${idle1.draws} draws/frame (+${(idle1.draws - idle0.draws).toFixed(1)} vs none), 0 uploads, 0 links`);

  // Clicking on a chain bridge never selects the chain.
  const bp = await bridgePoint(page, "upper");
  await page.mouse.click(bp.x, bp.y); await page.waitForTimeout(350);
  log(`INFO  click on the upper chain bridge: ${(await page.getByRole("button", { name: "Reset tooth", exact: true }).count()) ? "selects the tooth behind it" : "falls through to the background"}`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);

  // Layers and isolated arches.
  const base = await scene(page);
  await h.layer("Brackets", false);
  s = await scene(page);
  check(!s.chains.upper.visible && !s.chains.lower.visible, "Brackets hidden: chains hidden");
  await h.layer("Brackets", true);
  await h.layer("Wire", false);
  s = await scene(page);
  check(s.chains.upper.visible && s.chains.lower.visible && s.chains.upper.geometry === base.chains.upper.geometry, "Wire hidden: chains stay, same geometry");
  await h.view("Front"); await h.shot("r4-wire-hidden");
  await h.layer("Wire", true);
  await h.layer("Gums", false);
  s = await scene(page);
  check(s.chains.upper.visible && s.chains.lower.visible, "Gums hidden: chains independent");
  await h.layer("Gums", true);
  for (const [view, upper, lower] of [["Upper", true, false], ["Lower", false, true], ["Right", true, true], ["Left", true, true], ["Front", true, true]]) {
    await h.view(view); s = await scene(page);
    check(s.chains.upper.visible === upper && s.chains.lower.visible === lower, `${view} view: upper ${upper ? "shown" : "hidden"}, lower ${lower ? "shown" : "hidden"}`);
  }
  // A hidden tooth inside the span: no floating connector.
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-central-incisor").visible = false; });
  await page.waitForTimeout(300);
  s = await scene(page);
  check(s.chains.upper.visible && s.chains.upper.vertices === verticesFor(3, 1), `hidden tooth 11 in 12–22: 3 modules, 1 bridge (21–22), nothing across the gap (${s.chains.upper.vertices} vertices)`);
  await h.shot("r5-hidden-11");
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-central-incisor").visible = true; });
  await page.waitForTimeout(300);
  s = await scene(page);
  check(s.chains.upper.vertices === verticesFor(4) && s.chains.upper.hash === base.chains.upper.hash, "tooth 11 shown again: the identical 12–22 chain");

  // Wire changes.
  const w0 = await scene(page);
  await h.wire("upper", "ss", ".019 × .025");
  const w1 = await scene(page);
  check(w1.chains.upper.geometry !== w0.chains.upper.geometry && w1.chains.lower.geometry === w0.chains.lower.geometry, "upper .019 × .025 SS: upper chain re-fitted, lower untouched");
  await h.view("Front"); await h.shot("r6-upper-1925-ss");
  await h.wire("upper", "niti", ".019 × .025");
  check((await scene(page)).chains.upper.geometry === w1.chains.upper.geometry, "material-only change (SS -> NiTi): no rebuild");
  for (const size of [".014", ".018", ".016 × .022", ".017 × .025"]) {
    await h.wire("upper", "ss", size);
    const ws = await scene(page);
    check(ws.chains.upper.visible && ws.chains.upper.vertices === verticesFor(4), `upper ${size} SS: chain shown, re-fitted`);
  }
  await h.wire("upper", "niti", ".016");
  check((await scene(page)).chains.upper.hash === w0.chains.upper.hash, "back to .016 NiTi: the identical chain");

  // Tooth edit inside the chain: translate and rotate 11, then Reset.
  await h.view("Front");
  const e0 = await scene(page);
  await select(page, "11");
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  const red = await findColour(page, "r > 200 && g < 60 && b < 60");
  if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, 40, 0);
  const e1 = await scene(page);
  check(e1.chains.upper.geometry !== e0.chains.upper.geometry && e1.chains.upper.vertices === verticesFor(4) && e1.chains.lower.geometry === e0.chains.lower.geometry,
    "translate 11: the upper chain follows its bracket (rebuilt, still 4 + 3), lower untouched");
  await h.shot("r7-translate-11");
  await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
  const ring = await findColour(page, "b > 200 && r < 60 && g < 90");
  if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, 0, 40);
  const e2 = await scene(page);
  check(e2.chains.upper.geometry !== e1.chains.upper.geometry && e2.chains.upper.visible, "rotate 11: the chain follows");
  await h.shot("r7-rotate-11");
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
  const e3 = await scene(page);
  check(e3.chains.upper.hash === e0.chains.upper.hash && e3.chains.lower.hash === e0.chains.lower.hash, "Reset tooth: the chain returns to its exact original shape");
  check(Object.keys(e0.ties).every((fdi) => e3.ties[fdi].hash === e0.ties[fdi].hash && e3.ties[fdi].visible === e0.ties[fdi].visible), "Reset tooth: every ligature as before");
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);

  // Remove: restoration.
  await h.removeChain("upper");
  s = await scene(page);
  check(!s.chains.upper.visible && s.chains.upper.vertices === 0, "Remove upper: chain released and its geometry disposed");
  check(UPPER.every((fdi) => s.ties[fdi].visible && s.ties[fdi].hash === lig0[fdi].hash && s.ties[fdi].material === lig0[fdi].material),
    "every upper bracket shows its stored ligature again (blue O-ties, steel on 13 and 23), identical");
  check(s.chains.lower.visible, "the lower chain stays");
  await h.closeChain(); await h.view("Front"); await h.shot("r8-removed");
  await h.removeChain("lower");
  s = await scene(page);
  check(!s.chains.lower.visible && shownTies(s).length === 20 && ALL.every((fdi) => s.ties[fdi].hash === lig0[fdi].hash), "Remove lower: all 20 ligatures exactly as stored");
  check((await visibleText(h.chainTrigger())) === "Power chain", "trigger shows no count once both are removed");
  await h.closeChain();

  // Uncovered steel and coloured O-ties alongside a chain, then empty brackets.
  await h.lig("Lower", null); await h.closeLig();
  await h.chain("lower", "45", "43", "Purple"); await h.closeChain();
  await h.chain("lower", "45", "43", null); await h.removeChain("lower"); await h.closeChain();
  s = await scene(page);
  check(LOWER.every((fdi) => !s.ties[fdi].visible), "brackets that had no ligature before a chain have none after it");

  // Resource stability.
  await h.lig("Both arches", null); await h.closeLig();
  await page.waitForTimeout(300); const live0 = (await gl(page)).live;
  for (let i = 0; i < 6; i++) {
    await h.chain("upper", "15", "25", i % 2 ? "Black" : "Teal");
    await h.chain("lower", "45", "35", "Red");
    await h.chain("upper", "13", "23", null);
    await h.removeChain("upper"); await h.removeChain("lower");
  }
  await h.closeChain(); await page.waitForTimeout(300);
  const live1 = (await gl(page)).live;
  check(live1 === live0, `6 apply -> recolour -> shorten -> remove cycles on both arches: live GL buffers ${live0} -> ${live1}`);

  // Case switch starts empty.
  await h.chain("upper", "15", "25", "Pink"); await h.closeChain();
  await h.open("0");
  s = await scene(page);
  check(Object.values(s.chains).every((c) => !c.visible && c.vertices === 0) && (await visibleText(h.chainTrigger())) === "Power chain", "switch to case 0: no chain carried over");
});

// ---------------------------------------------------------------- case 0
await run(1280, 800, "0", async (page, h) => {
  let s = await scene(page);
  check(Object.values(s.chains).every((c) => !c.visible), "case 0 opens with no chains");
  await h.chain("upper", "15", "25", "Pink");
  await h.chain("lower", "45", "35", "Pink"); await h.closeChain();
  s = await scene(page);
  check(s.chains.upper.vertices === verticesFor(10) && s.chains.lower.vertices === verticesFor(10), "case 0: both full arches, 10 modules + 9 bridges each");
  const idle = await frames(page);
  check(idle.uploads === 0 && idle.links === 0, `case 0 idle, both full chains: ${idle.draws} draws/frame, 0 uploads, 0 links`);
  await h.chain("lower", "43", "45", null); await h.closeChain();
  s = await scene(page);
  check(s.chains.lower.vertices === verticesFor(3), "case 0 lower-right 43–45: 3 modules + 2 bridges");
  await h.lig("Both arches", "steel"); await h.closeLig();
  s = await scene(page);
  check(["44", "45", "43"].every((fdi) => !s.ties[fdi].visible) && without(LOWER, ["43", "44", "45"]).every((fdi) => s.ties[fdi].visible && s.ties[fdi].material === STEEL) && UPPER.every((fdi) => !s.ties[fdi].visible),
    "case 0: steel on both arches shows only on the brackets no chain covers");
});

// ---------------------------------------------------------------- narrow screens
for (const [w, hgt] of [[390, 844], [768, 1024]]) {
  await run(w, hgt, "1", async (page, h) => {
    await h.chainPanel(); await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const r = document.querySelector(".clinical-viewer__chain-panel").getBoundingClientRect();
      const t = document.querySelector(".clinical-viewer__chain-trigger").getBoundingClientRect();
      const b = [...document.querySelectorAll(".clinical-viewer__chain-panel button")].map((x) => x.getBoundingClientRect());
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: document.scrollingElement.scrollWidth, trig: t.right, trigLeft: t.left, minTarget: Math.min(...b.map((x) => x.height)), minWidth: Math.min(...b.map((x) => x.width)) };
    });
    check(m.left >= 0 && m.right <= m.vw && m.scroll <= m.vw && m.trig <= m.vw && m.trigLeft >= 0, `${w}px: panel ${Math.round(m.left)}..${Math.round(m.right)} within ${m.vw}, trigger within, page scroll width ${m.scroll}`);
    check(m.bottom <= m.vh, `${w}px: panel bottom ${Math.round(m.bottom)} within the viewport height ${m.vh}`);
    log(`INFO  ${w}px: smallest panel button ${Math.round(m.minWidth)} x ${Math.round(m.minTarget)} px`);
    await h.chain("upper", "13", "23", "Purple");
    await h.shot(`v-narrow-${w}`);
    check((await scene(page)).chains.upper.vertices === verticesFor(6), `${w}px: applying a chain works`);
    await h.closeChain();
  });
}

log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
fs.writeFileSync(`${out}/verify-d6h.txt`, lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
