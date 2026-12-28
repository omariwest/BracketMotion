// Compose D6I evidence boards from genuine captures (layout and labels only;
// pixels are not altered beyond scaling): node compose-d6i.mjs <captures> <out>
//   PARITY="<pixel parity sentence>" for Board 1.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [cap, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const has = (name) => fs.existsSync(path.join(cap, name + ".png"));
const img = (name) => `data:image/png;base64,${fs.readFileSync(path.join(cap, name + ".png")).toString("base64")}`;
const BOUNDARY = "Photo-guided approximation · clinician review required. Illustrative open-coil spring · no force or activation implied; not calibrated dimensions, compression, movement or outcome.";
const PARITY = process.env.PARITY || "";
const V4 = ["front", "oblique", "side", "occlusal"];
const B1V = { front: "Front preset", upperright: "upper right 15–12", lowerright: "lower right 43–45", "1314-oblique": "13–14 oblique" };

const boards = [
  { file: "d6i-board1-d6h-vs-d6i.jpg", title: "Board 1 · D6H vs D6I, matched cameras, both cases; springs off and on",
    sub: `Left: approved D6H build (62f8a6c, served from git archive), nothing applied. Middle: D6I with no spring. Right: D6I with an open-coil spring on upper 13–14 and lower 43–44 (nothing else applied). ${PARITY}`,
    cols: ["D6H (62f8a6c) · none", "D6I · springs off", "D6I · springs 13–14 and 43–44"], width: 470,
    rows: ["front", "upperright", "lowerright", "1314-oblique"].flatMap((v) => ["1", "0"].map((c) => ({
      label: `Case ${c} · ${B1V[v]}${c === "0" && v === "lowerright" ? " (inherited: the D6E wire runs inside the 44 crown; Bug Fix Plan)" : ""}`,
      cells: [`b1-c${c}-${v}-d6h-off`, `b1-c${c}-${v}-d6i-off`, `b1-c${c}-${v}-d6i-on`] }))) },
  { file: "d6i-board2-spring-anatomy.jpg", title: "Board 2 · Spring anatomy (PRIMARY): upper 13–14 and lower 43–44 (Case 1, .016 NiTi)",
    sub: "One continuous right-handed helix of round strand around the live archwire: the wire runs through the open lumen, the turns are evenly separated, and each end closes to tighter turns seated against the facing side of the attachment (bracket wings, hooks, and the O-tie or steel ligature when shown). Cut ends are tucked lingually against the wire. Nominal .010 strand around a .036 lumen at the arch's wire scale; turn count and spacing follow the room between the attachments, not an activation.",
    cols: ["Frontal", "Oblique", "Side", "Occlusal"], width: 380,
    rows: [
      { label: "Upper 13–14 · framed on both brackets (side: steep view along the arch)", cells: V4.map((v) => `b2-1314-${v}`) },
      { label: "Upper 13–14 close · from mesial (mirrored oblique) · from below (wire inside the lumen) · end seat at 14 · end seat at 13", cells: ["b2-1314-obliqueM", "b2-1314-lumen-close", "b2-1314-seat-14", "b2-1314-seat-13"] },
      { label: "Upper 13–14 with Pearl O-ties (oblique · occlusal) and with steel ligatures (oblique · occlusal): the closed end seats against the ligature", cells: ["b2-1314-pearl-oblique", "b2-1314-pearl-occlusal", "b2-1314-steel-oblique", "b2-1314-steel-occlusal"] },
      { label: "Lower 43–44 · frontal · oblique · occlusal · end seat at 43 (canine hook side)", cells: ["b2-4344-front", "b2-4344-oblique", "b2-4344-occlusal", "b2-4344-seat-43"] },
      { label: "Wider frontal view of 13–14", cells: ["b2-1314-normal-zoom"], width: 520 },
    ] },
  { file: "d6i-board3-locations.jpg", title: "Board 3 · Locations: anterior, lateral–canine, canine–premolar, premolar; upper and lower; Case 0 including the lower right",
    sub: "One spring per arch on any neighbouring pair of present twin brackets 15…25 / 45…35, midline included. Each pair shown in a group view and an oblique close view. Tighter spans get fewer turns (lower 41–31: 5 turns), never a forced fit. Case 0 rows show the inherited strap-up and wire path unchanged (Bug Fix Plan).",
    cols: null, width: 300,
    rows: [
      { label: "Upper · 11–21 · 12–13 · 13–14 · 14–15 · 23–24 (group views)", cells: ["11-21", "12-13", "13-14", "14-15", "23-24"].map((p) => `b3-${p}`) },
      { label: "Upper close (oblique)", cells: ["11-21", "12-13", "13-14", "14-15", "23-24"].map((p) => `b3-${p}-close`) },
      { label: "Lower · 41–31 · 32–33 · 43–44 · 44–45 · 33–34 (group views)", cells: ["41-31", "32-33", "43-44", "44-45", "33-34"].map((p) => `b3-${p}`) },
      { label: "Lower close (oblique)", cells: ["41-31", "32-33", "43-44", "44-45", "33-34"].map((p) => `b3-${p}-close`) },
      { label: "Case 0 · lower 43–44 · lower 44–45 · upper 11–21 · upper 13–14 · Lower preset with 43–44", cells: ["b3-c0-43-44", "b3-c0-44-45", "b3-c0-11-21", "b3-c0-13-14", "b3-c0-lower-preset"] },
      { label: "Case 0 close (oblique) · Right preset with 43–44", cells: ["b3-c0-43-44-close", "b3-c0-44-45-close", "b3-c0-11-21-close", "b3-c0-13-14-close", "b3-c0-right-preset"] },
    ] },
  { file: "d6i-board4-wire-compatibility.jpg", title: "Board 4 · Wire compatibility: .014, .016, .018 round NiTi; .016 × .022, .017 × .025, .019 × .025 SS (Case 1, 13–14 and 43–44)",
    sub: "The spring keeps its nominal .036 lumen at the arch's wire scale and the wire is never moved; every section passes through the lumen, including the corners of .019 × .025 (computed clearance about .0036 in nominal). The wire size changes the ligatures the spring seats against, not the spring.",
    cols: ["Oblique", "Occlusal", "From below, close", "Lower 43–44"], width: 380,
    rows: [["014", ".014 NiTi"], ["016", ".016 NiTi"], ["018", ".018 NiTi"], ["016x022", ".016 × .022 SS"], ["017x025", ".017 × .025 SS"], ["019x025", ".019 × .025 SS"]].map(([t, l]) => ({
      label: l, cells: [`b4-${t}-oblique`, `b4-${t}-occlusal`, `b4-${t}-lumen`, ...(has(`b4-${t}-lower-oblique`) ? [`b4-${t}-lower-oblique`] : [])] })) },
  { file: "d6i-board5-combined-appliances.jpg", title: "Board 5 · Combined appliances and conflict handling (Case 1; Case 0 bottom row)",
    sub: "1 · Pearl O-ties with steel on 13 and 43, springs 13–14 and 43–44: every ligature kept; the springs seat against them. 2 · Compatible chains 13–23 (Purple) and 43–33 (Pink) beside the springs, sharing an end bracket but not an interval. 3 · A spring under a chain and a chain over a spring are both refused with a reason; the applied choices stay. 4 · Removing the lower chain restores 43's steel ligature and re-seats the spring.",
    cols: null, width: 380,
    rows: [
      { label: "1 · Ligatures + springs: Front · 13–14 oblique · 43–44 oblique", cells: ["b5-1-ties-front", "b5-1-ties-1314", "b5-1-ties-4344"], width: 506 },
      { label: "2 · Chains beside springs: Front · 13–14 oblique · 14–11 group · 43–44 oblique", cells: ["b5-2-chain-front", "b5-2-chain-1314", "b5-2-chain-group", "b5-2-chain-4344"] },
      { label: "3 · Refused: spring 12–13 under chain 13–23 · chain 13–23 over spring 11–21 · Front after both refusals", cells: ["b5-3-spring-under-chain", "b5-3-chain-over-spring", "b5-3-after-refusals"], width: 506 },
      { label: "4 · Lower chain removed: 43–44 re-seated against the restored steel · Case 0: steel ligatures, springs 12–13 and 43–44, lower chain 42–32 (Front · lower right)", cells: ["b5-4-chain-removed-4344", "b5-c0-front", "b5-c0-lowerright"], width: 506 },
    ] },
  { file: "d6i-board6-controls-editing.jpg", title: "Board 6 · Coil spring control and editing; narrow screens (Case 1)",
    sub: "One Coil spring control beside Power chain: arch, one neighbouring pair (also by picking the two teeth in the model), Apply/Update, Remove. The status names the proposed or applied pair, or explains why a pair cannot take a spring. The spring follows tooth translation and rotation, returns exactly on Reset tooth, hides with its arch in the Upper/Lower presets, and is never drawn where there is no room (assignment kept and explained).",
    cols: null, width: 300,
    rows: [
      { label: "Toolbar default", cells: ["b6-toolbar-default"], width: 800 },
      { label: "Panel: default (a prompt) · proposed 13–14 · applied · molar 16 picked (invalid)", cells: ["b6-panel-default", "b6-panel-proposed", "b6-panel-applied", "b6-panel-invalid-molar"], width: 380 },
      { label: "Panel: 13 then 11 picked (not neighbours) · relocation 21–22 proposed (Update) · relocated · Front after relocation", cells: ["b6-panel-invalid-non-adjacent", "b6-panel-relocate-proposed", "b6-panel-relocated", "b6-relocated-front"], width: 380 },
      { label: "Edit 14 at the 13–14 spring end: before · translate · rotate · Reset tooth", cells: ["b6-edit-before", "b6-edit-translate", "b6-edit-rotate", "b6-edit-reset"], width: 380 },
      { label: "14 moved toward 13: fewer turns · closer: too little room, nothing drawn · the panel keeps the assignment and explains · moved back: the same spring (14 moved by the test harness: the gizmo's world axes cross the arch here)",
        cells: ["b6-crowding", "b6-no-room", "b6-no-room-status", "b6-reset-restored"], width: 380 },
      { label: "Upper preset (lower arch and its 43–44 spring hidden) · Lower preset (upper arch and its 13–14 spring hidden) · upper spring removed, lower kept", cells: ["b6-isolate-upper", "b6-isolate-lower", "b6-removed-upper"], width: 506 },
      { label: "390 px and 768 px: panel open (upper 13–14 applied, lower 43–44 proposed) and closed", cells: ["b6-narrow-390-panel", "b6-narrow-390", "b6-narrow-768-panel", "b6-narrow-768"], width: 300 },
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
