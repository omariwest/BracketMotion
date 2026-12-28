// D6I functional verification in the real viewer (hardware WebGL):
//   node verify-d6i.mjs <out-dir>
// Drives the Coil spring, Power chain and Ligatures controls and the model the
// way a clinician does, and reads the scene (exposed read-only by d6flib) plus
// WebGL hooks to check state, rebuilds, uploads, program links and buffers.
import fs from "node:fs";
import { start, helpers, relevant, findColour } from "./d6ilib.mjs";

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

// Scene state of every ligature mesh, both chain meshes and both spring meshes.
const scene = (page) => page.evaluate(() => {
  const { scene } = window.__bm3;
  const shownOf = (o) => { let v = o.visible; for (let p = o.parent; p; p = p.parent) if (!p.visible) v = false; return v; };
  const hash = (pos) => { if (!pos) return 0; let h = 0; const a = pos.array; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1e4)) % 2147483647; return h; };
  const ties = {}; const chains = {}; const coils = {};
  scene.traverse((o) => {
    if (o.name.startsWith("BM_OTie_")) {
      const pos = o.geometry.getAttribute("position");
      ties[o.name.slice(8)] = { visible: shownOf(o), geometry: o.geometry.uuid, material: o.material.name, vertices: pos ? pos.count : 0, hash: hash(pos) };
    }
    if (o.name.startsWith("BM_PowerChain_")) {
      const pos = o.geometry.getAttribute("position");
      chains[o.name.slice(14)] = { visible: shownOf(o), geometry: o.geometry.uuid, vertices: pos ? pos.count : 0, hash: hash(pos) };
    }
    if (o.name.startsWith("BM_CoilSpring_")) {
      const pos = o.geometry.getAttribute("position");
      const hits = []; o.raycast(new window.__T.Raycaster(), hits);
      coils[o.name.slice(14)] = { visible: shownOf(o), geometry: o.geometry.uuid, material: o.material.name, materialId: o.material.uuid,
        vertices: pos ? pos.count : 0, hash: hash(pos), raycasts: hits.length };
    }
  });
  return { ties, chains, coils };
});
const shownTies = (s) => Object.keys(s.ties).filter((fdi) => s.ties[fdi].visible).sort();
const sameTies = (a, b, list = ALL) => list.every((fdi) => a.ties[fdi].visible === b.ties[fdi].visible && a.ties[fdi].hash === b.ties[fdi].hash && a.ties[fdi].material === b.ties[fdi].material);
const gl = (page) => page.evaluate(() => ({ ...window.__gl }));
const frames = (page, n = 60) => page.evaluate((n) => new Promise((resolve) => {
  const s0 = { ...window.__gl }; let f = 0; const t0 = performance.now();
  const tick = () => { f += 1; if (f < n) requestAnimationFrame(tick); else resolve({ draws: +((window.__gl.calls - s0.calls) / n).toFixed(1), uploads: window.__gl.uploads - s0.uploads, links: window.__gl.links - s0.links, fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1) }); };
  requestAnimationFrame(tick);
}), n);
const coilOpen = async (page) => (await page.locator(".clinical-viewer__coil-panel").count()) === 1;
const coilStatus = async (page) => (await page.locator(".clinical-viewer__coil-status").textContent()).trim();
const chainStatus = async (page) => (await page.locator(".clinical-viewer__chain-status").textContent()).trim();
const visibleText = (locator) => locator.evaluate((b) => {
  const c = b.cloneNode(true); c.querySelectorAll(".clinical-viewer__sr-only").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " ").trim();
});
const applyButton = (page) => page.locator(".clinical-viewer__coil-apply");
const removeButton = (page) => page.locator(".clinical-viewer__coil-remove");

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
      const hit = ray.intersectObjects(pickable, false).find((h) => shown(h.object) && !/^BM_(OTie|PowerChain|CoilSpring)_/.test(h.object.name) && h.object.type === "Mesh" && !(h.object.parent && /Transform|Gizmo/.test(h.object.parent.type || "")));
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
// Screen point of the spring's middle turn.
async function springPoint(page, arch) {
  return page.evaluate((arch) => {
    const { scene, camera } = window.__bm3;
    const mesh = scene.getObjectByName("BM_CoilSpring_" + arch); const pos = mesh.geometry.getAttribute("position");
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    const v = new window.__T.Vector3().fromBufferAttribute(pos, Math.floor(pos.count / 2)).applyMatrix4(mesh.matrixWorld).project(camera);
    return { x: canvas.left + (v.x + 1) / 2 * canvas.width, y: canvas.top + (1 - v.y) / 2 * canvas.height };
  }, arch);
}
// +1 when `other`'s slot is to the right of `fdi`'s on screen, else -1.
async function towardScreen(page, fdi, other) {
  return page.evaluate(([fdi, other]) => {
    const { scene, camera } = window.__bm3; const xs = {};
    scene.traverse((o) => { for (const f of [fdi, other]) if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + f)) xs[f] = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(o.matrixWorld).project(camera).x; });
    return xs[other] > xs[fdi] ? 1 : -1;
  }, [fdi, other]);
}
async function drag(page, p, dx, dy) {
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 14 }); await page.mouse.up(); await page.waitForTimeout(500);
}
const pairRadio = (page, arch, label) => page.getByRole("radiogroup", { name: `Neighbouring teeth for the ${arch} spring` })
  .getByRole("radio", { name: new RegExp(`^Teeth ${label.replace("–", " and ")}(,|$)`) });

