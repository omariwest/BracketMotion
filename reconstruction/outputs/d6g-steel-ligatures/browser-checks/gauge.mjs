// Real steel radius (local units) and bracket scale for every tied bracket.
import { start, helpers, relevant } from "./d6glib.mjs";
const { browser, page, logs } = await start({ width: 900, height: 700, dpr: 1 });
const h = helpers(page);
for (const c of ["0", "1"]) {
  await h.open(c); await h.lig("Both arches", "steel"); await h.closeLig(); await page.waitForTimeout(500);
  const rows = await page.evaluate(() => {
    const { scene } = window.__bm3; const T = window.__T;
    const out = [];
    scene.traverse((o) => {
      if (!/^BM_OTie_/.test(o.name)) return;
      const e = o.matrix.elements; const scale = Math.hypot(e[0], e[1], e[2]);
      const p = o.geometry.getAttribute("position");
      // ring 5 (after the cap rings): centre and mean distance
      const ring = (k) => { const c = new T.Vector3(); const pts = []; for (let j = 0; j < 10; j++) { const v = new T.Vector3().fromBufferAttribute(p, 1 + k * 10 + j); pts.push(v); c.add(v); } c.divideScalar(10); return pts.reduce((s, v) => s + v.distanceTo(c), 0) / 10; };
      out.push({ fdi: o.name.slice(-2), scale: +scale.toFixed(4), r: +ring(12).toFixed(3), world: +(ring(12) * scale).toFixed(4) });
    });
    return out.sort((a, b) => a.fdi.localeCompare(b.fdi));
  });
  console.log(`case ${c}`);
  for (const r of rows) console.log(`  ${r.fdi} scale ${r.scale} r_local ${r.r} r_world ${r.world}`);
}
const bad = relevant(logs); if (bad.length) console.log("console:", bad.join(" | "));
await browser.close();
