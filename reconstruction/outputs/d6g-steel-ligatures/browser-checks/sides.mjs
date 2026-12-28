// For each bracket: which local X side holds the hook (canine/premolar) and the
// steel twist, plus the side facing the arch midline (mesial) in world space.
import { start, helpers, relevant } from "./d6glib.mjs";
const c = process.argv[2] || "1";
const { browser, page, logs } = await start({ width: 900, height: 700, dpr: 1 });
const h = helpers(page);
await h.open(c); await h.lig("Both arches", "steel"); await h.closeLig(); await page.waitForTimeout(500);
const rows = await page.evaluate(() => {
  const { scene } = window.__bm3; const T = window.__T;
  const out = [];
  // Arch midline: mean of 11/21 (upper) and 31/41 (lower) slots.
  const slot = (fdi) => { let o = null; scene.traverse((x) => { if (/^BM_Approved_/.test(x.name) && x.name.endsWith("_" + fdi)) o = x; }); return o; };
  const mid = (a, b) => { const p = new T.Vector3(0, 0, -4.8).applyMatrix4(slot(a).matrix); const q = new T.Vector3(0, 0, -4.8).applyMatrix4(slot(b).matrix); return p.add(q).multiplyScalar(0.5); };
  const mids = { upper: mid("11", "21"), lower: mid("31", "41") };
  scene.traverse((o) => {
    if (!/^BM_Approved_(standard|canine|premolar)_/.test(o.name)) return;
    const fdi = o.name.slice(-2);
    const inv = o.matrix.clone().invert();
    // Hook: bracket vertices with local y > 13.5.
    let hookX = 0, n = 0;
    o.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.getAttribute("position"); const v = new T.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.y > 13.5) { hookX += v.x; n++; } } });
    const tie = scene.getObjectByName("BM_OTie_" + fdi);
    const tp = tie.geometry.getAttribute("position"); let best = null; const v = new T.Vector3();
    for (let i = 0; i < tp.count; i++) { v.fromBufferAttribute(tp, i); if (!best || v.y > best.y) best = v.clone(); }
    // Mesial direction: local X axis vs direction toward the midline.
    const e = o.matrix.elements; const x = new T.Vector3(e[0], e[1], e[2]).normalize();
    const s = new T.Vector3(0, 0, -4.8).applyMatrix4(o.matrix);
    const arch = "12".includes(fdi[0]) ? "upper" : "lower";
    const toMid = mids[arch].clone().sub(s);
    const mesialSign = Math.sign(x.dot(toMid)) || 0;
    out.push({ fdi, hookX: n ? +(hookX / n).toFixed(1) : null, twistX: +best.x.toFixed(1), twistY: +best.y.toFixed(1), mesialSign, det: +o.matrix.determinant().toExponential(2) });
  });
  return out.sort((a, b) => a.fdi.localeCompare(b.fdi));
});
for (const r of rows) {
  const twistMesial = Math.sign(r.twistX) === r.mesialSign;
  const hookDistal = r.hookX === null ? "-" : Math.sign(r.hookX) === -r.mesialSign;
  console.log(`${r.fdi} hookX ${String(r.hookX).padStart(6)} twist (${r.twistX}, ${r.twistY}) mesial=${r.mesialSign > 0 ? "+X" : "-X"} twistMesial=${twistMesial} hookDistal=${hookDistal} det=${r.det}`);
}
const bad = relevant(logs); if (bad.length) console.log("console:", bad.join(" | "));
await browser.close();
