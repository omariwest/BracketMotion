# D6D-3R1: full-arch anatomical refinement, validation closure and interactive feasibility

Research prototype for founder and lead-assistant review. It is illustrative soft tissue only, not a biological prediction. It is **not** visually or clinically approved, and it is not integrated into the viewer.

Photo-guided approximation · clinician review required.

Branch: `claude/d6d-3r1-gingiva-refinement`, based on 3fdca08 (D6D-3). Nothing was pushed, merged or deployed.

**Unchanged and protected:**
- production viewer and app code (`src/`, `public/`);
- approved crowns, frames and landmarks;
- bracket and tube assets, placement mathematics (`appliance_placement.mjs`) and archwire.

`git diff 3fdca08 HEAD` touches only `reconstruction/gingiva/` and `reconstruction/outputs/`. No app code changed, so `npm run validate:v1` and `tsc -b` were not required. No final enamel or gingival materials were started; the renders use neutral temporary materials.

Outputs: `reconstruction/outputs/d6d-3r1-gingiva-refinement/`. The D6D-3 outputs are kept intact for comparison (one exception: strict JSON, see Part D).

## Part A and B: anatomy (`build_full_arch.py`)

All changes are generator rules, expressed in each tooth's own O→G (h) or the anterior mean H. There are no patient-specific offsets. The parameter diff against D6D-3 is listed at the end.

