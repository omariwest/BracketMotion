// Assembles the BFP-3 evidence folder from the logs of the checks:  node evidence.mjs <scratch> <target folder>
import fs from "node:fs"; import path from "node:path";
const [S, OUT] = process.argv.slice(2); const p = (...a) => path.join(S, ...a);
for (const d of ["measurements", "verification", "checks"]) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const text = (f) => { const b = fs.readFileSync(f); return (b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le").slice(1) : b.toString("utf8").replace(/^\uFEFF/, "")).replace(/\r/g, ""); };
const logs = (dir) => fs.existsSync(p(dir)) ? fs.readdirSync(p(dir)).filter((f) => f.endsWith(".txt")).sort().map((f) => [f.slice(0, -4), text(p(dir, f)).trimEnd()]) : [];
const put = (f, t) => { fs.writeFileSync(path.join(OUT, f), t.replace(/[ \t]+$/gm, "").trimEnd() + "\n"); console.log(f, t.length); };
const local = (t) => t.replace(/[A-Z]:[\\/]Users[\\/][^\\/]+[\\/][^\s"']*[\\/]/g, "");

// Background
const seen = new Map(); for (const d of ["bg-log", "bg-log2", "bg-log3"]) for (const [, t] of logs(d)) for (const l of t.split("\n")) { const m = /^case (\d) \| (\w+)\s*\| (\w+)\s*\| (\{.*\})/.exec(l); if (m) seen.set(m.slice(1, 4).join(" "), [...m.slice(1, 4), JSON.parse(m[4])]); }
const cell = (v) => `${v.median.toFixed(1)} / ${v.p5.toFixed(1)}`.padStart(13);
put("measurements/background-contrast.txt", `Outline contrast against three viewer backgrounds. Unchanged BFP-2 viewer; only the live scene's background colour was altered.
Same camera, lighting and materials. CIE76 colour difference between the pixels just inside a material's outline and the background,
that material alone in view. Each cell is the median / the weakest 5% of the outline. Higher is easier to see.

case view   material   outline px   #EDF1F7       #FFFFFF       #F5F5F5
${[...seen.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])).map(([c, v, k, m]) => `${c}    ${v.padEnd(6)} ${k.padEnd(9)} ${String(m.n).padStart(7)}  ${cell(m.current)} ${cell(m.white)} ${cell(m.neutral)}`).join("\n")}

Case 0 and Case 1 were each measured from the front, the right and above. The first jobs hit their time limit before the
elastic; the missing rows were measured in separate runs. Reproduce: checks/background.mjs`);

// Framing
const fr = (d) => logs(d).map(([, t]) => t).join("\n"); put("measurements/framing.txt", `Bounds of everything drawn, in CSS px, from the vertices on screen. "outside L T(toolbar) R B" is how far they pass each edge of the free
area. "default" has no attachments added; "full" has every appliance applied. d is the camera distance in model units.
Reproduce: checks/framing.mjs

# BFP-2
${fr("fr-log")}
${fs.existsSync(p("t.txt")) ? text(p("t.txt")).trimEnd() : ""}

# BFP-3
${fr("fr-log-new")}`);

// Timings
if (fs.existsSync(p("fin", "final", "perf.txt"))) put("measurements/drag-timings.txt", `Dragging one tooth back and forth without a pause. Production builds of BFP-2 (before) and BFP-3 (after), Chrome, hardware WebGL,
Intel UHD, 1280 x 800, one browser at a time in the order before, after, after, before. Reproduce: checks/build.mjs, checks/perf-drag.mjs

# Final source
${text(p("fin", "final", "perf.txt")).trimEnd()}

# An earlier run, before the last wording and class-name clean-up
${text(p("perf.txt")).trimEnd()}`);
if (fs.existsSync(p("fin", "final", "ready.txt"))) put("measurements/ready-times.txt", `Time to a usable viewer: crowns on the canvas and every approved appliance file received, then two rendered frames.
Production builds, new browser profile for each cold load, the same page again for each repeat, builds alternated.
Reproduce: checks/ready.mjs

${text(p("fin", "final", "ready.txt")).trimEnd()}\n\n# 1.6 Mbit/s with 150 ms latency, one round per build\n${text(p("fin", "final", "slow.txt")).trimEnd()}`);

// Rebuild
put("measurements/rebuild-13-14.txt", `Case 1 teeth 13 and 14 edited step by step with every appliance applied, against a new page taken straight to the same poses.
Exact: identity, visibility, material, vertex count, triangles, and wires vertex by vertex. O-ties and chains: vertex travel and distance between surfaces.

Why a tolerance is needed: an unchanged O-tie or chain shape is reused while its wire crossing stays in the same 1/50 cell of a bracket unit.
An edited page may therefore keep a shape planned from a neighbouring value in that cell, where a fresh page plans it anew.
Why these limits: 90 pairs per kind that share one reuse key were compared directly (checks/samekey.mjs).
Largest difference found, bracket units (a bracket is 26.4 tall): O-ties travel 0.354, surfaces 0.068. Chains travel 0.361, surfaces 0.072.
Limits used: travel 0.4, surfaces 0.08.
Steel ligatures share the mechanism. Their twist can be meshed with a different vertex count within one cell (surfaces 0.059). The edited teeth here carry O-ties.

# BFP-3
${logs("fin/final-rb").map(([n, t]) => `## ${n}\n${t}`).join("\n\n")}

# BFP-2
${logs("rb-base").map(([n, t]) => `## ${n}\n${t}`).join("\n\n")}`);

put("measurements/app-868-pixels.txt", `The 868-pixel /app difference reported once in BFP-2.
Reproduce: checks/app-pixels.mjs (both builds), checks/app-cause.mjs (unchanged BFP-2 alone), checks/app-where.mjs (what the pixels are)

- With four pages loading at once, unchanged BFP-2 against itself gave two pictures: 1 load of one kind, 7 of the other. They differ by exactly 868 pixels.
- BFP-2 and BFP-3 can both show either picture.
- Every differing pixel is a soft (antialiased) edge of ordinary text, by at most 93 of 255. The same pixels differ at 1.0, 2.0 and 3.5 s.
- 131 further loads of unchanged BFP-2 gave one picture only. The trigger was not found.
- The /app comparison in the smoke check differed by 868 pixels in one earlier BFP-3 run, and by 0 in the full regression.`);

// Verification
const table = (d) => logs(d).map(([n, t]) => { const c = (w) => (t.match(new RegExp("^" + w, "gm")) || []).length; return [n, c("PASS"), c("FAIL"), t]; });
const rows = (R) => R.map(([n, a, b]) => `${n.padEnd(28)} ${String(a).padStart(3)} pass ${String(b).padStart(2)} fail`).join("\n"), sum = (R) => `${R.reduce((s, r) => s + r[1], 0)} pass, ${R.reduce((s, r) => s + r[2], 0)} fail`, fails = (R) => R.flatMap(([n, , , t]) => t.split("\n").filter((l) => /^FAIL/.test(l)).map((l) => `${n}: ${l}`)).join("\n");
const reg = table("reg").map((r) => /clearance|replan/.test(r[0]) && !r[1] ? [r[0] + (/replan/.test(r[0]) ? " (1)" : " (2)"), ...r.slice(1)] : r), rep = table("fin/reg-repeat"), own = [...table("fin/final-ctl"), ...table("fin/final-status"), ...table("fin/final-load"), ...table("fin/final-rb").map((r) => ["rebuild-" + r[0], ...r.slice(1)]), ...table("fin/final-geo")];
put("verification/browser-checks.txt", `BFP-3 browser checks. Real controls, picking and gizmo; Chrome, hardware WebGL, Vite dev server.

# Inherited regression, both cases: ${sum(reg)}
${rows(reg)}
${fails(reg)}

(1) Stopped at once on a wrong server address in the harness; no check ran. Repeated below.\n(2) Prints clearances only, without pass or fail.\nThis run used 2915a0b. The repeats and the new checks below used 8bb4ba4, which changes only the page colour behind the loading message.\n\n# Repeated: ${rep.length ? sum(rep) : "none"}
${rows(rep)}

# New for BFP-3: ${sum(own)}
${rows(own)}
${fails(own)}\n\n# Blank frames, tooth 14 dragged and reset again and again with a 13-14 spring (coil) or every appliance (full)\n${logs("fin/final-blank").map(([, x]) => x.trim()).join("\n")}`);
put("verification/new-checks-in-full.txt", local(own.map(([n, , , t]) => `## ${n}\n${t}`).join("\n\n")));
put("verification/clean-checkouts.txt", `Fresh clones on Windows 11. "windows" = core.autocrlf true, "lf" = false. before = BFP-2, after = BFP-3. Reproduce: checks/clones.ps1
sha256 is of the landmark file as checked out. The published manifests record 8ffb215c3f7945d1...

${text(p("clones.txt")).trimEnd()}`);
if (fs.existsSync(p("fin", "final", "suites.txt"))) put("verification/automated-checks.txt", text(p("fin", "final", "suites.txt")));
for (const f of ["background", "framing", "controls", "status", "loading", "rebuild", "ready", "build", "perf-drag", "app-pixels", "app-cause", "app-where", "par", "boards-bfp3", "same-geometry", "replan-d6k", "d6klib", "blank-d6k", "smoke-d6k", "cross-d6k"]) fs.copyFileSync(p("h", f + ".mjs"), path.join(OUT, "checks", f + ".mjs"));
for (const f of ["samekey.mjs", "coil-same.mjs", "clones.ps1", "suites.mjs", "evidence.mjs"]) fs.copyFileSync(p(f), path.join(OUT, "checks", f));
for (const f of fs.readdirSync(p("boards"))) fs.copyFileSync(p("boards", f), path.join(OUT, f));
