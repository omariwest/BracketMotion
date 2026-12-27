# D6F · interactive elastomeric O-ties · review evidence

Photo-guided approximation · clinician review required. Illustrative crowns, stationary soft tissue and illustrative appliances: not a scan, not a biological prediction, physical units unverified, clinical approval false. O-ties are illustrative elastomeric ligatures. They imply no fit, tension, force, friction, torque, sequence or biological response. Engineering is complete. **Founder visual approval is pending.**

Every image is an actual Chrome screenshot of `/appliance-preview`, without retouching or post-processing. None is a Blender render or a generated image. Composition only lays out and scales the captures and adds labels. "D6E" is an exact `git archive` of `f7ec3e5` (approved D6E implementation `24e9468` plus the approval documentation), served on its own port.

| File | Content |
| --- | --- |
| `d6f-board1-d6e-vs-d6f-pearl.jpg` | D6E beside D6F with Pearl ties on all 20 twin brackets: both cases, matched cameras. D6F with ties off was compared pixel by pixel with D6E at the same six cameras: **0 differing pixels** in every pair. |
| `d6f-board2-ligation-anatomy.jpg` | The key board. Case 1, Pearl, .016 NiTi: incisor 11, canine 13 and premolar 14 in frontal, oblique, side and occlusal close-ups, plus a variants row (left 23, lower 33 and 44, and 45, where the inherited wire crosses most steeply). Hooks stay outside the loop. |
| `d6f-board3-wires-016-vs-019x025.jpg` | .016 NiTi beside .019 × .025 SS, wire shown and hidden, identical cameras (11 oblique, 13 occlusal, 14 side). |
| `d6f-board4-colours-mixed.jpg` | All eight colours, plus mixed arrangements (per-arch and per-tooth). |
| `d6f-board5-both-cases-five-views.jpg` | Both cases, all 20 ties, upper Teal / lower Purple, Front, Right, Left, Upper and Lower views. |
| `d6f-board6-controls-editing.jpg` | The control (closed, open, each scope), the six required editing flows, the molar message, a tie following a translated and rotated canine, Reset, and 390 px / 768 px layouts. |
| `verify-d6f-output.txt` | Output of the functional browser verification (all checks passed). |
| `verify-ties-output.txt` | Output of the offline check against the real bracket GLBs. |
| `browser-checks/` | The scripts that produced every result here. |

## What changed

- **`src/oTies.ts` (new, pure TypeScript).** The ligature model, palette, scopes and edits, and the geometry builder.
  - `Ligature = { type: "o-tie"; colour }`, stored per FDI in `LigatureAssignments`. The `type` field leaves room for later ligature kinds without changing the state shape.
  - Eligible teeth are FDI `[1-4][1-5]`: 15–11, 21–25, 45–41, 31–35. The 8 molar tubes are never eligible.
  - `setOTies(assignments, scope teeth, colour | null)` applies, recolours or removes, and returns the same object when nothing changes.
- **`src/OTieSettings.tsx` (new).** The toolbar control. **`src/ViewerPopover.tsx` (new)**: the popover and radiogroup behaviour factored out of D6E's `ArchwireSettings.tsx`, which now uses it with an unchanged DOM.
- **`src/ClinicalViewer.tsx`.** One tie mesh per eligible bracket. Each mesh copies its bracket's live matrix, so scale is applied exactly once. Geometry is rebuilt only when that bracket's wire crossing changes.
- **`src/App.tsx`.** Session-local `useState<LigatureAssignments>({})` in the preview. The case comes from the URL, so a case switch always starts with no ties.
- **`src/archwire.ts`.** `archwireCurve(points)` is exported so the ties sample exactly the curve the wire is built from. Wire geometry is unchanged.
- **`src/styles.css`, `package.json` (`test:o-ties`), `scripts/validate-v1.mjs`, `scripts/test-o-ties.mjs` (new).**

No GLB, wire centreline, slot anchor, bracket, tooth, appliance material or light was changed. No dependency was added.

## Measured bracket geometry (bracket local units)