// ---------------------------------------------------------------- case 1
await run(1280, 800, "1", async (page, h, ready) => {
  await h.view("Front");
  let s = await scene(page);
  check(Object.keys(s.coils).sort().join() === "lower,upper", `one spring mesh per arch (BM_CoilSpring_upper/lower); ready ${ready} ms`);
  check(Object.values(s.coils).every((c) => !c.visible && c.vertices === 0), "default OFF: no spring shown, no spring geometry built");
  check(Object.values(s.coils).every((c) => c.raycasts === 0), "spring meshes never raycast (picking and the gizmo unaffected)");
  check(Object.values(s.coils).every((c) => c.material === "BM_Open_Coil_Spring") && s.coils.upper.materialId === s.coils.lower.materialId,
    "both springs share the one BM_Open_Coil_Spring material");
  check((await visibleText(h.coilTrigger())) === "Coil spring" && (await page.getByRole("button", { name: "Coil spring settings: Coil spring (none)", exact: true }).count()) === 1,
    `trigger "${await visibleText(h.coilTrigger())}"; accessible name "Coil spring settings: Coil spring (none)"`);
  const idle0 = await frames(page);
  check(idle0.uploads === 0 && idle0.links === 0, `idle, no springs: ${idle0.draws} draws/frame, ${idle0.uploads} uploads, ${idle0.links} links`);

  // Keyboard: open, arch radios, pair row, Escape.
  await h.coilTrigger().focus();
  await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await coilOpen(page) && (await page.getByRole("dialog", { name: "Coil spring settings" }).count()) === 1, "Enter on the trigger opens the Coil spring settings dialog");
  const focusName = () => page.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim() + "|" + (document.activeElement?.getAttribute("aria-checked") ?? ""));
  let focused = await focusName();
  check(focused === "Upper|true", `focus moves to the checked arch (${focused})`);
  check((await coilStatus(page)) === "Choose two neighbouring teeth." && (await page.locator(".clinical-viewer__coil-status.is-invalid").count()) === 0,
    `empty draft status: "${await coilStatus(page)}" (a prompt, not styled as an error)`);
  check(await applyButton(page).isDisabled() && await removeButton(page).isDisabled(), "nothing chosen: Apply and Remove unavailable");
  await page.keyboard.press("Tab"); await page.waitForTimeout(100);
  focused = await focusName();
  check(/14 and 15\|false$/.test(focused), `Tab reaches the pair row at its first pair (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(150);
  focused = await focusName();
  check(/12 and 13\|true$/.test(focused), `arrow keys choose a pair (${focused})`);
  check((await coilStatus(page)) === "Proposed · Upper · 12–13" && await applyButton(page).isEnabled(), `proposed before applying: "${await coilStatus(page)}", Apply offered`);
  s = await scene(page);
  check(!s.coils.upper.visible && s.coils.upper.vertices === 0, "a proposal alone draws nothing");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  check(!(await coilOpen(page)) && await page.evaluate(() => document.activeElement?.classList.contains("clinical-viewer__coil-trigger")), "Escape closes without applying and returns focus to the trigger");
  s = await scene(page);
  check(!s.coils.upper.visible && s.coils.upper.vertices === 0, "Escape discarded the proposal: no spring");

  // Ligatures first: pearl O-ties everywhere, stainless steel on 13.
  await h.lig("Both arches", "Pearl"); await h.closeLig();
  await select(page, "13"); await h.lig(null, "steel"); await h.closeLig();
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  const lig0 = await scene(page);
  check(shownTies(lig0).length === 20 && lig0.ties["13"].material === STEEL && lig0.ties["14"].material === "BM_OTie_Pearl", "ligatures: 19 pearl O-ties, stainless steel on 13");

  // Apply upper 13–14.
  const g0 = await gl(page);
  await h.coilPair("upper", "13", "14");
  check((await coilStatus(page)) === "Proposed · Upper · 13–14" && (await visibleText(applyButton(page))) === "Apply", `proposal: "${await coilStatus(page)}"`);
  await applyButton(page).click(); await page.waitForTimeout(400);
  const g1 = await gl(page);
  check((await coilStatus(page)) === "Applied · Upper · 13–14" && await applyButton(page).isDisabled() && (await visibleText(applyButton(page))) === "Update" && await removeButton(page).isEnabled(),
    `after Apply: "${await coilStatus(page)}"; Update unavailable until the pair changes; Remove offered`);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.upper.vertices > 1000 && !s.coils.lower.visible && s.coils.lower.vertices === 0,
    `upper spring shown (${s.coils.upper.vertices} vertices); lower arch untouched`);
  check(sameTies(s, lig0) && ALL.every((fdi) => s.ties[fdi].geometry === lig0.ties[fdi].geometry), "every ligature kept, unrebuilt (the spring seats against them)");
  const appliedName = await page.getByRole("radiogroup", { name: "Neighbouring teeth for the upper spring" }).getByRole("radio", { name: /, applied$/ }).count();
  check(appliedName === 1, `exactly one pair announced as applied (${appliedName})`);
  log(`INFO  applying a spring: ${g1.uploads - g0.uploads} buffer uploads, ${g1.links - g0.links} program links`);
  check((await visibleText(h.coilTrigger())) === "Coil spring 1" && (await page.getByRole("button", { name: "Coil spring settings: Coil spring 1 applied", exact: true }).count()) === 1,
    `trigger "${await visibleText(h.coilTrigger())}"`);
  await h.closeCoil(); await h.view("Front"); await h.shot("s1-upper-13-14");

  // Relocate (Update) to 21–22.
  const r0 = await scene(page);
  await h.coilPair("upper", "21", "22");
  check((await coilStatus(page)) === "Proposed · Upper · 21–22" && (await visibleText(applyButton(page))) === "Update" && await applyButton(page).isEnabled(), `relocation proposed: "${await coilStatus(page)}", Update offered`);
  s = await scene(page);
  check(s.coils.upper.geometry === r0.coils.upper.geometry && s.coils.upper.visible, "while proposing, the applied 13–14 spring stays as it was");
  await applyButton(page).click(); await page.waitForTimeout(400);
  s = await scene(page);
  check((await coilStatus(page)) === "Applied · Upper · 21–22" && s.coils.upper.visible && s.coils.upper.geometry !== r0.coils.upper.geometry, `relocated: "${await coilStatus(page)}", rebuilt at 21–22`);
  check(sameTies(s, lig0), "relocation leaves every ligature as stored");

  // Lower independent.
  const l0 = await scene(page);
  await h.coil("lower", "43", "44");
  s = await scene(page);
  check((await coilStatus(page)) === "Applied · Lower · 43–44" && s.coils.lower.visible && s.coils.upper.geometry === l0.coils.upper.geometry,
    "lower 43–44 applied; upper spring untouched");
  check((await visibleText(h.coilTrigger())) === "Coil spring 2", `trigger "${await visibleText(h.coilTrigger())}"`);
  await h.closeCoil(); await h.view("Front"); await h.shot("s2-upper-21-22-lower-43-44");

  // Invalid choices never disturb an applied spring.
  const applied = await scene(page);
  await h.coilArch("upper");
  await page.waitForTimeout(150);
  check((await coilStatus(page)) === "Applied · Upper · 21–22", `switching to the upper arch starts from its applied spring: "${await coilStatus(page)}"`);
  await h.closeCoil(); await h.view("Right"); await h.coilArch("upper");
  await select(page, "16");
  check((await coilStatus(page)) === "Tooth 16 has a molar tube: springs sit between 15 and 25." && await applyButton(page).isDisabled()
    && (await page.locator(".clinical-viewer__coil-status.is-invalid").count()) === 1, `molar picked: "${await coilStatus(page)}" (styled invalid, Apply unavailable)`);
  await h.shot("s3-invalid-molar");
  await h.closeCoil(); await h.view("Front"); await h.coilArch("upper");
  await select(page, "13");
  check(/^Choose its neighbour: 1[24] or 1[24]\.$/.test(await coilStatus(page)), `one model pick asks for its neighbour: "${await coilStatus(page)}"`);
  await select(page, "11");
  check((await coilStatus(page)) === "11 and 13 are not neighbours: a spring sits between two adjacent brackets." && await applyButton(page).isDisabled(), `non-adjacent picks: "${await coilStatus(page)}"`);
  await h.shot("s3-invalid-non-adjacent");
  await select(page, "12"); await select(page, "11");
  check((await coilStatus(page)) === "Proposed · Upper · 11–12", `two neighbouring model picks propose their pair: "${await coilStatus(page)}"`);
  await select(page, "32");
  check(await page.getByRole("radiogroup", { name: "Coil spring arch" }).getByRole("radio", { name: "Lower", exact: true }).getAttribute("aria-checked") === "true"
    && /^Choose its neighbour: /.test(await coilStatus(page)), `a pick on the other arch switches to it and starts a pair ("${await coilStatus(page)}")`);
  // The canvas keeps the panel open; a click outside the viewer closes it.
  check(await coilOpen(page), "picking teeth in the model keeps the panel open");
  const outside = await page.evaluate(() => {
    const points = [];
    for (const y of [783, 30, 52, 4]) for (let x = 10; x < innerWidth; x += 20) points.push([x, y]);
    for (const [x, y] of points) {
      const el = document.elementFromPoint(x, y);
      if (el && !(el instanceof HTMLCanvasElement) && !el.closest("button, a, input, [role=radio], .clinical-viewer__coil")) return { x, y, what: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : "") };
    }
    return null;
  });
  if (outside) {
    await page.mouse.click(outside.x, outside.y); await page.waitForTimeout(200);
    check(!(await coilOpen(page)), `a plain click outside the viewer controls (${outside.what} at ${outside.x},${outside.y}) closes the panel`);
  } else log("INFO  no plain non-canvas point found for an outside click");
  await h.closeCoil();
  s = await scene(page);
  check(s.coils.upper.geometry === applied.coils.upper.geometry && s.coils.lower.geometry === applied.coils.lower.geometry, "after invalid choices and Escape: both applied springs unchanged");
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);

  // Power chain conflicts, both directions.
  await h.chainEnds("upper", "13", "23"); await page.waitForTimeout(150);
  check((await chainStatus(page)) === "The upper coil spring sits on 21–22: a chain cannot run over it. Choose a span that leaves it."
    && await page.locator(".clinical-viewer__chain-apply").isDisabled() && (await page.locator(".clinical-viewer__chain-status.is-invalid").count()) === 1,
    `chain 13–23 over the 21–22 spring: "${await chainStatus(page)}", Apply unavailable`);
  await h.shot("s4-chain-over-spring-refused");
  await h.closeChain();
  s = await scene(page);
  check(!s.chains.upper.visible && s.coils.upper.geometry === applied.coils.upper.geometry, "refused chain: nothing drawn, the spring kept");
  // Move the spring to 13–14, then the 13–23 chain is allowed beside it.
  await h.coil("upper", "13", "14"); await h.closeCoil();
  const before = await scene(page);
  await h.chain("upper", "13", "23", "Purple");
  check((await chainStatus(page)) === "Applied · Upper · 13–23 · 6 brackets · Purple", `chain 13–23 beside the 13–14 spring: "${await chainStatus(page)}"`);
  await h.closeChain();
  s = await scene(page);
  check(s.chains.upper.visible && s.coils.upper.visible && s.coils.upper.geometry !== before.coils.upper.geometry,
    "both shown; the spring re-seated against the chain module now at 13 (rebuilt)");
  log(`INFO  spring hash with steel at 13: ${before.coils.upper.hash}; with the chain module at 13: ${s.coils.upper.hash}`);
  await h.view("Front"); await h.shot("s5-chain-13-23-spring-13-14");
  // A spring proposal inside the chain is refused.
  await h.coilPair("upper", "12", "13");
  check((await coilStatus(page)) === "The upper power chain 13–23 already runs over 12–13: a spring needs its own interval." && await applyButton(page).isDisabled(),
    `spring 12–13 under the 13–23 chain: "${await coilStatus(page)}"`);
  await h.shot("s5-spring-under-chain-refused");
  await h.closeCoil();
  const withChain = await scene(page);
  check(withChain.coils.upper.geometry === s.coils.upper.geometry, "refused proposal: the applied 13–14 spring kept");
  // Removing the chain: D6H restoration, and the spring returns to the steel seat.
  await h.removeChain("upper"); await h.closeChain();
  s = await scene(page);
  check(sameTies(s, lig0), "chain removed: every ligature restored exactly (pearl O-ties, steel on 13)");
  check(s.coils.upper.visible && s.coils.upper.hash === before.coils.upper.hash, "chain removed: the spring returns to its exact steel-seated shape");

  // Orbit: no rebuild.
  // three.js uploads an object the first time it is drawn: the same moves are
  // made once to warm up, then measured, so only spring rebuilds would count.
  await h.orbit(160, 40); await h.orbit(-60, -20, "right"); await h.view("Front");
  const o0 = await scene(page); const go0 = await gl(page);
  await h.orbit(160, 40);
  await h.orbit(-60, -20, "right");
  const o1 = await scene(page); const go1 = await gl(page);
  check(o1.coils.upper.geometry === o0.coils.upper.geometry && o1.coils.lower.geometry === o0.coils.lower.geometry && go1.uploads === go0.uploads && go1.links === go0.links,
    `orbit and pan: no spring regeneration (${go1.uploads - go0.uploads} uploads, ${go1.links - go0.links} links)`);
  await h.view("Front");
  const idle1 = await frames(page);
  check(idle1.uploads === 0 && idle1.links === 0, `idle with two springs: ${idle1.draws} draws/frame (+${(idle1.draws - idle0.draws).toFixed(1)} vs none, ligatures also on), 0 uploads, 0 links`);

  // Clicking on a spring never selects the spring.
  const sp = await springPoint(page, "upper");
  await page.mouse.click(sp.x, sp.y); await page.waitForTimeout(350);
  log(`INFO  click on the upper spring: ${(await page.getByRole("button", { name: "Reset tooth", exact: true }).count()) ? "selects the tooth or bracket behind it" : "falls through to the background"}`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);

  // Layers and isolated arches.
  const base = await scene(page);
  await h.layer("Brackets", false);
  s = await scene(page);
  check(!s.coils.upper.visible && !s.coils.lower.visible, "Brackets hidden: springs hidden");
  await h.layer("Brackets", true);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.upper.geometry === base.coils.upper.geometry, "Brackets shown: the same springs return, unrebuilt");
  await h.layer("Wire", false);
  s = await scene(page);
  check(!s.coils.upper.visible && !s.coils.lower.visible, "Wire hidden: springs hidden (assignment kept)");
  await h.coilPanel();
  check((await coilStatus(page)).startsWith("Applied · "), `wire hidden, panel still states the assignment: "${await coilStatus(page)}"`);
  await h.closeCoil();
  await h.layer("Wire", true);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.lower.visible && s.coils.upper.geometry === base.coils.upper.geometry, "Wire shown: springs return, unrebuilt");
  await h.layer("Gums", false);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.lower.visible, "Gums hidden: springs independent");
  await h.layer("Gums", true);
  for (const [view, upper, lower] of [["Upper", true, false], ["Lower", false, true], ["Right", true, true], ["Left", true, true], ["Front", true, true]]) {
    await h.view(view); s = await scene(page);
    check(s.coils.upper.visible === upper && s.coils.lower.visible === lower, `${view} view: upper ${upper ? "shown" : "hidden"}, lower ${lower ? "shown" : "hidden"}`);
    await h.shot(`s6-view-${view.toLowerCase()}`);
  }
  s = await scene(page);
  check(s.coils.upper.hash === base.coils.upper.hash && s.coils.lower.hash === base.coils.lower.hash, "after the five presets: the identical springs");
  // A hidden end tooth: no floating spring; shown again, the same spring.
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-first-premolar").visible = false; });
  await page.waitForTimeout(300);
  s = await scene(page);
  check(!s.coils.upper.visible && s.coils.upper.vertices === 0 && s.coils.lower.visible, "hidden tooth 14: the 13–14 spring is not drawn (released); lower kept");
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-first-premolar").visible = true; });
  await page.waitForTimeout(300);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.upper.hash === base.coils.upper.hash, "tooth 14 shown again: the identical 13–14 spring");

  // Wire changes.
  const w0 = await scene(page);
  await h.wire("upper", "ss", ".019 × .025");
  const w1 = await scene(page);
  check(w1.coils.upper.visible && w1.coils.upper.geometry !== w0.coils.upper.geometry && w1.coils.lower.geometry === w0.coils.lower.geometry, "upper .019 × .025 SS: upper spring re-fitted, lower untouched");
  await h.view("Front"); await h.shot("s7-upper-1925-ss");
  await h.wire("upper", "niti", ".019 × .025");
  check((await scene(page)).coils.upper.geometry === w1.coils.upper.geometry, "material-only change (SS -> NiTi): no rebuild");
  for (const size of [".014", ".018", ".016 × .022", ".017 × .025"]) {
    await h.wire("upper", "ss", size);
    const ws = await scene(page);
    check(ws.coils.upper.visible && ws.coils.upper.vertices > 1000, `upper ${size} SS: spring shown, re-fitted (${ws.coils.upper.vertices} vertices)`);
  }
  await h.wire("upper", "niti", ".016");
  check((await scene(page)).coils.upper.hash === w0.coils.upper.hash, "back to .016 NiTi: the identical spring");

  // Tooth edit at a spring end: translate and rotate 14, then Reset.
  await h.view("Front");
  const e0 = await scene(page);
  await select(page, "14");
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  let red = await findColour(page, "r > 200 && g < 60 && b < 60");
  if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, 30, 0);
  const e1 = await scene(page);
  check(e1.coils.upper.visible && e1.coils.upper.geometry !== e0.coils.upper.geometry && e1.coils.lower.geometry === e0.coils.lower.geometry,
    "translate 14: the upper spring follows its bracket (rebuilt), lower untouched");
  await h.shot("s8-translate-14");
  await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
  const ring = await findColour(page, "b > 200 && r < 60 && g < 90");
  if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, 0, 40);
  const e2 = await scene(page);
  check(e2.coils.upper.geometry !== e1.coils.upper.geometry && e2.coils.upper.visible, "rotate 14: the spring follows");
  await h.shot("s8-rotate-14");
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
  const e3 = await scene(page);
  check(e3.coils.upper.hash === e0.coils.upper.hash && e3.coils.lower.hash === e0.coils.lower.hash, "Reset tooth: the spring returns to its exact original shape");
  check(sameTies(e3, e0), "Reset tooth: every ligature as before");
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  // Crowd 14 onto 13 until there is no room: the assignment stays, the spring
  // is not drawn, then returns. The translate gizmo moves along world axes,
  // which cross the arch near the canine, so this harness-only step moves the
  // crown object straight toward 13's slot (as a tooth edit would), 20 % of
  // the remaining gap at a time, and puts it back afterwards.
  const crowd = (f) => page.evaluate((f) => {
    const { scene } = window.__bm3; const s = {};
    scene.traverse((o) => { for (const k of ["13", "14"]) if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + k)) s[k] = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(o.matrixWorld); });
    const tooth = scene.getObjectByName("upper-right-first-premolar");
    if (f === null) { tooth.position.copy(window.__crowd0); return 0; }
    window.__crowd0 ||= tooth.position.clone();
    const gap = s["13"].clone().sub(s["14"]);
    const d = gap.clone().transformDirection(tooth.parent.matrixWorld.clone().invert()).multiplyScalar(gap.length() * f);
    tooth.position.add(d); tooth.updateMatrixWorld(true);
    return +gap.length().toFixed(3);
  }, f);
  const turnsSeen = [];
  let crowded = false;
  for (let i = 0; i < 10 && !crowded; i++) {
    const gap = await crowd(0.2); await page.waitForTimeout(300);
    s = await scene(page); turnsSeen.push(`${gap}:${s.coils.upper.vertices}`);
    crowded = !s.coils.upper.visible;
  }
  log(`INFO  crowding 14 toward 13 (slot gap : spring vertices): ${turnsSeen.join(", ")}`);
  check(crowded && s.coils.upper.vertices === 0, "14 crowded onto 13: fewer turns as the gap closes, then too little room and nothing drawn (no impossible fit)");
  await h.shot("s9-crowded-no-room");
  await h.coilPanel(); await h.coilArch("upper"); await page.waitForTimeout(200);
  check((await coilStatus(page)) === "Applied · Upper · 13–14 · not shown: too little room between the attachments" && (await visibleText(h.coilTrigger())) === "Coil spring 2",
    `assignment kept and explained: "${await coilStatus(page)}"`);
  await h.coilPair("upper", "13", "14"); await page.waitForTimeout(200);
  await h.shot("s9-crowded-status");
  await h.closeCoil();
  await crowd(null); await page.waitForTimeout(400);
  s = await scene(page);
  check(s.coils.upper.visible && s.coils.upper.hash === e0.coils.upper.hash, "room restored: the spring is shown again, identical");

  // Remove.
  await h.removeCoil("upper");
  s = await scene(page);
  // As with the D6H chain panel, the removed pair stays chosen as a proposal (Apply puts it back).
  check(!s.coils.upper.visible && s.coils.upper.vertices === 0 && (await coilStatus(page)) === "Proposed · Upper · 13–14" && (await visibleText(applyButton(page))) === "Apply" && await removeButton(page).isDisabled(),
    `Remove upper: released, geometry disposed; status "${await coilStatus(page)}", Apply offered, Remove unavailable`);
  check(s.coils.lower.visible && sameTies(s, lig0), "the lower spring stays; every ligature as stored");
  await h.closeCoil(); await h.view("Front"); await h.shot("s10-upper-removed");
  await h.removeCoil("lower"); await h.closeCoil();
  s = await scene(page);
  check(!s.coils.lower.visible && s.coils.lower.vertices === 0 && (await visibleText(h.coilTrigger())) === "Coil spring", "Remove lower: no springs; trigger without a count");

  // Resource stability.
  await h.lig("Both arches", null); await h.closeLig();
  await page.waitForTimeout(300); const live0 = (await gl(page)).live;
  for (let i = 0; i < 6; i++) {
    await h.coil("upper", "15", "14");
    await h.coil("lower", "31", "41");
    await h.coil("upper", "22", "23");
    await h.removeCoil("upper"); await h.removeCoil("lower");
  }
  await h.closeCoil(); await page.waitForTimeout(300);
  const live1 = (await gl(page)).live;
  check(live1 === live0, `6 apply -> relocate -> remove cycles on both arches: live GL buffers ${live0} -> ${live1}`);

  // Case switch starts empty.
  await h.coil("upper", "11", "21"); await h.closeCoil();
  await h.open("0");
  s = await scene(page);
  check(Object.values(s.coils).every((c) => !c.visible && c.vertices === 0) && (await visibleText(h.coilTrigger())) === "Coil spring", "switch to case 0: no spring carried over");
});

// ---------------------------------------------------------------- case 0
await run(1280, 800, "0", async (page, h) => {
  let s = await scene(page);
  check(Object.values(s.coils).every((c) => !c.visible), "case 0 opens with no springs");
  for (const [arch, a, b] of [["lower", "43", "44"], ["lower", "44", "45"], ["upper", "13", "14"], ["upper", "11", "21"]]) {
    const status = await h.coil(arch, a, b);
    s = await scene(page);
    check(status.trim().startsWith("Applied · ") && s.coils[arch].visible && s.coils[arch].vertices > 1000, `case 0 ${arch} ${a}–${b}: "${status.trim()}", shown`);
  }
  const idle = await frames(page);
  check(idle.uploads === 0 && idle.links === 0, `case 0 idle, two springs: ${idle.draws} draws/frame, 0 uploads, 0 links`);
  await h.lig("Both arches", "steel"); await h.closeLig();
  s = await scene(page);
  check(s.coils.lower.visible && s.coils.upper.visible && ALL.every((fdi) => s.ties[fdi].visible && s.ties[fdi].material === STEEL), "case 0: steel on both arches, springs re-seated and shown");
  await h.chainEnds("lower", "45", "41"); await page.waitForTimeout(150);
  check((await chainStatus(page)).startsWith("The lower coil spring sits on 44–45"), `case 0: chain over the lower spring refused: "${await chainStatus(page)}"`);
  await h.closeChain();
});

// ---------------------------------------------------------------- narrow screens
for (const [w, hgt] of [[390, 844], [768, 1024]]) {
  await run(w, hgt, "1", async (page, h) => {
    await h.coilPanel(); await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const r = document.querySelector(".clinical-viewer__coil-panel").getBoundingClientRect();
      const t = document.querySelector(".clinical-viewer__coil-trigger").getBoundingClientRect();
      const b = [...document.querySelectorAll(".clinical-viewer__coil-panel button")].map((x) => x.getBoundingClientRect());
      const bar = document.querySelector(".clinical-viewer__coil-trigger").parentElement.closest("[class*=toolbar], [class*=controls], [class*=tools]") || document.querySelector(".clinical-viewer__coil-trigger").parentElement.parentElement;
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: document.scrollingElement.scrollWidth, trig: t.right, trigLeft: t.left,
        barOverflow: bar.scrollWidth - bar.clientWidth, minTarget: Math.min(...b.map((x) => x.height)), minWidth: Math.min(...b.map((x) => x.width)) };
    });
    check(m.left >= 0 && m.right <= m.vw && m.scroll <= m.vw && m.trig <= m.vw && m.trigLeft >= 0, `${w}px: panel ${Math.round(m.left)}..${Math.round(m.right)} within ${m.vw}, trigger within, page scroll width ${m.scroll}`);
    check(m.bottom <= m.vh, `${w}px: panel bottom ${Math.round(m.bottom)} within the viewport height ${m.vh}`);
    check(m.barOverflow <= 0, `${w}px: the control row does not overflow (${m.barOverflow}px)`);
    log(`INFO  ${w}px: smallest panel button ${Math.round(m.minWidth)} x ${Math.round(m.minTarget)} px`);
    const status = await h.coil("upper", "13", "14");
    await h.shot(`v-narrow-${w}`);
    check(status.trim() === "Applied · Upper · 13–14" && (await scene(page)).coils.upper.visible, `${w}px: applying a spring works`);
    await h.closeCoil();
    await h.shot(`v-narrow-${w}-closed`);
  });
}

log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
fs.writeFileSync(`${out}/verify-d6i.txt`, lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
