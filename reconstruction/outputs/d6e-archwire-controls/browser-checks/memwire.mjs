import { chromium } from "playwright-core";
import { helpers } from "./d6elib.mjs";
const base = process.argv[2];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--js-flags=--expose-gc", "--enable-precise-memory-info"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" })).newPage();
page.setDefaultTimeout(120000);
const h = helpers(page, base);
const retained = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) { window.gc(); await new Promise((r) => setTimeout(r, 150)); } return +(performance.memory.usedJSHeapSize / 1048576).toFixed(1); });
await h.open("1");
const r0 = await retained();
const SIZES = [".014", ".016", ".018", ".016 × .022", ".017 × .025", ".019 × .025"];
const out = [r0];
for (let round = 0; round < 3; round++) {
  for (let k = 0; k < 3; k++) for (const s of SIZES) await h.both(k % 2 ? "ss" : "niti", s);
  await h.both("niti", ".016");
  out.push(await retained());
}
console.log(`retained heap after GC, case 1, after 0 / 38 / 76 / 114 per-arch changes: ${out.join(" / ")} MB`);
await browser.close();

