// Time to build a chain, V1-01 against V1-02a, in Node: all of it, and after one tooth moves (cached bridges).  node perf-build.mjs <repo root>
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; const root = process.argv[2].replace(/\\/g, "/");
await import(pathToFileURL(`${root}/scripts/node-ts-resolve.mjs`).href);
let t = fs.readFileSync(`${root}/scripts/test-power-chains.mjs`, "utf8").replace(/\r\n/g, "\n"); t = t.slice(0, t.indexOf("\ntest("));
const url = pathToFileURL(root).href; t = t.replaceAll('"../src/', `"${url}/src/`).replaceAll("import.meta.url", `"${url}/scripts/x.mjs"`).replace('from "three"', `from "${url}/node_modules/three/build/three.module.js"`);
const tmp = path.join(import.meta.dirname, `_gh_${process.pid}.mjs`); fs.writeFileSync(tmp, t + "\nexport { caseArch, assemble, POWER_CHAIN_SEQUENCE, buildPowerChainModule, buildPowerChainGeometry };\n"); const H = await import(pathToFileURL(tmp).href); fs.rmSync(tmp);
import crypto from "node:crypto"; const d = crypto.createHash("sha256");
for (const c of [0, 1]) for (const arch of ["upper", "lower"]) for (const size of ["016", "019x025"]) { const { geometry: g } = H.assemble(H.caseArch(c, arch, { size }), H.POWER_CHAIN_SEQUENCE[arch]); for (const a of [g.getAttribute("position").array, g.getAttribute("normal").array, g.getIndex().array]) d.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
console.log("all chains, both cases, two wires:", d.digest("hex"));