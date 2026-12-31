// Framing of every preset, measured from the vertices actually drawn:  node framing.mjs <base> <W> <H> <out> [case ...]
// Reports, in CSS px, the crown/gum/attachment bounds against the free area (canvas below the toolbar, above the credit).
import fs from "node:fs"; import { start, helpers, settle, watchdog, STRESS } from "./d6klib.mjs";
export const measure = (page) => page.evaluate(() => {
  const { scene, camera } = window.__bm3, V = window.__T.Vector3; scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const c = document.querySelector(".clinical-viewer canvas").getBoundingClientRect(); const v = new V();
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  const boxes = {}; const add = (k, x, y) => { const b = (boxes[k] ||= [Infinity, Infinity, -Infinity, -Infinity]); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  scene.traverse((o) => { if (!o.isMesh || !shown(o) || !o.geometry.getAttribute("position")) return; let p = o, k = null; for (; p; p = p.parent) { if (/^BM_Stationary/.test(p.name)) k = "gums"; else if (/^BM_/.test(p.name)) k = "appliances"; if (k) break; } if (!k && o.userData.bmBase) k = "crowns"; if (!k && o.userData.pathKey) k = "appliances"; if (!k) return;
    const a = o.geometry.getAttribute("position"); const step = Math.max(1, Math.floor(a.count / 1500)); for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).project(camera); const x = c.left + (v.x + 1) / 2 * c.width, y = c.top + (1 - v.y) / 2 * c.height; add(k, x, y); add("all", x, y); } });
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); };
  for (const k in boxes) boxes[k] = boxes[k].map(Math.round);
  return { canvas: [c.left, c.top, c.right, c.bottom].map(Math.round), boxes, toolbar: r(".clinical-viewer__toolbar"), panel: r('[role="dialog"]'), credit: r(".clinical-viewer__credit"), controls: r(".clinical-viewer__controls"), distance: +window.__orbit.getDistance().toFixed(3) };
});
if (process.argv[1].endsWith("framing.mjs")) {
  const [base, W, H, out, ...cases] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const { browser, page } = await start({ width: +W, height: +H, dpr: 1, init: watchdog }); const h = helpers(page, out);
  for (const c of cases.length ? cases : ["1", "0"]) for (const cfg of ["default", "full"]) { await h.open(c, base); if (cfg === "full") await h.build({ ...STRESS, ties: [["Upper", "Blue"], ["Lower", "steel"]] });
    for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await h.view(v); await settle(page); const m = await measure(page); const b = m.boxes.all, [L, T, R, B] = m.canvas; const out4 = [L - b[0], (m.toolbar?.[3] ?? T) - b[1], b[2] - R, b[3] - B].map((x) => Math.max(0, Math.round(x))); await h.shot(`${W}-c${c}-${cfg}-${v}`); console.log(`${W}x${H} case ${c} ${cfg.padEnd(7)} ${v.padEnd(5)} model ${JSON.stringify(b)} crowns ${JSON.stringify(m.boxes.crowns)} toolbar bottom ${m.toolbar[3]} | outside L${out4[0]} T(toolbar)${out4[1]} R${out4[2]} B${out4[3]} | d ${m.distance}`); } }
  await browser.close();
}
