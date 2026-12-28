// Compose D6H evidence boards from genuine captures (layout and labels only;
// pixels are not altered beyond scaling): node compose-d6h.mjs <captures> <out>
//   PARITY="<pixel parity sentence>" for Board 1.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [cap, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const img = (name) => `data:image/png;base64,${fs.readFileSync(path.join(cap, name + ".png")).toString("base64")}`;
const BOUNDARY = "Photo-guided approximation · clinician review required. Illustrative short-link chain · no force or activation implied; not calibrated dimensions, anchorage, movement or outcome.";
const PARITY = process.env.PARITY || "";
const V4 = ["front", "oblique", "side", "occlusal"];

const boards = [
  { file: "d6h-board1-d6g-vs-d6h.jpg", title: "Board 1 · D6G vs D6H, matched cameras, both cases; pink chains on both arches",
    sub: `Left: approved D6G build (f5e8b28, served from git archive), no ligatures. Middle: D6H with no chain and no ligatures. Right: D6H with a pink short-link chain 15–25 and 45–35 (10 modules and 9 bridges per arch; the molar tubes carry none). ${PARITY}`,
    cols: ["D6G (f5e8b28) · none", "D6H · no chain", "D6H · pink 15–25 / 45–35"], width: 470,
    rows: [
      ...["front", "incisors", "lowerright"].flatMap((v) => ["1", "0"].map((c) => ({
        label: `Case ${c} · ${{ front: "Front preset", incisors: "12–22", lowerright: c === "0" ? "43–45 (inherited: the wire runs inside the 44 crown, so the 44–43 bridge that follows it does too)" : "43–45" }[v]}`,
        cells: [`b1-c${c}-${v}-d6g-off`, `b1-c${c}-${v}-d6h-off`, `b1-c${c}-${v}-d6h-pink`] }))),
      ...["1", "0"].map((c) => ({ label: `Case ${c} · D6H pink only (not the columns above) · anterior close-ups: 11 oblique · 13 oblique · 41 front${c === "0" ? " (inherited deep bite: the upper incisor hides the 41 wings)" : ""}`, cells: ["11-oblique", "13-oblique", "41-front"].map((v) => `b1-c${c}-${v}-d6h-pink`) })),
    ] },
  { file: "d6h-board2-chain-anatomy.jpg", title: "Board 2 · Chain anatomy (PRIMARY): 11–21, 13–23, 15–13, lower and mirrored (Case 1, .016 NiTi, Pink)",
    sub: "Each occupied module is a closed elastic ring seated in the tie-wing undercuts and passing facial to the archwire where it actually crosses, slot readable, clear of the canine and premolar hooks. Adjacent modules are joined by one solid moulded bridge: rooted inside the facing module leg at full section, narrowing to a waist between the brackets and following the arch facial to the wire. N brackets → N modules + N−1 bridges; the last module of a chain finishes it (no bridge past either end).",
    cols: ["Frontal", "Oblique", "Side", "Occlusal"], width: 380,
    rows: [
      { label: "11–21 · tooth 11", cells: V4.map((v) => `b2-1121-11-${v}`) },
      { label: "11–21 · bridge 11–21: oblique · occlusal · tooth 21 (mirrored) oblique", cells: ["b2-1121-junction-oblique", "b2-1121-junction-occlusal", "b2-1121-21-obliqueM"] },
      { label: "13–23 · tooth 13 (canine, hook)", cells: V4.map((v) => `b2-1323-13-${v}`) },
      { label: "13–23 · bridge 13–12 · bridge 12–13 from mesial · tooth 23 (mirrored) oblique · side", cells: ["b2-1323-junction-13-12", "b2-1323-junction-12-13-mesial", "b2-1323-23-obliqueM", "b2-1323-23-sideM"] },
      { label: "15–13 · tooth 14 (premolar, hook) frontal · tooth 15 oblique · tooth 14 side · occlusal", cells: ["b2-1513-14-front", "b2-1513-15-oblique", "b2-1513-14-side", "b2-1513-14-occlusal"] },
      { label: "15–13 · bridge 14–13 · terminal module 13 (no bridge to 12)", cells: ["b2-1513-junction-14-13", "b2-1513-13-terminal"] },
      { label: "Lower 43–33 · tooth 43 oblique · tooth 33 (mirrored) oblique · 41 front · 31 occlusal", cells: ["b2-4333-43-oblique", "b2-4333-33-obliqueM", "b2-4333-41-front", "b2-4333-31-occlusal"] },
      { label: "Lower 45–43 · tooth 44 front · tooth 45 oblique", cells: ["b2-4543-44-front", "b2-4543-45-oblique"] },
    ] },
  { file: "d6h-board3-colours-spans.jpg", title: "Board 3 · All eight colours; spans 11–21, 13–23, 15–25, 43–33, 45–43; different upper and lower colours (Case 1)",
    sub: "The chain uses the eight existing elastic colours (the O-tie materials, shared, not new shaders). A colour change is a material swap: the geometry is not rebuilt.",
    cols: null, width: 380,
    rows: [
      { label: "13–23 · Pearl · Silver grey · Blue · Teal", cells: ["pearl", "silver-grey", "blue", "teal"].map((c) => `b3-colour-${c}`) },
      { label: "13–23 · Purple · Pink · Red · Black", cells: ["purple", "pink", "red", "black"].map((c) => `b3-colour-${c}`) },
      { label: "Close-up of 12 oblique · Pink · Purple", cells: ["b3-ref-pink-12", "b3-ref-purple-12"], width: 506 },
      { label: "Purple spans · 11–21 (2 modules) · 13–23 (6) · 15–25 (10)", cells: ["b3-span-11-21", "b3-span-13-23", "b3-span-15-25"], width: 506 },
      { label: "Purple spans · 43–33 (6) · 45–43 (3) · upper Purple 15–25 with lower Teal 45–35", cells: ["b3-span-43-33", "b3-span-45-43", "b3-two-colours"], width: 506 },
    ] },
  { file: "d6h-board4-ligatures-restoration.jpg", title: "Board 4 · Mixed ligatures and restoration (Case 1)",
    sub: "1 · Blue O-ties on every bracket, stainless steel on both canines. 2 · Purple chain 13–23: the six covered brackets show the chain instead; their stored ligatures are kept. 3 · Shortened to 12–22: 13 and 23 get their steel ligatures back. 4 · Chain removed: every ligature restored, identical to step 1. 5 · Alongside: lower Pink 43–33 next to uncovered Red O-ties (44, 45) and steel (34, 35), with upper Purple 12–22 next to the steel canines.",
    cols: ["1 · Blue + steel canines", "2 · Purple 13–23", "3 · shortened to 12–22", "4 · removed (restored)"], width: 380,
    rows: [
      { label: "Upper arch 14–24", cells: ["1-ligatures", "2-chain-13-23", "3-chain-12-22", "4-removed"].map((t) => `b4-${t}-arch`) },
      { label: "13 oblique", cells: ["1-ligatures", "2-chain-13-23", "3-chain-12-22", "4-removed"].map((t) => `b4-${t}-13`) },
      { label: "5 · Alongside: Front · lower right 45–42 · lower left 32–35 · 23 (mirrored) oblique", cells: ["b4-5-alongside-front", "b4-5-alongside-lowerright", "b4-5-alongside-lowerleft", "b4-5-alongside-23"] },
    ] },
  { file: "d6h-board5-presets-wires.jpg", title: "Board 5 · Both cases, all five presets, both full arches; Case 0 lower right 43–45; .016 NiTi vs .019 × .025 SS",
    sub: "Pink 15–25 and 45–35. Upper and Lower presets isolate one arch: the other arch's chain hides with its brackets. The last column shortens the lower chain to 43–45. Case 0 shows the inherited deep-bite overlaps and the 43–44 wire/crown deviation (Bug Fix Plan), not changed here. Bottom: 13–23 refits to each wire section; hiding the wire leaves the chain exactly in place.",
    cols: ["Front", "Right", "Left", "Upper", "Lower", "43–45"], width: 300,
    rows: [
      ...["1", "0"].map((c) => ({ label: `Case ${c}`, cells: ["front", "right", "left", "upper", "lower", "lowerright"].map((v) => `b5-c${c}-${v}`) })),
      ...[["12", "oblique"], ["11", "occlusal"], ["13", "side"]].map(([f, v]) => ({ label: `Case 1 · ${f} ${v} · .016 NiTi · .016 wire hidden · .019 × .025 SS · .019 × .025 wire hidden`,
        cells: ["016-wire", "016-nowire", "019x025-wire", "019x025-nowire"].map((s) => `b5-wire-${f}-${v}-${s}`), width: 452 })),
    ] },
  { file: "d6h-board6-controls-editing.jpg", title: "Board 6 · Power chain control and editing; narrow screens (Case 1)",
    sub: "One Power chain control beside Ligatures: arch, first and last tooth (also by picking a tooth in the model), colour, Apply/Update, Remove. The status names the span and module count, or explains why a span cannot be applied. Ligatures reports how many brackets are under the chain, and a covered tooth leaves ligature editing. The chain follows tooth translation and rotation and Reset tooth exactly.",
    cols: null, width: 300,
    rows: [
      { label: "Toolbar default", cells: ["b6-toolbar-default"], width: 720 },
      { label: "Panel: default (a prompt, not an error) · proposed 23–13 Purple · applied", cells: ["b6-panel-default", "b6-panel-proposed", "b6-panel-applied"], width: 506 },
      { label: "Panel: same tooth (invalid) · molar 16 picked in the model (invalid) · recoloured Teal (a material swap)", cells: ["b6-panel-invalid-same", "b6-panel-invalid-molar", "b6-panel-colour-teal"], width: 506 },
      { label: "Ligatures with the chain: Blue on both arches applies to the 14 uncovered brackets · covered tooth 13 selected", cells: ["b6-ligatures-coverage", "b6-ligatures-covered-tooth"], width: 560 },
      { label: "Edit 11 inside the chain: translate · rotate · Reset tooth · chain removed (11 still selected; Blue was applied while 13–23 were covered, so they have no stored ligature to restore)", cells: ["b6-edit-translate", "b6-edit-rotate", "b6-edit-reset", "b6-removed"], width: 380 },
      { label: "390 px and 768 px: panel open (upper Purple 13–23 applied, lower draft from 45) and closed", cells: ["b6-narrow-390-panel", "b6-narrow-390", "b6-narrow-768-panel", "b6-narrow-768"], width: 300 },
    ] },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1900, height: 1000 }, deviceScaleFactor: 1 });
