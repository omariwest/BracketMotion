// V1-05 correction: a tooth picked by hand while the bites are being compared, many
// times at different moments. What the answer said at the very moment of the pick
// decides what has to follow: a check still running brings no answer any more, an
// answer already there stays. One that had been decided and only waited to be drawn
// is drawn within the pick's own task (0 ms), and counts as already there.
//   node picked.mjs <case> <rounds> [early]
// "early" picks within the first frames of the request, while it is still being
// carried out and before anything is said.
import { start, checker } from "./asklib.mjs";
const [c = "0", rounds = "12", early] = process.argv.slice(2);
const check = checker(); const { browser, page, a } = await start({ width: 1366, height: 768 }); const seen = { during: 0, after: 0 };
try {
  await a.case(c); await a.toothPage(); await a.quiet();
  for (let i = 0; i < +rounds; i++) {
    if (early) { await a.say("original bite"); await page.keyboard.press("Escape"); await page.getByRole("textbox", { name: "Ask the viewer" }).fill("focus 13 and compare bites"); }
    else await a.say("focus 13 and compare bites", false);
    if (!early) await page.waitForFunction(() => /Checking…/.test(document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""), null, { timeout: 8000, polling: 10 });
    if (!early) await page.waitForTimeout((i * 97) % 900);
    const then = await page.evaluate(async (frames) => {
      if (frames !== null) {
        document.querySelector(".viewer-assistant form").requestSubmit();
        for (let n = 0; n < frames; n++) await new Promise(requestAnimationFrame);
      }
      const text = document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""; const select = document.querySelector(".clinical-viewer__tooth-pick select");
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, "21"); select.dispatchEvent(new Event("change", { bubbles: true }));
      const at = performance.now(); window.__late = null;
      const look = () => { const now = document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""; if (now && !/Checking…/.test(now)) window.__late = Math.round(performance.now() - at); else if (performance.now() - at < 4000) requestAnimationFrame(look); }; look();
      return text;
    }, early ? i % 7 : null);
    await page.waitForTimeout(250); await a.quiet();
    const text = await a.text(), chosen = (await a.state()).ui.selected; const late = await page.evaluate(() => window.__late), during = (early || /Checking…/.test(then)) && late !== 0; seen[during ? "during" : "after"]++;
    check(`round ${i + 1}, picked ${during ? "during the check: no late answer" : "after the answer: it stays"}, and so does the tooth`, /Tooth 21 selected/.test(chosen) && (during ? text === "" : text !== ""), [then, text, chosen, `answer on screen ${late} ms after the pick`]);
    await a.say("original bite"); await page.keyboard.press("Escape");
  }
  console.log(`NOTE ${JSON.stringify(seen)}`);
} catch (error) { check("ran to its end", false, error.message.slice(0, 400)); }
await browser.close(); console.log(`== picked ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
