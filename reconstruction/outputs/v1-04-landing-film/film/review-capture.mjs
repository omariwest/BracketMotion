// The viewer part of the LOCAL review film: Case 0, the approved viewer and its real controls,
// one picture per frame. Time stands still between pictures, so every run gives the same film.
// The case is review-only. Write the frames outside the repository and never publish them.
//
//   node review-capture.mjs <http://localhost:5710> <folder outside the repo> [every nth frame]
import { chromium } from "playwright-core";
import fs from "node:fs";

const [base, out, step = "1"] = process.argv.slice(2);
const FPS = 24, W = 1280, H = 720, DPR = 2, every = Number(step);
fs.mkdirSync(out, { recursive: true });
if (/BracketMotion-live/i.test(fs.realpathSync.native(out))) throw new Error("Choose a folder outside the repository.");

const browser = await chromium.launch({ channel: "chrome" });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push(String(e)));
await page.goto(base + "/appliance-preview?case=0");
const label = () => page.evaluate(() => document.querySelector(".clinical-viewer__bite-label > span:last-child")?.textContent.replace(/\s+/g, " ") ?? "");
await page.waitForFunction(() => /conflict/.test(document.querySelector(".clinical-viewer__bite-label > span:last-child")?.textContent ?? ""), null, { timeout: 60000 });
const button = (name, exact = false) => page.getByRole("button", { name, exact }).filter({ visible: true }).first();
const cdp = await page.context().newCDPSession(page);

// Set the opening pose with the real controls: tooth 21, seen close, as the rendered film leaves it.
await page.mouse.click(664, 300);
await button("Focus").click(); await page.waitForTimeout(1500);

// From here on the clock moves only when a picture is taken.
await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
await page.evaluate(([W, H]) => {
  const film = document.createElement("div"); film.id = "film";
  film.innerHTML = `<div id="film-frame"><p id="film-note"><small>Prepared example</small><span></span></p></div>
    <svg id="film-hand" viewBox="0 0 24 24"><path d="M4 2l15 11-6.7 1.2L16 21l-3 1.4-3.6-6.9L4 20z"/></svg>`;
  const style = document.createElement("style");
  style.textContent = `#film{position:fixed;inset:0;pointer-events:none;z-index:9999;font-family:Inter,sans-serif}
    #film-frame{position:absolute;width:${W}px;height:${H}px;transform-origin:0 0}
    #film-note{position:absolute;left:215px;bottom:44px;margin:0;padding:10px 18px 12px;border-radius:12px;background:#fff;box-shadow:0 6px 26px rgba(17,24,39,.13);color:#111827;opacity:0}
    #film-note small{display:block;color:#52525b;font-size:14px;font-weight:600}
    #film-note span{font-size:24px;font-weight:700;letter-spacing:-.035em}
    #film-hand{position:absolute;width:24px;height:24px;fill:#111827;stroke:#fff;stroke-width:1.4;margin:-2px 0 0 -4px}`;
  document.head.append(style); document.body.append(film);
}, [W, H]);

const ease = (u) => u * u * (3 - 2 * u);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
let count = 0, cam = [0, 0, W], hand = [1150, 640], note = { text: "", at: 0 };
const log = [];
async function frame() {
  await page.clock.runFor(1000 / FPS);
  note.at = Math.min(1, note.at + 1 / 8);
  await page.evaluate(({ cam, hand, note, dt, W }) => {
    for (const a of document.getAnimations()) {
      a.pause(); a.currentTime = Number(a.currentTime ?? 0) + dt;
      if (a.currentTime >= (a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
    }
    document.querySelector("#film-frame").style.transform = `translate(${cam[0]}px,${cam[1]}px) scale(${cam[2] / W})`;
    const n = document.querySelector("#film-note"); n.style.opacity = note.text ? note.at : 0; n.lastElementChild.textContent = note.text;
    const h = document.querySelector("#film-hand"); h.style.left = hand[0] + "px"; h.style.top = hand[1] + "px";
  }, { cam, hand, note, dt: 1000 / FPS, W });
  if (count % every === 0) {
    const width = cam[2], shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 96, clip: { x: cam[0], y: cam[1], width, height: width * H / W, scale: 1920 / width } });
    fs.writeFileSync(`${out}/viewer_${String(count).padStart(4, "0")}.jpg`, Buffer.from(shot.data, "base64"));
  }
  count++;
}
const hold = async (s) => { for (let i = Math.round(s * FPS); i--;) await frame(); };
const say = (text) => { if (text !== note.text) note = { text, at: 0 }; };
async function look(to, s) { const from = cam, n = Math.round(s * FPS); for (let i = 1; i <= n; i++) { cam = mix(from, to, ease(i / n)); await frame(); } }
async function press(target, s = 0.7) {
  const r = await target.boundingBox(), to = [r.x + Math.min(r.width * 0.6, 120), r.y + r.height * 0.55], from = hand, n = Math.round(s * FPS);
  for (let i = 1; i <= n; i++) { hand = mix(from, to, ease(i / n)); await page.mouse.move(...hand); await frame(); }
  await hold(0.15); await page.mouse.down(); await page.mouse.up();
  await page.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }));
}
const mark = async (what) => { const l = await label(); log.push({ frame: count, what, viewer: l }); console.log(count, what, "|", l); };

const FULL = [0, 0, W], PANEL = [600, 20, 680], SLOT = [370, 207, 480]; // SLOT: bracket 21 where the opening leaves its bracket
const back = () => press(button("Back to previous view"), 0.5);
for (let i = 0; i < 6; i++) { await frame(); }                    // the picture settles on the new clock
count = 0; hand = [560, 300]; cam = SLOT; say("Original bite"); note.at = 1;
await mark("tooth 21, close"); await hold(0.35); await look(FULL, 1.4); await back(); await hold(1.3); // back to the whole model
await page.keyboard.press("Escape"); await hold(0.4); await mark("whole model");
await press(button(/^Attachment conflicts/)); say("7 attachment conflicts"); await look(PANEL, 0.9); await hold(1.3); await mark("conflicts listed");
await press(button(/^Select tooth 31, whose attachment/), 0.6); await look(FULL, 0.7);
await press(button("Focus"), 0.6); say("Bracket 31 sits inside the upper crowns"); await hold(2.5); await mark("inspecting 31");
await page.keyboard.press("Escape"); await hold(0.2); await page.keyboard.press("Escape"); await hold(0.2);
await press(page.getByRole("radio", { name: /^Bite-raiser preview/ })); say("Bite-raiser preview"); await hold(1.3);
say("Preview: 0 attachment conflicts"); await look(PANEL, 0.9); await hold(1.6); await mark("bite raised");
await press(button(/^Inspect tooth 44/), 0.6); say("Wire 43–44 still runs through 44"); await look(FULL, 0.8);
await press(button("Focus"), 0.5); await hold(2.4); await mark("wire 43-44");
await page.keyboard.press("Escape"); await hold(0.2); await page.keyboard.press("Escape"); await hold(0.1);
await press(button("Front", true), 0.6); await hold(0.9);
await press(page.getByRole("radio", { name: /^Original bite/ })); say("Original bite: 7 again"); await hold(2.2); await mark("original bite");
fs.writeFileSync(`${out}/viewer.json`, JSON.stringify({ fps: FPS, frames: count, log, problems }, null, 1));
console.log("frames", count, "seconds", (count / FPS).toFixed(1), "page errors", problems.length);
await browser.close();
