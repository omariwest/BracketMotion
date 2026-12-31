// V1-05: the assistant at one screen size: layout facts and pictures.
//   node widths.mjs <width> <height> <touch 0|1> <reduced 0|1> <out dir> [case]
import { start, checker, changed } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [w, h, touch, reduced, out, c = "0"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const check = checker();
const { browser, page, a, logs } = await start({ width: +w, height: +h, more: { ...(touch === "1" ? { hasTouch: true, isMobile: true } : {}), ...(reduced === "1" ? { reducedMotion: "reduce" } : {}) } });
const shot = (name) => page.screenshot({ path: `${out}/${w}x${h}${reduced === "1" ? "-reduced" : ""}-${name}.png` });
const layout = (name) => page.evaluate(() => {
  const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
  const small = [...document.querySelectorAll(".viewer-assistant button, .viewer-assistant input")].filter((e) => e.getBoundingClientRect().width).map((e) => ({ name: e.getAttribute("aria-label") || e.textContent, w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), hit: (() => { const r = e.getBoundingClientRect(); const on = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(on && (e === on || e.contains(on) || on.contains(e))); })() }));
  return { stage: box(".clinical-viewer__stage"), line: box(".viewer-assistant__form") || box(".viewer-assistant form"), bubble: box(".viewer-assistant__bubble"), dialog: box("[role=dialog]:not([data-leaving])"), notice: box(".clinical-viewer__boundary"), overflow: document.documentElement.scrollWidth - innerWidth, small, font: getComputedStyle(document.querySelector(".viewer-assistant input") || document.body).fontSize };
}).then((l) => {
  const over = (x, y) => x && y ? Math.max(0, Math.min(x.r, y.r) - Math.max(x.l, y.l)) * Math.max(0, Math.min(x.b, y.b) - Math.max(x.t, y.t)) : 0;
  const inside = (x) => !x || (x.l >= -0.5 && x.t >= -0.5 && x.r <= +w + 0.5 && x.b <= +h + 0.5);
  check(`${name}: no sideways scroll`, l.overflow <= 0, l.overflow);
  check(`${name}: line and bubble are on the screen`, inside(l.line) && inside(l.bubble), l);
  check(`${name}: they do not cover each other`, over(l.line, l.bubble) === 0, l);
  check(`${name}: nothing of it lies under or over the open panel`, over(l.dialog, l.bubble) === 0 && over(l.dialog, l.line) === 0, { d: l.dialog, b: l.bubble, i: l.line });
  check(`${name}: every control can be pressed`, l.small.every((s) => s.hit), l.small.filter((s) => !s.hit));
  if (touch === "1") check(`${name}: controls are large enough for a finger`, l.small.filter((s) => s.name !== "Ask the viewer").every((s) => s.w >= 40 && s.h >= 40), l.small);
  if (l.bubble && l.stage) console.log(`NOTE ${name}: bubble covers ${(100 * over(l.bubble, l.stage) / ((l.stage.r - l.stage.l) * (l.stage.b - l.stage.t))).toFixed(1)}% of the model area; line font ${l.font}`);
  return l;
});
try {
  await a.case(c); await a.quiet();
  const first = await a.state(); await shot("1-rest"); await layout("rest");
  if (touch === "1") await a.ask().tap(); else await a.ask().click(); await page.waitForTimeout(350); await shot("2-open"); await layout("open");
  await a.say(c === "0" ? "Why is 16–43 blocked?" : "focus 13"); await shot("3-why"); await layout("why");
  await a.say("put it back"); await a.say("preview a purple chain from 13 to 23"); await shot("4-preview"); await layout("preview"); await a.say("decline");
  await a.say("show the canine"); await shot("5-which"); await layout("which"); await page.keyboard.press("Escape");
  // With the elastics settings open beside, or over, the model.
  await a.say("put it back"); await a.elasticPanel().catch((e) => check("the elastics settings open", false, e.message.slice(0, 200))); await page.waitForTimeout(500); await shot("6-panel"); await layout("panel open");
  const bad = logs.filter((l) => /\[(error|pageerror)\]/.test(l)); check("no error in the console", !bad.length, bad.slice(0, 3));
} catch (e) { check("ran to its end", false, e.message.slice(0, 400)); await shot("x-failed"); }
await browser.close(); console.log(`== ${w}x${h}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
