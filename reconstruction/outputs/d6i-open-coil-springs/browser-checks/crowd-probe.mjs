// Probe: crowd tooth 14 onto 13 (harness-only scene move of the crown object
// toward 13's slot, as a tooth edit would) and report the spring state per step.
import { start, helpers, relevant, settle } from "./d6ilib.mjs";
const { browser, page, logs } = await start({ width: 1280, height: 800 });
const h = helpers(page, "out-crowd");
await h.open("1");
await h.coil("upper", "13", "14"); await h.closeCoil();
await h.view("Front"); await settle(page);
const state = () => page.evaluate(() => {
  const { scene } = window.__bm3; const s = {};
  scene.traverse((o) => { for (const f of ["13", "14"]) if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + f)) s[f] = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(o.matrixWorld); });
  const m = scene.getObjectByName("BM_CoilSpring_upper"); const p = m.geometry.getAttribute("position");
  return { gap: +s["13"].distanceTo(s["14"]).toFixed(3), visible: m.visible, verts: p ? p.count : 0 };
});
const step = (f) => page.evaluate((f) => {
  const { scene } = window.__bm3; const s = {};
  scene.traverse((o) => { for (const k of ["13", "14"]) if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + k)) s[k] = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(o.matrixWorld); });
  const tooth = scene.getObjectByName("upper-right-first-premolar");
  window.__crowd0 ||= tooth.position.clone();
  const d = s["13"].clone().sub(s["14"]).multiplyScalar(f);
  const inv = tooth.parent.matrixWorld.clone().invert(); d.transformDirection(inv).multiplyScalar(s["13"].clone().sub(s["14"]).length() * f);
  tooth.position.add(d); tooth.updateMatrixWorld(true);
}, f);
console.log("start", JSON.stringify(await state()));
for (let i = 0; i < 8; i++) {
  await step(0.2); await page.waitForTimeout(300);
  const s = await state(); console.log(i, JSON.stringify(s));
  if (!s.visible) { await h.coilPanel(); await h.coilArch("upper"); await page.waitForTimeout(200); console.log("status:", await h.coilStatus()); await h.shot("crowded"); await h.closeCoil(); break; }
}
await page.evaluate(() => { const t = window.__bm3.scene.getObjectByName("upper-right-first-premolar"); t.position.copy(window.__crowd0); });
await page.waitForTimeout(400);
console.log("restored", JSON.stringify(await state()));
console.log(relevant(logs).join("\n"));
await browser.close();
