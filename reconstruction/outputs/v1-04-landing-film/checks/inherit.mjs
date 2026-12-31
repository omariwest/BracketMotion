// Collects the approved browser checks of the earlier assignments, newest of each name, into one folder.
// One thing is added: /app is opened as the installed app's window, because a tab no longer has the workspace.
// site.mjs holds the opposite checks, for ordinary tabs.
//
//   node inherit.mjs <empty folder under one that has playwright-core>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const outputs = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const to = process.argv[2];
fs.mkdirSync(to, { recursive: true });
for (const from of ["d6k-appliance-integration/browser-checks", "bfp-2-appliance-realism/checks", "bfp-3-viewer-reliability/checks", "v1-01-bite-raisers/checks", "v1-02-appliance-availability/checks", "v1-04-viewer-workspace/checks", "v1-04-clinical-workflow/checks", "v1-04-clinical-workflow/corrections/checks"])
  for (const f of fs.readdirSync(path.join(outputs, from))) if (f.endsWith(".mjs")) fs.copyFileSync(path.join(outputs, from, f), path.join(to, f));

const lib = path.join(to, "applib.mjs"), text = fs.readFileSync(lib, "utf8"), at = "await context.addInitScript(stubWorker);";
if (text.split(at).length !== 2) throw new Error("applib.mjs has changed: add the app window by hand.");
fs.writeFileSync(lib, text.replace(at, `${at}
  await context.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => /display-mode:\\s*standalone/.test(q) ? real("all") : real(q); });`));
console.log(fs.readdirSync(to).length, "files in", to);
