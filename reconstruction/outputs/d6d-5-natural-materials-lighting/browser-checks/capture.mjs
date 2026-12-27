// D6D-5 matched-camera captures of the real viewer. Usage:
//   node capture.mjs <baseUrl> <outDir> [main|close|orbit|all]
// The same deterministic preset + mouse sequence runs against the D6D-4 baseline
// and the D6D-5 working tree, so every before/after pair shares one camera.
import fs from "node:fs";
import { chromium } from "playwright-core";

const [base, out, set = "all"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome", headless: true,
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
const page = await context.newPage();
page.setDefaultTimeout(120000);
const logs = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));

async function open(c) {
  await page.goto(`${base}/appliance-preview?case=${c}`);
  await page.waitForSelector(".clinical-viewer canvas");
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  await page.waitForTimeout(1200);
}
async function view(name) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForTimeout(500);
}
async function layer(label, on) {
  const b = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: label, exact: true });
  if (((await b.getAttribute("aria-pressed")) === "true") !== on) await b.click();
  await page.waitForTimeout(200);
}
const layers = async (gums, appliances) => {
  await layer("Gums", gums); await layer("Brackets", appliances); await layer("Wire", appliances);
};
const box = async () => page.locator(".clinical-viewer canvas").boundingBox();
async function orbit(dx, dy, button = "left") {
  const b = await box(); const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await page.mouse.move(c.x, c.y); await page.mouse.down({ button });
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 25 }); await page.mouse.up({ button });
  await page.waitForTimeout(700);
}
async function zoom(n, at = null) {
  const b = await box();
  await page.mouse.move(at ? b.x + at[0] : b.x + b.width / 2, at ? b.y + at[1] : b.y + b.height / 2);
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
  await page.waitForTimeout(700);
}
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

const VIEWS = ["Front", "Right", "Left", "Upper", "Lower"];
if (set === "main" || set === "all") {
  for (const c of ["0", "1"]) {
    await open(c);
    for (const v of VIEWS) {
      await view(v);
      await layers(true, true); await shot(`c${c}-${v}-full`);
      await layers(true, false); await shot(`c${c}-${v}-natural`);
      await layers(false, false); await shot(`c${c}-${v}-crowns`);
    }
  }
}

// Close-ups: [case, name, preset, drags, zoomSteps, gums, appliances]
const CLOSE = [
  ["0", "incisors", "Front", [], 20, true, false],
  ["1", "canine-cervical", "Front", [[110, 0], [-260, 0, "right"]], 18, true, false],
  ["1", "canine-cervical-gumsoff", "Front", [[110, 0], [-260, 0, "right"]], 18, false, false],
  ["0", "posterior-occlusal", "Lower", [[250, 40, "right"]], 15, true, false],
  ["1", "palatal-papillae", "Upper", [[0, 110]], 14, true, false],
  ["0", "brackets-tubes", "Right", [[-20, -25], [120, 10, "right"]], 13, true, true],
  ["1", "wire-enamel-tissue", "Front", [], 20, true, true],
  ["0", "right-buccal", "Right", [[20, -15]], 8, true, true],
  ["0", "right-buccal-gumsoff", "Right", [[20, -15]], 8, false, true],
];
if (set === "close" || set === "all") {
  let current = null;
  for (const [c, name, v, drags, z, gums, appliances] of CLOSE) {
    if (current !== c) { await open(c); current = c; }
    await view(v);
    await layers(gums, appliances);
    for (const [dx, dy, button] of drags) await orbit(dx, dy, button || "left");
    if (z) await zoom(z);
    await shot(`close-c${c}-${name}`);
  }
}

// Continuous free rotation from both occlusal presets (orbit transition frames).
if (set === "orbit" || set === "all") {
  for (const c of ["0", "1"]) {
    await open(c);
    for (const v of ["Upper", "Lower"]) {
      await view(v); await layers(true, true);
      for (const [i, dy] of [[1, 80], [2, 160], [3, 240]]) {
        await orbit(0, v === "Upper" ? dy / 2 : -dy / 2);
        await shot(`orbit-c${c}-${v}-${i}`);
      }
      await view("Front"); await orbit(320, 0); await shot(`orbit-c${c}-${v}-back`);
    }
  }
}
console.log(logs.filter((l) => !l.includes("Service Worker")).join("\n") || "console: no warnings/errors");
await browser.close();
