// V1-05 correction boards: the same words in the delivered and the corrected version.
// The pictures come from approval.mjs and readings.mjs, run once against each.
//   node boards.mjs <pictures before> <pictures after> <out dir>
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const [before, after, out] = process.argv.slice(2);
const src = (folder, name) => `data:image/png;base64,${fs.readFileSync(path.join(folder, `${name}.png`)).toString("base64")}`;
const cell = (folder, name, label, note) => `<figure><img src="${src(folder, name)}"><figcaption><b class="${label === "Before" ? "was" : "now"}">${label}</b> ${note}</figcaption></figure>`;
const row = ([name, said, was, now]) => `<section><h2>“${said}”</h2><div class="pair">${cell(before, name, "Before", was)}${cell(after, name, "Now", now)}</div></section>`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const board = async (file, title, sub, rows) => {
  const page = await browser.newPage({ viewport: { width: 2000, height: 200 } });
  await page.setContent(`<style>*{box-sizing:border-box;margin:0}body{font:19px/1.45 Inter,"Segoe UI",sans-serif;color:#1f2430;background:#fff;padding:44px}h1{font-size:32px}header p{color:#4f5867;font-size:20px;margin:6px 0 10px}h2{font-size:25px;margin:30px 0 12px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:28px}img{display:block;width:100%;border:1px solid #dbe0e9;border-radius:10px}figcaption{padding:10px 2px 0}.was{color:#a3281f}.now{color:#1c6b43}footer{margin-top:30px;color:#4f5867;font-size:16px}</style><header><h1>${title}</h1><p>${sub}</p></header>${rows.map(row).join("")}<footer>BracketMotion V1-05 correction · prepared Case 0 · photo-guided approximation, clinician review required</footer>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, file), type: "jpeg", quality: 84, fullPage: true });
  await page.close();
  console.log(file, Math.round(fs.statSync(path.join(out, file)).size / 1024), "kB");
};
await board("v1-05-correction-board1-approval.jpg", "A question no longer approves", "A chain 12–22 is already applied. A chain 13–23 is being previewed.", [
  ["phrases-0-is-it-approved", "Is it approved?", "The question applied the preview: six brackets, and the earlier chain was replaced.", "The earlier chain is untouched. The preview still waits for Approve or Decline."],
]);
await board("v1-05-correction-board2-readings.jpg", "Requests that changed the wrong thing", "Four of the six wrong readings in set G, in the same scene.", [
  ["readings-0-clear-the-teeth", "Would a chain from 43 to 33 clear the teeth", "The applied lower chain was hidden.", "It answers from the check, at the tooth in the way. The applied chain stays on."],
  ["readings-0-43-brackets-off", "Show me 43 with the brackets off", "43 was lost. It only asked about hiding the brackets of both arches.", "It goes to 43 and hides the brackets."],
  ["readings-0-13-and-23", "Compare it with 23", "After looking at 13, it compared the two bites.", "Both teeth are in view, in the bite already shown."],
  ["readings-0-problem-at-14", "Tell me about the problem at 14", "It only went to the tooth.", "It says what the current check found there."],
]);
await browser.close();
