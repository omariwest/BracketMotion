// V1-05 browser harness: types to the assistant as a clinician would and reads
// what the page then shows. Nothing in the product is patched but the read-only
// access d6flib.mjs has always added in flight.
import { start as open, helpers as base, everything, differs } from "./v1lib.mjs";
export { everything, differs };
export const BASE = process.env.BM || "http://localhost:5410";

export async function start(options = {}) {
  const made = await open(options);
  made.a = helpers(made.page);
  return made;
}
export function helpers(page) {
  const h = base(page);
  const a = Object.assign(h, {
    ask: () => page.locator(".viewer-assistant__ask"),
    input: () => page.getByRole("textbox", { name: "Ask the viewer" }),
    bubble: () => page.locator(".viewer-assistant__bubble"),
    async case(c) { await h.open(c, BASE); page.setDefaultTimeout(8000); await a.ask().waitFor({ timeout: 30000 }); await a.compared(); },
    // Everything the viewer checks by itself is in: the count of crown overlaps comes last.
    async compared() { await page.waitForFunction(() => /\d+ crown overlap/.test(document.querySelector('.clinical-viewer__bite-label')?.textContent ?? ''), null, { timeout: 30000 }); },
    async begin() { if (await a.ask().count()) await a.ask().click(); },
    // Until nothing is being checked, moved or placed.
    async quiet(ms = 30000) {
      await page.waitForFunction(() => {
        const text = document.querySelector(".viewer-assistant__bubble")?.textContent ?? "";
        const o = window.__orbit, c = o?.object;
        const pose = c ? [...c.position.toArray(), ...o.target.toArray(), c.view?.offsetX, c.view?.offsetY].map((v) => (v ?? 0).toFixed(4)).join() : "";
        const moving = /opening…|closing…/.test(document.querySelector(".clinical-viewer__bite-label")?.textContent ?? "");
        const w = (window.__quiet ||= { pose: "", since: 0 });
        const now = performance.now();
        const comparing = !/\d+ crown overlap/.test(document.querySelector(".clinical-viewer__bite-label")?.textContent ?? "") && !document.querySelector(".clinical-viewer__notice.is-error");
        if (pose !== w.pose || moving || comparing || /Checking…/.test(text)) { w.pose = pose; w.since = now; }
        return now - w.since > 420;
      }, null, { timeout: ms, polling: 60 });
    },
    async say(text, settle = true) {
      await a.begin();
      const before = await page.evaluate(() => { window.__quiet = null; return 0; });
      await a.input().fill(text);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(90);
      if (settle) await a.quiet();
      return a.text();
    },
    async chip(name, settle = true) {
      await page.evaluate(() => { window.__quiet = null; });
      await page.locator(".viewer-assistant").getByRole("button", { name, exact: typeof name === "string" }).first().click();
      await page.waitForTimeout(90);
      if (settle) await a.quiet();
      return a.text();
    },
    text: async () => ((await a.bubble().count()) ? (await a.bubble().locator("p").allInnerTexts()).join(" | ") : ""),
    chips: async () => page.locator(".viewer-assistant__chips button, .viewer-assistant__tips button").allInnerTexts(),
    spoken: () => page.locator('.viewer-assistant > [role="status"]').innerText(),
    // What a clinician could compare before and after.
    async state() {
      const shown = await everything(page);
      const cam = await h.cam();
      const ui = await page.evaluate(() => ({
        selected: document.querySelector(".clinical-viewer__stage ~ [role=status]")?.textContent,
        view: document.querySelector(".clinical-viewer__views [aria-pressed=true]")?.textContent,
        rows: [...document.querySelectorAll(".clinical-viewer__layers .clinical-viewer__row-button")].map((b) => `${b.textContent.replace(/\s+/g, " ").trim()}|${b.getAttribute("aria-pressed") ?? ""}`),
        eyes: [...document.querySelectorAll(".clinical-viewer__row > .clinical-viewer__eye")].map((b) => `${b.getAttribute("aria-label")}=${b.getAttribute("aria-pressed")}`),
        panel: document.querySelector('[role=dialog]:not([data-leaving])')?.getAttribute("aria-label") ?? null,
        back: Boolean(document.querySelector('[aria-label="Back to previous view"]')),
      }));
      return { shown, cam, ui };
    },
  });
  return a;
}
export const camApart = (a, b) => Math.max(...[["p", 3], ["t", 3], ["q", 4]].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => Math.abs(a[k][i] - b[k][i]))),
  Math.abs((a.v?.offsetX ?? 0) - (b.v?.offsetX ?? 0)), Math.abs((a.v?.offsetY ?? 0) - (b.v?.offsetY ?? 0)));
// What differs between two states, in words; [] when nothing does.
export function changed(a, b) {
  // The material left on a mesh with nothing in it is not something drawn.
  const out = differs(a.shown, b.shown).filter((line) => !(/: mat$/.test(line) && !a.shown[line.slice(0, -5)].n && !b.shown[line.slice(0, -5)].n));
  const apart = camApart(a.cam, b.cam);
  if (apart > 1e-6) out.push(`camera by ${apart.toExponential(1)}`);
  for (const key of Object.keys(a.ui)) if (JSON.stringify(a.ui[key]) !== JSON.stringify(b.ui[key])) out.push(`${key}: ${JSON.stringify(a.ui[key])} -> ${JSON.stringify(b.ui[key])}`);
  return out;
}
export function checker() {
  const tally = { pass: 0, fail: 0 };
  const check = (name, ok, more = "") => { tally[ok ? "pass" : "fail"]++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${more && !ok ? `  << ${typeof more === "string" ? more : JSON.stringify(more).slice(0, 900)}` : ""}`); return ok; };
  return Object.assign(check, { tally });
}
