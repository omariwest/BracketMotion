// Both prepared cases open from a gated build or the development server, and their own model files arrive.
//
//   node prepared-cases.mjs <base url> ...
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (v, words, more = "") => { if (!v) bad++; console.log(v ? "ok  " : "FAIL", words, more); };
for (const base of process.argv.slice(2)) for (const n of ["0", "1"]) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" }), p = await context.newPage(), wrong = [], models = [];
  p.on("pageerror", (e) => wrong.push(e.message)); p.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
  p.on("response", async (r) => { if (/appliance-preview\/.*\.glb/.test(r.url())) models.push(r.body().then((b) => b.subarray(0, 4).toString() === "glTF", () => false)); });
  await p.goto(`${base}/appliance-preview?case=${n}`); await p.waitForSelector(".clinical-viewer canvas", { timeout: 60000 }); await p.waitForSelector(".clinical-viewer__ties-trigger", { timeout: 60000 }); await p.waitForTimeout(3000);
  const real = await Promise.all(models); ok(real.length && real.every(Boolean), `${base} case ${n}: its model files arrive as models`, `${real.length}`);
  ok(await p.locator(".clinical-viewer__ties-trigger").isEnabled(), `${base} case ${n}: the appliance controls are ready`); ok(!wrong.length, `${base} case ${n}: no error`, wrong.join(" | ").slice(0, 300)); await context.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
