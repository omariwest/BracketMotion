// Everything the assistant says on the way from one answer to the next, and for how long.
//   node between.mjs <base> <case>
import { chromium } from "playwright-core";
import { checker } from "./asklib.mjs";
const [base, c] = process.argv.slice(2); const check = checker();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" })).newPage(); page.setDefaultTimeout(30000);
const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`${base}/appliance-preview?case=${c}`); await page.locator(".viewer-assistant__ask").waitFor();
const counted = () => page.waitForFunction(() => /\d+ crown overlap/.test(document.querySelector(".clinical-viewer__bite-label")?.textContent ?? "")); await counted();
await page.evaluate(() => { const said = (window.said = []); let last = null; const look = () => { const text = document.querySelector(".viewer-assistant__bubble p")?.textContent ?? ""; if (text !== last) said.push({ at: performance.now(), text: (last = text) }); requestAnimationFrame(look); }; look(); });
const say = async (words, answer) => {
  if (await page.locator(".viewer-assistant__ask").count()) await page.locator(".viewer-assistant__ask").click();
  await page.evaluate(() => { window.said.splice(0, window.said.length - 1); });
  await page.getByRole("textbox", { name: "Ask the viewer" }).fill(words); await page.keyboard.press("Enter");
  await page.waitForFunction((source) => new RegExp(source).test(document.querySelector(".viewer-assistant__bubble p")?.textContent ?? ""), answer.source); await page.waitForTimeout(900);
  const list = await page.evaluate(() => window.said.map((x, i, all) => [x.text.slice(0, 60), Math.round((all[i + 1]?.at ?? performance.now()) - x.at)])); return list;
};
const quiet = (list) => !list.some(([text]) => /has changed since/.test(text));
const answer = /16–43/;
await say("why is 16-43 blocked", answer);
for (const words of ["compare both", "why is 16-43 blocked", "compare bites"]) {
  const list = await say(words, words.startsWith("why") ? answer : /raised/); console.log(`NOTE ${words}: ${JSON.stringify(list)}`);
  check(`${words}: its own change is not reported as someone else's`, quiet(list), list);
}
// A change made by hand is still pointed out, for an answer about one bite.
await say("why is 16-43 blocked", /^(?!Attachment).*16–43/);
await page.getByRole("radiogroup", { name: "Bite shown" }).count() || await page.locator(".clinical-viewer__bite-trigger").click();
await page.getByRole("radiogroup", { name: "Bite shown" }).locator("[role=radio][aria-checked=false]").click();
await page.waitForFunction(() => /has changed since/.test(document.querySelector(".viewer-assistant__bubble p")?.textContent ?? ""), null, { timeout: 5000 }).then(() => check("the bite changed by hand: marked out of date", true), () => check("the bite changed by hand: marked out of date", false));
check("no error in the console", !errors.length, errors);
await browser.close();
