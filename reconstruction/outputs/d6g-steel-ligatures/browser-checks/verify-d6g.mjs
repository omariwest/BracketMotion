// D6G functional verification in the real viewer (hardware WebGL):
//   node verify-d6g.mjs <out-dir>
// Drives the unified Ligatures control and the model the way a clinician
// does, and reads the scene (exposed read-only by d6flib) plus WebGL hooks to
// check state, rebuilds, uploads, program links and buffer lifetime.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6glib.mjs";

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
const MOLARS = ["16", "17", "26", "27", "36", "37", "46", "47"];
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

// Scene state of every ligature mesh (named BM_OTie_<fdi> since D6F).
const ties = (page) => page.evaluate(() => {
  const { scene } = window.__bm3; const out = {};
  const brackets = {};
  scene.traverse((o) => { if (/^BM_Approved_/.test(o.name)) brackets[o.name.split("_").pop()] = o; });
  scene.traverse((o) => {
    if (!o.name.startsWith("BM_OTie_")) return;
    const fdi = o.name.slice(8); const pos = o.geometry.getAttribute("position");
    let shown = o.visible; for (let p = o.parent; p; p = p.parent) if (!p.visible) shown = false;
    out[fdi] = {
      visible: shown, geometry: o.geometry.uuid, material: o.material.name, materialId: o.material.uuid, vertices: pos ? pos.count : 0,
      sample: pos ? Array.from(pos.array.slice(0, 9)).map((v) => +v.toFixed(4)) : [],
      followsBracket: brackets[fdi] ? o.matrix.equals(brackets[fdi].matrix) : null,
    };
  });
  return out;
});
const visibleOf = (state) => Object.keys(state).filter((fdi) => state[fdi].visible).sort();
const sameGeometry = (a, b, list) => list.every((fdi) => a[fdi].geometry === b[fdi].geometry);
const gl = (page) => page.evaluate(() => ({ ...window.__gl }));
const frames = (page, n = 60) => page.evaluate((n) => new Promise((resolve) => {
  const s0 = { ...window.__gl }; let f = 0;
  const tick = () => { f += 1; if (f < n) requestAnimationFrame(tick); else resolve({ draws: +((window.__gl.calls - s0.calls) / n).toFixed(1), uploads: window.__gl.uploads - s0.uploads, links: window.__gl.links - s0.links }); };
  requestAnimationFrame(tick);
}), n);
const panelOpen = async (page) => (await page.locator(".clinical-viewer__ties-panel").count()) === 1;
const status = async (page) => (await page.locator(".clinical-viewer__ties-foot [role=status]").textContent()).trim();
const trigger = (page) => page.locator(".clinical-viewer__ties-trigger").evaluate((b) => {
  const c = b.cloneNode(true); c.querySelectorAll(".clinical-viewer__sr-only").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " ").trim();
});
const steelButton = (page) => page.locator(".clinical-viewer__ties-steel");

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
      const hit = ray.intersectObjects(pickable, false).find((h) => shown(h.object) && !h.object.name.startsWith("BM_OTie_") && h.object.type === "Mesh" && !(h.object.parent && /Transform|Gizmo/.test(h.object.parent.type || "")));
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
// Screen point of the steel twist (the vertex farthest out at the mesio-gingival corner).
async function twistPoint(page, fdi) {
  return page.evaluate((fdi) => {
    const { scene, camera } = window.__bm3; const T = window.__T;
    const tie = scene.getObjectByName("BM_OTie_" + fdi); const pos = tie.geometry.getAttribute("position");
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    let best = 0; let score = -Infinity; const v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const s = Math.abs(v.x) + v.y; if (s > score) { score = s; best = i; } }
    v.fromBufferAttribute(pos, best).applyMatrix4(tie.matrixWorld).project(camera);
    return { x: canvas.left + (v.x + 1) / 2 * canvas.width, y: canvas.top + (1 - v.y) / 2 * canvas.height };
  }, fdi);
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

