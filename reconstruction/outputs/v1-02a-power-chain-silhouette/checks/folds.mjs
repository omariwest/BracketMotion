// Where faces turn away from their vertices' normals: rim, ribbon or seam; by station/ring and section point.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const root = process.argv[2].replace(/\\/g, "/"), cases = process.argv[3] ? [+process.argv[3]] : [0, 1];
await import(pathToFileURL(`${root}/scripts/node-ts-resolve.mjs`).href);
let t = fs.readFileSync(`${root}/scripts/test-power-chains.mjs`, "utf8").replace(/\r\n/g, "\n"); t = t.slice(0, t.indexOf("\ntest("));
const url = pathToFileURL(root).href; t = t.replaceAll('"../src/', `"${url}/src/`).replaceAll("import.meta.url", `"${url}/scripts/x.mjs"`).replace('from "three"', `from "${url}/node_modules/three/build/three.module.js"`);
const tmp = path.join(import.meta.dirname, `_folds_${process.pid}.mjs`); fs.writeFileSync(tmp, t + "\nexport { caseArch, assemble, POWER_CHAIN_SEQUENCE, Vector3 };\n");
const H = await import(pathToFileURL(tmp).href); fs.rmSync(tmp);
for (const c of cases) for (const arch of ["upper", "lower"]) {
  const { geometry, links } = H.assemble(H.caseArch(c, arch, { size: "019x025" }), H.POWER_CHAIN_SEQUENCE[arch]);
  const p = geometry.getAttribute("position").array, q = geometry.getAttribute("normal").array, I = geometry.getIndex().array;
  const RIM = 116 * 16, base = links.length * RIM; const count = {}, bad = {}; let minArea = 9;
  const name = (v) => v < base ? ["rim", Math.floor((v % RIM) / 16), v % 16, links[Math.floor(v / RIM)].fdi] : ["rib", Math.floor(((v - base) % 1932) / 92), (v - base) % 92, links[Math.floor((v - base) / 1932)].fdi + "+"];
  for (let i = 0; i < I.length; i += 3) {
    const V = [I[i], I[i + 1], I[i + 2]], [a, b, d] = V.map((v) => v * 3);
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), w = [0, 1, 2].map((k) => p[d + k] - p[a + k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); minArea = Math.min(minArea, l); if (l < 1e-9) continue;
    const worst = Math.min(...[a, b, d].map((k) => (n[0] * q[k] + n[1] * q[k + 1] + n[2] * q[k + 2]) / l));
    if (worst >= 0.2) continue;
    const names = V.map(name), kind = new Set(names.map((x) => x[0])).size > 1 ? "seam" : names[0][0];
    const at = kind === "rim" ? `rim j${Math.min(...names.map((x) => x[2]))}` : `${kind} r${Math.min(...names.filter((x) => x[0] === "rib").map((x) => x[1]))}`;
    count[at] = (count[at] ?? 0) + 1; if (worst <= 0) bad[`${at} ${names.map((x) => x.slice(1).join(":")).join(" ")}`] = +worst.toFixed(2);
  }
  console.log(`case ${c} ${arch}`, JSON.stringify(count), `\n  turned right away: ${Object.keys(bad).length}`, JSON.stringify(Object.entries(bad).slice(0, 14)));
}
