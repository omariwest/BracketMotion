// Compose D6G evidence boards from genuine captures (layout and labels only;
// pixels are not altered beyond scaling): node compose-d6g.mjs <captures> <out>
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [cap, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const img = (name) => `data:image/png;base64,${fs.readFileSync(path.join(cap, name + ".png")).toString("base64")}`;
const BOUNDARY = "Photo-guided approximation · clinician review required. Illustrative ligatures · no force, friction, torque, activation or fit implied.";
const PARITY = process.env.PARITY || "";

const boards = [
  { file: "d6g-board1-d6f-vs-d6g.jpg", title: "Board 1 · D6F vs D6G, matched cameras, both cases",
    sub: `Left: approved D6F build (2fa7e89, served from git archive) with Pearl O-ties on all 20 twin brackets. Middle: D6G with Pearl O-ties. Right: D6G with stainless steel ligatures on all 20. ${PARITY}`,
    cols: ["D6F (2fa7e89) · Pearl", "D6G · Pearl", "D6G · stainless steel"], width: 470,
    rows: ["front", "incisors", "lowerright"].flatMap((v) => ["1", "0"].map((c) => ({ label: `Case ${c} · ${{ front: "Front preset", incisors: "12–22", lowerright: "43–45 (inherited 43–44 wire/crown deviation in case 0)" }[v]}`, cells: [`b1-c${c}-${v}-d6f-pearl`, `b1-c${c}-${v}-d6g-pearl`, `b1-c${c}-${v}-d6g-steel`] }))) },
  { file: "d6g-board2-steel-anatomy.jpg", title: "Board 2 · Steel ligature anatomy: incisor, canine, premolar (Case 1, .016 NiTi)",
    sub: "One fine .010 round wire per bracket: gingival and occlusal runs seated in the wing undercuts, both legs brought facial over the archwire where it actually crosses, slot and wire left readable. Both ends meet at the mesio-gingival corner (opposite the disto-gingival hook) and are twisted into a short two-strand pigtail, bent lingually toward the enamel and trimmed. Bottom rows: left-hand and lower variants (the twist mirrors to the mesial side), and 45's steep inherited crossing.",
    cols: ["Frontal", "Oblique", "Side", "Occlusal"], width: 380,
    rows: [
      ...["11", "13", "14"].flatMap((fdi) => [
        { label: `${fdi} · ${{ 11: "standard twin", 13: "canine (hook)", 14: "premolar (hook)" }[fdi]}`, cells: ["front", "oblique", "side", "occlusal"].map((v) => `b2-${fdi}-${v}`) },
        { label: `${fdi} · twist close-ups: frontal · oblique · side`, cells: ["front", "oblique", "side"].map((v) => `b2-${fdi}-twist-${v}`) },
      ]),
      { label: "Variants: 21 front · 23 oblique · 33 front · 41 oblique", cells: ["b2-var-21-front", "b2-var-23-oblique", "b2-var-33-front", "b2-var-41-oblique"] },
      { label: "Variants: 44 front · 45 oblique (steep inherited crossing)", cells: ["b2-var-44-front", "b2-var-45-oblique"] },
      { label: "Mirrored twists: 21 front · 23 oblique · 33 oblique · 41 front", cells: ["b2-var-21-twist-front", "b2-var-23-twist-oblique", "b2-var-33-twist-oblique", "b2-var-41-twist-front"] },
    ] },
  { file: "d6g-board3-twist-engagement-wires.jpg", title: "Board 3 · Twist and engagement: .016 NiTi vs .019 × .025 SS, wire shown and hidden (Case 1, steel)",
    sub: "Each leg is re-fitted to the live wire section, passing facial to it with a small contact gap. Hiding the wire leaves every ligature exactly where it was (same geometry): the legs keep the shape the wire holds open, and the twist is unaffected. The steel gauge stays .010 for every wire.",
    cols: [".016 NiTi", ".016 · wire hidden", ".019 × .025 SS", ".019 × .025 · wire hidden"], width: 380,
    rows: [["11", "oblique", ""], ["13", "occlusal", ""], ["14", "side", ""], ["13", "oblique", "twist-"]].map(([f, v, t]) => ({ label: `${f} · ${t ? "twist close-up, " : ""}${v}`, cells: ["016-wire", "016-nowire", "019x025-wire", "019x025-nowire"].map((s) => `b3-${f}-${t}${v}-${s}`) })) },
  { file: "d6g-board4-comparison-mixed.jpg", title: "Board 4 · None, Pearl, Silver grey and stainless steel; mixed arrangements (Case 1)",
    sub: "Satin stainless steel (metalness 0.78, roughness 0.27, #a9b0b8), its own material: darker and finer than the silver-grey elastomer, separate from the bracket and archwire finishes. Mixed: upper steel / lower Pearl by arch; steel with Blue O-ties on alternate teeth applied tooth by tooth through the selected-tooth flow.",
    cols: ["None", "Pearl O-tie", "Silver grey O-tie", "Stainless steel"], width: 380,
    rows: [
      { label: "12–22", cells: ["none", "pearl", "silver", "steel"].map((t) => `b4-incisors-${t}`) },
      { label: "13 oblique", cells: ["none", "pearl", "silver", "steel"].map((t) => `b4-13-${t}`) },
      { label: "Mixed: by arch · alternating · alternating close", cells: ["b4-mixed-arches", "b4-mixed-alternating", "b4-mixed-alternating-close"], width: 506 },
    ] },
  { file: "d6g-board5-full-appliance-both-cases.jpg", title: "Board 5 · Full appliance: both cases, 20 stainless steel ligatures, five views and lower right",
    sub: "Upper and Lower views isolate one arch: the other arch's ligatures hide with its teeth. Molar tubes never carry a ligature. Case 0 shows the inherited deep-bite overlaps and the 43–44 wire/crown deviation (Bug Fix Plan), not changed here.",
    cols: ["Front", "Right", "Left", "Upper", "Lower", "43–45"], width: 300,
    rows: ["1", "0"].map((c) => ({ label: `Case ${c}`, cells: ["front", "right", "left", "upper", "lower", "lowerright"].map((v) => `b5-c${c}-${v}`) })) },
  { file: "d6g-board6-controls-editing.jpg", title: "Board 6 · Ligatures control and editing; narrow screens",
    sub: "One Ligatures control beside the wire control: scope (Both arches, Upper, Lower, or the tooth selected in the model), Stainless steel, the eight O-tie colours, Remove. The applied choice carries a check mark and aria-pressed; mixed arrangements are stated in words; a molar selection says the molar tube takes no ligature. Ligatures follow tooth translation and rotation and Reset tooth exactly.",
    cols: null, width: 380,
    rows: [
      { label: "Default toolbar · panel default · steel on all · mixed (upper steel, lower Silver grey) · molar selected", cells: ["b6-toolbar-default", "b6-panel-default", "b6-panel-all-steel", "b6-panel-mixed", "b6-molar-36"], width: 300 },
      { label: "Tooth 34 replaced by a Red O-tie · tooth 12 ligature removed", cells: ["b6-tooth-34-red", "b6-tooth-12-removed"], width: 560 },
      { label: "Edit 13 with steel: translate · rotate · Reset tooth", cells: ["b6-edit-translate", "b6-edit-rotate", "b6-edit-reset"], width: 380 },
      { label: "390 px and 768 px: panel open (upper steel, lower Pearl) and closed", cells: ["b6-narrow-390-panel", "b6-narrow-390", "b6-narrow-768-panel", "b6-narrow-768"], width: 260 },
    ] },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
for (const b of boards) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font: 14px/1.35 "Segoe UI", system-ui, sans-serif; color: #1d2433; background: #f4f5f8; }
    .board { display: inline-block; padding: 22px 26px 18px; }
    h1 { font-size: 21px; margin: 0 0 4px; } .sub { max-width: 1520px; color: #4a5263; margin: 0 0 14px; }
    .cols, .row { display: flex; gap: 8px; } .cols div { font-weight: 600; color: #4a5263; text-align: center; }
    .row { margin: 6px 0 10px; align-items: flex-start; } .label { font-weight: 600; margin: 8px 0 2px; }
    img { display: block; border-radius: 4px; border: 1px solid #d9dde6; background: #fff; }
    .foot { margin-top: 8px; color: #6a7283; font-size: 12px; max-width: 1520px; }
  </style></head><body><div class="board"><h1>${b.title}</h1><p class="sub">${b.sub}</p>
  ${b.cols ? `<div class="cols">${b.cols.map((c) => `<div style="width:${b.width}px">${c}</div>`).join("")}</div>` : ""}
  ${b.rows.map((r) => `<div class="label">${r.label}</div><div class="row">${r.cells.map((c) => `<img src="${img(c)}" style="width:${r.width || b.width}px">`).join("")}</div>`).join("")}
  <div class="foot">${BOUNDARY} Genuine screenshots of the real viewer (Chrome, hardware WebGL, Intel UHD, Vite dev server of each build with read-only scene access for exact cameras); no retouching. Close cameras may sit inside the viewer's zoom limit (test harness only).</div></div></body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  await page.locator(".board").screenshot({ path: path.join(out, b.file), type: "jpeg", quality: 88 });
  console.log("wrote", b.file);
}
await browser.close();
