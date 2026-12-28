// Runs the clearance matrix, two at a time, each to its own log.
import { spawn } from "node:child_process"; import fs from "node:fs";
const jobs = ["plain", "ties", "steel", "chains", "coils", "rect"].flatMap((s) => ["1", "0"].map((c) => [c, s])); const run = ([c, s]) => new Promise((r) => { const o = fs.openSync(`cl-${c}-${s}.txt`, "w"); spawn(process.execPath, ["clearance-d6j.mjs", c, s], { stdio: ["ignore", o, o] }).on("close", r); });
await Promise.all([0, 1].map(async () => { while (jobs.length) await run(jobs.shift()); })); console.log("matrix done");
