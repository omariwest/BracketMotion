// Lays out the BFP-2 boards from genuine viewer captures (scaling and labels only):  node compose-bfp2.mjs <captures> <out> [n...]
import fs from "node:fs"; import path from "node:path"; import { chromium } from "playwright-core";
const [cap, out, ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const FOOT = "Photo-guided approximation &middot; clinician review required. Illustration only: no force, activation, tooth movement or outcome implied. Genuine captures of the real /appliance-preview viewer at identical cameras, teeth, bite, colours and lighting; scaled and labelled only.";
const pair = (n, l) => [[`${n}-before`, `${l} &middot; BFP-1`], [`${n}-after`, `${l} &middot; BFP-2`]];
const both = (n, l) => [...pair("c0-" + n, "Case 0 &middot; " + l), ...pair("c1-" + n, "Case 1 &middot; " + l)];
const boards = [
  { n: 1, file: "bfp2-board1-chains-normal-view.jpg", title: "Board 1 &middot; Power chains at normal viewing distance", sub: "Look for one moulded band flowing out of each loop, instead of a narrow tube joined to a ring. Chains 13&ndash;23 and 43&ndash;33, .016 NiTi.", w: 420, rows: [
    ["Front view", both("chain-front", "front")], ["Upper arch, 11&ndash;21 in the middle", both("chain-upper", "upper")], ["Lower arch, tight spans", both("chain-lower", "lower")]] },
  { n: 2, file: "bfp2-board2-chains-close.jpg", title: "Board 2 &middot; Power chains close up", sub: "The band leaves each leg at full width and narrows steadily over the available span. Loop seats, hooks and the wire are unchanged.", w: 420, rows: [
    ["11&ndash;21, the widest span", both("chain-11-21", "11&ndash;21")], ["11&ndash;21 oblique", both("chain-11-21-oblique", "oblique")], ["Tooth 12 oblique", both("chain-12-oblique", "12")], ["41&ndash;31, a tight span", both("chain-41-31", "41&ndash;31")],
    ["11&ndash;21 on a .019 &times; .025 SS wire", both("chain-11-21-rect", ".019 &times; .025")]] },
  { n: 3, file: "bfp2-board3-elastics.jpg", title: "Board 3 &middot; Interarch elastics: normal view, then both sides of each turn", sub: "Broader, flatter, softer band. The two runs start close at the canine post and open toward the molar hook. Class II 13&ndash;46 and 23&ndash;36.", w: 420, rows: [
    ["Patient right", both("el2-right", "right")], ["Patient left", both("el2-left", "left")], ["Along the route, patient right", both("el2-route-right", "13&ndash;46")],
    ["Canine turn at 13", both("el2-13-a", "13")], ["Return at 46, facial side", both("el2-46-a", "46")], ["Return at 46, from below", both("el2-46-b", "46 below")], ["Return at 36, from below", both("el2-36-b", "36 below")]] },
  { n: 4, file: "bfp2-board4-steel-ties-combined.jpg", title: "Board 4 &middot; Steel ends, O-ties and everything together", sub: "Steel ends are trimmed about 10% shorter and no longer touch the enamel of 21. O-ties were reassessed and left as BFP-1 made them.", w: 420, rows: [
    ["Steel at 21", both("steel-21-a", "21")], ["Steel at 43", both("steel-43-a", "43")], ["O-ties at 43 and 45, Case 1: unchanged", [...pair("c1-ties-43-a", "43"), ...pair("c1-ties-45-a", "45")]],
    ["Everything applied, patient right", both("stress-Right", "right")], ["Everything applied, front", both("stress-Front", "front")]] },
];
const src = (n) => `data:image/png;base64,${fs.readFileSync(path.join(cap, n + ".png")).toString("base64")}`;
const browser = await chromium.launch({ channel: "chrome", headless: true }); const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
for (const b of boards) { if (only.length && !only.includes(String(b.n))) continue;
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px/1.35 "Segoe UI",system-ui,sans-serif;color:#1d2433;background:#f4f5f8}.board{display:inline-block;padding:22px 26px 18px}h1{font-size:21px;margin:0 0 4px}.sub{max-width:1500px;color:#4a5263;margin:0 0 14px}.row{display:flex;gap:8px;margin:6px 0 12px;align-items:flex-start}.label{font-weight:600;margin:8px 0 2px}img{display:block;border-radius:4px;border:1px solid #d9dde6;background:#fff}figure{margin:0}figcaption{font-size:12.5px;color:#3c4557;padding:2px 2px 0}.foot{margin-top:8px;color:#5a6273;font-size:12px;max-width:1600px}</style><div class="board"><h1>${b.title}</h1><p class="sub">${b.sub}</p>${b.rows.map(([l, cells]) => `<div class="label">${l}</div><div class="row">${cells.map(([c, t]) => `<figure><img src="${src(c)}" style="width:${b.w}px"><figcaption>${t}</figcaption></figure>`).join("")}</div>`).join("")}<div class="foot">${FOOT}</div></div>`, { waitUntil: "load" });
  const f = path.join(out, b.file); await page.locator(".board").screenshot({ path: f, type: "jpeg", quality: 86 }); console.log(b.file, Math.round(fs.statSync(f).size / 1024) + " KB"); }
await browser.close();
