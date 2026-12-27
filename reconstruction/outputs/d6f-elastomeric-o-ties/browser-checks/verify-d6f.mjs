// D6F functional verification in the real viewer (hardware WebGL):
//   node verify-d6f.mjs <out-dir>
// Drives the O-tie control and the model the way a clinician does, and reads
// the scene (exposed read-only by d6flib) plus WebGL hooks to check state,
// rebuilds, uploads, program links and buffer lifetime.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6flib.mjs";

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
const MOLARS = ["16", "17", "26", "27", "36", "37", "46", "47"];
const NAMES = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const TOOTH = { 1: "central-incisor", 2: "lateral-incisor", 3: "canine", 4: "first-premolar", 5: "second-premolar", 6: "first-molar", 7: "second-molar" };
const crownName = (fdi) => `${NAMES[fdi[0]]}-${TOOTH[fdi[1]]}`;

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

// Scene state of every O-tie mesh.
const ties = (page) => page.evaluate(() => {
  const { scene } = window.__bm3; const out = {};
  const brackets = {};
  scene.traverse((o) => { if (/^BM_Approved_/.test(o.name)) brackets[o.name.split("_").pop()] = o; });
  scene.traverse((o) => {
    if (!o.name.startsWith("BM_OTie_")) return;
    const fdi = o.name.slice(8); const pos = o.geometry.getAttribute("position");
    let shown = o.visible; for (let p = o.parent; p; p = p.parent) if (!p.visible) shown = false;
    out[fdi] = {
      visible: shown, geometry: o.geometry.uuid, material: o.material.name, vertices: pos ? pos.count : 0,
      sample: pos ? Array.from(pos.array.slice(0, 9)).map((v) => +v.toFixed(4)) : [],
      followsBracket: brackets[fdi] ? o.matrix.equals(brackets[fdi].matrix) : null,
      bracketVisible: brackets[fdi] ? brackets[fdi].visible : null,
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
const status = (page) => page.locator(".clinical-viewer__ties-foot [role=status]").textContent();
// Visible trigger text (without the screen-reader-only phrases) and its full accessible text.
const trigger = (page) => page.locator(".clinical-viewer__ties-trigger").evaluate((b) => {
  const c = b.cloneNode(true); c.querySelectorAll(".clinical-viewer__sr-only").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " ").trim();
});
const triggerSpoken = async (page) => (await page.locator(".clinical-viewer__ties-trigger").evaluate((b) => b.textContent)).replace(/\s+/g, " ").trim();
// The accessible name as the browser computes it.
const triggerName = (page) => page.locator(".clinical-viewer__ties-trigger").evaluate((b) => b.textContent);

// A screen point on a crown whose first visible hit is the crown itself
// (not its bracket), so a plain click selects the tooth.
async function crownPoint(page, fdi) {
  return page.evaluate((name) => {
    const { scene, camera } = window.__bm3; const T = window.__T;
    const tooth = scene.getObjectByName(name); if (!tooth) return null;
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    const box = new T.Box3().setFromObject(tooth); const ray = new T.Raycaster();
    // What the viewer's picking sees: crowns, gums and appliances.
    const pickable = []; scene.traverse((o) => {
      if (!o.isMesh) return;
      let a = o; while (a && !/^BM_Approved_|^BM_Stationary_Gingiva$/.test(a.name)) a = a.parent;
      if (o.userData.bmBase || a) pickable.push(o);
    });
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    for (const fy of [0.75, 0.25, 0.85, 0.15, 0.65, 0.35]) for (const fx of [0.5, 0.35, 0.65]) {
      const p = new T.Vector3(box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, (box.min.z + box.max.z) / 2);
      // Push the point to the crown's facial surface along the view ray.
      const ndc = p.clone().project(camera);
      if (Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      ray.setFromCamera({ x: ndc.x, y: ndc.y }, camera);
      const hit = ray.intersectObjects(pickable, false).find((h) => shown(h.object) && !h.object.name.startsWith("BM_OTie_") && h.object.type === "Mesh" && !(h.object.parent && /Transform|Gizmo/.test(h.object.parent.type || "")));
      if (hit && hit.object === tooth) return { x: canvas.left + (ndc.x + 1) / 2 * canvas.width, y: canvas.top + (1 - ndc.y) / 2 * canvas.height };
    }
    return null;
  }, crownName(fdi));
}
// Presets ease the camera in: wait until it has stopped moving.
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
// The screen point of a tie vertex (a mesial/distal run, over the crown).
async function tiePoint(page, fdi) {
  return page.evaluate((fdi) => {
    const { scene, camera } = window.__bm3; const T = window.__T;
    const tie = scene.getObjectByName("BM_OTie_" + fdi); const pos = tie.geometry.getAttribute("position");
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    // Pick the vertex with the largest |x| and most facial z: the run over the wire.
    let best = 0; let score = -Infinity; const v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const s = Math.abs(v.x) - v.z * 0.5; if (s > score) { score = s; best = i; } }
    v.fromBufferAttribute(pos, best).applyMatrix4(tie.matrixWorld).project(camera);
    return { x: canvas.left + (v.x + 1) / 2 * canvas.width, y: canvas.top + (1 - v.y) / 2 * canvas.height };
  }, fdi);
}
// Gizmo handle by colour (TransformControls draws unlit primaries).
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
  check(Object.keys(s).length === 20 && [...UPPER, ...LOWER].every((fdi) => s[fdi]), `20 tie meshes, one per twin bracket (ready ${ready} ms)`);
  check(MOLARS.every((fdi) => !s[fdi]), "no tie mesh on any of the 8 molar tubes");
  check(visibleOf(s).length === 0 && Object.values(s).every((t) => t.vertices === 0), "default: no ties shown, no tie geometry built (D6E appearance)");
  check((await trigger(page)) === "O-ties" && (await page.getByRole("button", { name: "O-tie settings: O-ties (none)", exact: true }).count()) === 1, `trigger shows "${await trigger(page)}"; accessible name "O-tie settings: O-ties (none)"`);
  const idle0 = await frames(page);
  check(idle0.uploads === 0 && idle0.links === 0, `idle, ties off: ${idle0.draws} draws/frame, ${idle0.uploads} uploads, ${idle0.links} links`);

  // Keyboard: open, focus lands on the checked scope, arrows move, Escape returns focus.
  await page.locator(".clinical-viewer__ties-trigger").focus();
  await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await panelOpen(page), "Enter on the trigger opens the panel");
  let focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-checked") === "true" && document.activeElement.textContent);
  check(focused === "Both arches", `focus moves to the checked scope (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent + "|" + document.activeElement?.getAttribute("aria-checked"));
  check(focused === "Upper|true", `ArrowRight selects the next scope (${focused})`);
  await page.keyboard.press("Tab"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent);
  check(focused === "Pearl", `Tab reaches the colour group at one stop (${focused})`);
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120);
  focused = await page.evaluate(() => document.activeElement?.textContent);
  check(focused === "Blue", `arrow keys move between colours (${focused})`);
  await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  s = await ties(page);
  check(visibleOf(s).join() === [...UPPER].sort().join() && UPPER.every((fdi) => s[fdi].material === "BM_OTie_Blue"), "keyboard: Enter on Blue ties the upper arch blue");
  check(await page.locator(".clinical-viewer__ties-colours button", { hasText: "Blue" }).getAttribute("aria-pressed") === "true", "applied colour is announced with aria-pressed and a check mark, not colour alone");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  check(!(await panelOpen(page)) && await page.evaluate(() => document.activeElement?.classList.contains("clinical-viewer__ties-trigger")), "Escape closes and returns focus to the trigger");

  // Flow 1: pearl on all.
  const before = await gl(page);
  await h.ties("Both arches", "Pearl");
  const applied = await gl(page);
  s = await ties(page);
  check(visibleOf(s).length === 20 && Object.values(s).every((t) => t.material === "BM_OTie_Pearl"), "apply Pearl to both arches: 20 pearl ties");
  check(Object.values(s).every((t) => t.followsBracket && t.vertices === 2240), "every tie takes its bracket's live matrix (scale once); 2240 vertices each");
  check((await status(page)).trim() === "20 of 20 tied · Pearl", `status: ${(await status(page)).trim()}`);
  log(`INFO  applying to 20 teeth: ${applied.uploads - before.uploads} buffer uploads, ${applied.links - before.links} program links (one-time)`);
  const idle1 = await frames(page);
  check(idle1.uploads === 0 && idle1.links === 0, `idle, 20 ties: ${idle1.draws} draws/frame (+${(idle1.draws - idle0.draws).toFixed(1)}), 0 uploads, 0 links`);
  await h.shot("v-all-pearl");

  // Flow 2: recolour upper -> no geometry touched.
  const g0 = await gl(page);
  await h.ties("Upper", "Teal");
  const g1 = await gl(page); const s2 = await ties(page);
  check(UPPER.every((fdi) => s2[fdi].material === "BM_OTie_Teal") && LOWER.every((fdi) => s2[fdi].material === "BM_OTie_Pearl"), "recolour upper Teal; lower stays Pearl");
  check(sameGeometry(s, s2, [...UPPER, ...LOWER]) && g1.uploads === g0.uploads, `colour change touches no geometry (${g1.uploads - g0.uploads} uploads, ${g1.links - g0.links} links)`);

  // Orbit with the panel open: no rebuild, panel stays.
  const o0 = await gl(page);
  await h.orbit(160, 40);
  const o1 = await gl(page); const s3 = await ties(page);
  check(await panelOpen(page), "an orbit drag on the model keeps the panel open");
  check(sameGeometry(s2, s3, [...UPPER, ...LOWER]) && o1.uploads === o0.uploads && o1.links === o0.links, `camera orbit: no tie regeneration (${o1.uploads - o0.uploads} uploads, ${o1.links - o0.links} links)`);
  await h.view("Front");

  // Flow 3: select one lower bracket in the model and recolour it.
  await select(page, "34");
  check(!(await panelOpen(page)), "the Front view button counts as an outside click and closed the panel");
  await h.tiesPanel(); await page.waitForTimeout(200);
  check((await page.getByRole("radiogroup", { name: "Apply O-ties to" }).getByRole("radio", { name: "Tooth 34" }).getAttribute("aria-checked")) === "true", "a tooth selected while the panel was closed (34) is the target when it reopens");
  await page.getByRole("group", { name: /O-tie colour for tooth 34/ }).getByRole("button", { name: "Red", exact: true }).click(); await page.waitForTimeout(250);
  let s4 = await ties(page);
  check(s4["34"].material === "BM_OTie_Red" && s4["33"].material === "BM_OTie_Pearl" && s4["35"].material === "BM_OTie_Pearl" && s4["11"].material === "BM_OTie_Teal", "recolour one lower bracket (34 red); neighbours and upper unchanged");
  check((await trigger(page)) === "O-ties 20" && (await page.getByRole("button", { name: "O-tie settings: O-ties 20 of 20 brackets tied", exact: true }).count()) === 1, `trigger keeps the overall count; accessible name "O-tie settings: O-ties 20 of 20 brackets tied"`);

  // Flow 4: remove one tie.
  await select(page, "12");
  await page.locator(".clinical-viewer__ties-remove").click(); await page.waitForTimeout(250);
  s4 = await ties(page);
  check(!s4["12"].visible && s4["12"].vertices === 0 && s4["11"].visible && s4["13"].visible, "remove one tie (12): released and disposed; 11 and 13 kept");

  // A molar selection: no target, honest message, colours disabled.
  await select(page, "36");
  const molarStatus = (await status(page)).trim();
  check(molarStatus === "Tooth 36 has a molar tube: no O-tie." && await page.locator(".clinical-viewer__ties-colours button").first().isDisabled(), `molar selection: "${molarStatus}", colours disabled`);

  // Picking: a click on a tie lands on what is behind it (tie never intercepts).
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  await h.view("Front");
  const picked = await page.evaluate(() => {
    const { scene } = window.__bm3; const T = window.__T; const ray = new T.Raycaster();
    const tie = scene.getObjectByName("BM_OTie_11"); const hits = [];
    tie.raycast(ray, hits); return hits.length;
  });
  check(picked === 0, "tie meshes never raycast (selection and gizmo unaffected)");
  const tp = await tiePoint(page, "21");
  await page.mouse.click(tp.x, tp.y); await page.waitForTimeout(400);
  const selectedName = await page.locator(".clinical-viewer__controls").count();
  log(`INFO  click on tie 21's mesial run selects a tooth behind it: ${selectedName ? "yes" : "no (background)"}`);

  // Flow 5 and 6: remove one arch, then all.
  await h.ties("Lower", null);
  s4 = await ties(page);
  check(LOWER.every((fdi) => !s4[fdi].visible) && visibleOf(s4).length === 9, "remove the lower arch: 0 lower, 9 upper remain");
  await h.ties("Both arches", null);
  s4 = await ties(page);
  check(visibleOf(s4).length === 0 && Object.values(s4).every((t) => t.vertices === 0), "remove all: no ties, all tie geometry released");
  check(!(await trigger(page)).match(/\d/), "trigger shows no count once all are removed");
  await h.closeTies();

  // Resource stability over apply/remove cycles (baseline after the gizmo has been shown).
  await page.waitForTimeout(300); const live0 = (await gl(page)).live;
  for (let i = 0; i < 6; i++) { await h.ties("Both arches", i % 2 ? "Black" : "Pink"); await h.ties("Both arches", null); }
  await h.closeTies(); await page.waitForTimeout(300);
  const live1 = (await gl(page)).live;
  check(live1 === live0, `6 apply/remove cycles: live GL buffers ${live0} -> ${live1}`);

  // Layers and views with all ties on.
  await h.ties("Both arches", "Pearl"); await h.closeTies();
  const base = await ties(page);
  await h.layer("Brackets", false);
  check(visibleOf(await ties(page)).length === 0, "Brackets hidden: ties hidden");
  await h.layer("Brackets", true);
  await h.layer("Wire", false);
  let sw = await ties(page);
  check(visibleOf(sw).length === 20 && sameGeometry(base, sw, [...UPPER, ...LOWER]), "Wire hidden: ties stay, same geometry");
  await h.layer("Wire", true);
  await h.layer("Gums", false);
  check(visibleOf(await ties(page)).length === 20, "Gums hidden: ties independent");
  await h.layer("Gums", true);
  for (const [view, expect] of [["Upper", UPPER], ["Lower", LOWER], ["Right", null], ["Left", null], ["Front", null]]) {
    await h.view(view); const v = visibleOf(await ties(page));
    if (expect) check(v.join() === [...expect].sort().join(), `${view} view (isolated arch): only ${view.toLowerCase()} ties shown`);
    else check(v.length === 20, `${view} view: 20 ties`);
  }

  // Wire changes: size rebuilds that arch's ties only; material alone rebuilds nothing.
  const w0 = await ties(page);
  await h.wire("upper", "ss", ".019 × .025");
  const w1 = await ties(page);
  check(UPPER.every((fdi) => w1[fdi].geometry !== w0[fdi].geometry) && sameGeometry(w0, w1, LOWER), "upper .019 × .025 SS: upper ties rebuilt to the new section, lower untouched");
  await h.wire("upper", "niti", ".019 × .025");
  const w2 = await ties(page);
  check(sameGeometry(w1, w2, [...UPPER, ...LOWER]), "material-only change (SS -> NiTi): no tie rebuild");
  await h.wire("upper", "niti", ".016");
  const w3 = await ties(page);
  check(UPPER.every((fdi) => JSON.stringify(w3[fdi].sample) === JSON.stringify(w0[fdi].sample)), "back to .016 NiTi: upper ties return to the identical shape");

  // Tooth edit: translate and rotate 13, ties follow; Reset restores exactly.
  await h.view("Front");
  const e0 = await ties(page);
  await select(page, "13");
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  const red = await findColour(page, "r > 200 && g < 60 && b < 60");
  if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, 40, 0);
  const e1 = await ties(page);
  check(e1["13"].followsBracket && e1["13"].geometry !== e0["13"].geometry, "translate 13: its tie follows the bracket and re-fits to the wire");
  log(`INFO  ties rebuilt by the translation: ${Object.keys(e1).filter((fdi) => e1[fdi].geometry !== e0[fdi].geometry).sort().join(", ")}`);
  await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
  const ring = await findColour(page, "b > 200 && r < 60 && g < 90");
  if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, 0, 40);
  const e2 = await ties(page);
  check(e2["13"].followsBracket && JSON.stringify(e2["13"].sample) !== JSON.stringify(e0["13"].sample) || e2["13"].geometry !== e1["13"].geometry, "rotate 13: tie follows");
  await h.shot("v-edit-13");
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
  const e3 = await ties(page);
  check(Object.keys(e0).every((fdi) => JSON.stringify(e3[fdi].sample) === JSON.stringify(e0[fdi].sample) && e3[fdi].followsBracket), "Reset tooth: every tie returns to its exact original shape and pose");
  const idle2 = await frames(page);
  check(idle2.uploads === 0 && idle2.links === 0, `idle after edits: ${idle2.draws} draws/frame, no uploads, no links`);
});

