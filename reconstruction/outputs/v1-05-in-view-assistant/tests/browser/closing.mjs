// Close pressed during a check, many times: what the bubble said as the press landed, and the bite afterwards.
//   node closing.mjs <base> <case> <rounds>
import { chromium } from "playwright-core";
const [base, c, rounds] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" })).newPage(); page.setDefaultTimeout(30000);
await page.goto(`${base}/appliance-preview?case=${c}`); await page.locator(".viewer-assistant__ask").waitFor();
const label = () => page.locator(".clinical-viewer__bite-label").innerText(); const settled = () => page.waitForFunction(() => { const t = document.querySelector(".clinical-viewer__bite-label")?.textContent ?? ""; return /\d+ crown overlap/.test(t) && !/opening|closing/.test(t); }); await settled();
await page.evaluate(() => { addEventListener("click", (e) => { if (e.target.closest?.(".viewer-assistant__close")) window.pressed = document.querySelector(".viewer-assistant__bubble p")?.textContent?.slice(0, 24) ?? "-"; }, true); });
const seen = {};
for (let i = 0; i < +rounds; i++) {
  await page.locator(".viewer-assistant__ask").click(); await page.getByRole("textbox", { name: "Ask the viewer" }).fill("compare bites"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => /Checking/.test(document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""), null, { polling: 20 });
  await page.waitForTimeout((i % 8) * 60); await page.getByRole("button", { name: "Close the assistant" }).click(); await page.waitForTimeout(500); await settled();
  const bite = /raisers/.test(await label()) ? "raised" : "original"; const key = `pressed at "${await page.evaluate(() => window.pressed)}", then ${bite}`; seen[key] = (seen[key] ?? 0) + 1;
  if (bite === "raised") { await page.locator(".clinical-viewer__bite-trigger").getAttribute("aria-expanded"); if (!(await page.getByRole("radiogroup", { name: "Bite shown" }).count())) await page.locator(".clinical-viewer__bite-trigger").click(); await page.getByRole("radio", { name: /^Original bite/ }).click(); await page.waitForTimeout(400); await settled(); }
}
console.log(c, JSON.stringify(seen, null, 1)); await browser.close();
