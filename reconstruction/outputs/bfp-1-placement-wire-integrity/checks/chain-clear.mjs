// Clearance of each chain bridge (middle stations) from the wire surface, model units.
import fs from "node:fs";
const root = process.argv[2]; let t = fs.readFileSync(`${root}/scripts/test-power-chains.mjs`, "utf8").replace(/\r\n/g, "\n");
const i = t.indexOf('test("catalogue') >= 0 ? t.indexOf('\ntest("') : t.indexOf('\ntest("');
const tail = `
for (const caseId of [0, 1]) for (const size of ["016", "019x025"]) for (const arch of ["upper", "lower"]) {
  const b = assemble(caseArch(caseId, arch, { size }), POWER_CHAIN_SEQUENCE[arch]); const dense = b.curve.getSpacedPoints(3000); const out = [];
  for (let i = 1; i < b.links.length; i++) { const v = partVertices(b.geometry, b.links, b.links.length + i - 1).slice(10 * 28, 34 * 28); let m = 1e9, at = 0;
    v.forEach((p, k) => { for (const q of dense) { const d = q.distanceToSquared(p); if (d < m) { m = d; at = 10 + Math.floor(k / 28); } } }); out.push(b.links[i - 1].fdi + "-" + b.links[i].fdi + " " + (Math.sqrt(m) - b.halfDepth).toFixed(3) + "@" + at); }
  console.log("case", caseId, size, arch, out.join("  "));
}`;
// keep helpers, drop the tests
const helpers = t.split(/\n(?=test\()/)[0]; const pv = /\n(?:const|function) partVertices[\s\S]*?\n(?=\n|test\()/.exec(t)?.[0] ?? "";
fs.writeFileSync(`${root}/scripts/__bm_tmp_chain.mjs`, helpers + (helpers.includes("partVertices") ? "" : pv) + tail);
