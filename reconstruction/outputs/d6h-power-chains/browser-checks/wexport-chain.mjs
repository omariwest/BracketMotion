// D6H: export every power chain part (module per bracket, bridge per pair) in
// world space with the triangles near it (crowns, gingiva, wire, appliances)
// for offline signed-distance checks.
//   node wexport-chain.mjs <case> [ss:.019 × .025|default] <out.json>
// SPEC (default "upper:15:25,lower:45:35") chooses the chains.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6hlib.mjs";
const [c, wireArg, outFile] = process.argv.slice(2);
const spec = (process.env.SPEC || "upper:15:25,lower:45:35").split(",").map((s) => s.split(":"));
const { browser, page, logs } = await start({ width: 1000, height: 700 });
const h = helpers(page);
await h.open(c);
if (wireArg && wireArg !== "default") { const [m, s] = wireArg.split(":"); await h.bothWires(m, s); }
for (const [arch, a, b] of spec) await h.chain(arch, a, b, "Pink");
await h.closeChain(); await page.waitForTimeout(500);
const SEQ = { upper: ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"], lower: ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"] };
const r = await page.evaluate(({ spec, SEQ }) => {
  const { scene } = window.__bm3; const T = window.__T; scene.updateMatrixWorld(true);
  const others = [];
  const brackets = {};
  scene.traverse((o) => {
    if (/^BM_Approved_/.test(o.name)) brackets[o.name.split("_").pop()] = o;
    if (!o.isMesh || !o.geometry?.getAttribute("position")) return;
    if (/^BM_(OTie|PowerChain)_/.test(o.name)) return;
    let kind = null, id = o.name;
    if (o.userData.bmBase) kind = "crown";
    else if (o.parent?.name === "BM_Stationary_Gingiva") kind = "gum";
    else if (o.userData.pathKey) { kind = "wire"; id = o.userData.pathKey.slice(0, 12); }
    else { let p = o; while (p && !/^BM_Approved_/.test(p.name)) p = p.parent; if (p) { kind = "appliance"; id = p.name; } }
    if (kind) others.push({ o, kind, id, box: new T.Box3().setFromObject(o) });
  });
  const tris = (o, box) => { const g = o.geometry, pos = g.getAttribute("position"), idx = g.index; const n = idx ? idx.count : pos.count; const out = [];
    const a = new T.Vector3(), b = new T.Vector3(), cc = new T.Vector3(), tb = new T.Box3();
    for (let i = 0; i < n; i += 3) { const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld); cc.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(cc); if (!tb.intersectsBox(box)) continue;
      out.push(+a.x.toFixed(5), +a.y.toFixed(5), +a.z.toFixed(5), +b.x.toFixed(5), +b.y.toFixed(5), +b.z.toFixed(5), +cc.x.toFixed(5), +cc.y.toFixed(5), +cc.z.toFixed(5)); }
    return out; };
  const parts = [];
  for (const [arch, first, last] of spec) {
    const mesh = scene.getObjectByName("BM_PowerChain_" + arch); const pos = mesh.geometry.getAttribute("position");
    const seq = SEQ[arch]; const [i0, i1] = [seq.indexOf(first), seq.indexOf(last)].sort((x, y) => x - y);
    const teeth = seq.slice(i0, i1 + 1);
    if (pos.count !== teeth.length * 2240 + (teeth.length - 1) * 1232) throw new Error("unexpected chain layout " + arch);
    const add = (label, home, start, count) => {
      const verts = []; const box = new T.Box3(); const v = new T.Vector3();
      for (let i = start; i < start + count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); box.expandByPoint(v); verts.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); }
      box.expandByScalar(0.4);
      const b = brackets[home[0]];
      const near = others.filter((x) => x.o.visible && x.box.intersectsBox(box)).map((x) => ({ kind: x.kind, id: x.id, own: home.some((f) => x.id.endsWith("_" + f)), tris: tris(x.o, box) })).filter((x) => x.tris.length);
      parts.push({ arch, label, home, matrix: b.matrix.elements.slice(), scale: new T.Vector3().setFromMatrixColumn(b.matrix, 0).length(), verts, near });
    };
    teeth.forEach((fdi, i) => add(`module ${fdi}`, [fdi], i * 2240, 2240));
    for (let i = 1; i < teeth.length; i++) add(`bridge ${teeth[i - 1]}–${teeth[i]}`, [teeth[i - 1], teeth[i]], teeth.length * 2240 + (i - 1) * 1232, 1232);
  }
  return parts;
}, { spec, SEQ });
fs.writeFileSync(outFile, JSON.stringify({ case: c, wire: wireArg || "default", parts: r }));
console.log(`case ${c} ${wireArg || "default"}: exported ${r.length} chain parts`);
const bad = relevant(logs); if (bad.length) console.log(bad.join("\n"));
await browser.close();