for (const b of boards) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font: 14px/1.35 "Segoe UI", system-ui, sans-serif; color: #1d2433; background: #f4f5f8; }
    .board { display: inline-block; padding: 22px 26px 18px; }
    h1 { font-size: 21px; margin: 0 0 4px; } .sub { max-width: 1560px; color: #4a5263; margin: 0 0 14px; }
    .cols, .row { display: flex; gap: 8px; } .cols div { font-weight: 600; color: #4a5263; text-align: center; }
    .row { margin: 6px 0 10px; align-items: flex-start; } .label { font-weight: 600; margin: 8px 0 2px; }
    img { display: block; border-radius: 4px; border: 1px solid #d9dde6; background: #fff; }
    .foot { margin-top: 8px; color: #6a7283; font-size: 12px; max-width: 1560px; }
  </style></head><body><div class="board"><h1>${b.title}</h1><p class="sub">${b.sub}</p>
  ${b.cols ? `<div class="cols">${b.cols.map((c) => `<div style="width:${b.width}px">${c}</div>`).join("")}</div>` : ""}
  ${b.rows.map((r) => `<div class="label">${r.label}</div><div class="row">${r.cells.map((c) => `<img src="${img(c)}" style="width:${r.width || b.width}px">`).join("")}</div>`).join("")}
  <div class="foot">${BOUNDARY} Genuine screenshots of the real viewer (Chrome, hardware WebGL, Intel UHD, Vite dev server of each build with read-only scene access for exact cameras); no retouching. Close cameras may sit inside the viewer's zoom limit (test harness only).</div></div></body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  await page.locator(".board").screenshot({ path: path.join(out, b.file), type: "jpeg", quality: 88 });
  console.log("wrote", b.file);
}
await browser.close();
