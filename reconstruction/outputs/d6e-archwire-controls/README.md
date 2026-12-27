# D6E · archwire material, size and cross-section controls · review evidence

Photo-guided approximation · clinician review required. Illustrative crowns, stationary soft tissue and illustrative appliances: not a scan, not a biological prediction, physical units unverified, clinical approval false. Wire sizes are nominal clinician selections drawn at an illustrative relative scale. They imply no slot fit, force, torque, sequence or biological response. Engineering is complete. **Founder visual approval is pending.**

Every image is an actual Chrome screenshot of `/appliance-preview`, without retouching or post-processing. None is a Blender render or a generated image. "D6D-5" is an exact `git archive` of `64f7f8a` (approved D6D-5 work `c740117` plus the approval documentation), served on its own port.

| File | Content |
| --- | --- |
| `d6e-board1-baseline-vs-default.jpg` | D6D-5 beside the D6E default (.016 NiTi on both arches): both cases, five preset views, matched cameras. |
| `d6e-board2-round-sizes.jpg` | Round NiTi .014, .016 and .018: five close-up cameras across both cases. |
| `d6e-board3-rectangular-sizes.jpg` | .016 round reference and the three rectangular sections. Frontal, occlusal, oblique buccal, oblique anterior, molar tube entry, and a terminal end with brackets hidden that shows the section. |
| `d6e-board4-niti-vs-ss.jpg` | NiTi beside stainless steel at .016 and .019 × .025, identical cameras. |
| `d6e-board5-independent-arches.jpg` | Both cases, five preset views: Upper .019 × .025 SS with Lower .016 NiTi, and Upper .014 NiTi with Lower .017 × .025 SS, plus close-ups. |
| `d6e-board6-controls-editing.jpg` | The popover (default and independent choices), a rectangular wire during tooth rotation and translation, Reset tooth, 390 px and 768 px layouts, and Case 0 43–44 (D6D-5, D6E default, D6E lower .019 × .025 SS). |
| `browser-checks/` | The scripts that produced every measurement and image here. |

In Boards 2 to 4, each row is one camera, set once with the default wire. Every option is then chosen through the popover with no further camera input, so all cells in a row share an identical pose. Board 1 uses deterministic presets. Drag-driven cameras are not exactly repeatable between page loads; two D6D-5 runs differ in their drag captures. The 43–44 pair (D6D-5 vs D6E) uses the same input sequence and is near-identical, not pixel-identical.

## What changed

- **`src/archwire.ts`** (new, pure TypeScript, testable in Node). This is the typed catalogue.
  - `ArchwireSpec = { material: "niti" | "ss", size: "014" | "016" | "018" | "016x022" | "017x025" | "019x025" }`.
  - Labels, the NiTi and SS finishes and the default of .016 NiTi on both arches.
  - The fixed per-arch reference gauge, the section calculation, the geometry cache key and the swept geometry.
- **`src/ArchwireSettings.tsx`** (new). A compact, non-modal popover opened from the viewer's layer toolbar.
  - Per arch: a material choice (NiTi / SS) and six sizes. The size alone determines the shape, so there is no separate shape control.
  - The trigger summarises both arches, for example `U .019×.025 SS · L .016 NiTi`.
  - Radio groups with roving focus. Arrow keys, Home and End choose. Escape closes and returns focus. Tabbing out, a click outside or a window resize closes it.
  - An orbit or zoom drag on the canvas does not close it, so the clinician can inspect while choosing.
  - It scrolls inside `min(460px, 100dvh − 72px)` and is `min(296px, 100%)` wide.
- **`src/ClinicalViewer.tsx`**.
  - Optional `archwires` and `onArchwireChange` props. The settings appear only when `onArchwireChange` is given, so `/app` and `/research-correction` are unchanged.
  - One wire mesh, one material and one fixed reference gauge per arch. Nothing is shared between arches.
  - The round default is built by exactly the approved `TubeGeometry` call.
- **`src/App.tsx`**. `/appliance-preview` keeps the selection in session-local React state, so it survives view, layer, selection and edit changes. There is no persistence, URL or server. The import is type-only, so `three` stays out of the main bundle.
- **`src/styles.css`**. Popover and trigger styles.
- **`scripts/test-archwire.mjs`** (new, `npm run test:archwire`). **`scripts/validate-v1.mjs`** gains a D6E contract, and its D6B-4 wire contract now points at the moved code.

