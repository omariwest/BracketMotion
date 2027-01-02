// V1-05 correction: the one new answer, above an open preview, at one screen size.
//   node answer-sizes.mjs <width> <height> <touch 0|1> <picture dir> [case]
import { start, checker } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [w, h, touch, out, c = "0"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const check = checker();
const { browser, page, a, logs } = await start({ width: +w, height: +h, more: touch === "1" ? { hasTouch: true, isMobile: true } : {} });
try {
  await a.case(c);
  await a.say("preview a purple chain from 13 to 23");
  for (const said of ["is it approved?", "can I undo this?"]) {
    await a.say(said);
    const seen = await page.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const bubble = document.querySelector(".viewer-assistant__bubble"), form = document.querySelector(".viewer-assistant form"), stage = document.querySelector(".clinical-viewer__stage");
      return {
        bubble: box(bubble), form: box(form), stage: box(stage), over: document.documentElement.scrollWidth - innerWidth, cut: bubble.scrollHeight - bubble.clientHeight,
        buttons: [...bubble.querySelectorAll("button")].map((e) => { const r = box(e); const on = document.elementFromPoint(r.l + r.w / 2, r.t + r.h / 2); return { name: e.textContent, w: r.w, h: r.h, hit: Boolean(on && (on === e || e.contains(on))) }; }),
      };
    });
    const { bubble, form, stage, buttons } = seen;
    check(`${said} | inside the screen`, bubble.l >= 0 && bubble.t >= 0 && bubble.r <= +w + 0.5 && bubble.b <= +h + 0.5, bubble);
    check(`${said} | clear of the line`, bubble.t >= form.b - 0.5 || bubble.b <= form.t + 0.5 || bubble.r <= form.l || bubble.l >= form.r, [bubble, form]);
    check(`${said} | nothing cut off, no sideways scroll`, seen.cut <= 1 && seen.over <= 0, [seen.cut, seen.over]);
    check(`${said} | Approve and Decline can be pressed`, ["Approve", "Decline"].every((name) => buttons.some((button) => button.name === name && button.hit)), buttons);
    if (touch === "1") check(`${said} | large enough for a finger`, buttons.every((button) => button.w >= 40 && button.h >= 40), buttons);
    console.log(`NOTE ${said}: covers ${((100 * bubble.w * bubble.h) / (stage.w * stage.h)).toFixed(1)}% of the model area`);
    await page.screenshot({ path: `${out}/answer-${w}x${h}-${said.startsWith("is") ? "approved" : "undo"}.png` });
  }
  const bad = logs.filter((line) => /\[(error|pageerror)\]/.test(line)); check("no error in the console", !bad.length, bad.slice(0, 3));
} catch (error) { check("ran to its end", false, error.message.slice(0, 400)); }
await browser.close();
console.log(`== answer ${w}x${h}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
