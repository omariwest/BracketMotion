// ../../checks/real-install.mjs, and the title bar of the installed window (window.ps1).
// A real installation in the installed Chrome, on this computer: a visible browser, its own empty profile,
// installed and started through Chrome's own interface, then uninstalled again.
//
//   node real-install.mjs <production build on localhost> <empty profile folder> [evidence folder]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const [base, profile, shots] = process.argv.slice(2);
const menu = path.join(process.env.APPDATA ?? "", "Microsoft/Windows/Start Menu/Programs");
const shortcuts = () => fs.readdirSync(menu, { recursive: true }).filter((f) => /BracketMotion/i.test(String(f)));
const before = shortcuts();
let bad = 0;
const ok = (pass, what, seen = "") => { if (!pass) bad++; console.log(`${pass ? "ok  " : "FAIL"} ${what}${seen === "" ? "" : ` (${seen})`}`); };
if (shots) fs.mkdirSync(shots, { recursive: true });

const context = await chromium.launchPersistentContext(profile, { channel: "chrome", headless: false, viewport: null, ignoreDefaultArgs: ["--disable-extensions", "--disable-component-extensions-with-background-pages"] });
const page = context.pages()[0] ?? await context.newPage();
await page.goto(base + "/app"); await page.waitForSelector("main");
await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000);
ok(await page.locator(".clinical-app").count() === 0, "before installing, the tab has no workspace");
console.log("     navigator.install", await page.evaluate(() => typeof navigator.install));

const cdp = await context.browser()?.newBrowserCDPSession().catch(() => null) ?? await context.newCDPSession(page);
const manifestId = base + "/app";
try {
  await page.evaluate(() => { window.__installed = 0; window.addEventListener("appinstalled", () => { window.__installed++; }); });
  await cdp.send("PWA.install", { manifestId, installUrlOrBundleUrl: base + "/" }); await page.waitForTimeout(2500);
  ok(shortcuts().length > before.length, "Windows has a BracketMotion shortcut", shortcuts().join(", "));
  ok(await page.locator(".clinical-app").count() === 0, "after installing, the ordinary tab still has no workspace");
  // Chrome lets a person choose whether an installed app opens in a tab or in its window. Both are started.
  const launch = async (displayMode) => {
    await cdp.send("PWA.changeAppUserSettings", { manifestId, displayMode }); await page.waitForTimeout(500);
    const opened = context.waitForEvent("page", { timeout: 20000 }); await cdp.send("PWA.launch", { manifestId });
    const it = await opened; await it.waitForSelector("main", { timeout: 20000 }); return it;
  };
  const inTab = await launch("browser"); ok(await inTab.locator(".clinical-app").count() === 0, "installed but set to open in a tab: still no workspace"); await inTab.close();
  const app = await launch("standalone");
  ok(await app.evaluate(() => matchMedia("(display-mode: standalone)").matches), "Chrome opens it as an app window", app.url());
  await app.waitForSelector(".clinical-app", { timeout: 10000 }); ok(true, "the app window opens the workspace");
  const manifest = await app.evaluate(async () => (await (await fetch(document.querySelector("link[rel=manifest]").href)).json()).theme_color), head = await app.locator("meta[name=theme-color]").getAttribute("content"); ok(manifest === "#ffffff" && head === manifest, "the manifest and the page ask for the same white", `${manifest}, ${head}`);
  if (shots) {
    await app.waitForTimeout(800); const ps = (...a) => execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...a], { encoding: "utf8" }).trim();
    const id = ps("-Command", `(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1).ProcessId`);
    const bar = ps("-File", path.join(path.dirname(fileURLToPath(import.meta.url)), "window.ps1"), id, "BracketMotion", path.resolve(shots, "real-window-chrome.png")); ok(/^ffffff /.test(bar), "the installed window's own title bar is white", bar);
  }
  await context.setOffline(true); await app.reload(); await app.waitForSelector(".clinical-app", { timeout: 15000 }); ok(true, "it opens again with no connection"); await context.setOffline(false);
  await app.close();
} catch (e) { ok(false, "ran to the end", String(e).split("\n")[0]); }
finally {
  await cdp.send("PWA.uninstall", { manifestId }).then(() => page.waitForTimeout(2500)).catch((e) => console.log("     uninstall:", String(e).split("\n")[0]));
  ok(shortcuts().length === before.length, "uninstalled, and no shortcut is left", shortcuts().join(", "));
  await context.close();
}
process.exitCode = bad ? 1 : 0;