No crown, gingiva, landmark, manifest, seating, bracket or tube asset or formula is changed. The same holds for the D6D-5 enamel, tissue and lighting materials, the anchors, the cameras, the workflow, authentication and deployment.

## Scaling

The approved polished round wire at the original arrangement is the visual reference for nominal .016. It was never physically measured. D6B-4 recomputed its radius on every edit from the current anchor spacing (`avgSpacing × 0.017`), so the gauge drifted when teeth moved. In the D6D-5 browser check a translate changed it from 0.148241 to 0.148279, and a rotation to 0.148711.

D6E evaluates that same rule once per arch, on the rest anchors in FDI order, and keeps it fixed:

| Arch | Case 0 | Case 1 |
| --- | --- | --- |
| Upper .016 radius (model units) | 0.148241 | 0.147131 |
| Lower .016 radius | 0.138506 | 0.135683 |

Every nominal inch maps through one factor per arch, `2 × reference / 0.016`, so all ratios are exact:

- .014 : .016 : .018 = 0.875 : 1 : 1.125;
- .019 × .025 is 1.1875 × 1.5625 of the .016 diameter.

At rest the default reproduces D6D-5 exactly. Through translate, rotate and reset, the measured D6E gauge stays at 0.148241, read from the uploaded vertex buffers.

**Slot check (read-only analysis of the frozen GLBs, `browser-checks/slots.mjs`, `profile.mjs`).** All families share one local frame: X along the slot, Y the slot or lumen height, Z depth.

| Appliance | Slot height | Anchor position |
| --- | --- | --- |
| Twin | 5.54 GLB units | on the slot floor |
| Canine | ≈5.5 | on the slot floor |
| Premolar | 5.1–5.5 | 0.19 above the floor |
| Molar tube | lumen 5.6 high × 6.3 deep | lumen centre |

On the wire's illustrative scale these openings correspond to roughly .026–.038 nominal inches. Every offered size therefore fits between the slot walls and inside the molar lumen without being shrunk. Because the approved anchor is the slot floor, the lingual half of each section lies in the floor, as the approved .016 already did.

## Rectangular geometry and orientation

- **Centreline.** The same centripetal Catmull-Rom curve through the same slot and lumen anchors, in FDI order.
- **Sampling.** Per span, so every anchor falls exactly on a sample. That is 12 samples per span, at least 40 in total.
- **Profile.** A 16-point rounded rectangle with corner radius 0.18 × the smaller side. Flat faces have one shared normal, so they shade flat, and the corners are smooth.
- **Ends.** Closed with flat caps.
- **Orientation.**
  - The section height runs along each appliance's slot-height axis (local Y, read from its live world matrix), projected normal to the wire. Depth is tangent × height, so it is labiolingual.
  - Between anchors the axis is interpolated and re-projected. Adjacent axes are sign-aligned first. The section is symmetric under a half turn, so the roll always takes the shorter way. This removes the 180° convention difference in the molar tube frames and prevents flips.
- **Cache.** The geometry key includes the section, the anchors and, for rectangular wires, every slot axis. A rotation that leaves an anchor in place still rebuilds the wire.

## Materials

- **NiTi.** Unchanged: `#e2e6ea`, metalness 0.92, roughness 0.10.
- **Stainless steel.** `#eef1f4`, metalness 0.82, roughness 0.17. It reads as brighter, slightly satin neutral steel. There is no colour coding and no environment map.
- **Material-only change.** It updates that arch's own uniforms. No geometry is rebuilt and no shader is linked.
- **Rectangular sections.** They use the same colour with metalness −0.08 and roughness +0.06. The viewer has no environment and the key light is camera-relative, so the half-vector sits about 24° off the view axis. A mirror-like flat face toward the viewer reflects almost nothing and rendered charcoal. The small adjustment keeps flat faces reading as metal. Round wires keep the catalogue finish exactly.

## Tests and checks