// ---------------------------------------------------------------- case 0 (no leakage, all ties)
await run(1280, 800, "0", async (page, h) => {
  let s = await ties(page);
  check(visibleOf(s).length === 0, "case 0 opens with no ties (nothing carried over from case 1)");
  await h.ties("Upper", "Purple"); await h.ties("Lower", "Silver grey"); await h.closeTies();
  s = await ties(page);
  check(UPPER.every((fdi) => s[fdi].visible && s[fdi].material === "BM_OTie_Purple") && LOWER.every((fdi) => s[fdi].visible && s[fdi].material === "BM_OTie_Silver"), "case 0: upper Purple, lower Silver grey (20 ties)");
  check(Object.values(s).every((t) => t.followsBracket), "case 0: ties follow their brackets");
});

// ---------------------------------------------------------------- narrow screens
for (const [w, hgt] of [[390, 844], [768, 1024]]) {
  await run(w, hgt, "1", async (page, h) => {
    await h.tiesPanel(); await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const r = document.querySelector(".clinical-viewer__ties-panel").getBoundingClientRect();
      const t = document.querySelector(".clinical-viewer__ties-trigger").getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: document.scrollingElement.scrollWidth, trig: t.right };
    });
    check(m.left >= 0 && m.right <= m.vw && m.scroll <= m.vw && m.trig <= m.vw, `${w}px: panel ${Math.round(m.left)}..${Math.round(m.right)} within ${m.vw}, page scroll width ${m.scroll}`);
    await h.ties("Both arches", "Blue");
    await h.shot(`v-narrow-${w}`);
    check(visibleOf(await ties(page)).length === 20, `${w}px: applying works`);
  });
}

log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
fs.writeFileSync(`${out}/verify-d6f.txt`, lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
