// Shared D6E helpers: drive the real viewer, its layer toggles and the wire popover.
import fs from "node:fs";
import { chromium } from "playwright-core";

export async function start({ width = 1280, height = 800, dpr = 1, init } = {}) {
  const browser = await chromium.launch({ channel: "chrome", headless: true,
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info"] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers: "block" });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
  return { browser, context, page, logs };
}

export function helpers(page, base, out) {
  if (out) fs.mkdirSync(out, { recursive: true });
  const h = {
    async open(c) {
      const t0 = Date.now();
      await page.goto(`${base}/appliance-preview?case=${c}`);
      await page.waitForSelector(".clinical-viewer canvas");
      await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
      const ms = Date.now() - t0;
      await page.waitForTimeout(1200);
      return ms;
    },
    async view(name) { await page.getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(500); },
    async layer(label, on) {
      const b = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: label, exact: true });
      if (((await b.getAttribute("aria-pressed")) === "true") !== on) await b.click();
      await page.waitForTimeout(220);
    },
    async layers(gums, brackets = true, wire = true) {
      await h.layer("Gums", gums); await h.layer("Brackets", brackets); await h.layer("Wire", wire);
    },
    trigger: () => page.locator(".clinical-viewer__wire-trigger"),
    async wire(arch, material, size) {
      const label = arch === "upper" ? "Upper" : "Lower";
      if ((await page.locator(".clinical-viewer__wire-panel").count()) === 0) await h.trigger().click();
      await page.getByRole("radiogroup", { name: `${label} wire material` })
        .getByRole("radio", { name: material === "ss" ? /SS/ : /NiTi/ }).click();
      await page.getByRole("radiogroup", { name: `${label} wire size, nominal inches` })
        .getByRole("radio", { name: size, exact: true }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
    },
    async both(material, size) { await h.wire("upper", material, size); await h.wire("lower", material, size); },
    box: () => page.locator(".clinical-viewer canvas").boundingBox(),
    async orbit(dx, dy, button = "left") {
      const b = await h.box(); const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await page.mouse.move(c.x, c.y); await page.mouse.down({ button });
      await page.mouse.move(c.x + dx, c.y + dy, { steps: 25 }); await page.mouse.up({ button });
      await page.waitForTimeout(600);
    },
    async zoom(n) {
      const b = await h.box();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (let i = 0; i < n; i++) { await page.mouse.wheel(0, n > 0 ? -120 : 120); await page.waitForTimeout(35); }
      await page.waitForTimeout(700);
    },
    // A camera = preset view, then drags [dx, dy, button?], then zoom steps.
    async camera([preset, drags = [], zoom = 0]) {
      await h.view(preset);
      for (const [dx, dy, button] of drags) await h.orbit(dx, dy, button || "left");
      if (zoom) await h.zoom(zoom);
    },
    shot: (name, clip) => page.screenshot({ path: `${out}/${name}.png`, clip }),
  };
  return h;
}

export const relevant = (logs) => logs.filter((l) => !l.includes("[vite]") && !l.includes("React DevTools") &&
  !l.includes("THREE.Clock") && !l.includes("Service Worker") && !/^\[(log|debug|info)\]/.test(l));
