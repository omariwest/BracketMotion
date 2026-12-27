// Retained JS heap after forced GC, per case load and after repeated switching: node memgc.mjs <baseUrl>
import { chromium } from "playwright-core";
const base = process.argv[2];
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--js-flags=--expose-gc", "--enable-precise-memory-info"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" })).newPage();
page.setDefaultTimeout(120000);
const retained = async () => page.evaluate(async () => {
  for (let i = 0; i < 3; i++) { window.gc(); await new Promise((r) => setTimeout(r, 150)); }
  return +(performance.memory.usedJSHeapSize / 1048576).toFixed(1);
});
const rows = [];
for (const c of ["0", "1", "0", "1", "0", "1"]) {
  await page.goto(`${base}/appliance-preview?case=${c}`);
  await page.waitForSelector(".clinical-viewer canvas");
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  await page.waitForTimeout(1500);
  rows.push(`case ${c}: ${await retained()} MB`);
}
console.log(`${base} retained heap after GC: ${rows.join(" | ")}`);
// In-page churn: 20 select/deselect + orbit, then retained heap.
const before = await retained();
for (let i = 0; i < 20; i++) { await page.mouse.click(640, 360); await page.waitForTimeout(120); await page.mouse.click(1180, 700); await page.waitForTimeout(120); }
await page.mouse.move(640, 480); await page.mouse.down(); await page.mouse.move(900, 400, { steps: 60 }); await page.mouse.up();
await page.waitForTimeout(800);
console.log(`  in-page churn: ${before} -> ${await retained()} MB`);
await browser.close();
