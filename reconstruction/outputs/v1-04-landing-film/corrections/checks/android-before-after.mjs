// The reported fault, on two builds: a phone whose browser offers an install prompt.
//
//   node android-before-after.mjs <base url> [base url] ...
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
for (const base of process.argv.slice(2)) for (const offer of ["event", "newer interface"]) {
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" }), page = await context.newPage();
  await context.addInitScript((kind) => { window.__opened = 0; delete Navigator.prototype.install; if (kind !== "event") navigator.install = async () => { window.__opened++; return {}; }; }, offer);
  await page.goto(base + "/"); await page.waitForSelector("main");
  if (offer === "event") await page.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); Object.assign(e, { prompt: async () => { window.__opened++; }, userChoice: Promise.resolve({ outcome: "accepted" }) }); window.dispatchEvent(e); });
  await page.getByRole("button", { name: "Install BracketMotion" }).first().tap(); await page.waitForTimeout(400);
  console.log(`${base} ${offer}: native prompts opened ${await page.evaluate(() => window.__opened)}, desktop guidance ${await page.getByText("BracketMotion installs on a Windows or Mac computer.").count() ? "shown" : "not shown"}`);
  await context.close();
}
await browser.close();
