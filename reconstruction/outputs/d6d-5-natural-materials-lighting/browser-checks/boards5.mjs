// D6D-5 boards from real browser screenshots (no retouching): node boards5.mjs <before> <after> <out>
import { makeSheet } from "./sheet.mjs";
const [before, after, out] = process.argv.slice(2);
const env = "Chrome 159 · ANGLE D3D11 on Intel UHD Graphics (hardware WebGL) · 1280×800 · identical preset and mouse input for every before/after pair";
const boundary = "Photo-guided approximation · clinician review required. Illustrative crowns and stationary soft tissue: not a scan, not a biological prediction, physical units unverified, clinical approval false.";
const views = [["Front"], ["Right"], ["Left"], ["Upper", "maxillary occlusal · upper arch only"], ["Lower", "mandibular occlusal · lower arch only"]];
const crop = { x: 0.16, y: 0.09, w: 0.68, h: 0.79 };

for (const c of ["0", "1"]) {
  await makeSheet({
    title: `D6D-5 Board ${Number(c) + 1} · case ${c} · before / after · complete appliance model (/appliance-preview?case=${c})`,
    subtitle: env,
    columns: ["Before · D6D-4 (glTF default metallic crowns, world-fixed lights)", "After · D6D-5 (natural enamel, illustrative gingiva, camera-relative inspection lighting)"],
    rows: views.map(([v, note]) => ({ label: v, note, cells: [`${before}/c${c}-${v}-full.png`, `${after}/c${c}-${v}-full.png`] })),
    footer: [
      "Gums, brackets and wire on. Steel and NiTi materials, appliance seating, wire path, tissue geometry and crown geometry are unchanged; only crown and tissue materials and the light rig differ.",
      "The recorded Case 0 strap-up and wire observations (Bug Fix Plan) remain visible and are not addressed in D6D-5.",
      boundary,
    ],
    cellWidth: 600, crop,
  }, `${out}/d6d-5-board${Number(c) + 1}-case${c}-before-after.jpg`);
}

await makeSheet({
  title: "D6D-5 Board 3 · final natural dentition and gingiva without appliances · both cases",
  subtitle: "After only · " + env.replace(" · identical preset and mouse input for every before/after pair", ""),
  columns: ["Case 0", "Case 1"],
  rows: [
    ...views.map(([v, note]) => ({ label: v, note, cells: ["0", "1"].map((c) => `${after}/c${c}-${v}-natural.png`) })),
    { label: "Front · gums off", note: "crowns only · cervical closures shown unconcealed", cells: ["0", "1"].map((c) => `${after}/c${c}-Front-crowns.png`) },
  ],
  footer: [
    "Enamel: one dielectric material for all 28 crowns, smooth vertex normals on the viewer copy and a generic cervical-to-incisal shade progression. Gingiva: one restrained illustrative soft-tissue material, unchanged R2 surfaces.",
    boundary,
  ],
  cellWidth: 600, crop,
}, `${out}/d6d-5-board3-natural-both-cases.jpg`);

const close = [
  ["c0-incisors", "Case 0 · central and lateral incisors"],
  ["c1-canine-cervical", "Case 1 · canine and cervical margins (gums on)"],
  ["c1-canine-cervical-gumsoff", "Case 1 · same camera, gums off"],
  ["c0-posterior-occlusal", "Case 0 · lower posterior crowns, occlusal anatomy"],
  ["c1-palatal-papillae", "Case 1 · palatal contours and papillae"],
  ["c0-brackets-tubes", "Case 0 · stainless brackets and molar tubes"],
  ["c1-wire-enamel-tissue", "Case 1 · polished NiTi wire against enamel and tissue"],
  ["c0-right-buccal", "Case 0 · right buccal region"],
  ["c0-right-buccal-gumsoff", "Case 0 · right buccal, gums off"],
];
const rows = [];
for (let i = 0; i < close.length; i += 2) {
  const pair = close.slice(i, i + 2);
  rows.push({
    label: pair.map(([, l]) => l).join("<br>then "),
    cells: pair.flatMap(([k]) => [`${before}/close-${k}.png`, `${after}/close-${k}.png`]).concat(pair.length < 2 ? [null, null] : []),
  });
}
await makeSheet({
  title: "D6D-5 Board 4 · matched before / after close-ups (ordinary orbit · pan · zoom)",
  subtitle: env,
  columns: ["Before", "After", "Before", "After"],
  rows,
  footer: [
    "Each row holds two pairs, in the order named on the left. Case 0 right buccal shows the recorded strap-up/wire observations unchanged: no transparency, depth or camera change conceals them.",
    boundary,
  ],
  cellWidth: 360, crop: { x: 0.02, y: 0.06, w: 0.96, h: 0.9 },
}, `${out}/d6d-5-board4-closeups-before-after.jpg`);