| Problem (D6D-3 or founder screenshots) | Change |
|---|---|
| Posterior molars looked perched; vertical buccal wall under the crowns | Wider posterior ridge (canine, premolar and molar half-widths), apical flare of the alveolar body, rounded (domed) posterior crest, and crown-derived neck support (footprint skirt, mostly lingual) under premolars and molars. |
| Lower 37/47 dome and seal; margins on molar axes leaning 31–43° | Tissue frame for strongly leaning **molars only**. The margin is designed and the tissue measured along an axis tilted 85% of the way to the arch vertical. The crown's cervical extent uses the rim of its closed cervical cap. Premolars keep their own axis (see "self-review" below). |
| Square mandibular retromolar block; ragged, abrupt tuberosity ends | Ridge and pads continue generously behind the end tooth. A heel envelope (quarter superellipse, from the end tooth's designed distal margin down to a short trimmed edge) shapes a rounded descending mound. The upper arch is limited to the ridge (the palate keeps its border); pads are placed along the heel tangent. |
| Case 0 26–27: open papilla, no measurable tip | A chord floor keeps the papilla's facial and palatal chords from crossing above the contact (the hole in the papilla axis). A cone-free zone widens the wedge facially and palatally, so the facial margin no longer dips into a V notch. |
| Posterior buccal dimples / pits below papillae (46–47, 44–45, 47–46) | Interdental septum: the wedge's cervical extent is carried down into the alveolus, receding with depth and ending in a rounded tip. |
| Case 0 lower 43–44 diagonal cleft | **Diagnosis:** not a genuine open embrasure (contact 0.001 O→G, tight). It was a transition defect between 44's tilted facial body (21°) and the narrower canine tissue. **Fix:** wider canine and premolar ridge half-widths. |
| Lower 31/44 continuity, 27 facial coverage | Family-specific facial cover ranges; wider ridge. |

### Self-review of the final runs (defects found and fixed before acceptance)

The final pipeline ran three times. Each run was inspected (renders, `locate_biting_side.py`, `find_pits.py`) before the next.
1. **Run 1.**
   - *Defect:* lower premolars (case 1 34/35/44) carried tall lingual tissue "tabs" up to half crown height.
   - *Cause:* the reconstructed premolar crowns end lingually in a large oblique cap whose rim lies at half crown height; the cap-rim rule put the margin on that rim.
   - *Fix:* the cap rim is used on molars only, and a cap sample must also face apically along the crown's own axis (an overhanging lingual wall was being taken as cap).
2. **Run 2.**
   - *Defect:* on case 0's lingually tipped premolars (45 at 28°, 44, 34), the near-vertical tissue axis let lingual tissue cover the crown far past the designed margin. Biting-side vertices were 45: 156, 34: 103 and 44: 84, and the climb was visible.
   - *Fix:* the tissue frame is restricted to molars.
   - *Result:* case 1 lower premolars are back at D6D-3 levels (45: 1, 34: 3), and the case 1 lingual premolar views are clean.
3. **Run 3** is the delivered result.

## Part C: isolated views (`arch_scene.py`)

- **The defect was a render-scene membership error.** Appliances in the isolated occlusal renders were selected by an old rule, so some belonging to the other arch stayed visible: 29 visible, 14 of them from the other arch (`audit_appliance_visibility.py`).
- **Explicit membership.** Every scene object now carries `bm_arch` (upper/lower) and `bm_kind` (crown, gingiva, appliance, archwire). An isolated view hides everything not in the view's arch.
- **Visibility manifest.** Each render pass writes a manifest of visible counts per arch and kind, and the pass fails on any mismatch.
- **No geometry change.** Appliance geometry and placement are unchanged.

Proof: `case{0,1}/renders/{final,appliances}-visibility.json`. All 64 view entries are `ok`. For example, `appliances-upper-occlusal` shows upper: 14 crowns, 1 gingiva, 14 appliances, 1 archwire; lower: 0, 0, 0, 0. `lower-occlusal` and the 37/47 close-ups are the mirror image.

## Part D: validation closure (`validate_full_arch.py`, `compare_validation.py`)

**Thresholds and evidence are unchanged:**
- seal p95 ≤ 0.02 O→G;
- facial coverage median in [0.05, 0.15];
- biting side: no vertex > 0.03 O→G occlusal of the measured margin;
- papilla tip between contact and cervical line;
- tissue presence, dome, continuity, opposing arch and appliance clearance.

**Original verdicts are always reported first.** Where a measurement is inappropriate, the report keeps the original result and adds replacement evidence under `replacement_evidence` with its reason. The verdict with replacements is also reported, and it does not pass either.
- **`seal_exact`**:
  - *Why:* the original seal uses nearest-vertex distances on a decimated mesh.
  - *What it adds:* the exact point-to-triangle distance (libigl) from the crown's margin ring to the tissue.
- **`biting_side_classified`**:
  - *Why:* the original rule counts free-standing interdental tissue in open embrasures (contact gap > 0.05 O→G) as tissue on a crown.
  - *What it adds:* a vertex counts as open-embrasure interdental only if it lies between both crowns (more than 100° apart), within 0.35 O→G of each, and not occlusal of the contact. Every other flagged vertex stays genuine.
- **Strict JSON.** No Infinity or NaN values; non-finite values become `null`, with an `unavailable_measurements` list. `strictify_reports.py` applied the same conversion to the D6D-3 `case0/validation-lower.json` (9 values; its numbers are otherwise unchanged).
- **Baseline re-validation.** The D6D-3 meshes were re-validated with this validator into `baseline-d6d3/`, so the comparison is like-for-like.

Comparison: `validation-comparison-d6d3-vs-r1.json` (per check, per tooth).

### Previously failed checks: D6D-3 → R1

Both columns use the same validator on the final meshes; D6D-3 is the re-validated baseline.

| Check (threshold unchanged) | Case 1 upper | Case 1 lower | Case 0 upper | Case 0 lower |
|---|---|---|---|---|
| Dome concealment | pass → pass | **fail** 47:2, 37:3 → **fail** 47:1 | pass → pass | **fail** 47:5, 37:2 → **fail** 45:41 (47 and 37 now pass) |
| Papilla tips | pass → pass | pass → pass | **fail** 26-27 no tip → **pass** | pass → pass |
| Facial coverage median [0.05, 0.15] | **fail** 27 0.048 → **pass** | pass → **fail** 47 0.021 | **fail** 27 0.047 → **fail** 26 0.173 (over the maximum) | pass → **fail** 47 0.031, 37 0.043, 46 0.152 |
| Coverage continuity | pass → pass | **fail** 31 → **fail** 31, 36, 37 (≤ 0.0006) | pass → pass | **fail** 44, 31 → **fail** 47 0.069, 45 0.151, 37 0.017, 44, 31 |
| Seal p95 ≤ 0.02 (original) | **fail** 8 teeth, max 0.034 → **fail** 9, max 0.044 | **fail** 7, max 0.050 → **fail** 6, max 0.051 | **fail** 9, max 0.037 → **fail** 12, max 0.038 | **fail** 5, max 0.055 → **fail** 7, max 0.038 |
| Seal exact (replacement) | **fail** 3, max 0.025 → **fail** 4, max 0.040 (16) | **fail** 3, max 0.049 → **fail** 3, max 0.048 (47) | **fail** 4, max 0.030 → **fail** 4, max 0.032 | **fail** 4, max 0.053 → **fail** 3, max 0.035 (47) |
| Biting side, vertices (original) | **fail** 6 → **fail** 71 | **fail** 40 → **fail** 157 | **fail** 27 → **fail** 62 | **fail** 60 → **fail** 256 |
| Biting side, genuine (replacement) | **fail** 6 → **fail** 67 | **fail** 40 → **fail** 131 | **fail** 21 → **fail** 51 | **fail** 55 → **fail** 219 |
| Topology, size, binding, orientation, presence, opposing arch, appliance clearance | pass → pass | pass → pass | pass → pass | pass → pass |
| Overall (original / with replacements) | fail / fail | fail / fail | fail / fail | fail / fail |

**No overall pass is claimed.** R1 is not uniformly better by the computed checks. It closes the case 0 26-27 papilla, the 27 facial coverage (case 1), and the 37/47 dome concealment in case 0. It also improves the worst exact seal at case 0 47 (0.053 → 0.035). Its interdental and posterior fill raises the biting-side vertex counts and introduces new coverage and continuity failures at the lower end molars and case 0 45.

### What the remaining failures are

- **Biting side: the vertex count rose, mostly at the posterior teeth.** `locate_biting_side.py` locates each vertex. There are three groups:
  1. **Leaning end molars (37/47, both cases).** The generator now designs the molar margin along a near-vertical tissue axis, while the check bins and measures height along the crown's own 31–43° axis. A vertex 0.2 O→G lingual of the crown at the designed margin height lies about 0.11 O→G "occlusal" in the tilted frame.
     - The check is partly a frame artifact here. But the renders (horizontal lingual rows on the boards) also show genuine tissue rising along the distal surface of 37/47.
     - **Cause:** the reconstructed end-molar crowns end in an oblique closed cap. Its distal rim is about 0.45 O→G more occlusal than the facial rim (case 1 47: distal margin t 0.41 vs facial 0.85 in the tissue frame).
     - **Trade-off:** concealing that cap (Part A asks for it; dome now passes in case 0) requires tissue to reach the rim. Leaving it exposed (D6D-3) failed the dome check and looked perched.
     - This is a limitation of the protected crown reconstruction and unverified frames; no tissue rule can satisfy both. It needs founder review.
  2. **Open posterior embrasures (case 1 17-16 and 26-27).** The R1 papilla fill now occupies the facial side of embrasures that were empty in D6D-3. The vertices stand 0.03–0.24 O→G off the crown, the papilla's facial flank. Visually this is the intended dimple fix. The replacement classifier counts them as genuine because they are not strictly between the two crowns. The classifier was deliberately **not** widened.
  3. **Case 0 45 (tipped 28°, oblique lingual cap).** In its own axis frame the lingual cap is partly exposed (dome 41 of 370 samples, continuity 0.151). In the tissue frame (run 2) the lingual tissue climbed (156 vertices). Neither is clean; this is the same crown and frame limitation as 37/47.
- **The biting-side check is a vertex count, not a fraction.** It is density-dependent: on the dense mesh before decimation the same surfaces give 379 (case 1 upper) and 2593 (case 0 lower) vertices instead of 71 and 256. The threshold of zero is kept, but counts from meshes of different density are not comparable.
- **Margin seal: the failures are not caused by decimation.** On the dense pre-decimation meshes (0.96–1.2 M triangles, about 15× the budget), the exact seal is the same (`dense-vs-budget/summary.json`):
  - case 1 16: 0.0406 dense vs 0.0403 budget;
  - case 0 47: 0.0382 vs 0.0351;
  - case 0 37: 0.0284 vs 0.0284.

  The residual is in the field: margin design against the bulbous, leaning molar crowns, at a voxel (0.015 H) of about 0.025 of a molar's O→G. **Local higher-resolution meshing would not close it. A finer voxel in the posterior margin bands, or a margin-snapping pass, would.** Neither was run here: about 8× the posterior field evaluations, on top of an arch that already takes 12–13 minutes.
- **Facial coverage over the maximum (case 0 26: 0.173; 46: 0.152).** The wider posterior ridge and footprint support (the perched-molar fix) cover more of these crowns facially. Under the minimum (lower 47/37) is the leaning-frame effect again.

## Part E: interactive feasibility (`preview_movement.py`)

**Offline regeneration stays the reference**: the full field on the rest lattice at the final voxel, with the unchanged validator.

### Faster approach benchmarked: the preview

The preview (`preview_movement.py`) has three steps:
1. **Cached rest context.** Crown sampling, contacts, margins, ridge, pads and palate, loaded from disk in 0.1–0.2 s.
2. **Incremental update.** Moved crowns are transformed rigidly (samples, normals, KD-trees, frames). Contacts and papilla tips are recomputed only for pairs touching a moved tooth, as are margins, tissue frames and footprints. Then the ridge and pads are rebuilt; the palate stays at rest.
3. **Projection.** Only the rest-mesh vertices within 1.2 H of a moved crown move. Each is pulled onto the new zero level set by Newton steps along the field gradient, with 1-ring displacement smoothing. The field is restricted to the moved teeth and two neighbours each side (`sub_context`); the full-field difference is ≤ 0.0007 H p95.

Measured on case 1 upper (78,400 triangles), with no other job running (`movement-preview/`, `wall-clock-timings.json`):

| Pose | Offline full regeneration (reference) | Preview total (context / projection) | Vertices moved | Preview vs offline, p95 / max | Unmoved rest vs offline, p95 | Flipped faces | Field residual p95 |
|---|---|---|---|---|---|---|---|
| Rotate 12 by 15° | 715 s | 12.9 s (6.3 / 5.5) | 5,493 | 0.017 / 0.053 H | 0.020 H | 83 | 0.006 H |
| Diastema 11/21, 0.15 O→G | 744 s | 16.6 s (9.9 / 5.5) | 8,675 | 0.021 / **0.42** H | 0.063 H | 339 | 0.002 H |
| Extrude 12, 0.10 O→G | 779 s | 14.1 s (8.1 / 4.9) | 5,436 | 0.032 / 0.074 H | 0.050 H | 173 | 0.004 H |

D6D-3's local regeneration (boxes around the moved teeth) took 405 s for the rotation.

### What this shows

- **About 50× faster, still not interactive.** The preview is 46–55× faster than offline regeneration, but 13–17 s in Python is not an interactive drag. Two costs dominate:
  - the incremental context, 6–10 s (contacts, margins, ridge and pads rebuilt in NumPy);
  - field evaluation in the projection, about 5 s, mostly exact crown-distance KD-tree queries (about 70% of a field evaluation by profile).
- **Close to offline where the topology doesn't change.** For rotation and extrusion, the preview's p95 distance from the offline result (0.017–0.032 H) is at the level of a remeshing difference. The visual difference is negligible (`d6d-3r1-movement-preview-board.jpg`).
- **Where the topology changes, it is preview quality only.** In the diastema a new gap opens and offline regeneration builds a saddle there. Projection can only move existing vertices: max 0.42 H, plus 339 flipped faces. That is acceptable during a drag, not as a committed result.
- **A measured route to interactivity: per-tooth rigid crown-distance grids.** A crown moves rigidly, so its signed distance can be precomputed once in the tooth's own frame and sampled after the inverse transform (`probe_rigid_sdf.py`; tooth 12):
  - at a 0.04 H grid: 1.3 MB per tooth, 2.8 s to build, **20× faster** than the KD-tree, error p95 0.0018 H;
  - at a 0.02 H grid: 9.7 MB, 24 s, **13× faster**, error p95 0.0007 H.

  The incremental context also needs porting (compiled or GPU) to reach sub-second; that was not done here.

## Part F: boards

In `reconstruction/outputs/d6d-3r1-gingiva-refinement/`:
- **`d6d-3r1-case0-review-board.jpg`, `d6d-3r1-case1-review-board.jpg`.**
  - *Columns:* D6D-3 (previous), R1 generated gingiva, and R1 with the established appliances. Every column uses the same cameras, consistent lighting and neutral temporary materials.
  - *Rows:* front; right and left lateral; oblique; upper occlusal (upper arch only); lower occlusal (lower arch only); anterior close-up; 47, 37, 17 and 27 posterior; 13-12-11 close-up; 47 and 37 horizontal lingual; 44-45 and 34-35 lingual.
  - *Status lines* are read from the computed reports. They carry the boundary text.
- **`d6d-3r1-movement-preview-board.jpg`.** Columns: rest, preview and offline regeneration, for each of the three poses, with timings.
- **Source renders:**
  - `case{0,1}/renders/`: final, frontal/oblique/right with gingiva off, and appliances;
  - `d6d3-reference-renders/case{0,1}/`;
  - `movement-preview/`.

**Inspected (self-review).** These remain visible on the boards:
- **Improved over D6D-3:**
  - lower retromolar ends: rounded descending mounds with a short trimmed edge, instead of square blocks;
  - upper tuberosities slope and round off;
  - molars sit in the tissue instead of on it;
  - lower buccal dimples at 46-47 and 36-37 are shallower;
  - case 0 26-27 has a papilla;
  - case 1 17-16 and 26-27 embrasures are filled;
  - lower premolar linguals are clean in case 1.
- **Still visible (see limitations).**

## Remaining limitations (need founder visual / clinical review)

1. **Lower 37/47: tissue rises along the distal surface** to the rim of the crowns' oblique cervical cap (horizontal lingual rows). This is the price of concealing the cap. It needs a decision, and ideally verified end-molar crowns and frames (protected; not changed).
2. **Case 0 45:** partly exposed oblique lingual cap (dome 41 samples) and a creased lingual tissue around 44-46. **Case 0 44-43:** a vertical lingual crease below the embrasure. The 43-44 diagonal cleft on the facial is gone.
3. **Margin seal at molars** (exact p95 up to 0.040 upper, 0.048 lower) still exceeds 0.02. It is not a decimation effect (dense = budget); it needs a finer posterior voxel or margin snapping (not done).
4. **Upper posterior border:** a clean straight trim with rounded tuberosities. The 17/27 `post` close-ups look up from below, so they mostly show the trimmed base faces.
5. **Small concave pits ("dark nicks").** `find_pits.py` (indicative, threshold 0.012 H) counts more narrow pits in R1 than in D6D-3 for case 1. Most are at margins and papillae; one or two sit high on the facade (case 1 upper near 24; the 47 heel).
   - They are in the field, not the decimation (pit vertices lie on the dense surface).
   - Their source term was not isolated.
   - Darker facade relief bands are visible in some lateral views (lighting on the mucosal relief).
6. **Case 0 13-12** (12 labially displaced, open 0.82 h) keeps a small fold at the papilla, and **12-11** a small lump. The 11/21 papilla is present but low, consistent with the open contact; it was not raised artificially.
7. **The lower right retromolar heel** tapers into a long narrow tongue in the occlusal view (it follows the 47 heel tangent).
8. **The movement preview is not interactive** (13–17 s) and can't create new topology (diastema).

None of the above is approved. Visual and clinical approval remain with the founder.

## D6D-4 recommendation: viewer integration

1. **Static first.**
   - Load `case{N}.gingiva-{upper,lower}.glb` (≤ 1.42 MB, 78,400 / 62,720 triangles) as static meshes next to the crowns.
   - Check the binding extras (case, arch, crown/frame/params SHA-256) and hide on mismatch.
   - Keep `bm_illustrative_soft_tissue_only`, `bm_clinical_approval: false` and the visible boundary text.
2. **While dragging:**
   - keep the D6D-2 skin within its measured safe range (about 3° / 0.02–0.04 O→G);
   - beyond it, show the preview: cached rest context plus rigid per-tooth crown-distance grids plus vertex projection, computed in a worker.

   To be interactive, the field evaluation and the incremental context must move to compiled code (WASM) or a GPU compute pass. The measured Python figures (13–17 s total; crown-distance queries 13–20× faster with grids) are the baseline to beat; the target needs its own benchmark.
3. **On release: offline full regeneration** as a server or worker job (12–13 min per arch on this machine at the final voxel), swapped in when ready and validated with the unchanged validator. Local regeneration (about 7 min) is acceptable when its seam residual is accepted.
4. **Before showing more than illustrative tissue,** resolve the end-molar and tipped-premolar cervical cap question (verified crowns and frames) and the posterior seal (finer posterior voxel or margin snapping). Decide whether the biting-side count should become a density-independent measure, without relaxing it silently.

## Files

Scripts (`reconstruction/gingiva/`):
- **Changed:**
  - `build_full_arch.py`: Parts A and B, tissue frame, heel envelope, septum, chord floor, cone-free zone, `--keep-dense`;
  - `arch_scene.py`: Part C arch membership and visibility manifest; tooth `post` and `linguh` views;
  - `validate_full_arch.py`: strict JSON, `seal_exact`, `biting_side_classified`, `--report`;
  - `arch_common.py`: output root and master prefix.
- **New pipeline scripts:** `run_d6d3r1_final.ps1`, `render_d6d3_reference.ps1`, `run_movement_preview_benchmark.ps1`, `make_d6d3r1_boards.py`, `preview_movement.py`, `preview_region.ps1`, `compare_validation.py`, `strictify_reports.py`, `audit_appliance_visibility.py`.
- **New diagnostics:** `locate_biting_side.py`, `find_pits.py`, `probe_rigid_sdf.py`, `section_field.py`, `probe_line.py`, `probe_region.py`, `probe_embrasure.py`, `list_contacts.py`, `diagnose_crowns.py`, `diagnose_seal.py`.
- **Masters:** `D6D-3R1_Case{0,1}_Full_Arch_Gingiva_Master.blend` (both gingiva arches and the protected crowns; appliances are added only in the separate render pass).

Outputs (`reconstruction/outputs/d6d-3r1-gingiva-refinement/`):
- `case{N}/case{N}.gingiva-{upper,lower}.glb`;
- `case{N}/validation-{upper,lower}.json`;
- `case{N}/renders/`;
- `baseline-d6d3/`;
- `validation-comparison-d6d3-vs-r1.json`;
- `dense-vs-budget/`;
- `movement-preview/`;
- the boards;
- `d6d3-reference-renders/`.

### Generator parameters added or changed against D6D-3

- **Ridge half-widths:**
  - canine 0.56/0.05 → 0.72/0.08;
  - premolar 0.80/0.10 → 0.92/0.12;
  - molar 0.90/0.14 → 1.04/0.16.
- **Ridge shape (new):**
  - `ridge_crest_below_G_by_family`;
  - apical flare (buccal 0.12/0.22 and lingual 0.04/0.08 for premolar/molar, depth 0.55 H);
  - crest dome (premolar 0.25, molar 0.35);
  - ridge end (start 0.25 H, length 2.0 H, drop 0.2 H, narrow 0.45).
- **Footprint support** (premolar and molar): skirt 0.26 H lingual and 0.08 H facial, λ 0.3 H, k 0.30.
- **Tissue frame:** tilt range 10–30°, 0.85 of the way to vertical, molars only.
- **Pads:**
  - tuberosity radii 0.36/0.38/0.45 → 0.40/0.40/0.36 H;
  - retromolar radii 0.34/0.30/0.34 → 0.42/0.32/0.30 H;
  - centre 0.28 H beyond G;
  - column flare 0.25, distal flare 1.5.
- **Heel envelope:** start −0.05 H, length upper 0.75 H / lower 1.15 H, exponent 2.2, top at the distal margin.
- **Posterior trim:** 0.55 H → upper 0.62 H / lower 1.20 H.
- **Facial cover range** by family.
- **Papilla:** chord floor 0.2.
- **Septum:** lateral 0.45, inset 0.02, depth 0.9 h, recede 0.35, k 0.35.
- **Cone-free zone:** facial 0.35 h, palatal 0.20 h.
- **Lower base:** parallel to the cervical plane.

## Reproduce

From `reconstruction/gingiva`, with `..\.venv\Scripts\python.exe`:

```
powershell -ExecutionPolicy Bypass -File run_d6d3r1_final.ps1 -Cases 1,0      # generate, export, render, validate (~55 min)
powershell -ExecutionPolicy Bypass -File render_d6d3_reference.ps1 -Cases 0,1 # D6D-3 meshes with R1 cameras
powershell -ExecutionPolicy Bypass -File run_movement_preview_benchmark.ps1   # Part E (case 1 upper)
python compare_validation.py --label D6D-3 <out>\baseline-d6d3 --label R1 <out>\case0 <out>\case1 --json <out>\validation-comparison-d6d3-vs-r1.json
python make_d6d3r1_boards.py
```