Frame: X mesiodistal, Y slot height (+Y gingival), Z depth (−Z facial). Slot anchor at y 0, z −4.8. Left GLBs are exact X-mirrors of the right ones (checked vertex by vertex).

| Family (teeth) | Bounds x / y / z | Stem half-height at z −4…−2 | Stem half-width | Facial wing x extent | Slot half-height |
| --- | --- | --- | --- | --- | --- |
| standard twin (1, 2) | ±12.25 / ±13.20 / −11.50…4.19 | 10.40 | 10.40 | ±12.20 | 2.77 |
| canine (3) | ±11.72 / −13.40…18.90 (hook) / −10.22…4.12 | 8.2–8.9 | 9.6–9.9 | ±11.1 | ~7.5 at the slot walls |
| premolar (4, 5) | ±11.15 / −12.01…18.38 / −11.04…4.68 | 9.46 | 9.46 | ±11.10 | 2.55 |

The undercut is the band between the stem (|y| up to the half-height above) and the overhanging wings (z −11…−6.3). The tie's gingival and occlusal runs sit in that band.

## Path construction

Per family, one closed path in the bracket's local frame (`O_TIE_PATHS`):

| Family | top / bottom (y) | run depth (z) | side planes (x) |
| --- | --- | --- | --- |
| standard | ±12.7 | −2.9 | ±14.25 |
| canine | ±11.2 | −3.0 | ±13.0 |
| premolar | ±11.8 | −2.25 | ±13.15 |

- **Runs.** The gingival and occlusal runs cross the bracket mesiodistally inside the undercut, behind the wings, at the run depth above.
- **Mesial and distal legs.** These sit at x = ±side and pass facial to the wire. Their YZ profile is the facial hull of the wire's footprint at that plane:
  - the wire section, divided by the bracket scale, is stretched by `sqrt(1 + slopeY² + slopeZ²)` for the wire's slope through the plane;
  - it is offset by the leg's half-thickness plus a 0.04 contact gap;
  - it is sampled at dx = −1.89, 0 and +1.89, so the whole thickness of the leg clears the wire, not only its centreline.
- **Corners.** Each corner where a leg turns into a run keeps a radius of at least 2.4 where the wire leaves room. It tightens toward a floor of 1 where it does not: clearance from the wire takes priority over roundness.
- **Fillets.** A straight lead is searched in 0.25 steps around 2.3 for the widest circular fillet (nominal 2.3) that fits inside the corner, on the side away from the wire.
- **Tube.** The control points form a closed centripetal Catmull-Rom curve with 160 samples × 14 around: 2,240 vertices and 4,480 triangles per tie.
  - The section blends by the tangent's |x|: a flat run section (1.6 deep × 2.2 wide) where the path runs mesiodistally, and a round leg section (1.85) where it runs vertically.
  - The result is one seamless loop, not a torus, hook or solid cover.
- **Mirroring.** Left brackets build in the right-hand frame with the ±x crossings swapped and the slopes negated, then negate x and flip the winding. The result mirrors exactly; a unit test checks it.
- **Cost.** About 2.2 ms per tie build. The geometry key quantises crossings at 1/50 and includes the slopes, so camera moves, colour changes and unrelated edits never rebuild.

## Material

`MeshStandardMaterial`, metalness 0, satin roughness. No transmission, transparency, textures, environment map, render order or depth tricks. The validator forbids all of them.

| Colour | Hex | Roughness |
| --- | --- | --- |
| Pearl (default) | `#e4e2dc` | 0.40 |
| Silver grey | `#a3a7ab` | 0.48 |
| Blue | `#2c64ad` | 0.42 |
| Teal | `#1a8580` | 0.42 |
| Purple | `#6847a3` | 0.42 |
| Pink | `#d8739d` | 0.42 |
| Red | `#b32b36` | 0.42 |
| Black | `#26272a` | 0.36 |

One material per colour is shared by every tie that uses it. Recolouring swaps the material reference and touches no geometry (0 buffer uploads, 0 program links, measured).

## Controls

