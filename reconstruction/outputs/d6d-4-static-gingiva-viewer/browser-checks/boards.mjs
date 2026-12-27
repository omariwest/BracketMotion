import { makeSheet } from "./sheet.mjs";
const ev = process.argv[2];
const out = process.argv[3];
const boundary = "Photo-guided approximation · clinician review required. Illustrative stationary soft tissue only: not a biological prediction, physical units unverified, clinical approval false.";
const views = [["Front"], ["Right"], ["Left"], ["Upper", "maxillary occlusal · upper arch only"], ["Lower", "mandibular occlusal · lower arch only"]];
const crop = { x: 0.16, y: 0.09, w: 0.68, h: 0.79 };
for (const c of ["0", "1"]) {
  await makeSheet({
    title: `D6D-4 Board ${Number(c) + 1} · case ${c} · actual interactive browser viewer (/appliance-preview?case=${c})`,
    subtitle: "Chrome 159 · ANGLE D3D11 on Intel UHD (hardware WebGL) · 1280×800 · same camera in every row (layer toggles never move it) · R2 tissue unmodified · not approved",
    columns: ["Gums off · appliances and wire on", "Gums on · no appliances", "Gums on · approved appliances and NiTi wire"],
    rows: views.map(([v, note]) => ({ label: v, note, cells: ["a-gumsoff", "b-gums", "c-gums-appliances"].map((k) => `${ev}/c${c}-${v}-${k}.png`) })),
    footer: [
      "Upper/Lower isolate one arch by FDI membership (crowns, gums, appliances, wire) and view it from its biting side: incisors toward the image edge, patient's right on the viewer's left.",
      "Crowns keep the existing reconstruction material (fully metallic glTF default); natural tooth colour, gingival materials and lighting are D6D-5. A view-gated mirrored key/fill light keeps the upper occlusal view readable.",
      boundary,
    ],
    cellWidth: 430, crop,
  }, `${out}/d6d-4-board1-case${c}.jpg`.replace("board1", `board${Number(c) + 1}`));
}
await makeSheet({
  title: "D6D-4 Board 3 · stationary tissue follows the actual tooth-edit state (case 0, live viewer)",
  subtitle: "Real TransformControls drags in the browser. An arch's tissue hides while any of its teeth is off its rest pose and returns on Reset tooth (a zeroed offset counts as restored).",
  columns: ["Original stationary model", "Tooth edited · that arch's gums hidden", "Reset tooth · gums restored"],
  rows: [
    { label: "Translation", note: "upper 11 moved · Front view · notice: “Upper gums hidden: they fit the original tooth positions only. Reset edited teeth to restore.”", cells: ["0-original", "1-edited", "2-reset"].map((k) => `${ev}/i-translate-${k}.png`) },
    { label: "Rotation", note: "lower 45 rotated · Right view · lower gums hidden, upper unaffected", cells: ["0-original", "1-edited", "2-reset"].map((k) => `${ev}/i-rotate-${k}.png`) },
  ],
  footer: [
    "Also verified in both cases: several edited teeth (both arches hidden), partial reset (only the still-edited arch hidden), Gums-off kept through edit and reset, isolation clears a hidden selection, tissue clicks never select a tooth.",
    boundary,
  ],
  cellWidth: 520, crop: { x: 0.12, y: 0, w: 0.88, h: 0.86 },
}, `${out}/d6d-4-board3-interaction.jpg`);
await makeSheet({
  title: "D6D-4 Board 4 · inspection close-ups from the live viewer (ordinary orbit / pan / zoom)",
  subtitle: "Recorded R2 compromises remain visible as documented; none blocks normal viewing or interaction. No geometry, bracket or wire changes were made.",
  columns: ["", "", ""],
  rows: [
    { label: "Case 0", note: "43–44 facial oblique · gums on / off (pre-existing lower wire close to 43–44) · lingual 33–37 from behind (34/35 tall lingual tissue, small pit, 36–37 groove)", cells: ["facial-43-44", "facial-43-44-gumsoff", "lingual-33-37"].map((k) => `${ev}/close-c0-${k}.png`) },
    { label: "Case 0", note: "lingual 43–47 (45 region) · left buccal 37 / 26 · right buccal 47 / 16", cells: ["lingual-43-47", "left-37-26", "right-47-16"].map((k) => `${ev}/close-c0-${k}.png`) },
    { label: "Case 0 / 1", note: "case 0 palatal from behind (free orbit from Upper stays upright) · case 1 lower lingual from behind · case 1 left buccal 37 / 26", cells: [`${ev}/close-c0-upper-palatal.png`, `${ev}/close-c1-lingual-behind.png`, `${ev}/close-c1-left-37-26.png`] },
  ],
  footer: [boundary],
  cellWidth: 430, crop: { x: 0.05, y: 0.04, w: 0.9, h: 0.92 },
}, `${out}/d6d-4-board4-closeups.jpg`);