- **`npm run test:archwire`: 12/12.** Coverage:
  - catalogue and default;
  - exact NiTi finish and a distinct SS finish;
  - the flat-face finish adjusts only metalness and roughness;
  - the reference rule and its clamps, and the scaling ratios;
  - the default round geometry is byte-identical to the approved `TubeGeometry`;
  - rectangular sections are true, outward-facing and continuous on a synthetic arch;
  - rotated and tilted teeth and flipped molar axes give no flips;
  - both real cases' manifests sweep cleanly in all three rectangular sizes;
  - flat caps;
  - cache-key invalidation by size, anchors and slot roll, but never by material;
  - repeated rebuilds dispose cleanly.
- **Other commands.**
  - `npm run validate:v1`: passes.
  - `npm run test:gingiva`: 7/7.
  - Python contracts (`python -m unittest discover` in `reconstruction/`): 22/23. The single failure is the pre-existing CRLF landmark hash in `test_real_case_pairs_pass_geometric_binding` (Windows CRLF checkout), which is out of scope.
  - Protected assets: `git diff` touches no GLB, manifest, landmark or gingiva file.
  - `./node_modules/.bin/tsc -b`: passes.
  - `vite build`: passes. The main bundle is unchanged at 557.30 kB. The lazily loaded viewer chunk is 97.46 → 103.98 kB (gzip +2.5 kB) and CSS +1.6 kB.
  - `npm run build` was not run as one command, because its `fetch-ceph-model` step would download the ignored 90 MB ONNX asset, which is unrelated to this work. Its other three steps were run as listed.
- **D6D-5 identity.** 30 of 30 preset captures (three layer states × five views × two cases) are pixel-identical below the toolbar band, D6D-5 vs D6E default.
- **`browser-checks/verify6.mjs`: 0 failures.** Covered:
  - Stationary frames: 0 buffer uploads and 0 program links over 60 frames, at 60 draws per frame. Orbit: 0 uploads and 0 links.
  - Changes and resources:
    - NiTi → SS: 0 uploads and 0 links. A size change is one rebuild (3 uploads) with 0 links.
    - 36 consecutive size and material changes leave live GL buffers at 152 → 152.
  - Cross-arch isolation:
    - lower arch pixel-identical after upper changes;
    - upper arch pixel-identical after lower changes.
  - Edits:
    - gauge constant through translate, rotate and reset;
    - rectangular wire pixels far from an edited tooth unchanged;
    - the wire updates near a rotated tooth;
    - Reset tooth restores it exactly.
  - Selections are kept through views, layer toggles, isolation, selection and edits.
  - Layer toggles:
    - Wire off removes both wires.
    - Brackets off leaves the wires.
    - Changing a size while Wire is hidden keeps the wires hidden.
  - Popover behaviour:
    - stays open through orbit and zoom, closes on a plain click;
    - keyboard: focus, arrows, Escape, Tab;
    - no horizontal overflow at 390 px and 768 px.
  - Six case switches at 1.1–1.5 s, each with 60 draws and 150 live buffers.
  - `/app` has no wire settings.
  - The console shows only the pre-existing `THREE.Clock` deprecation.

## Performance (Intel UHD, D6D-5 → D6E)

Chrome 159, `ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11)`, both builds served side by side from the dev server and measured one after the other.

