// The review boards, from the running public build and the shots site.mjs, network.mjs and real-install.mjs took.
// Nothing of a prepared case is on them.
//
//   node boards.mjs <base url> <public/film> <shots folder> <out folder>
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [base, film, shots, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(`${shots}/boards`, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = async (name, [width, height], { at, full, path: where = "/", touch } = {}) => {
  const file = `${shots}/boards/${name}.png`, context = await browser.newContext({ viewport: { width, height }, hasTouch: Boolean(touch), deviceScaleFactor: width < 900 ? 2 : 1, reducedMotion: at === undefined ? "reduce" : "no-preference", serviceWorkers: "block" }), p = await context.newPage();
  await p.addInitScript(() => { delete Navigator.prototype.install; });
  await p.goto(base + where); await p.waitForSelector("main"); await p.evaluate(() => document.fonts.ready);
  if (at !== undefined) { await p.waitForSelector(".opening video.is-shown"); await p.locator(".opening video").evaluate((v, t) => new Promise((d) => { v.pause(); v.addEventListener("seeked", () => setTimeout(d, 80), { once: true }); v.currentTime = t; }), at); }
  if (full) await p.evaluate(async () => { for (const i of document.images) { i.loading = "eager"; await i.decode().catch(() => {}); } });
  await p.waitForTimeout(300); await p.screenshot({ path: file, fullPage: Boolean(full) }); await context.close(); return file;
};
const frame = (source, seconds, name) => { const file = `${shots}/boards/${name}.png`, r = spawnSync(ffmpeg, ["-y", "-v", "error", "-ss", String(seconds), "-i", source, "-frames:v", "1", "-vf", "scale=960:-1", file], { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return file; };
const last = (source, name) => { const file = `${shots}/boards/${name}.png`, r = spawnSync(ffmpeg, ["-y", "-v", "error", "-sseof", "-0.2", "-i", source, "-update", "1", "-vf", "scale=960:-1", file], { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return file; };
const board = async (name, title, columns, tiles) => {
  const p = await browser.newPage({ viewport: { width: 2000, height: 1000 } });
  const cell = ({ file, words, span = 1, tall }) => `<figure style="grid-column:span ${span}"><img style="${tall ? `height:${tall}px;width:auto;max-width:100%` : "width:100%"}" src="data:image/png;base64,${fs.readFileSync(file).toString("base64")}"><figcaption>${words}</figcaption></figure>`;
  await p.setContent(`<style>body{margin:0;padding:44px;background:#fff;color:#111827;font:22px/1.35 Inter,Segoe UI,sans-serif}h1{margin:0 0 28px;font-size:38px;letter-spacing:-.03em}main{display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:30px 26px;align-items:start}figure{margin:0}img{display:block;box-sizing:border-box;border:1px solid #d4d4d8}figcaption{margin-top:9px}</style><h1>${title}</h1><main>${tiles.map(cell).join("")}</main>`);
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 84, fullPage: true }); await p.close(); console.log(name, fs.statSync(`${out}/${name}.jpg`).size);
};

const [d0, d1, d2, d3, d4] = await Promise.all([page("d0", [1366, 768], { full: true }), page("d1", [1366, 768], { at: 2 }), page("d2", [1366, 768], { at: 4 }), page("d3", [1920, 1080], { at: 6 }), page("d4", [1366, 641], { at: 0.05 })]);
await board("board1-desktop", "Desktop. The public page, and the loop behind the words", 3, [{ file: d0, words: "1366 wide, the whole page" }, { file: d1, words: "1366 × 768, 2 s into the loop: along the wire" }, { file: d2, words: "4 s: at the slot" }, { file: d3, words: "1920 × 1080, 6 s: drawing back", span: 2 }, { file: d4, words: "1366 × 641, a laptop with the browser's bars" }]);
const [p0, p1, p2, p3, p4] = await Promise.all([page("p0", [390, 844], { full: true, touch: true }), page("p1", [390, 844], { at: 4, touch: true }), page("p2", [360, 640], { at: 0.05, touch: true }), page("p3", [768, 1024], { at: 0.05, touch: true }), page("p4", [844, 390], { at: 2, touch: true })]);
await board("board2-phone-tablet", "Phone and tablet, emulated", 4, [{ file: p0, words: "390 wide, the whole page" }, { file: p1, words: "390 × 844, at the slot" }, { file: p2, words: "360 × 640" }, { file: p3, words: "768 × 1024" }, { file: p4, words: "844 × 390, a phone on its side", span: 2 }, { file: `${shots}/film-390x844.png`, words: "The film, 390 × 844" }, { file: `${shots}/film-667x375.png`, words: "The film, 667 × 375" }]);
const times = [0, 2.2, 4, 6, 8.6, 11, 12.6, 14, 15.8, 16.8, 18.2, 19.6, 21, 23, 25, 26.4, 28, 29.2], whole = path.join(film, "bracketmotion-film.mp4"), loop = path.join(film, "opening-wide.mp4");
await board("board3-film", "The public film. Our own appliances only", 4, [...times.map((t, i) => ({ file: frame(whole, t, `f${i}`), words: `${t.toFixed(1)} s` })), { file: path.join(film, "opening-wide.webp"), words: "<b>Loop.</b> The still picture" }, { file: frame(loop, 0, "l0"), words: "Loop, first frame" }, { file: last(loop, "l1"), words: "Loop, last frame, one step before the first" }]);
await board("board4-installation", "Installation and account states", 4, [
  { file: `${shots}/entry-1366x768.png`, words: "<b>/app in a tab.</b> No workspace, one way on" }, { file: `${shots}/steps-Chrome-Windows.png`, words: "Chrome, no prompt available" }, { file: `${shots}/steps-Edge-Windows.png`, words: "Edge" }, { file: `${shots}/steps-Safari-macOS.png`, words: "Safari on a Mac" },
  { file: `${shots}/steps-Firefox.png`, words: "A browser that cannot install" }, { file: `${shots}/steps-Android.png`, words: "A phone", tall: 380 }, { file: `${shots}/account-confirmed.png`, words: "Confirmation link opened in a tab" }, { file: `${shots}/account-expired.png`, words: "Expired link" },
  { file: `${shots}/account-service-unreachable.png`, words: "Account service unreachable" }, { file: `${shots}/film-missing.png`, words: "The film did not load" }, { file: `${shots}/real-app-window.png`, words: "<b>Real installation</b> in Chrome on Windows: the app's own window" }, { file: `${shots}/offline-app.png`, words: "No connection, app window opened again" }]);
await browser.close();
