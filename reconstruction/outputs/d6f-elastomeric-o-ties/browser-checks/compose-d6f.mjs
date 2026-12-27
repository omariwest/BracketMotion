// Compose D6F evidence boards from genuine captures (layout and labels only;
// pixels are not altered beyond scaling): node compose-d6f.mjs <captures> <out>
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [cap, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const img = (name) => `data:image/png;base64,${fs.readFileSync(path.join(cap, name + ".png")).toString("base64")}`;
const BOUNDARY = "Photo-guided approximation · clinician review required. Illustrative elastomeric ligatures · no force, fit, friction or tension implied.";

const boards = [
  { file: "d6f-board1-d6e-vs-d6f-pearl.jpg", title: "Board 1 · D6E vs D6F Pearl O-ties, matched cameras",
    sub: "Left: approved D6E build (f7ec3e5, served from git archive). Right: D6F with Pearl O-ties on all 20 twin brackets. Same camera per row. D6F with ties off compared with D6E at these six cameras: 0 differing pixels in every one.",
    cols: ["D6E (f7ec3e5)", "D6F · Pearl, 20 ties"], width: 520,
    rows: ["front", "incisors", "lowerright"].flatMap((v) => ["1", "0"].map((c) => ({ label: `Case ${c} · ${{ front: "Front preset", incisors: "12–22", lowerright: "43–45" }[v]}`, cells: [`b1-c${c}-${v}-d6e`, `b1-c${c}-${v}-d6f`] }))) },
  { file: "d6f-board2-ligation-anatomy.jpg", title: "Board 2 · Ligation anatomy: incisor, canine, premolar (Case 1, Pearl, .016 NiTi)",
    sub: "One closed elastic loop per bracket: gingival and occlusal runs seated in the tie-wing undercuts (between wing undersides and pad), mesial and distal runs brought facial over the wire where it actually crosses. Hooks stay outside the loop. Bottom row: left and lower variants, and 45 where the inherited wire crosses steeply.",
    cols: ["Frontal", "Oblique", "Side", "Occlusal"], width: 400,
    rows: [
      { label: "11 · standard twin", cells: ["b2-11-front", "b2-11-oblique", "b2-11-side", "b2-11-occlusal"] },
      { label: "13 · canine (hook)", cells: ["b2-13-front", "b2-13-oblique", "b2-13-side", "b2-13-occlusal"] },
      { label: "14 · premolar (hook)", cells: ["b2-14-front", "b2-14-oblique", "b2-14-side", "b2-14-occlusal"] },
      { label: "Variants: 23 front · 33 oblique · 44 front · 45 oblique", cells: ["b2-var-23-front", "b2-var-33-oblique", "b2-var-44-front", "b2-var-45-oblique"] },
    ] },
  { file: "d6f-board3-wires-016-vs-019x025.jpg", title: "Board 3 · .016 NiTi vs .019 × .025 SS, wire shown and hidden (Case 1, Silver grey)",
    sub: "Each run is re-fitted to the live wire section over the run's full thickness. Hiding the wire leaves every tie exactly where it was (same geometry), showing the shape the wire holds open; nothing is concealed by transparency or render order.",
    cols: [".016 NiTi", ".016 · wire hidden", ".019 × .025 SS", ".019 × .025 · wire hidden"], width: 400,
    rows: [["11", "oblique"], ["13", "occlusal"], ["14", "side"]].map(([f, v]) => ({ label: `${f} · ${v}`, cells: [`b3-${f}-${v}-016-wire`, `b3-${f}-${v}-016-nowire`, `b3-${f}-${v}-019x025-wire`, `b3-${f}-${v}-019x025-nowire`] })) },
  { file: "d6f-board4-colours-mixed.jpg", title: "Board 4 · The eight colours and mixed arrangements (Case 1)",
    sub: "Soft satin elastomer: no metalness, restrained highlight, no transmission or textures. Mixed: upper Blue / lower Pink by arch; red with blue on alternate teeth applied tooth by tooth through the selected-tooth flow.",
    cols: null, width: 400,
    rows: [
      { label: "Pearl · Silver grey · Blue · Teal", cells: ["b4-Pearl", "b4-Silvergrey", "b4-Blue", "b4-Teal"] },
      { label: "Purple · Pink · Red · Black", cells: ["b4-Purple", "b4-Pink", "b4-Red", "b4-Black"] },
      { label: "Mixed: by arch · alternating · alternating close", cells: ["b4-mixed-arches", "b4-mixed-alternating", "b4-mixed-alternating-close"] },
    ] },
  { file: "d6f-board5-both-cases-five-views.jpg", title: "Board 5 · Both cases, all 20 ties, upper Teal / lower Purple, five views",
    sub: "Upper and Lower views isolate one arch: the other arch's ties hide with its teeth. Molar tubes never carry a tie.",
    cols: ["Front", "Right", "Left", "Upper", "Lower"], width: 330,
    rows: ["1", "0"].map((c) => ({ label: `Case ${c}`, cells: ["front", "right", "left", "upper", "lower"].map((v) => `b5-c${c}-${v}`) })) },
  { file: "d6f-board6-controls-editing.jpg", title: "Board 6 · Controls and editing",
    sub: "Compact O-ties control beside the wire control. Scope: Both arches, Upper, Lower, or the tooth selected in the model. Colour names on every swatch; the applied colour carries a check mark and aria-pressed. Ties follow tooth translation and rotation and Reset tooth exactly.",
    cols: null, width: 400,
    rows: [
      { label: "Default toolbar · panel default · Pearl on all · molar selected", cells: ["b6-toolbar-default", "b6-panel-default", "b6-panel-all-pearl", "b6-molar-36"] },
      { label: "Tooth 34 recoloured Red · tooth 12 tie removed", cells: ["b6-tooth-34-red", "b6-tooth-12-removed"] },
      { label: "Edit 13 with ties: translate · rotate · Reset tooth", cells: ["b6-edit-translate", "b6-edit-rotate", "b6-edit-reset"] },
      { label: "390 px · 768 px (upper Blue, lower Pink)", cells: ["b6-narrow-390", "b6-narrow-768"], width: 260 },
    ] },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
for (const b of boards) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font: 14px/1.35 "Segoe UI", system-ui, sans-serif; color: #1d2433; background: #f4f5f8; }
    .board { display: inline-block; padding: 22px 26px 18px; }
    h1 { font-size: 21px; margin: 0 0 4px; } .sub { max-width: 1500px; color: #4a5263; margin: 0 0 14px; }
    .cols, .row { display: flex; gap: 8px; } .cols div { font-weight: 600; color: #4a5263; text-align: center; }
    .row { margin: 6px 0 10px; align-items: flex-start; } .label { font-weight: 600; margin: 8px 0 2px; }
    img { display: block; border-radius: 4px; border: 1px solid #d9dde6; background: #fff; }
    .foot { margin-top: 8px; color: #6a7283; font-size: 12px; }
  </style></head><body><div class="board"><h1>${b.title}</h1><p class="sub">${b.sub}</p>
  ${b.cols ? `<div class="cols">${b.cols.map((c) => `<div style="width:${b.width}px">${c}</div>`).join("")}</div>` : ""}
  ${b.rows.map((r) => `<div class="label">${r.label}</div><div class="row">${r.cells.map((c) => `<img src="${img(c)}" style="width:${r.width || b.width}px">`).join("")}</div>`).join("")}
  <div class="foot">${BOUNDARY} Genuine screenshots of the real viewer (Chrome, hardware WebGL, Intel UHD); close cameras may sit inside the viewer's zoom limit (test harness only).</div></div></body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  await page.locator(".board").screenshot({ path: path.join(out, b.file), type: "jpeg", quality: 88 });
  console.log("wrote", b.file);
}
await browser.close();