The "O-ties" toolbar button shows the tied count (for example "20 of 20"). It opens a dialog with:

- **Scope:** Both arches, Upper, Lower or Selected tooth. Selected tooth uses the tooth selected on the model. A molar selection shows "Tooth 36 has a molar tube: no O-tie." and disables the colours.
- **Colour:** eight swatches with text names. The applied colour is marked by `aria-pressed` and a check mark, never by colour alone.
- **Remove** for the current scope.
- **Status line**, for example "20 of 20 tied · Pearl" or "Mixed colours".
- **Note:** "Illustrative elastomeric ligatures · no force implied".

Keyboard: Enter or Space opens the dialog, and focus lands on the checked scope. Arrow keys move within each group, and Tab moves between groups. Escape closes and returns focus to the trigger. An outside click closes the dialog, but an orbit drag on the model keeps it open. At 390 px and 768 px the dialog stays inside the viewport and the page does not scroll sideways.

## Tie–wire relationship and the inherited wire

The D6E wire passes exactly through every slot anchor. Between anchors it follows a centripetal Catmull-Rom through all anchors of the arch, so at the tie planes (±13–14.25 local, about ±1.2–1.5 world units either side of the slot centre) it has already left the slot line. The ties do not move the wire. Each leg is fitted to wherever the live wire actually crosses its plane, sampled from the same curve the wire mesh is built from.

Crossings measured from the rendered wire in each bracket's local frame (`browser-checks/wcross.mjs` on `wexport.mjs` exports, default .016 NiTi). Offset is the largest distance from the slot anchor (y 0, z −4.8) at either plane.

Case 1:

| FDI | family | scale | +x plane (y, z) | −x plane (y, z) | max offset |
| --- | --- | --- | --- | --- | --- |
| 11 | standard | 0.1079 | 1.30, −3.12 | −1.22, −4.44 | 2.12 |
| 12 | standard | 0.0906 | 0.77, −2.68 | −1.00, −6.87 | 2.30 |
| 13 | canine | 0.1043 | −1.56, −5.49 | 1.47, −2.91 | 2.39 |
| 14 | premolar | 0.0994 | −1.41, −4.45 | 1.46, −4.32 | 1.54 |
| 15 | premolar | 0.0943 | 1.59, −6.99 | −0.98, −3.95 | 2.70 |
| 21 | standard | 0.1076 | −0.17, −7.77 | 0.60, −1.28 | 3.57 |
| 22 | standard | 0.0898 | −1.04, −2.23 | 0.87, −7.00 | 2.77 |
| 23 | canine | 0.1047 | 0.53, −0.53 | −0.58, −7.99 | 4.30 |
| 24 | premolar | 0.1009 | −0.29, −3.21 | −0.24, −5.41 | 1.62 |
| 25 | premolar | 0.0982 | −0.80, −7.70 | 1.92, −1.99 | 3.41 |
| 31 | standard | 0.0813 | 0.28, −4.63 | −0.60, −5.33 | 0.80 |
| 32 | standard | 0.0887 | 0.15, −4.23 | −0.04, −4.25 | 0.59 |
| 33 | canine | 0.1114 | 0.41, −5.47 | −1.54, −2.31 | 2.93 |
| 34 | premolar | 0.0981 | 0.74, −6.57 | −0.11, −2.89 | 1.92 |
| 35 | premolar | 0.0990 | 2.37, −5.82 | −2.37, −4.30 | 2.58 |
| 41 | standard | 0.0803 | 0.87, −5.54 | −0.20, −3.58 | 1.24 |
| 42 | standard | 0.0895 | −1.67, −1.94 | 1.46, −6.09 | 3.31 |
| 43 | canine | 0.1157 | −1.33, 1.03 | 0.73, −9.89 | 5.98 |
| 44 | premolar | 0.0983 | −1.34, −2.41 | 0.94, −5.71 | 2.74 |
| 45 | premolar | 0.0986 | −3.27, −2.87 | 5.09, −9.00 | 6.60 |

