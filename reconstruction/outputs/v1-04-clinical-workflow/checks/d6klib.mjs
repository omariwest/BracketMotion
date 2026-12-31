// D6K browser harness: the D6J harness (real controls, real picking, read-only scene access) plus
//  - guard():  an in-page watchdog that reads the rendered frame back after every animation frame,
//              so a blank frame, a lost context, a GL error or a non-finite vertex cannot go unseen;
//  - snap():   everything the appliance layer currently draws, with a content hash per mesh;
//  - audit():  consistency rules that must hold in every state, whatever was applied before it.
import { helpers as elasticHelpers } from "./d6jlib.mjs";
import { selectTooth, findColour, settle } from "./d6jlib.mjs";
export { start, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, DIRS, ENDS } from "./d6jlib.mjs";

export const D6K = process.env.BM || "http://localhost:5350";
export const D6J = process.env.BM_D6J || "http://localhost:5351";
export const RECT = ".019 \u00d7 .025";
export const SIZES = [".014", ".016", ".018", ".016 \u00d7 .022", ".017 \u00d7 .025", RECT];
export const UPPER = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
export const LOWER = ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"];
const QUAD = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const KIND = { 1: "central-incisor", 2: "lateral-incisor", 3: "canine", 4: "first-premolar", 5: "second-premolar", 6: "first-molar", 7: "second-molar" };
export const crownName = (f) => `${QUAD[f[0]]}-${KIND[f[1]]}`;

// Installed before the page's own scripts. The read-back runs inside the same task as the viewer's
// render, before the browser composites, so it sees exactly the frame that is about to be shown.
export const watchdog = () => {
  const w = (window.__w = { frames: 0, drawn: 0, blank: [], lost: 0, errors: [], live: 0, tex: 0, uploads: 0, links: 0, calls: 0, sizes: new Set(), on: false, log: [] });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = get.call(this, type, ...rest);
    if (gl && type === "webgl2" && !gl.__watched) {
      gl.__watched = true;
      const wrap = (name, before) => { const o = gl[name]; gl[name] = function (...a) { before(...a); return o.apply(this, a); }; };
      wrap("createBuffer", () => w.live++); wrap("deleteBuffer", (b) => { if (b) w.live--; });
      wrap("createTexture", () => w.tex++); wrap("deleteTexture", (t) => { if (t) w.tex--; });
      wrap("bufferData", () => w.uploads++); wrap("linkProgram", () => w.links++);
      wrap("drawElements", () => { w.calls++; w.dirty = true; }); wrap("drawArrays", () => { w.calls++; w.dirty = true; });
      this.addEventListener("webglcontextlost", () => w.lost++);
      if (!w.gl) { w.gl = gl; w.canvas = this; }
    }
    return gl;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    cb(t);
    if (!w.on || !w.gl || !w.canvas.isConnected) return;
    if (!w.dirty) return; w.dirty = false;
    w.drawn++;
    const gl = w.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    // One strip across the middle and one down the middle; the dentition always crosses both.
    const row = new Uint8Array(W * 4), col = new Uint8Array(H * 4);
    const bound = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); if (bound) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, H >> 1, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, row); gl.readPixels(W >> 1, 0, 1, H, gl.RGBA, gl.UNSIGNED_BYTE, col);
    if (bound) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bound);
    let seen = 0; for (const a of [row, col]) for (let i = 0; i < a.length; i += 4) if ((w.bg ||= [[237, 241, 247], [255, 255, 255]]).every((b) => Math.abs(a[i] - b[0]) + Math.abs(a[i + 1] - b[1]) + Math.abs(a[i + 2] - b[2]) > 12)) seen++;
    if (seen < 8) w.blank.push({ t: Math.round(t), seen, calls: w.calls, size: [W, H] });
    const e = gl.getError(); if (e) w.errors.push(e);
  });
};