| Measure | D6D-5 | D6E |
| --- | --- | --- |
| 1280×800 @1×, every layer state, idle and orbit | 60 fps | 60 fps |
| 1280×800 @1×, .019 × .025 SS on both arches, idle and orbit | — | 60 fps |
| 1920×1080 @1.5×, gums + appliances, idle and orbit (default wire) | 39.2–42.7 fps | 38.8–44.6 fps |
| 1920×1080 @1.5×, orbit with .019 × .025 SS on both arches | — | 39.6–42.1 fps |
| 1920×1080 @1.5×, same pose, camera untouched, default ↔ .019 × .025 SS (Front, orbited Right, Upper; both cases) | — | 41.7–47.0 ↔ 42.5–47.0 fps (Upper 50.3–51.3 ↔ 50.1–51.7) |
| 1920×1080 @1.5×, idle at the pose an orbit leaves | 39.9–40.9 fps | 42.7–43.6 default, 39.8–40.7 rectangular |
| 1920×1080 @1.5×, gums off / crowns only | 48.4–52.4 / 60 fps | 51.4–53.2 / 58.4–60 fps |
| Draw calls per frame | 60–61 | 60–61 (unchanged; rectangular wires use the same two meshes) |
| Triangles per frame, full model at rest | ~942k–953k | identical at default; .019 × .025 on both arches adds 1,984 |
| Warm ready time, 1280×800 | 1.17–1.25 s | 1.18–1.31 s |
| Warm ready time, 1920×1080 @1.5× | 1.57–1.67 s | 1.45–1.66 s |
| Retained JS heap after forced GC, six case loads | 27.5–31.9 MB | 27.6–32.1 MB |
| Retained heap after 0 / 38 / 76 / 114 wire changes (case 1) | — | 27.7 / 29.9 / 30.2 / 30.3 MB (one-time growth, then flat) |
| Live GL buffers over 36 wire changes | — | 152 → 152 |
| Main JS bundle / lazily loaded viewer chunk | 557.30 kB / 97.46 kB | 557.30 kB / 103.98 kB |

Frame rates are vsync-quantised (16.7 or 33.3 ms) and fill-rate bound at the large size. Differences of a few fps between runs at one size are noise. The same D6D-5 build measured 41.2–46.4 fps in its own review and 39.2–42.7 fps here.

One sample from the D6D-4 perf script read 29.7–38 fps with 64 draws (idle with rectangular wires, right after its orbit). It did not reproduce: three repeated orbit-then-idle measurements of D6D-5, D6E default and D6E rectangular each gave 60 draws and 39.8–43.6 fps. A change of size rebuilds that arch's geometry once (3 buffer uploads). A change of material uploads nothing.

## Environment and reproduction

Windows 11, Chrome (headless, hardware WebGL `ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11)`), Playwright `playwright-core` installed outside the repository.

- D6E: `npx vite --port 5317 --strictPort`, then `http://localhost:5317/appliance-preview?case=0` and `?case=1`.
- D6D-5: a `git archive` of `64f7f8a` served on port 5318.

Put `browser-checks/*.mjs` together with D6D-4's `lib.mjs` and `pixels.mjs` and D6D-5's `capture.mjs` and `memgc.mjs` in one scratch folder that has `playwright-core`.

- `verify6.mjs <d6e> <out> <d6d5>`: functional, resource and layout checks.
- `capture.mjs <url> <out> main`, then `dirdiff.mjs <a> <b>`: preset identity.
- `ev6.mjs <d6e> <out> closeups|views|ui|c4344 [<d6d5>]`, then `boards6.mjs <ev6> <d6d5Caps> <d6eCaps> <out>`: boards.
- `perf6.mjs` (with `BM_BASE`, `W`, `H`, `DPR`) and `memgc.mjs <url>`: performance and memory.
- `perfpose.mjs <url>`, `orbitidle.mjs <url> [rect]` and `memwire.mjs <url>`: same-pose frame cost, idle cost after an orbit, and retained heap over repeated wire changes.
- `slots.mjs <repo>` and `profile.mjs <repo>`: slot measurements.

## Limitations

- **Sizes are nominal labels at an illustrative scale.** Physical model units are unverified, and the slots measure about .026–.038 on the wire's scale. No size implies slot fit, play, torque expression or force.
- **Anchor at the slot floor (approved).** Half of every section is embedded in the slot floor, including the approved .016. Anchors were not moved.
- **Round wires keep the approved geometry.**
  - Their arc-length tessellation still shifts sample positions slightly along a span when a tooth moves. The gauge itself is fixed.
  - Their ends are open tubes, visible only with brackets hidden.
  - Rectangular wires have flat caps.
- **Rectangular finish.** Rectangular faces are slightly less mirror-like than round wire of the same alloy (see Materials).
- **Case 0 (Bug Fix Plan, unchanged).** The 43–44 lower wire/crown observation and the strap-up overlap remain as recorded. No wire size, offset or camera conceals them (Board 6).
- **Out of scope.** No arch-form choice, TMA, loops, bends, ligation, auxiliaries or dynamics.