Case 0: the offset is 1.3–5.3 on 18 of 20 teeth. The exceptions are in the crowded 43–44 segment that the Bug Fix Plan already records: 43 has −x plane z −16.1 (offset 11.35) and 44 has +x plane z +3.0 (offset 7.85). There the wire runs obliquely through the plane, so the slice is long.

What this means visually: where the wire leaves the slot line, the legs bulge facially around it and the loop is not symmetric. 45 and 43 in case 1 show it most. That is the honest consequence of not moving the wire. The geometry key is derived from the live crossing, so a later wire-depth fix will make the legs straighten automatically, with no D6F code change. Re-running `wcross.mjs` gives this table again for comparison.

## Tests and checks

| Check | Result |
| --- | --- |
| `npm run validate:v1` | pass (new D6F contracts; D6E's radiogroup contract moved with the shared popover, not removed) |
| `npm run test:gingiva` | 7/7 |
| `npm run test:archwire` | 12/12 |
| `npm run test:o-ties` (new) | 14/14 |
| `tsc -b` | exit 0 |
| production build (`validate:v1`, `tsc -b`, `vite build`) | pass |
| Python contracts (`python -m unittest discover` in `reconstruction/`) | 22/23; the only failure is the known Windows CRLF landmark test `test_real_case_pairs_pass_geometric_binding` |

`test-o-ties.mjs` covers:

- eligibility and molars, the default, and scopes (including absent teeth);
- the six editing flows, the palette and its CSS swatches;
- geometry that is closed, finite, outward-facing and unit-normal, for every scale × wire size × mirrored/unmirrored × crossing set (seated, moderate, offset, facial, one-sided, none);
- legs facial to the wire everywhere (tolerance −0.02), with contact within 0.25 when seated;
- the envelope, exact mirror symmetry, the key, section scaling, and rigid-transform invariance;
- edit and reset, disposal in the viewer, and `archwireCurve` equivalence with the D6E wire.

**Offline, real GLBs** (`verify-ties.mjs`, all five bracket variants × both wire sizes): 0 bracket penetrations (closest-face sign, parity-confirmed). Minimum clearance to the bracket is 0.13–0.16 for the twins and premolars and 0.41–0.43 for the canines. The wire gap is 0.03–0.04 beyond the slot ends.

**World space, both cases, .016 and .019 × .025** (`wexport.mjs`, `wcheck.mjs`, `wparity.mjs`): in case 1, no tie vertex lies inside any crown, gingiva, bracket or wire, and the minimum wire clearance is 0.02–0.06 local. For case 0, see Limitations.

**Functional, real browser** (`verify-d6f.mjs`, output in `verify-d6f-output.txt`, all passed):

- 20 tie meshes and none on molars. By default no tie is shown and no tie geometry is built.
- The full keyboard flow and the six required flows.
- 0 uploads for colour changes and orbits. One tie removed is released and disposed.
- 6 apply/remove cycles leave live GL buffers at 202 → 202, with +60/−60 exactly per cycle.
- Ties never raycast.
- Layers:
  - brackets hidden: ties hidden;
  - wire hidden: ties stay, with the same geometry;
  - Upper/Lower isolation shows only that arch's ties.
- Wire change: upper .019 × .025 SS rebuilds only the upper ties, a material-only change rebuilds nothing, and going back to .016 gives identical shapes.
- Editing: translating 13 rebuilds 11–15 to the new wire, rotation is followed, and Reset restores exact shapes and poses.
- Case 0 starts with no ties.
- 390 px and 768 px: no overflow.
- The console is clean everywhere.

## Performance (Intel UHD, Chrome, D6E → D6F)

Same method as D6E (`perf-d6f.mjs`: requestAnimationFrame pacing during a scripted orbit drag, GL-counted draws).

| Viewport | Build | Draw calls | Triangles | Frame rate |
| --- | --- | --- | --- | --- |
| 1280×800, DPR 1 | D6E | ~60 | ~950k | 60 fps |
| 1280×800, DPR 1 | D6F ties off | ~60 | ~950k | 60 fps |
| 1280×800, DPR 1 | D6F 20 ties | 80–81 | ~1.04M (+~90k) | 60 fps idle and orbit |
| 1920×1080, DPR 1.5 | D6E | ~61 | ~955k | 41.6–45.3 fps |
| 1920×1080, DPR 1.5 | D6F ties off / 20 ties | 61 / 81 | ~955k / ~1.04M | 41–46.3 fps |

- Applying ties to 20 teeth costs 30 buffer uploads and 0 program links, once. Idle frames afterwards have 0 uploads and 0 links.
- With both wires .019 × .025 SS on case 0 at 1280×800, one orbit had a single 80 ms frame (57.8 fps average). D6E shows comparable spikes (up to 66 ms).
- Ready time: D6F 1.2–2.2 s, D6E 1.1–4.9 s.

## Environment and reproduction

Windows 11, Chrome (headless, hardware WebGL `ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11)`), `playwright-core` installed outside the repository, Node 24.

- D6F: `npx vite --port 5320 --strictPort`, then `http://localhost:5320/appliance-preview?case=0` and `?case=1`.
- D6E: a `git archive` of `f7ec3e5` served on port 5321 (`BM_D6E`).

Put `browser-checks/*.mjs` in one scratch folder that has `playwright-core`.

- `d6flib.mjs` is the shared harness. It patches served three.js chunks in flight to expose the renderer, scene and controls read-only. No product source is changed.
- `verify-d6f.mjs <out>`: functional, resource and layout checks.
- `captures-d6f.mjs <caps> [b1…b6]` (with `BM_BASE` and `BM_D6E`), then `compose-d6f.mjs <caps> <out>`: boards. Use `pixdiff.mjs <dir> a.png:b.png …` for the Board 1 identity check.
- `perf-d6f.mjs` (with `BM_BASE`, `W`, `H`, `DPR`): performance.
- `wexport.mjs <case> [default|ss:.019 × .025] <out.json>`, then:
  - `wcheck.mjs <json>…` (signed distances);
  - `wparity.mjs <json> <fdi> <kind>` (with `BM_REPO`; parity confirmation);
  - `wcross.mjs <json> [--md]` (crossing table).
- `verify-ties.mjs <repo>`: offline real-GLB check.

## Limitations

- **The inherited wire leaves the slot line before the tie planes.** This produces facial bulges and asymmetric loops, worst at 45 and 43 in case 1 (table above). The wire was not moved, as instructed. The ties follow it and will straighten when the wire depth is fixed.
- **Case 0 overlaps are inherited, not concealed.**
  - Deep overbite: lower ties 31, 32, 41, 42, 44 and 45 overlap upper crowns by up to 1.02 world units. The lower brackets already overlap those crowns by up to 1.04, and the D6E wire enters them too.
  - Crowding: the 43 tie overlaps the 44 crown by 0.50, where the D6E wire is already 0.71 inside that crown.
  - These are the Bug Fix Plan conditions. They were not reopened here, and no transparency, depth or camera trick hides them.
- **Tube folds under extreme crossings.** In the synthetic "offset" and "facial" test crossings, where the wire is far outside the slot, a tight corner can make adjacent tube rings fold slightly; the agreement stays above 0.985. The seated, moderate, one-sided and no-wire sets have zero folds.
- **A closest-face artefact.** On case 0 with SS wire, one 43 vertex was flagged "inside own bracket" by the closest-face sign. A parity test confirmed 0 of 2,240 vertices inside.
- **Harness notes.**
  - Close inspection cameras set `minDistance = 0`, so some close-ups sit inside the viewer's normal zoom limit. This applies to the harness only; the product is unchanged.
  - Tooth 15 is not reliably clickable from the Front preset (it is occluded), so the harness selects teeth from views where the crown is visible.
- **Illustrative only.**
  - Every tie has the same relaxed shape and section: no stretch, wear, staining or per-tooth variation.
  - No canine-hook engagement.
  - Colours are approximations of common elastomer shades, not a manufacturer's palette.
- **Out of scope.** No steel ligatures, chains, power chain, wire bends or dynamics.