export function helpers(page, out) {
  const h = elasticHelpers(page, out);
  const crownState = (f) => page.evaluate((n) => { const t = window.__bm3.scene.getObjectByName(n), b = t.userData.bmBase; return { moved: +t.position.distanceTo(b.position).toFixed(4), turned: +(2 * Math.acos(Math.min(1, Math.abs(t.quaternion.dot(b.quaternion)))) * 180 / Math.PI).toFixed(2) }; }, crownName(f));
  return Object.assign(h, {
    crownState,
    async watch(on = true) { await page.evaluate((on) => { const w = window.__w; w.on = on; if (on) { w.blank = []; w.errors = []; w.drawn = 0; } }, on); },
    guard: () => page.evaluate(() => { const w = window.__w; const bad = []; let meshes = 0; window.__bm3.scene.traverse((o) => { const p = o.isMesh && o.geometry?.getAttribute?.("position"); if (!p) return; meshes++; let ok = true; for (let i = 0; i < p.array.length; i += 1) if (!Number.isFinite(p.array[i])) { ok = false; break; } if (!ok || o.matrixWorld.elements.some((x) => !Number.isFinite(x))) bad.push(o.name); });
      return { drawn: w.drawn, blank: w.blank.length, firstBlank: w.blank[0] ?? null, lost: w.lost, glErrors: w.errors.length, notFinite: bad, meshes, live: w.live, tex: w.tex, links: w.links }; }),
    snap: () => page.evaluate(() => { const o = {}; window.__bm3.scene.traverse((m) => { let k = /^BM_(OTie|PowerChain|CoilSpring|InterarchElastic)_(.+)$/.exec(m.name); if (!k && m.isMesh && m.userData.pathKey) k = [0, "Wire", null]; if (!k) return; const p = m.geometry.getAttribute("position"); let hash = 0; if (p) for (let i = 0; i < p.array.length; i++) hash = (hash * 31 + Math.round(p.array[i] * 1e4)) | 0; let shown = m.visible; for (let q = m.parent; q; q = q.parent) if (!q.visible) shown = false; const e = m.matrix.elements; let pose = 0; for (const x of e) pose = (pose * 31 + Math.round(x * 1e4)) | 0; let key = k[1] + " " + k[2]; if (k[1] === "Wire") { if (m.geometry.boundingBox === null) m.geometry.computeBoundingBox(); key = "Wire " + (("Wire a" in o) ? "b" : "a"); } o[key] = { shown, n: p ? p.count : 0, hash, pose, id: m.geometry.id, mat: m.material.name }; }); return o; }),
    // Rules for any state. `want` is the intended assignment: ties {fdi: "steel"|label}, chain/coil/elastic, wires, layers, isolation.
    async audit(want) {
      const s = await h.snap(); const f = []; const layer = { brackets: true, wire: true, ...(want.layers || {}) }; const iso = want.isolated ?? null;
      const inArch = (id, arch) => (arch === "upper" ? UPPER : LOWER).includes(id); const span = (c, arch) => { if (!c) return []; const q = arch === "upper" ? UPPER : LOWER; const [a, b] = [q.indexOf(c[0]), q.indexOf(c[1])].sort((x, y) => x - y); return q.slice(a, b + 1); };
      const covered = new Set([...span(want.chain?.upper, "upper"), ...span(want.chain?.lower, "lower")]);
      for (const id of [...UPPER, ...LOWER]) { const m = s["OTie " + id]; const arch = inArch(id, "upper") ? "upper" : "lower"; const expect = Boolean(want.ties?.[id]) && !covered.has(id) && layer.brackets && (!iso || iso === arch); if (!m) { f.push("no tie mesh " + id); continue; } if (m.shown !== expect) f.push(`tie ${id} shown=${m.shown}, expected ${expect}`); if (expect && !m.n) f.push(`tie ${id} empty`); if ((covered.has(id) || !want.ties?.[id]) && m.n) f.push(`tie ${id} keeps ${m.n} vertices while not in use`); if (expect) { const steel = /steel/i.test(m.mat); if (steel !== (want.ties[id] === "steel")) f.push(`tie ${id} drawn as ${m.mat}, assigned ${want.ties[id]}`); } }
      for (const arch of ["upper", "lower"]) { const seen = !iso || iso === arch; for (const [name, key, on] of [["PowerChain", "chain", layer.brackets], ["CoilSpring", "coil", layer.brackets && layer.wire]]) { const m = s[`${name} ${arch}`]; const has = Boolean(want[key]?.[arch]); const expect = has && seen && on; if (m.shown !== expect && !(has && want.tight?.includes(arch) && name === "CoilSpring")) f.push(`${name} ${arch} shown=${m.shown}, expected ${expect}`); if (!has && m.n) f.push(`${name} ${arch} keeps ${m.n} vertices after removal`); } }
      for (const side of ["right", "left"]) { const m = s["InterarchElastic " + side]; const has = want.elastic?.[side]; const blocked = want.blocked?.includes(side); const expect = Boolean(has) && !blocked && layer.brackets && !iso; if (m.shown !== expect) f.push(`elastic ${side} shown=${m.shown}, expected ${expect}`); if (!has && m.n) f.push(`elastic ${side} keeps ${m.n} vertices after removal`); }
      const names = await page.evaluate(() => { const c = {}; window.__bm3.scene.traverse((o) => { if (/^BM_(Approved|OTie|PowerChain|CoilSpring|InterarchElastic|Stationary)_/.test(o.name)) c[o.name] = (c[o.name] || 0) + 1; }); return Object.entries(c).filter(([, n]) => n > 1); }); if (names.length) f.push("duplicate objects " + JSON.stringify(names));
      return { ok: !f.length, faults: f, snap: s };
    },
    // Drag the selected tooth's gizmo: axis "x" (red), "y" (green), "z" (blue).
    // V1-04: Move, Rotate and Reset tooth are in the selected tooth's inspector, the first two under Advanced.
    async toothPage(advanced) { if (!(await page.locator(".clinical-viewer__tooth-trigger").count())) return; if (!(await page.locator(".clinical-viewer__tooth-panel:not([data-leaving])").count())) await page.locator(".clinical-viewer__tooth-trigger").click(); if (advanced && !(await page.locator("details.clinical-viewer__advanced[open]").count())) await page.locator("details.clinical-viewer__advanced summary").click(); await page.waitForTimeout(60); },
    // The inherited checks drive the handles themselves: V1-04 shows them only when asked for.
    async asBefore() { if (process.env.NO_HANDLES || await page.locator(".clinical-viewer__chain-panel, .clinical-viewer__coil-panel").count()) return; const move = page.getByRole("button", { name: "Move", exact: true }); await h.toothPage(true); if (await move.count()) await move.click(); await page.waitForTimeout(60); },
    // Nothing open but what the inspector rests on: the selected tooth or, on a wide screen, the findings.
    resting: () => page.evaluate(() => { const d = [...document.querySelectorAll("[role=dialog]:not([data-leaving])")]; return !d.length || (d.length === 1 && innerWidth >= 1100 && /tooth-panel|bite-panel/.test(d[0].className)); }),
    async gizmo(mode, axis, dx, dy, { hold = false, steps = 14 } = {}) { await h.toothPage(true);
      await page.getByRole("button", { name: mode, exact: true }).click(); await page.waitForTimeout(220);
      const p = await findColour(page, { y: "g > 200 && r < 60 && b < 60", x: "r > 200 && g < 60 && b < 60", z: "b > 200 && r < 60 && g < 90" }[axis]); if (!p) return null;
      await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + dx, p.y + dy, { steps }); if (!hold) { await page.mouse.up(); await page.waitForTimeout(350); } return p;
    },
    // A clinician turns the model until the tooth can be clicked: the current view first, then its own side, then Front.
    async pick(f) { const side = f[0] === "1" || f[0] === "4" ? "Right" : "Left"; for (const v of [null, side, "Front"]) { if (v) { await h.view(v); await settle(page); } try { await selectTooth(page, f); await h.asBefore(); return v; } catch (e) { if (v === "Front") throw e; } } },
    async reset() { await h.toothPage(); await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(350); },
    async deselect() { const b = await h.box(); await page.mouse.click(b.x + 30, b.y + b.height - 90); await page.waitForTimeout(250); },
    // The full Case 1 / Case 0 build through the real controls, returning what is now assigned.
    async build(o) {
      const want = { ties: {}, chain: {}, coil: {}, elastic: {} };
      for (const [scope, choice, teeth] of o.ties || []) { if (/Tooth/.test(scope)) { await h.deselect(); await h.pick(teeth); await h.lig(/Tooth/, choice); } else await h.lig(scope, choice); for (const t of /Tooth/.test(scope) ? [teeth] : scope === "Upper" ? UPPER : scope === "Lower" ? LOWER : [...UPPER, ...LOWER]) { if (choice) want.ties[t] = choice; else delete want.ties[t]; } }
      await h.closeLig(); if ((o.ties || []).some(([s]) => /Tooth/.test(s))) { await h.deselect(); await h.view("Front"); await settle(page); }
      if (o.wires) { for (const arch of ["upper", "lower"]) if (o.wires[arch]) await h.wire(arch, ...o.wires[arch]); }
      for (const arch of ["upper", "lower"]) if (o.chain?.[arch]) { await h.chain(arch, ...o.chain[arch]); want.chain[arch] = o.chain[arch]; } await h.closeChain();
      for (const arch of ["upper", "lower"]) if (o.coil?.[arch]) { await h.coil(arch, ...o.coil[arch]); want.coil[arch] = o.coil[arch]; } await h.closeCoil();
      for (const side of ["right", "left"]) if (o.elastic?.[side]) { await h.elastic(side, o.elastic[side]); want.elastic[side] = o.elastic[side]; }
      return want;
    },
  });
}
// Readable everyday example and the demanding one (Section 5 of the mandate).
export const READABLE = { ties: [["Both arches", "Blue"]], chain: { upper: ["13", "23", "Silver grey"] }, coil: { lower: ["44", "45"] }, elastic: { right: "class2", left: "class2" } };
// V1-02: 43–44 and 42–43 are refused in Case 0, so its demanding build uses the nearest spans that can be drawn.
const CASE0 = process.argv.slice(2).includes("0");
globalThis.LO = (a, b) => (CASE0 ? { "43-33": ["42", "33"], "43-44": ["44", "45"], "45-35": ["42", "35"] }[`${a}-${b}`] : [a, b]);
export const STRESS = {
  ties: [["Upper", "Blue"], ["Lower", "Purple"], ["Tooth", "steel", "15"], ["Tooth", "steel", "24"], ["Tooth", "steel", "45"], ["Tooth", "steel", "34"]],
  wires: { upper: ["ss", RECT], lower: ["ss", RECT] }, chain: { upper: ["13", "23", "Pink"], lower: [CASE0 ? "42" : "43", "33", "Teal"] },
  coil: { upper: ["13", "14"], lower: CASE0 ? ["44", "45"] : ["43", "44"] }, elastic: { right: "class2", left: "class2" },
};

