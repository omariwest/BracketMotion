// The review boards of the corrections: the running public build beside the build before it, and the shots
// site.mjs and real-install.mjs took. Nothing of a prepared case is on them.
//
//   node boards.mjs <base url> <base url of the build before> <public/film> <film before> <shots folder> <folder of social page shots> <out folder>
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [base, before, film, filmBefore, shots, social, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(`${shots}/boards`, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = async (name, [width, height], where = "/", { at = "top", from = base, dpr = width < 900 ? 2 : 1, act } = {}) => {
  const file = `${shots}/boards/${name}.png`, context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: "reduce", serviceWorkers: "block" }), p = await context.newPage();
  await p.goto(from + where); await p.waitForSelector("main");
  await p.evaluate(async () => { await document.fonts.ready; for (const i of document.images) { i.loading = "eager"; await i.decode().catch(() => {}); } });
  if (at === "bottom") await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const clip = act ? await act(p) : undefined;
  await p.waitForTimeout(300); await p.screenshot({ path: file, clip, fullPage: at === "full" }); await context.close(); return file;
};
const frame = (source, seconds, name) => { const file = `${shots}/boards/${name}.png`, r = spawnSync(ffmpeg, ["-y", "-v", "error", "-ss", String(seconds), "-i", source, "-frames:v", "1", "-vf", "scale=960:-1", file], { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return file; };
const board = async (name, title, columns, tiles) => {
  const p = await browser.newPage({ viewport: { width: 2000, height: 1000 } });
  const picture = ({ file, tall }) => `<img style="${tall ? `height:${tall}px;width:auto;max-width:100%` : "width:100%"}" src="data:image/png;base64,${fs.readFileSync(file).toString("base64")}">`;
  const cell = (t) => `<figure style="grid-column:span ${t.span ?? 1}">${t.table ? `<table>${t.table.map((r) => `<tr>${r.map((d) => `<td>${d}</td>`).join("")}</tr>`).join("")}</table>` : picture(t)}<figcaption>${t.words}</figcaption></figure>`;
  await p.setContent(`<style>body{margin:0;padding:44px;background:#fff;color:#111827;font:22px/1.35 Inter,Segoe UI,sans-serif}h1{margin:0 0 28px;font-size:38px;letter-spacing:-.03em}main{display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:30px 26px;align-items:start}figure{margin:0}img{display:block;box-sizing:border-box;border:1px solid #d4d4d8}figcaption{margin-top:9px}table{width:100%;border-collapse:collapse}td{padding:10px 14px 10px 0;border-bottom:1px solid #d4d4d8;vertical-align:top}</style><h1>${title}</h1><main>${tiles.map(cell).join("")}</main>`);
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 84, fullPage: true }); await p.close(); console.log(name, fs.statSync(`${out}/${name}.jpg`).size);
};
// Only the side of Facebook's login window that names the page: the other side holds a login code.
const named = () => { const file = `${shots}/boards/facebook.png`, r = spawnSync(ffmpeg, ["-y", "-v", "error", "-i", `${social}/facebook-given.png`, "-vf", "crop=iw*0.29:ih:iw*0.205:0", file], { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return file; };
const wire = async (p) => { await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); const y = await p.evaluate(() => document.querySelector(".footer-wire").getBoundingClientRect().top); return { x: 0, y: y - 30, width: 683, height: 130 }; };
const hover = async (p) => { const c = await wire(p); await p.getByRole("link", { name: /on X/ }).hover(); return c; };
const focus = async (p) => { const c = await wire(p); await p.locator("footer").getByRole("link", { name: "Clinical Disclaimer" }).focus(); await p.keyboard.press("Tab"); return c; };

const foot = { at: "bottom" };
const F = await Promise.all([page("f0", [1366, 768], "/", { ...foot, from: before }), page("f1", [1366, 768], "/", foot), page("f2", [1920, 1080], "/", foot), page("f3", [768, 1024], "/", foot), page("f4", [390, 844], "/", foot), page("f5", [360, 640], "/", foot), page("f6", [844, 390], "/", foot), page("f7", [683, 384], "/", foot)]);
const S = [await page("s0", [1366, 768], "/terms", { dpr: 2, act: hover }), await page("s1", [1366, 768], "/terms", { dpr: 2, act: focus })];
await board("board1-footer", "The footer", 6, [
  { file: F[0], span: 3, words: "Before, 1366 × 768" }, { file: F[1], span: 3, words: "<b>Now, 1366 × 768</b>" }, { file: F[2], span: 6, words: "1920 × 1080" },
  { file: F[3], span: 2, words: "Tablet, 768 × 1024" }, { file: F[4], span: 1, words: "Phone, 390 × 844" }, { file: F[5], span: 1, words: "Phone, 360 × 640" }, { file: F[6], span: 2, words: "Phone on its side, 844 × 390" },
  { file: F[7], span: 2, words: "A 1366 laptop at 200% zoom" }, { file: S[0], span: 2, words: "Pointer over X" }, { file: S[1], span: 2, words: "Keyboard focus on the first account" }]);

const L = await Promise.all([page("l0", [1366, 768], "/privacy", { from: before }), page("l1", [1366, 768], "/privacy"), page("l2", [1366, 768], "/terms"), page("l3", [1366, 768], "/clinical-disclaimer"), page("l4", [1366, 768], "/terms", foot), page("l5", [1920, 1080], "/privacy"), page("l6", [768, 1024], "/clinical-disclaimer"), page("l7", [390, 844], "/privacy"), page("l8", [390, 844], "/terms", foot), page("l9", [844, 390], "/terms"), page("l10", [683, 384], "/privacy"), page("l11", [1366, 768], "/app")]);
await board("board2-legal", "Privacy, Terms and Clinical Disclaimer", 6, [
  { file: L[0], span: 3, words: "Before, 1366 × 768" }, { file: L[1], span: 3, words: "<b>Now, 1366 × 768</b>" }, { file: L[2], span: 2, words: "Terms" }, { file: L[3], span: 2, words: "Clinical Disclaimer" }, { file: L[4], span: 2, words: "The end of the Terms" },
  { file: L[5], span: 4, words: "1920 × 1080" }, { file: L[6], span: 2, words: "Tablet, 768 × 1024" }, { file: L[7], span: 1, words: "Phone, 390 × 844" }, { file: L[8], span: 1, words: "Phone, the end of the Terms" }, { file: L[9], span: 2, words: "Phone on its side, 844 × 390" }, { file: L[10], span: 2, words: "A 1366 laptop at 200% zoom" },
  { file: L[11], span: 3, words: "/app in a tab keeps its own action first" }]);

const now = path.join(film, "bracketmotion-film.mp4"), opening = [0, 1, 2, 2.9, 3.05], rest = [4.5, 6, 7.6, 9, 10.8, 11.8, 13.2, 14.6, 16, 18, 20, 21.4, 23, 24.2];
await board("board3-film", "The public film, 24.5 seconds", 5, [
  ...[0, 2, 4, 7.9, 8.05].map((t, i) => ({ file: frame(filmBefore, t, `b${i}`), words: `Before, ${t.toFixed(2)} s` })), ...opening.map((t, i) => ({ file: frame(now, t, `o${i}`), words: `<b>Now, ${t.toFixed(2)} s</b>` })), ...rest.map((t, i) => ({ file: frame(now, t, `r${i}`), words: `${t.toFixed(1)} s` }))]);

await board("board4-installation-social", "Installation, social accounts and the public build", 6, [
  { file: `${shots}/real-window-chrome.png`, span: 3, words: "<b>Real installation</b> in Chrome on Windows. The title bar measures #ffffff" }, { file: `${shots}/steps-Chrome-Windows.png`, span: 3, words: "Chrome with no prompt available" },
  { file: `${shots}/eligible-android.png`, span: 1, tall: 430, words: "Android, emulated, with an install prompt on offer: desktop guidance, no prompt" }, { file: `${shots}/account-confirmed.png`, span: 2, words: "Confirmation link opened in a tab" },
  { span: 3, words: "The four accounts, opened signed out on 31 December 2026", table: [["LinkedIn", "linkedin.com/company/bracketmotion", "Opens. BracketMotion, bracketmotion.com"], ["X", "x.com/BracketMotion", "Refused the automated browser. X's own service knows the handle. <b>Identity not confirmed</b>"], ["Facebook", "facebook.com/people/BracketMotion/…", "Opens. The page the supplied link leads to"], ["Instagram", "instagram.com/bracket_motion", "Opens. BracketMotion"]] },
  { file: `${social}/linkedin-clean.png`, span: 2, words: "LinkedIn, with its own sign-in window over the page" }, { file: named(), span: 2, tall: 400, words: "Facebook, the same" }, { file: `${social}/instagram.png`, span: 2, words: "Instagram, the same" },
  { span: 6, words: "What the builds hold, compared by content with the source files", table: [["Build before", "All nine research files, 16.6 MB, could be downloaded"], ["<b>Public build now</b>", "None of the nine. 45 addresses tried: each returns the web page, no model bytes"], ["Gated research build", "All nine. Both prepared cases work"]] }]);
await browser.close();
