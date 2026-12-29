// Research-preview production builds into the scratch folder:  node build.mjs <repo> <base> <outRepo> <outBase>
import { spawn } from "node:child_process"; const [repo, base, a, b] = process.argv.slice(2);
const go = (cwd, out) => new Promise((d) => { let t = ""; const p = spawn(process.execPath, [`${cwd}/node_modules/vite/bin/vite.js`, "build", "--outDir", out, "--emptyOutDir"], { cwd, env: { ...process.env, VITE_BM_RESEARCH_PREVIEW: "1" } }); for (const s of [p.stdout, p.stderr]) s.on("data", (x) => { t += x; }); p.on("close", (c) => { console.log(c ? "FAIL" : "ok", out, t.split("\n").filter((l) => /ClinicalViewer|index-|error|built/i.test(l)).join("\n")); d(); }); });
await Promise.all([go(repo, a), go(base, b)]);
