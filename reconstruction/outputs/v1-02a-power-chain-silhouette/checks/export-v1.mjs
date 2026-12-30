// BFP-1: export the live /appliance-preview scene (what the viewer really draws) in world
// space, one JSON per state, for offline signed-distance measurement (measure.py).
//   node export-scene.mjs <case> <base url> <out dir> <state> [state...]
// States: plain | wire:<ss|niti>:<size> | ties | steel | chains | elastic2 | elastic3 | coil:<a>:<b>
// joined with "+" for combinations, e.g. ties+wire:ss:.019x.025
import fs from "node:fs";
import { start, helpers, relevant, watchdog } from "./v1lib.mjs";
const [c, base, out, ...states] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const { browser, page, logs } = await start({ width: 900, height: 650, init: watchdog });
const h = helpers(page);
const size = (s) => s.replace("x", " × ");
const grab = () => page.evaluate(() => {
  const { scene } = window.__bm3, T = window.__T; scene.updateMatrixWorld(true);
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const items = []; let wires = 0; const v = new T.Vector3();
  scene.traverse((o) => {
    const p = o.isMesh && o.geometry?.getAttribute("position"); if (!p?.count) return;
    let kind = null, id = o.name, matrix = null;
    if (o.userData.bmBase) kind = "crown";
    else if (o.parent?.name === "BM_Stationary_Gingiva") kind = "gum";
    else if (o.userData.pathKey) { kind = "wire"; id = wires++ ? "lower" : "upper"; }
    else if (/^BM_OTie_/.test(o.name)) { kind = "tie"; id = o.name.split("_").pop(); }
    else if (/^BM_PowerChain_/.test(o.name)) { kind = "chain"; id = o.name.split("_").pop(); }
    else if (/^BM_CoilSpring_/.test(o.name)) { kind = "coil"; id = o.name.split("_").pop(); }
    else if (/^BM_BiteRaiser_/.test(o.name)) { kind = "raiser"; id = o.name.split("_").pop(); }
    else if (/^BM_InterarchElastic_/.test(o.name)) { kind = "elastic"; id = o.name.split("_").pop(); }
    else { let q = o; while (q && !/^BM_Approved_/.test(q.name)) q = q.parent; if (q) { kind = "appliance"; id = q.name.replace("BM_Approved_", ""); matrix = Array.from(q.matrixWorld.elements); } }
    if (!kind || kind === "crown" && !/incisor|canine|molar/.test(o.name)) return;
    let shown = true; for (let q = o; q; q = q.parent) if (!q.visible) shown = false;
    const w = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
    const ix = o.geometry.index ? Uint32Array.from(o.geometry.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
    items.push({ kind, id, shown, matrix, positions: b64(w), index: b64(ix) });
  });
  return items;
});
for (const state of states) {
  await h.open(c, base);
  for (const part of state.split("+")) {
    const [k, a, b] = part.split(":");
    if (k === "wire") await h.bothWires(a, size(b));
    if (k === "raised") await h.bite("raised");
    if (k === "ties") { await h.lig("Both arches", "Pearl"); await h.closeLig(); }
    if (k === "steelcoil") { await h.lig("Both arches", "steel"); await h.closeLig(); console.log(await h.coil(["1", "2"].includes(a[0]) ? "upper" : "lower", a, b)); await h.closeCoil(); } // pearlcoil = ties+coil
    if (k === "steel") { await h.lig("Both arches", "steel"); await h.closeLig(); }
    if (k === "chains") { await h.chain("upper", "15", "25", "Pink"); await h.chain("lower", "45", "35", "Pink"); await h.closeChain(); }
    if (k === "front") { await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain(); }
    if (k === "coil") { console.log(await h.coil(["1", "2"].includes(a[0]) ? "upper" : "lower", a, b)); await h.closeCoil(); }
    if (k === "elastic2" || k === "elastic3") { const cls = "class" + k.slice(-1); console.log(JSON.stringify(await h.elastic("right", cls)), JSON.stringify(await h.elastic("left", cls))); }
  }
  await page.waitForTimeout(500);
  const items = await grab();
  const file = `${out}/case${c}-${state.replace(/[:.]/g, "_").replace(/\+/g, "-")}.json`;
  fs.writeFileSync(file, JSON.stringify(items));
  const n = {}; items.forEach((i) => { n[i.kind] = (n[i.kind] || 0) + 1; });
  console.log(file.split("/").pop(), JSON.stringify(n));
}
const bad = relevant(logs); if (bad.length) console.log("CONSOLE", bad.slice(0, 5));
await browser.close();