// ---------------------------------------------------------------- case 1
await run(1280, 800, "1", async (page, h, ready) => {
  await h.view("Front");
  let s = await ties(page);
  check(Object.keys(s).length === 20 && ALL.every((fdi) => s[fdi]), `20 ligature meshes, one per twin bracket (ready ${ready} ms)`);
  check(MOLARS.every((fdi) => !s[fdi]), "no ligature mesh on any of the 8 molar tubes");
  check(visibleOf(s).length === 0 && Object.values(s).every((t) => t.vertices === 0), "default: none shown, no ligature geometry built (D6E/D6F appearance)");
  check((await trigger(page)) === "Ligatures" && (await page.getByRole("button", { name: "Ligature settings: Ligatures (none)", exact: true }).count()) === 1, `trigger shows "${await trigger(page)}"; accessible name "Ligature settings: Ligatures (none)"`);
  const idle0 = await frames(page);
  check(idle0.uploads === 0 && idle0.links === 0, `idle, no ligatures: ${idle0.draws} draws/frame, ${idle0.uploads} uploads, ${idle0.links} links`);

  // Keyboard: open, scope radios, steel button, colour group (one tab stop each), Escape.
  await page.locator(".clinical-viewer__ties-trigger").focus();
  await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await panelOpen(page) && (await page.getByRole("dialog", { name: "Ligature settings" }).count()) === 1, "Enter on the trigger opens the Ligature settings dialog");
  let focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-checked") === "true" && document.activeElement.textContent);
  check(focused === "Both arches", `focus moves to the checked scope (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent + "|" + document.activeElement?.getAttribute("aria-checked"));
  check(focused === "Upper|true", `ArrowRight selects the next scope (${focused})`);
  await page.keyboard.press("Tab"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent.trim());
  check(focused === "Stainless steel", `Tab reaches the steel choice (${focused})`);
  await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  s = await ties(page);
  check(visibleOf(s).join() === [...UPPER].sort().join() && UPPER.every((fdi) => s[fdi].material === STEEL), "keyboard: Enter on Stainless steel ties the upper arch in steel");
  check(await steelButton(page).getAttribute("aria-pressed") === "true", "applied steel is announced with aria-pressed and a check mark, not colour alone");
  await page.keyboard.press("Tab"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent.trim());
  check(focused === "Pearl", `next Tab reaches the O-tie colours at one stop (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent.trim());
  check(focused === "Silver grey", `arrow keys move between colours (${focused})`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  check(!(await panelOpen(page)) && await page.evaluate(() => document.activeElement?.classList.contains("clinical-viewer__ties-trigger")), "Escape closes and returns focus to the trigger");

  // Steel on both arches.
  const before = await gl(page);
  await h.lig("Both arches", "steel");
  const applied = await gl(page);
  s = await ties(page);
  const steel0 = s;
  check(visibleOf(s).length === 20 && Object.values(s).every((t) => t.material === STEEL), "apply steel to both arches: 20 stainless steel ligatures");
  check(new Set(Object.values(s).map((t) => t.materialId)).size === 1, "one shared steel material for all 20");
  check(Object.values(s).every((t) => t.followsBracket && t.vertices > 800 && t.vertices < 1900), `every ligature takes its bracket's live matrix (scale once); ${Math.min(...Object.values(s).map((t) => t.vertices))}-${Math.max(...Object.values(s).map((t) => t.vertices))} vertices each`);
  check((await status(page)) === "20 of 20 tied · stainless steel", `status: ${await status(page)}`);
  check((await trigger(page)) === "Ligatures 20" && (await page.getByRole("button", { name: "Ligature settings: Ligatures 20 of 20 brackets tied", exact: true }).count()) === 1, `trigger "${await trigger(page)}"; accessible name "Ligature settings: Ligatures 20 of 20 brackets tied"`);
  log(`INFO  applying steel to 20 brackets: ${applied.uploads - before.uploads} buffer uploads, ${applied.links - before.links} program links (one-time)`);
  const idle1 = await frames(page);
  check(idle1.uploads === 0 && idle1.links === 0, `idle, 20 steel: ${idle1.draws} draws/frame (+${(idle1.draws - idle0.draws).toFixed(1)}), 0 uploads, 0 links`);
  await h.shot("v-all-steel");

  // Replace upper with Pearl O-ties: never stacks, lower keeps steel.
  await h.lig("Upper", "Pearl");
  let s2 = await ties(page);
  check(Object.keys(s2).length === 20, "replacing never adds meshes: still one ligature mesh per bracket");
  check(UPPER.every((fdi) => s2[fdi].material === "BM_OTie_Pearl" && s2[fdi].vertices === 2240) && LOWER.every((fdi) => s2[fdi].material === STEEL), "replace upper with Pearl O-ties (2240-vertex O-tie shape); lower keeps steel");
  check(UPPER.every((fdi) => s2[fdi].geometry !== steel0[fdi].geometry) && sameGeometry(steel0, s2, LOWER), "upper rebuilt as O-ties, lower geometry untouched");
  check((await status(page)) === "10 of 10 tied · Pearl O-ties", `upper status: ${await status(page)}`);
  await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Both arches" }).click(); await page.waitForTimeout(150);
  check((await status(page)) === "20 of 20 tied · 10 steel, 10 O-ties", `mixed status: ${await status(page)}`);
  check(await steelButton(page).getAttribute("aria-pressed") === "false" && (await page.locator(".clinical-viewer__ties-colours button[aria-pressed=true]").count()) === 0, "mixed arrangement: no choice shown as pressed");
  // And back: steel returns to exactly the same shape.
  await h.lig("Upper", "steel");
  s2 = await ties(page);
  check(UPPER.every((fdi) => s2[fdi].material === STEEL && JSON.stringify(s2[fdi].sample) === JSON.stringify(steel0[fdi].sample) && s2[fdi].vertices === steel0[fdi].vertices), "upper back to steel: identical steel shape");

  // Orbit with the panel open: no rebuild, panel stays.
  const o0 = await gl(page);
  await h.orbit(160, 40);
  const o1 = await gl(page); const s3 = await ties(page);
  check(await panelOpen(page), "an orbit drag on the model keeps the panel open");
  check(sameGeometry(s2, s3, ALL) && o1.uploads === o0.uploads && o1.links === o0.links, `camera orbit: no ligature regeneration (${o1.uploads - o0.uploads} uploads, ${o1.links - o0.links} links)`);
  await h.view("Front");

  // Selected tooth: O-tie on one, then steel back on it.
  await select(page, "34");
  await h.ligPanel(); await page.waitForTimeout(200);
  check((await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Tooth 34" }).getAttribute("aria-checked")) === "true", "a tooth selected in the model (34) is the target");
  check((await status(page)) === "Tooth 34 · stainless steel ligature", `tooth status: ${await status(page)}`);
  await page.getByRole("group", { name: /O-tie colour for tooth 34/ }).getByRole("button", { name: "Red", exact: true }).click(); await page.waitForTimeout(250);
  let s4 = await ties(page);
  check(s4["34"].material === "BM_OTie_Red" && s4["33"].material === STEEL && s4["35"].material === STEEL && s4["11"].material === STEEL, "tooth 34 replaced by a Red O-tie; neighbours and upper keep steel");
  check((await status(page)) === "Tooth 34 · Red O-tie", `tooth status: ${await status(page)}`);
  await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Lower" }).click(); await page.waitForTimeout(150);
  check((await status(page)) === "10 of 10 tied · 9 steel, 1 O-tie", `lower status: ${await status(page)}`);
  await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Tooth 34" }).click(); await page.waitForTimeout(150);
  await page.getByRole("group", { name: /Steel ligature for tooth 34/ }).getByRole("button", { name: "Stainless steel" }).click(); await page.waitForTimeout(250);
  s4 = await ties(page);
  check(s4["34"].material === STEEL && JSON.stringify(s4["34"].sample) === JSON.stringify(steel0["34"].sample), "tooth 34 back to steel: identical shape");

  // Remove one ligature.
  await select(page, "12");
  await page.locator(".clinical-viewer__ties-remove").click(); await page.waitForTimeout(250);
  s4 = await ties(page);
  check(!s4["12"].visible && s4["12"].vertices === 0 && s4["11"].visible && s4["13"].visible, "remove one ligature (12): released and disposed; 11 and 13 kept");
  check((await status(page)) === "No ligature on tooth 12.", `status: ${await status(page)}`);

  // Molar selection: honest message, choices disabled.
  await select(page, "36");
  const molarStatus = await status(page);
  check(molarStatus === "Tooth 36 has a molar tube: no ligature." && await steelButton(page).isDisabled() && await page.locator(".clinical-viewer__ties-colours button").first().isDisabled(), `molar selection: "${molarStatus}", steel and colours disabled`);

  // Picking: ligatures never intercept.
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  await h.view("Front");
  const picked = await page.evaluate(() => {
    const { scene } = window.__bm3; const T = window.__T; const ray = new T.Raycaster();
    const tie = scene.getObjectByName("BM_OTie_11"); const hits = [];
    tie.raycast(ray, hits); return hits.length;
  });
  check(picked === 0, "steel ligature meshes never raycast (selection and gizmo unaffected)");
  const tp = await twistPoint(page, "21");
  await page.mouse.click(tp.x, tp.y); await page.waitForTimeout(400);
  log(`INFO  click on the 21 steel twist: ${(await page.locator(".clinical-viewer__controls").count()) ? "selects the tooth behind it" : "falls through to the background"}`);

  // Remove the lower arch, then all.
  await h.lig("Lower", null);
  s4 = await ties(page);
  check(LOWER.every((fdi) => !s4[fdi].visible) && visibleOf(s4).length === 9, "remove the lower arch: 0 lower, 9 upper remain");
  await h.lig("Both arches", null);
  s4 = await ties(page);
  check(visibleOf(s4).length === 0 && Object.values(s4).every((t) => t.vertices === 0), "remove all: no ligatures, all geometry released");
  check(!(await trigger(page)).match(/\d/), "trigger shows no count once all are removed");
  await h.closeLig();

  // Resource stability over type switches and removals.
  await page.waitForTimeout(300); const live0 = (await gl(page)).live;
  for (let i = 0; i < 6; i++) { await h.lig("Both arches", "steel"); await h.lig("Both arches", i % 2 ? "Black" : "Silver grey"); await h.lig("Both arches", null); }
  await h.closeLig(); await page.waitForTimeout(300);
  const live1 = (await gl(page)).live;
  check(live1 === live0, `6 steel -> O-tie -> none cycles: live GL buffers ${live0} -> ${live1}`);
  const materials = await page.evaluate(() => { const names = new Set(); window.__bm3.scene.traverse((o) => { if (o.name.startsWith("BM_OTie_")) names.add(o.material.uuid); }); return names.size; });
  log(`INFO  distinct ligature materials referenced after cycling: ${materials} (one per colour/steel used, shared, disposed with the viewer)`);

  // Layers and views with all steel.
  await h.lig("Both arches", "steel"); await h.closeLig();
  const base = await ties(page);
  await h.layer("Brackets", false);
  check(visibleOf(await ties(page)).length === 0, "Brackets hidden: ligatures hidden");
  await h.layer("Brackets", true);
  await h.layer("Wire", false);
  const sw = await ties(page);
  check(visibleOf(sw).length === 20 && sameGeometry(base, sw, ALL), "Wire hidden: steel stays, same geometry");
  await h.layer("Wire", true);
  await h.layer("Gums", false);
  check(visibleOf(await ties(page)).length === 20, "Gums hidden: ligatures independent");
  await h.layer("Gums", true);
  for (const [view, expect] of [["Upper", UPPER], ["Lower", LOWER], ["Right", null], ["Left", null], ["Front", null]]) {
    await h.view(view); const v = visibleOf(await ties(page));
    if (expect) check(v.join() === [...expect].sort().join(), `${view} view (isolated arch): only ${view.toLowerCase()} ligatures shown`);
    else check(v.length === 20, `${view} view: 20 ligatures`);
  }
  // A hidden tooth carries no ligature (the viewer's own tooth-visibility rule).
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-canine").visible = false; });
  await page.waitForTimeout(250);
  let hid = await ties(page);
  check(!hid["13"].visible && hid["12"].visible && hid["14"].visible, "hidden tooth 13: its ligature hidden, neighbours kept");
  await page.evaluate(() => { window.__bm3.scene.getObjectByName("upper-right-canine").visible = true; });
  await page.waitForTimeout(250);
  hid = await ties(page);
  check(hid["13"].visible && hid["13"].geometry === base["13"].geometry, "tooth 13 shown again: same ligature, no rebuild");

  // Wire changes: size rebuilds that arch only; material alone rebuilds nothing; the gauge stays .010.
  const radius = async () => page.evaluate(() => {
    const t = window.__bm3.scene.getObjectByName("BM_OTie_11"); const p = t.geometry.getAttribute("position"); const T = window.__T;
    const c = new T.Vector3(); const pts = []; for (let j = 0; j < 10; j++) { const v = new T.Vector3().fromBufferAttribute(p, 121 + j); pts.push(v); c.add(v); } c.divideScalar(10);
    const e = t.matrix.elements; return pts.reduce((s, v) => s + v.distanceTo(c), 0) / 10 * Math.hypot(e[0], e[1], e[2]);
  });
  const w0 = await ties(page); const r0 = await radius();
  await h.wire("upper", "ss", ".019 × .025");
  const w1 = await ties(page); const r1 = await radius();
  check(UPPER.every((fdi) => w1[fdi].geometry !== w0[fdi].geometry) && sameGeometry(w0, w1, LOWER), "upper .019 × .025 SS: upper steel re-fitted to the new section, lower untouched");
  check(Math.abs(r1 - r0) < 1e-6, `steel gauge independent of the wire selected (world radius ${r0.toFixed(5)} -> ${r1.toFixed(5)})`);
  await h.shot("v-steel-1925");
  await h.wire("upper", "niti", ".019 × .025");
  const w2 = await ties(page);
  check(sameGeometry(w1, w2, ALL), "material-only change (SS -> NiTi): no rebuild");
  for (const size of [".014", ".018", ".016 × .022", ".017 × .025"]) {
    await h.wire("upper", "ss", size);
    const ws = await ties(page);
    check(UPPER.every((fdi) => ws[fdi].visible && ws[fdi].vertices > 800), `upper ${size} SS: 20 ligatures shown, re-fitted`);
  }
  await h.wire("upper", "niti", ".016");
  const w3 = await ties(page);
  check(UPPER.every((fdi) => JSON.stringify(w3[fdi].sample) === JSON.stringify(w0[fdi].sample)), "back to .016 NiTi: upper steel returns to the identical shape");

  // Tooth edit: translate and rotate 13; steel follows; Reset restores exactly.
  await h.view("Front");
  const e0 = await ties(page);
  await select(page, "13");
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  const red = await findColour(page, "r > 200 && g < 60 && b < 60");
  if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, 40, 0);
  const e1 = await ties(page);
  check(e1["13"].followsBracket && e1["13"].geometry !== e0["13"].geometry, "translate 13: its steel ligature follows the bracket and re-fits to the wire");
  log(`INFO  ligatures re-fitted by the translation: ${Object.keys(e1).filter((fdi) => e1[fdi].geometry !== e0[fdi].geometry).sort().join(", ")}`);
  await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
  const ring = await findColour(page, "b > 200 && r < 60 && g < 90");
  if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, 0, 40);
  const e2 = await ties(page);
  check(e2["13"].followsBracket, "rotate 13: steel follows its bracket");
  await h.shot("v-edit-13");
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
  const e3 = await ties(page);
  check(Object.keys(e0).every((fdi) => JSON.stringify(e3[fdi].sample) === JSON.stringify(e0[fdi].sample) && e3[fdi].followsBracket), "Reset tooth: every ligature returns to its exact original shape and pose");
  const idle2 = await frames(page);
  check(idle2.uploads === 0 && idle2.links === 0, `idle after edits: ${idle2.draws} draws/frame, no uploads, no links`);

  // Case switch: the page's case comes from its URL; switching starts clean.
  await h.open("0");
  s = await ties(page);
  check(visibleOf(s).length === 0 && Object.values(s).every((t) => t.vertices === 0), "switch to case 0: no ligatures carried over");
});

// ---------------------------------------------------------------- case 0 (all steel, mixed)
await run(1280, 800, "0", async (page, h) => {
  let s = await ties(page);
  check(visibleOf(s).length === 0, "case 0 opens with no ligatures");
  await h.lig("Both arches", "steel"); await h.closeLig();
  s = await ties(page);
  check(ALL.every((fdi) => s[fdi].visible && s[fdi].material === STEEL && s[fdi].followsBracket), "case 0: 20 steel ligatures, each following its bracket");
  await h.lig("Upper", "Purple"); await h.closeLig();
  s = await ties(page);
  check(UPPER.every((fdi) => s[fdi].material === "BM_OTie_Purple") && LOWER.every((fdi) => s[fdi].material === STEEL), "case 0: upper Purple O-ties, lower steel");
  const idle = await frames(page);
  check(idle.uploads === 0 && idle.links === 0, `case 0 idle, mixed: ${idle.draws} draws/frame, 0 uploads, 0 links`);
});

// ---------------------------------------------------------------- narrow screens
for (const [w, hgt] of [[390, 844], [768, 1024]]) {
  await run(w, hgt, "1", async (page, h) => {
    await h.ligPanel(); await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const r = document.querySelector(".clinical-viewer__ties-panel").getBoundingClientRect();
      const t = document.querySelector(".clinical-viewer__ties-trigger").getBoundingClientRect();
      const b = [...document.querySelectorAll(".clinical-viewer__ties-panel button")].map((x) => x.getBoundingClientRect());
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: document.scrollingElement.scrollWidth, trig: t.right, minTarget: Math.min(...b.map((x) => x.height)) };
    });
    check(m.left >= 0 && m.right <= m.vw && m.scroll <= m.vw && m.trig <= m.vw, `${w}px: panel ${Math.round(m.left)}..${Math.round(m.right)} within ${m.vw}, page scroll width ${m.scroll}`);
    check(m.bottom <= m.vh, `${w}px: panel bottom ${Math.round(m.bottom)} within the viewport height ${m.vh}`);
    log(`INFO  ${w}px: smallest panel button ${Math.round(m.minTarget)} px tall`);
    await h.lig("Both arches", "steel");
    await h.shot(`v-narrow-${w}`);
    check(visibleOf(await ties(page)).length === 20, `${w}px: applying steel works`);
    // Outside click closes.
    await page.mouse.click(5, Math.round(m.vh / 2)); await page.waitForTimeout(250);
    log(`INFO  ${w}px: click at the canvas edge ${(await panelOpen(page)) ? "keeps the panel open (canvas clicks pick teeth)" : "closed the panel"}`);
  });
}

log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
fs.writeFileSync(`${out}/verify-d6g.txt`, lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
