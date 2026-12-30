// Baseline of the viewer before the redesign: pictures, canvas area taken by controls, toolbar rows, and what covers the model.
//   BM_OLD=<dev> node baseline.mjs <out>
import { start, helpers, settle, watchdog, OLD, STRESS, relevant } from "./v1lib.mjs";
import fs from "node:fs";
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const sizes = [[1920, 1080], [1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [390, 844], [844, 390]];
const rows = [];
export const measure = (page) => page.evaluate(() => {
  const c = document.querySelector(".clinical-viewer canvas").getBoundingClientRect(); const r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
  const groups = [...document.querySelectorAll(".clinical-viewer__toolbar > *")].map(r); const buttons = [...document.querySelectorAll(".clinical-viewer__toolbar > * button")].filter((b) => !b.closest('[role="dialog"]') && b.getBoundingClientRect().width);
  const tops = new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top)));
  const { scene, camera } = window.__bm3; const V = window.__T.Vector3; const m = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
  scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isMesh || !o.userData.bmBase) return; for (let q = o; q; q = q.parent) if (!q.visible) return; const p = o.geometry.getAttribute("position"); for (let i = 0; i < p.count; i += 9) { const v = new V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(camera); const x = c.left + (v.x + 1) / 2 * c.width, y = c.top + (1 - v.y) / 2 * c.height; m.l = Math.min(m.l, x); m.r = Math.max(m.r, x); m.t = Math.min(m.t, y); m.b = Math.max(m.b, y); } });
  return { canvas: r(document.querySelector(".clinical-viewer canvas")), groups, rows: tops.size, buttons: buttons.length, clipped: buttons.filter((b) => { const q = b.getBoundingClientRect(); return q.right > innerWidth + 1 || q.left < -1 || q.bottom > innerHeight + 1; }).length, crowns: [m.l, m.t, m.r, m.b].map(Math.round), crownW: Math.round(m.r - m.l), crownH: Math.round(m.b - m.t) };
});
if (process.argv[1].endsWith("baseline.mjs")) {
  for (const c of ["1", "0"]) for (const [w, hh] of sizes) {
    if (c === "0" && w !== 1280) continue;
    const { browser, page, logs } = await start({ width: w, height: hh, init: watchdog, more: w < 900 ? { hasTouch: true } : {} }); const h = helpers(page, out);
    const ms = await h.open(c, OLD); await h.biteChecked(); await settle(page);
    const m = await measure(page); rows.push({ c, w, hh, ms, ...m }); console.log(JSON.stringify(rows.at(-1)));
    await h.shot(`c${c}-${w}x${hh}`);
    if (w === 1280 || w === 1366 || w === 390 || w === 768) {
      await h.coilPanel(); await page.waitForTimeout(1200); await settle(page); await h.shot(`c${c}-${w}x${hh}-coil`); await h.closeCoil();
      await h.bitePanel(); await page.waitForTimeout(600); await settle(page); await h.shot(`c${c}-${w}x${hh}-bite`); await h.closeBite(); await settle(page);
      await h.pick("13"); await h.shot(`c${c}-${w}x${hh}-tooth13`);
    }
    if (w === 1280) { await h.deselect(); await h.view("Front"); await h.build({ ...STRESS, ties: [["Upper", "Blue"], ["Lower", "steel"]] }); await h.view("Front"); await settle(page); await h.shot(`c${c}-loaded`); }
    const e = relevant(logs); if (e.length) console.log("logs", e.slice(0, 4)); await browser.close();
  }
  fs.writeFileSync(out + "/baseline.json", JSON.stringify(rows, null, 1));
}
