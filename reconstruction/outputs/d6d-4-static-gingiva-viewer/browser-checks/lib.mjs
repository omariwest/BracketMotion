// Shared Playwright helpers for driving the real BracketMotion viewer.
import { chromium } from "playwright-core";

export const BASE = process.env.BM_BASE || "http://localhost:5317";

export async function launch({ width = 1280, height = 800, headless = process.env.HEADED !== "1" } = {}) {
  const browser = await chromium.launch({
    channel: "chrome",
    headless,
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.setDefaultNavigationTimeout(120000);
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
  const failed = [];
  page.on("requestfailed", (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) failed.push(`${r.url()} HTTP ${r.status()}`); });
  return { browser, context, page, logs, failed };
}

export async function openPreview(page, caseId) {
  const t0 = Date.now();
  await page.goto(`${BASE}/appliance-preview?case=${caseId}`);
  await page.waitForSelector(".clinical-viewer canvas");
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  const ms = Date.now() - t0;
  await page.waitForTimeout(900); // appliance library + a few frames
  return ms;
}

export async function view(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForTimeout(450);
}

export async function setLayer(page, label, on) {
  const button = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: label, exact: true });
  const pressed = (await button.getAttribute("aria-pressed")) === "true";
  if (pressed !== on) await button.click();
  await page.waitForTimeout(250);
}

export function relevantLogs(logs) {
  return logs.filter((l) => !l.includes("[vite]") && !l.includes("React DevTools") &&
    !l.includes("THREE.Clock: This module has been deprecated"));
}
