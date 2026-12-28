// D6I: apply each neighbouring pair as a spring in turn (both arches together)
// and export the spring in world space with the triangles near it (crowns,
// gingiva, wire, appliances, ties, chains) for offline signed-distance checks.
//   node wexport-coil.mjs <case> [ss:.019 × .025|default] <out.json>
// LIG (none|pearl|steel) ligates both arches first; CHAIN "upper:13:23,..." applies chains.
// PAIRS "upper:13:14,lower:43:44" limits the pairs (default: all nine per arch).
import fs from "node:fs";
import { start, helpers, relevant } from "./d6ilib.mjs";
const [c, wireArg, outFile] = process.argv.slice(2);
const SEQ = { upper: ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"], lower: ["45", "44", "43", "42", "41", "31", "32", "33", "34", "35"] };
const { browser, page, logs } = await start({ width: 1000, height: 700 });
const h = helpers(page);
await h.open(c);
if (wireArg && wireArg !== "default") { const [m, s] = wireArg.split(":"); await h.bothWires(m, s); }
const lig = process.env.LIG || "none";
if (lig !== "none") { await h.lig("Both arches", lig === "steel" ? "steel" : "Pearl"); await h.closeLig(); }
if (process.env.CHAIN) { for (const [arch, a, b] of process.env.CHAIN.split(",").map((s) => s.split(":"))) await h.chain(arch, a, b, "Pink"); await h.closeChain(); }
let rounds;
if (process.env.PAIRS) rounds = process.env.PAIRS.split(",").map((s) => { const [arch, a, b] = s.split(":"); return [[arch, a, b]]; });
else rounds = Array.from({ length: 9 }, (_, i) => [["upper", SEQ.upper[i], SEQ.upper[i + 1]], ["lower", SEQ.lower[i], SEQ.lower[i + 1]]]);
const parts = [];
const statuses = [];
for (const round of rounds) {
  for (const [arch, a, b] of round) statuses.push(`${arch} ${a}-${b}: ${await h.coil(arch, a, b)}`);
  await h.closeCoil(); await page.waitForTimeout(400);
  const r = await page.evaluate((round) => {
    const { scene } = window.__bm3; const T = window.__T; scene.updateMatrixWorld(true);
    const others = []; const brackets = {};
    const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
    scene.traverse((o) => {
      if (/^BM_Approved_/.test(o.name)) brackets[o.name.split("_").pop()] = o;
      if (!o.isMesh || !o.geometry?.getAttribute("position")) return;
      if (/^BM_CoilSpring_/.test(o.name)) return;
      let kind = null, id = o.name;
      if (o.userData.bmBase) kind = "crown";
      else if (o.parent?.name === "BM_Stationary_Gingiva") kind = "gum";
      else if (o.userData.pathKey) { kind = "wire"; id = o.userData.pathKey.slice(0, 12); }
      else if (/^BM_OTie_/.test(o.name)) kind = "tie";
      else if (/^BM_PowerChain_/.test(o.name)) kind = "chain";
      else { let p = o; while (p && !/^BM_Approved_/.test(p.name)) p = p.parent; if (p) { kind = "appliance"; id = p.name; } }
      if (kind && shown(o)) others.push({ o, kind, id, box: new T.Box3().setFromObject(o) });
    });
    const tris = (o, box) => { const g = o.geometry, pos = g.getAttribute("position"), idx = g.index; const n = idx ? idx.count : pos.count; const out = [];
      const a = new T.Vector3(), b = new T.Vector3(), cc = new T.Vector3(), tb = new T.Box3();
      for (let i = 0; i < n; i += 3) { const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld); cc.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
        if (box) { tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(cc); if (!tb.intersectsBox(box)) continue; }
        out.push(+a.x.toFixed(5), +a.y.toFixed(5), +a.z.toFixed(5), +b.x.toFixed(5), +b.y.toFixed(5), +b.z.toFixed(5), +cc.x.toFixed(5), +cc.y.toFixed(5), +cc.z.toFixed(5)); }
      return out; };
    const out = [];
    for (const [arch, first, second] of round) {
      const mesh = scene.getObjectByName("BM_CoilSpring_" + arch);
      const pos = mesh.geometry.getAttribute("position");
      if (!mesh.visible || !pos || !pos.count) { out.push({ arch, label: `spring ${first}–${second}`, shown: false }); continue; }
      const verts = []; const box = new T.Box3(); const v = new T.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); box.expandByPoint(v); verts.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); }
      box.expandByScalar(0.4);
      const home = [first, second];
      const near = others.filter((x) => x.box.intersectsBox(box)).map((x) => ({ kind: x.kind, id: x.id, own: home.some((f) => x.id.endsWith("_" + f)), tris: tris(x.o, x.kind === "appliance" || x.kind === "crown" ? null : box) })).filter((x) => x.tris.length);
      const b0 = brackets[first];
      out.push({ arch, label: `spring ${first}–${second}`, shown: true, home, matrix: b0.matrix.elements.slice(), scale: new T.Vector3().setFromMatrixColumn(b0.matrix, 0).length(), verts, near });
    }
    return out;
  }, round);
  parts.push(...r);
}
fs.writeFileSync(outFile, JSON.stringify({ case: c, wire: wireArg || "default", lig, chain: process.env.CHAIN || "", statuses, parts }));
console.log(`case ${c} ${wireArg || "default"} lig ${lig}: exported ${parts.filter((p) => p.shown).length}/${parts.length} springs`);
console.log(statuses.join("\n"));
const bad = relevant(logs); if (bad.length) console.log(bad.join("\n"));
await browser.close();
