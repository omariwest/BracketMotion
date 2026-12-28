// D6G: export world-space triangles near every placed ligature (LIG=steel|<O-tie colour>) (crowns, gingiva, wires,
// appliances) for offline signed-distance checks. node wexport.mjs <case> [ss:0.019x0.025] [out]
import fs from "node:fs";
import { start, helpers, relevant } from "./d6glib.mjs";
const [c, wireArg, outFile] = process.argv.slice(2);
const { browser, page, logs } = await start({ width: 1000, height: 700 });
const h = helpers(page);
await h.open(c);
if (wireArg && wireArg !== "default") { const [m, s] = wireArg.split(":"); await h.bothWires(m, s); }
await h.lig("Both arches", process.env.LIG || "steel"); await h.closeLig(); await page.waitForTimeout(500);
const r = await page.evaluate(() => {
  const { scene } = window.__bm3; const T = window.__T; scene.updateMatrixWorld(true);
  const ties = [], others = [];
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.getAttribute("position")) return;
    if (o.name.startsWith("BM_OTie_")) { if (o.visible) ties.push(o); return; }
    let kind = null, id = o.name;
    if (o.userData.bmBase) kind = "crown";
    else if (o.parent?.name === "BM_Stationary_Gingiva") kind = "gum";
    else if (o.userData.pathKey) { kind = "wire"; id = o.userData.pathKey; }
    else { let p = o; while (p && !/^BM_Approved_/.test(p.name)) p = p.parent; if (p) { kind = "appliance"; id = p.name; } }
    if (kind) others.push({ o, kind, id, box: new T.Box3().setFromObject(o) });
  });
  const v = new T.Vector3();
  const tris = (o, box) => { const g = o.geometry, pos = g.getAttribute("position"), idx = g.index; const n = idx ? idx.count : pos.count; const out = [];
    const a = new T.Vector3(), b = new T.Vector3(), cc = new T.Vector3(), tb = new T.Box3();
    for (let i = 0; i < n; i += 3) { const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld); cc.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(cc); if (!tb.intersectsBox(box)) continue;
      out.push(+a.x.toFixed(5), +a.y.toFixed(5), +a.z.toFixed(5), +b.x.toFixed(5), +b.y.toFixed(5), +b.z.toFixed(5), +cc.x.toFixed(5), +cc.y.toFixed(5), +cc.z.toFixed(5)); }
    return out; };
  return ties.map((t) => {
    const fdi = t.name.slice(8); const box = new T.Box3().setFromObject(t).expandByScalar(0.4);
    const pos = t.geometry.getAttribute("position"); const verts = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(t.matrixWorld); verts.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); }
    const near = others.filter((x) => x.o.visible && x.box.intersectsBox(box)).map((x) => ({ kind: x.kind, id: x.id, own: x.id.endsWith("_" + fdi), tris: tris(x.o, box) })).filter((x) => x.tris.length);
    return { fdi, matrix: t.matrixWorld.elements.slice(), scale: new T.Vector3().setFromMatrixColumn(t.matrixWorld, 0).length(), verts, near };
  });
});
fs.writeFileSync(outFile, JSON.stringify({ case: c, wire: wireArg || "default", ties: r }));
console.log(`case ${c} ${wireArg || "default"}: exported ${r.length} ties`);
const bad = relevant(logs); if (bad.length) console.log(bad.join("\n"));
await browser.close();



