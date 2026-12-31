// The inherited browser checks against the redesigned viewer, four browsers at a time, one log each.   node inherit.mjs <logs> [filter]
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)); const O = path.join(here, "..", "shots", "inh");
const [logs, filter] = process.argv.slice(2); fs.mkdirSync(logs, { recursive: true }); fs.rmSync(`${logs}/_progress.txt`, { force: true }); const J = []; const add = (name, args, env = {}) => J.push({ name, args, env });
for (const c of ["1", "0"]) {
  for (const p of ["basic", "loaded", "edits"]) add(`bite-${p}-${c}`, ["bite.mjs", c, p]); add(`status-${c}`, ["status.mjs", c, O]);
  for (const p of ["build", "wires", "ligs", "conflicts", "elastics", "edits", "layers", "cases"]) add(`verify-${p}-${c}`, ["verify-d6k.mjs", p, c, O]);
  for (const p of ["a", "b"]) add(`cross-${p}-${c}`, ["cross-d6k.mjs", p, c]); for (const p of ["a", "b", "c"]) add(`fresh-${p}-${c}`, ["fresh-d6k.mjs", c, p]);
  add(`replan-${c}`, ["replan-d6k.mjs", c, process.env.BM]); add(`clearance-${c}`, ["clearance-d6k.mjs", c, "demanding"]);
}
for (const p of ["refuse", "touch", "recover", "remove", "hidden", "compare", "slow", "steady", "offered"]) add(`avail-${p}-0`, ["avail.mjs", "0", p, O]);
for (const p of ["offered", "steady"]) add(`avail-${p}-1`, ["avail.mjs", "1", p, O]);
for (const [w, hh] of [[1366, 768], [1920, 1080], [1024, 768], [768, 1024], [390, 844]]) { add(`ui-${w}`, ["ui-d6k.mjs", String(w), String(hh), O]); add(`sizes-${w}`, ["sizes.mjs", "0", String(w), String(hh)]); add(`controls-${w}`, ["controls.mjs", String(w), String(hh), w === 1366 ? "0" : "1", O]); }
for (const n of ["model", "manifest", "gums", "brackets", "viewer", "stalled", "stalledBrackets", "slow", "context"]) add(`loading-${n}`, ["loading.mjs", n, O]);
add("walk-1", ["verify-d6k.mjs", "walk", "1", O, "1"], { STEPS: "40" }); add("walk-0", ["verify-d6k.mjs", "walk", "0", O, "3"], { STEPS: "40" });
const todo = J.filter((j) => !filter || new RegExp(filter).test(j.name)); const T0 = Date.now(); const R = [];
const one = (j) => new Promise((done) => {
  const t = Date.now(); const p = spawn(process.execPath, j.args, { cwd: here, env: { ...process.env, ...j.env } }); let x = "";
  const k = setTimeout(() => { x += "\nTIMEOUT"; p.kill(); }, 600000);
  for (const s of [p.stdout, p.stderr]) s.on("data", (y) => { x += y; });
  p.on("close", (code) => { clearTimeout(k); fs.writeFileSync(`${logs}/${j.name}.txt`, x); const n = (r) => (x.match(r) || []).length; const pass = n(/^PASS/gm), fail = n(/^FAIL/gm); R.push({ name: j.name, pass, fail, code }); fs.appendFileSync(`${logs}/_progress.txt`, `${fail || code !== 0 ? "CHECK" : "ok   "} ${j.name.padEnd(20)} ${pass} pass, ${fail} fail, exit ${code}, ${Math.round((Date.now() - t) / 1000)} s\n`); done(); });
});
const next = async () => { while (todo.length) await one(todo.shift()); }; await Promise.all([1, 2, 3, 4].map(next));
console.log(`TOTAL ${R.reduce((a, r) => a + r.pass, 0)} pass, ${R.reduce((a, r) => a + r.fail, 0)} fail in ${R.length} runs, ${Math.round((Date.now() - T0) / 1000)} s`);
console.log(R.filter((r) => r.fail || r.code !== 0).map((r) => `${r.name} ${r.pass}/${r.fail} exit ${r.code}`).join("\n"));
