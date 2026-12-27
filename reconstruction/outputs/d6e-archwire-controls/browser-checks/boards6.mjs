// D6E review boards from real browser screenshots: node boards6.mjs <ev6Dir> <beforeDir> <afterDir> <outDir>
import fs from "node:fs";
import { makeBoard } from "./sheet6.mjs";

const [ev, before, after, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const VIEWS = ["Front", "Right", "Left", "Upper", "Lower"];
const NOTE = "Actual Chrome screenshots of /appliance-preview on Intel UHD (hardware WebGL), no retouching. Nominal inches at an illustrative relative scale: no slot fit, force or torque is implied.";
const e = (name, crop, caption) => ({ path: `${ev}/${name}.png`, crop, caption });
const only = (b) => !process.argv[6] || process.argv[6].split(",").includes(String(b));

// Board 1: D6D-5 vs D6E default, matched preset cameras.
if (only(1)) await makeBoard({
  title: "D6E Board 1 · D6D-5 baseline vs D6E default (.016 NiTi on both arches)",
  subtitle: `${NOTE} Same preset camera for each pair. D6D-5 is a git archive of 64f7f8a served on its own port.`,
  columns: ["Case 0 · D6D-5", "Case 0 · D6E default", "Case 1 · D6D-5", "Case 1 · D6E default"],
  rows: VIEWS.map((v) => ({ label: v, cells: [`${before}/c0-${v}-full.png`, `${after}/c0-${v}-full.png`, `${before}/c1-${v}-full.png`, `${after}/c1-${v}-full.png`] })),
  footer: ["Pixel comparison below the toolbar band: 30 of 30 preset captures identical (0 differing pixels) across full, no-appliance and crowns-only layers × five views × both cases.",
    "The toolbar differs only by the new archwire trigger (\"U .016 NiTi · L .016 NiTi\")."],
  cellWidth: 380,
}, `${out}/d6e-board1-baseline-vs-default.jpg`);

// Close-up crops (fractions of the 2560x1600 DPR 2 capture).
const CROP = {
  frontClose: { x: 0.3, y: 0.3, w: 0.4 },
  rightClose: { x: 0.3, y: 0.25, w: 0.35 },
  obliqueBuccal: { x: 0.15, y: 0.45, w: 0.45 },
  obliqueAnterior: { x: 0.04, y: 0.06, w: 0.85 },
  molarTube: { x: 0.4, y: 0.28, w: 0.55 },
  occlusal: { x: 0.22, y: 0.12, w: 0.55 },
  endSection: { x: 0.72, y: 0.47, w: 0.28 },
  ...JSON.parse(process.env.CROPS || "{}"),
};
const close = (c, cam, id) => e(`c${c}-${cam}-${id}`, CROP[cam]);
const CAMLABEL = {
  frontClose: "Frontal close-up", rightClose: "Right buccal close-up", obliqueBuccal: "Oblique buccal (upper arch)",
  obliqueAnterior: "Oblique anterior (upper arch)", molarTube: "Molar tube entry", occlusal: "Occlusal (upper arch)",
  endSection: "Terminal end and section", 
};
const rowsFor = (list, ids) => list.map(([c, cam, note]) => ({ label: `Case ${c} · ${CAMLABEL[cam]}`, note, cells: ids.map((id) => close(c, cam, id)) }));
const SAME = "Each row is one camera, set once; only the wire option changes, through the popover, so every cell in a row shares an identical pose.";

if (only(2)) await makeBoard({
  title: "D6E Board 2 · Round NiTi .014 / .016 / .018",
  subtitle: `${NOTE} ${SAME}`,
  columns: [".014 NiTi", ".016 NiTi (default)", ".018 NiTi"],
  rows: rowsFor([["0", "frontClose"], ["0", "rightClose"], ["1", "frontClose"], ["1", "obliqueBuccal"], ["1", "molarTube"]],
    ["niti-014", "niti-016", "niti-018"]),
  footer: ["Diameters scale 0.875 : 1 : 1.125 from each arch's fixed .016 reference (upper 0.1482 / 0.1471, lower 0.1385 / 0.1357 model units for case 0 / 1).",
    "The centreline, anchors and FDI order are identical in every column."],
  cellWidth: 470,
}, `${out}/d6e-board2-round-sizes.jpg`);

if (only(3)) await makeBoard({
  title: "D6E Board 3 · Rectangular sections .016 × .022 / .017 × .025 / .019 × .025 (NiTi)",
  subtitle: `${NOTE} ${SAME} Rounded-rectangle profile swept along the approved centreline; section height follows each slot's height axis (occlusogingival), depth is labiolingual.`,
  columns: [".016 round (reference)", ".016 × .022", ".017 × .025", ".019 × .025"],
  rows: rowsFor([["1", "frontClose", "Flat labial face"], ["1", "occlusal", "Width seen from occlusal"], ["1", "obliqueBuccal", "Edges through slots"],
    ["0", "obliqueAnterior", "Anterior curvature"], ["0", "molarTube", "Roll at slot and tube"], ["1", "endSection", "Brackets hidden: flat cap shows the section"]],
    ["niti-016", "niti-016x022", "niti-017x025", "niti-019x025"]),
  footer: ["Rectangular wires use the same alloy colour with the flat-face finish (metalness −0.08, roughness +0.06) so their mirror-like faces do not read black under the camera-relative key light.",
    "Roll is interpolated between adjacent slot axes and re-projected normal to the wire: no flips (tested on both cases in every size)."],
  cellWidth: 380,
}, `${out}/d6e-board3-rectangular-sizes.jpg`);

if (only(4)) await makeBoard({
  title: "D6E Board 4 · NiTi vs stainless steel at identical sizes and cameras",
  subtitle: `${NOTE} ${SAME}`,
  columns: ["NiTi .016", "SS .016", "NiTi .019 × .025", "SS .019 × .025"],
  rows: rowsFor([["0", "frontClose"], ["1", "rightClose"], ["1", "obliqueBuccal"], ["0", "molarTube"], ["1", "endSection", "Brackets hidden"]],
    ["niti-016", "ss-016", "niti-019x025", "ss-019x025"]),
  footer: ["NiTi keeps the approved finish (#e2e6ea, metalness 0.92, roughness 0.10). Stainless steel is a brighter, slightly satin neutral steel (#eef1f4, metalness 0.82, roughness 0.17).",
    "No colour coding, no environment map, no change to enamel, tissue, bracket or lighting materials."],
  cellWidth: 380,
}, `${out}/d6e-board4-niti-vs-ss.jpg`);

if (only(5)) await makeBoard({
  title: "D6E Board 5 · Independent upper and lower selections, both cases, five views",
  subtitle: `${NOTE} Preset cameras, 1280×800. Each arch keeps its own material, gauge and geometry.`,
  columns: ["Case 0 · U .019×.025 SS · L .016 NiTi", "Case 1 · U .019×.025 SS · L .016 NiTi", "Case 0 · U .014 NiTi · L .017×.025 SS", "Case 1 · U .014 NiTi · L .017×.025 SS"],
  rows: [...VIEWS.map((v) => ({ label: v, cells: ["c0-mix", "c1-mix", "c0-alt", "c1-alt"].map((k) => e(`views-${k}-${v}`)) })),
    { label: "Close-ups", note: "U .019×.025 SS · L .016 NiTi", cells: [["0", "frontClose", "Case 0 frontal"], ["1", "frontClose", "Case 1 frontal"], ["0", "rightClose", "Case 0 right buccal"], ["1", "rightClose", "Case 1 right buccal"]]
      .map(([c, cam, caption]) => e(`c${c}-${cam}-mix`, CROP[cam], `${caption} · U .019 × .025 SS · L .016 NiTi`)) }],
  footer: ["Close-up row: case 0 and case 1 frontal, then case 0 and case 1 right buccal, all with U .019 × .025 SS and L .016 NiTi."],
  cellWidth: 380,
}, `${out}/d6e-board5-independent-arches.jpg`);

if (only(6)) await makeBoard({
  title: "D6E Board 6 · Controls, editing, reset, narrow screens and Case 0 43–44",
  subtitle: `${NOTE}`,
  columns: ["", "", ""],
  rows: [
    { label: "Archwire settings", note: "Case 0, 1280×800", cells: [
      e("ui-popover-default", { x: 0.6, y: 0, w: 0.4 }, "Default: .016 NiTi on both arches"),
      e("ui-popover-mixed", { x: 0.6, y: 0, w: 0.4 }, "Independent: Upper .019 × .025 SS, Lower .016 NiTi"),
      e("ui-closed-mixed", null, "Closed: the trigger summarises both arches")] },
    { label: "Tooth editing", note: "Case 0, U .019×.025 SS", cells: [
      e("edit-rotated", { x: 0.12, y: 0.22, w: 0.45 }, "Rotating an upper right premolar: the rectangular wire follows its slot"),
      e("edit-rotated-moved", { x: 0.12, y: 0.22, w: 0.45 }, "Rotated and moved (gums hide during the edit, existing behaviour)"),
      e("edit-reset-deselected", { x: 0.12, y: 0.22, w: 0.45 }, "Reset tooth: wire restored exactly (0 differing pixels)")] },
    { label: "Narrow screens", note: "Popover open, case 1", cells: [
      { path: `${ev}/ui-narrow-390.png`, fit: "contain", caption: "390 × 844: popover fits, no horizontal overflow" },
      { path: `${ev}/ui-narrow-768.png`, fit: "contain", caption: "768 × 1024" },
      e("ui-closed-mixed", { x: 0.55, y: 0.0, w: 0.45 }, "Existing Gums / Brackets / Wire toggles kept beside the trigger")] },
    { label: "Case 0 · 43–44", note: "Same input sequence", cells: [
      e("c4344-d6d5-default", { x: 0.05, y: 0.15, w: 0.7 }, "D6D-5"),
      e("c4344-d6e-default", { x: 0.05, y: 0.15, w: 0.7 }, "D6E default: unchanged"),
      e("c4344-d6e-L-ss-019x025", { x: 0.05, y: 0.15, w: 0.7 }, "D6E lower .019 × .025 SS: same path, recorded 43–44 issue still visible")] },
  ],
  footer: ["The 43–44 wire/crown observation and the Case 0 strap-up remain in the Bug Fix Plan; no wire size, offset or camera is used to hide them."],
  cellWidth: 460,
}, `${out}/d6e-board6-controls-editing.jpg`);
