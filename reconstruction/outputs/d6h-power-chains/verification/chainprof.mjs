// D6H: time power chain rebuilds on case 1's real upper arch (15–25) and a
// simulated drag of 11 with the per-arch bridge cache (cached vs fresh).
//   node --import ./scripts/node-ts-resolve.mjs <path>/chainprof.mjs [loops]   (from the repo root)
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const R = pathToFileURL((process.env.BM_REPO || process.cwd()) + "/").href;
const { Matrix4, Vector3 } = await import(R + "node_modules/three/build/three.module.js");
const { archwireCurve, archwireReferenceRadius, archwireSection } = await import(R + "src/archwire.ts");
const { findOTieWireCrossings, oTieWireSection } = await import(R + "src/oTies.ts");
const { buildPowerChainGeometry, buildPowerChainModule, powerChainCrossingPlanes } = await import(R + "src/powerChains.ts");

const familyOf = (fdi) => (Number(fdi[1]) <= 2 ? "standard" : fdi[1] === "3" ? "canine" : "premolar");
const leftSide = (fdi) => fdi[0] === "2" || fdi[0] === "3";
const SCALE = 0.1079;
const manifest = JSON.parse(fs.readFileSync(new URL(R + "public/appliance-preview/case1.appliance-frames.json"), "utf8"));
const frames = new Map(manifest.teeth.map((t) => [t.fdi, t.frame]));
const order = [7, 6, 5, 4, 3, 2, 1].map((d) => "1" + d).concat([1, 2, 3, 4, 5, 6, 7].map((d) => "2" + d));
const brackets = order.map((fdi) => {
  const f = frames.get(fdi);
  const y = new Vector3(...f.long_axis).normalize();
  const facial = new Vector3(...f.facial);
  const z = facial.addScaledVector(y, -facial.dot(y)).normalize().negate();
  const x = new Vector3().crossVectors(y, z).normalize();
  const matrix = new Matrix4().makeBasis(x, y, z).scale(new Vector3(SCALE, SCALE, SCALE)).setPosition(new Vector3(...f.facial_centre));
  return { fdi, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) };
});
const section = archwireSection("016", archwireReferenceRadius(brackets.map((b) => b.slot)));
const curve = archwireCurve(brackets.map((b) => b.slot));
const teeth = ["15", "14", "13", "12", "11", "21", "22", "23", "24", "25"];
const links = brackets.filter((b) => teeth.includes(b.fdi)).map((item, i, all) => {
  const index = brackets.indexOf(item);
  const at = findOTieWireCrossings(curve, index, brackets.length, item.matrix.clone().invert(), powerChainCrossingPlanes(familyOf(item.fdi)));
  const local = oTieWireSection(section, SCALE);
  const crossings = { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
  return { module: buildPowerChainModule(familyOf(item.fdi), leftSide(item.fdi), crossings), crossings, matrix: item.matrix, wireT: index / (brackets.length - 1), linked: i > 0 };
});
const loops = Number(process.argv[2] || 30);
for (let i = 0; i < 5; i++) buildPowerChainGeometry(links, curve, section.radius).dispose();
let t = performance.now(); for (let i = 0; i < loops; i++) buildPowerChainGeometry(links, null, section.radius).dispose();
console.log("modules merge only:", ((performance.now() - t) / loops).toFixed(2), "ms");
t = performance.now(); for (let i = 0; i < loops; i++) buildPowerChainGeometry(links, curve, section.radius).dispose();
console.log("modules + 9 bridges:", ((performance.now() - t) / loops).toFixed(2), "ms");
t = performance.now(); for (let i = 0; i < loops; i++) links.forEach((l) => buildPowerChainModule("canine", false, l.crossings));
console.log("10 modules rebuilt:", ((performance.now() - t) / loops).toFixed(2), "ms");
// Simulated drag of 11, as the viewer does it per frame: new curve, crossings
// for every link, modules rebuilt only when their key changes, bridges cached.
{
  const { powerChainModuleKey } = await import(R + "src/powerChains.ts");
  const cache = new Map();
  const modules = new Map();
  const frameAt = (dx) => {
    const moved = brackets.map((b) => {
      if (b.fdi !== "11") return b;
      const matrix = b.matrix.clone().premultiply(new Matrix4().makeTranslation(dx, dx * 0.3, 0));
      return { ...b, matrix, slot: new Vector3(0, 0, -4.8).applyMatrix4(matrix) };
    });
    const c = archwireCurve(moved.map((b) => b.slot));
    const ls = moved.filter((b) => teeth.includes(b.fdi)).map((item, i) => {
      const index = moved.indexOf(item);
      const at = findOTieWireCrossings(c, index, moved.length, item.matrix.clone().invert(), powerChainCrossingPlanes(familyOf(item.fdi)));
      const local = oTieWireSection(section, SCALE);
      const crossings = { plus: at.plus && { ...at.plus, ...local }, minus: at.minus && { ...at.minus, ...local } };
      const key = powerChainModuleKey(familyOf(item.fdi), leftSide(item.fdi), crossings);
      let module = modules.get(item.fdi);
      if (module?.key !== key) { globalThis.__mods = (globalThis.__mods || 0) + 1; module = buildPowerChainModule(familyOf(item.fdi), leftSide(item.fdi), crossings); modules.set(item.fdi, module); }
      return { module, crossings, matrix: item.matrix, wireT: index / (moved.length - 1), linked: i > 0 };
    });
    return { c, ls };
  };
  for (let i = 0; i < 3; i++) { const { c, ls } = frameAt(0); buildPowerChainGeometry(ls, c, section.radius, cache).dispose(); }
  let t0 = performance.now(); let worstMismatch = 0;
  for (let i = 1; i <= loops; i++) {
    const { c, ls } = frameAt(i * 0.01);
    const before = new Set(cache.keys());
    const tb = performance.now();
    const cached = buildPowerChainGeometry(ls, c, section.radius, cache);
    globalThis.__geo = (globalThis.__geo || 0) + performance.now() - tb;
    globalThis.__miss = (globalThis.__miss || 0) + [...cache.keys()].filter((k) => !before.has(k)).length;
    if (i % 10 === 0) {
      const fresh = buildPowerChainGeometry(ls, c, section.radius);
      const a = cached.getAttribute("position").array, b = fresh.getAttribute("position").array;
      for (let k = 0; k < a.length; k++) worstMismatch = Math.max(worstMismatch, Math.abs(a[k] - b[k]));
      fresh.dispose();
    }
    cached.dispose();
  }
  console.log("simulated drag of 11 (curve + crossings + changed modules + cached bridges + merge):", ((performance.now() - t0) / loops).toFixed(2), "ms/frame; cached vs fresh max diff", worstMismatch, "| bridges cached", cache.size, "| per frame: modules rebuilt", (globalThis.__mods / loops).toFixed(1), "bridges rebuilt", (globalThis.__miss / loops).toFixed(1), "geometry ms", (globalThis.__geo / loops).toFixed(1));
}
const g = buildPowerChainGeometry(links, curve, section.radius);
console.log("checksum", g.getAttribute("position").count, Array.from(g.getAttribute("position").array.slice(0, 3)).map((v) => v.toFixed(4)).join(","),
  g.getAttribute("position").array.reduce((s, v, i) => s + v * ((i % 13) + 1), 0).toFixed(3));
