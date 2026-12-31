// D6F browser harness: drives the real /appliance-preview viewer in Chrome with
// hardware WebGL. Read-only instrumentation: served three.js chunks are
// patched in flight to expose the renderer, scene, OrbitControls and a few
// classes to the test (no product source changes).
import fs from "node:fs";
import { chromium } from "playwright-core";

export const BASE = process.env.BM_BASE || "http://localhost:5320";
const EXPOSE = ["WebGLRenderer", "OrbitControls", "Raycaster", "Vector3", "Matrix4", "Box3", "Mesh", "Quaternion", "Scene", "Object3D"];

export async function start({ width = 1280, height = 800, dpr = 1, instrument = true, init, more = {} } = {}) {
  const browser = await chromium.launch({ channel: "chrome", headless: process.env.HEADED !== "1",
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc"] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers: "block", ...more });
  if (instrument) {
    await context.route(/\/deps\/.*\.js/, async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      let patch = "";
      for (const name of EXPOSE) {
        const m = body.match(new RegExp(`\\b(?:var|let|const) (_?${name}\\d*) = class\\b`)) || body.match(new RegExp(`\\bclass (${name}\\d*) (extends [\\w$.]+ )?\\{`));
        if (m) patch += `;(window.__T ||= {})[${JSON.stringify(name)}] = ${m[1]};`;
      }
      // render() is an instance method; the scene is captured where it updates
      // its world matrices each frame, the camera from OrbitControls.
      const sc = body.match(/\b(?:var|let|const) (Scene\d*) = class extends (\w+)/);
      if (sc) {
        patch += `;{const u=${sc[2]}.prototype.updateMatrixWorld;${sc[1]}.prototype.updateMatrixWorld=function(f){const b=(window.__bm3 ||= {});b.scene=this;b.camera=window.__orbit?.object;return u.call(this,f);};}`;
      }
      const oc = body.match(/\b(?:var|let|const) (OrbitControls\d*) = class\b/) || body.match(/\bclass (OrbitControls\d*) /);
      if (oc) {
        const id = oc[1];
        patch += `;{const u=${id}.prototype.update;${id}.prototype.update=function(...a){window.__orbit=this;return u.apply(this,a);};}`;
      }
      if (patch) body = body.replace(/\/\/# sourceMappingURL=.*$/m, "") + "\n" + patch + "\n";
      await route.fulfill({ response, body, headers: { ...response.headers(), "content-length": String(Buffer.byteLength(body)) } });
    });
  }
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
  return { browser, context, page, logs };
}

export function helpers(page, out) {
  if (out) fs.mkdirSync(out, { recursive: true });
  const h = {
    async open(c, base = BASE) {
      const t0 = Date.now();
      await page.goto(`${base}/appliance-preview?case=${c}`);
      await page.waitForSelector(".clinical-viewer canvas");
      await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
      const ms = Date.now() - t0;
      await page.waitForFunction(() => window.__bm3?.scene?.getObjectByName?.("BM_Approved_standard_11") || !window.__T, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(900);
      return ms;
    },
    async view(name) { await page.getByRole("group", { name: "3D camera view" }).getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(450); },
    async layer(label, on) {
      const b = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: label, exact: true });
      if (((await b.getAttribute("aria-pressed")) === "true") !== on) await b.click();
      await page.waitForTimeout(220);
    },
    wireTrigger: () => page.locator(".clinical-viewer__wire-trigger"),
    async wire(arch, material, size) {
      const label = arch === "upper" ? "Upper" : "Lower";
      if ((await page.locator(".clinical-viewer__wire-panel:not([data-leaving])").count()) === 0) await h.wireTrigger().click();
      await page.getByRole("radiogroup", { name: `${label} wire material` }).getByRole("radio", { name: material === "ss" ? /SS/ : /NiTi/ }).click();
      await page.getByRole("radiogroup", { name: `${label} wire size, nominal inches` }).getByRole("radio", { name: size, exact: true }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
    },
    async bothWires(material, size) { await h.wire("upper", material, size); await h.wire("lower", material, size); },
    tieTrigger: () => page.locator(".clinical-viewer__ties-trigger"),
    async tiesPanel() { if ((await page.locator(".clinical-viewer__ties-panel:not([data-leaving])").count()) === 0) await h.tieTrigger().click(); },
    async ties(scope, colour) { // scope: "Both arches" | "Upper" | "Lower" | /Tooth/ ; colour: label | null (remove)
      await h.tiesPanel();
      await page.getByRole("radiogroup", { name: "Apply O-ties to" }).getByRole("radio", { name: scope }).click();
      if (colour) await page.getByRole("group", { name: /O-tie colour/ }).getByRole("button", { name: colour, exact: true }).click();
      else await page.locator(".clinical-viewer__ties-remove").click();
      await page.waitForTimeout(200);
    },
    async closeTies() { if ((await page.locator(".clinical-viewer__ties-panel:not([data-leaving])").count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } },
    // Select a tooth by clicking its projected crown centre (the real picking path).
    async pickTooth(fdi) {
      const p = await page.evaluate((fdi) => {
        const { scene, camera } = window.__bm3; const V = window.__T.Vector3;
        let tooth = null; scene.traverse((o) => { if (o.isMesh && /tooth|incisor|canine|premolar|molar/i.test(String(o.userData.structureId || o.name)) && String(o.userData.structureId || o.name).includes(fdi)) tooth = o; });
        if (!tooth) { scene.traverse((o) => { if (o.isMesh && (o.userData.fdi === fdi)) tooth = o; }); }
        return tooth ? null : null;
      }, fdi);
      return p;
    },
    box: () => page.locator(".clinical-viewer canvas").boundingBox(),
    async orbit(dx, dy, button = "left") {
      const b = await h.box(); const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await page.mouse.move(c.x, c.y); await page.mouse.down({ button });
      await page.mouse.move(c.x + dx, c.y + dy, { steps: 20 }); await page.mouse.up({ button });
      await page.waitForTimeout(500);
    },
    // Exact camera: look at a world target from an offset expressed in a
    // bracket's frame or in world space.
    // inspection: allow the camera inside the viewer's zoom limit (test only).
    async camera({ target, position, up = [0, 1, 0] }, inspection = true) {
      await page.evaluate(([t, p, u, insp]) => {
        const o = window.__orbit; const cam = window.__bm3.camera;
        if (insp) o.minDistance = 0;
        o.target.set(...t); cam.position.set(...p); cam.up.set(...u); cam.lookAt(...t); o.update();
      }, [target, position, up, inspection]);
      await page.waitForTimeout(350);
    },
    shot: (name, clip) => page.screenshot({ path: `${out}/${name}.png`, clip }),
  };
  return h;
}

// World pose of a named object (bracket "BM_Approved_<family>_<fdi>" or tie
// "BM_OTie_<fdi>") as origin + axes, for bracket-relative cameras.
export async function bracketFrame(page, fdi) {
  return page.evaluate((fdi) => {
    const { scene } = window.__bm3;
    let obj = null; scene.traverse((o) => { if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + fdi)) obj = o; });
    if (!obj) return null;
    const e = obj.matrix.elements;
    const sx = Math.hypot(e[0], e[1], e[2]);
    const slot = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(obj.matrix);
    return { slot: slot.toArray(), x: [e[0] / sx, e[1] / sx, e[2] / sx], y: [e[4] / sx, e[5] / sx, e[6] / sx], z: [e[8] / sx, e[9] / sx, e[10] / sx], scale: sx, name: obj.name };
  }, fdi);
}

// A camera looking at a bracket's slot from a direction given in the
// bracket's own frame (x mesiodistal, y gingival, z lingual), at a distance in
// multiples of the bracket's scaled height.
export function bracketCamera(frame, dir, distance = 3.2, upLocal = [0, 1, 0]) {
  const toWorld = (v) => [0, 1, 2].map((k) => frame.x[k] * v[0] + frame.y[k] * v[1] + frame.z[k] * v[2]);
  const d = toWorld(dir); const n = Math.hypot(...d);
  const span = frame.scale * 26.4 * distance; // bracket height in world units x distance
  const position = frame.slot.map((s, k) => s + d[k] / n * span);
  return { target: frame.slot, position, up: toWorld(upLocal) };
}

// Presets ease the camera in: wait until it has stopped moving.
export async function settle(page) {
  await page.evaluate(() => new Promise((resolve) => {
    let last = ""; let same = 0;
    const tick = () => { const c = window.__bm3.camera; const k = [...c.position.toArray(), ...c.quaternion.toArray()].map((v) => v.toFixed(5)).join(); same = k === last ? same + 1 : 0; last = k; if (same >= 6) resolve(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }));
  await page.waitForTimeout(150);
}
const QUAD = { 1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right" };
const KIND = { 1: "central-incisor", 2: "lateral-incisor", 3: "canine", 4: "first-premolar", 5: "second-premolar", 6: "first-molar", 7: "second-molar" };
// Select a tooth the way a clinician does: a plain click on a point of its
// crown that is the first thing the viewer's picking would hit there.
export async function selectTooth(page, fdi) {
  await settle(page);
  const p = await page.evaluate((name) => {
    const { scene, camera } = window.__bm3; const T = window.__T;
    const tooth = scene.getObjectByName(name); if (!tooth) return null;
    const canvas = document.querySelector(".clinical-viewer canvas").getBoundingClientRect();
    const box = new T.Box3().setFromObject(tooth); const ray = new T.Raycaster();
    const pickable = []; scene.traverse((o) => { if (!o.isMesh) return; let a = o; while (a && !/^BM_Approved_|^BM_Stationary_Gingiva$/.test(a.name)) a = a.parent; if (o.userData.bmBase || a) pickable.push(o); });
    const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
    const grid = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8]; for (const [fy, fx] of [...[0.75, 0.25, 0.85, 0.15, 0.65, 0.35].flatMap((y) => [0.5, 0.35, 0.65].map((x) => [y, x])), ...grid.flatMap((y) => grid.map((x) => [y, x]))]) {
      const v = new T.Vector3(box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, (box.min.z + box.max.z) / 2).project(camera);
      if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) continue;
      // The point and its 4 px neighbours must all hit this crown first.
      const px = 8 / canvas.width, py = 8 / canvas.height;
      const agree = [[0, 0], [px, 0], [-px, 0], [0, py], [0, -py]].every(([dx, dy]) => {
        ray.setFromCamera({ x: v.x + dx, y: v.y + dy }, camera);
        const hit = ray.intersectObjects(pickable, false).find((x) => shown(x.object));
        return hit && hit.object === tooth;
      });
      if (agree) return { x: canvas.left + (v.x + 1) / 2 * canvas.width, y: canvas.top + (1 - v.y) / 2 * canvas.height };
    }
    return null;
  }, `${QUAD[fdi[0]]}-${KIND[fdi[1]]}`);
  if (!p) throw new Error("no clickable crown point for " + fdi);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(450);
}
// Gizmo handle by colour (TransformControls draws unlit primaries).
export async function findColour(page, test) {
  const png = await page.screenshot();
  return page.evaluate(async ([b64, test]) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, bmp.width, bmp.height).data; const f = new Function("r", "g", "b", "return " + test);
    const pts = []; for (let y = 60; y < bmp.height; y += 2) for (let X = 0; X < bmp.width; X += 2) { const i = (y * bmp.width + X) * 4; if (f(d[i], d[i + 1], d[i + 2])) pts.push([X, y]); }
    if (pts.length < 6) return null;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    pts.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
    const scale = window.devicePixelRatio || 1;
    return { x: pts[0][0] / scale, y: pts[0][1] / scale, n: pts.length };
  }, [png.toString("base64"), test]);
}
export async function dragFrom(page, p, dx, dy) {
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 14 }); await page.mouse.up(); await page.waitForTimeout(500);
}

export const relevant = (logs) => logs.filter((l) => !l.includes("[vite]") && !l.includes("React DevTools") &&
  !l.includes("THREE.Clock") && !l.includes("Service Worker") && !/^\[(log|debug|info)\]/.test(l));
