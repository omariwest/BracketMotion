# D6D-3: full-arch anatomical gingiva and movement stabilisation

This is a research prototype for founder and lead-assistant review. It is illustrative soft tissue only, not a biological prediction. It is **not** visually or clinically approved, and it is not integrated into the viewer. No application code, UI, material, viewer, appliance or placement file was changed.

Photo-guided approximation · clinician review required.

Branch: `claude/d6d-3-full-arch-gingiva`, based on 3dd7737 (D6D-2).

## Inputs (read-only, protected)

For case 0 and case 1, the scripts read:
- `public/appliance-preview/case{N}.glb`: crowns 17–27 and 37–47;
- `public/appliance-preview/case{N}.appliance-frames.json`: per-tooth O, G, long axis, facial and mesiodistal directions.

Brackets, tubes and archwire are rendered and checked from the existing assets. Their positions come from `appliance_placement.mjs`, which is a read-only mirror of the placement in `src/ClinicalViewer.tsx`; its SHA-256 is recorded in every validation report. Crowns, frames, landmarks, appliances and placement math are unchanged. Posed crowns are moved in memory only.

## Part A: movement stabilisation (`movement_study.py`, `run_movement_regeneration.py`)

### Why the D6D-2 deformation failed

The original stress tests were re-run on the D6D-2 rig: 12 rotated 15°, and 11/21 moved distally by 0.15 O→G. Eleven further single-tooth moves were added (labial, lingual, extrude, intrude, tip, torque, ±rotation, and a paired labial move). Each was sampled at 13 fractions of its full amplitude, using two browser-cheap deformers:
- the D6D-2 Shepard/LBS weights;
- a gap-aware blend.

At every sample, each defect is assigned to one cause:
- **Collision:** the posed crowns overlap more than at rest. This is a planning error, not a tissue error. The diastema test collides at 12-11 and 21-22 from 5% of its amplitude, because the rest crowns already overlap by up to 0.066 O→G.
- **Required stretch:** the stretch that any margin-attached surface must undergo to follow the moved crown, measured from the crown alone. This is independent of the deformer.
- **Deformer artefact:** what remains after the two causes above.

The measurements are in `outputs/d6d-3-full-arch-gingiva/movement-study/case{0,1}-movement-study.json`. What they show:
- **Small moves are fine.** Both deformers stay within bounds up to about 3° of rotation and about 0.02–0.04 O→G of translation.
- **Larger moves fail for geometric reasons.** Beyond that range, the failures follow the required stretch or a collision, so no weighting scheme can remove them. The +15° rotation of 12 requires a stretch of 3.79 at full amplitude; the deformers produce 2.62.
- **The gap-aware blend doesn't help.** It doesn't extend the usable range, so it was not adopted.

### Hybrid tested at finalised positions

The tested hybrid has two parts:
- **While dragging:** LBS deformation, but only within the measured safe range.
- **On release:** regeneration of the tissue at the finalised position.

Two regeneration modes were run at the final voxel for the case 1 upper arch (table below):
- **Full:** the whole arch, regenerated on the rest lattice.
- **Local:** only boxes around the moved teeth and their neighbours, 1.3 H margin. The stored rest volume is kept elsewhere, and a 4-voxel ramp blends the seam.

Both were validated with the unchanged checks against the posed crowns. Results: `outputs/d6d-3-full-arch-gingiva/movement/case1-regeneration-report.json`.

| Pose | Mode | Wall time (field) | Topology | Seal p95 of moved teeth (≤ 0.02) | Failures in the moved region 13–22 |
|---|---|---|---|---|---|
| Rotate 12 by 15° (original) | full | 556 s (407 s) | watertight, 1 body, 78,400 | 12: 0.0197 | 13: 1 biting-side vertex (also present at rest). The 2 rest vertices at 12 are gone. |
| | local (11, 12, 13) | 314 s (179 s) | same | 12: 0.0197 | 13: 1 biting-side vertex |
| Diastema 11/21, 0.15 O→G (original) | full | 536 s (419 s) | same | 11: 0.0164; 21: 0.0179 | Biting side at 13, 12, 11 and 21 (1–6 vertices each). This pose collides at 12-11 and 21-22. |
| | local (11, 12, 21, 22) | 360 s (223 s) | same | 11: 0.0171; 21: 0.0183 | Same as full, plus seal 12 0.0206 and 22 0.0221 at the region boundary |
| Extrude 12, 0.10 O→G (no collision) | full | 574 s (435 s) | same | 12: 0.0181 | 13: 1 biting-side vertex (also present at rest) |
| | local (11, 12, 13) | 289 s (165 s) | same | 12: 0.0190 | Same as full, plus seal 11 0.0204 |

Outside the moved region, every pose fails the same posterior checks as the rest arch (molar and premolar seal; 27 facial).

**Local vs full regeneration surface distance** (symmetric, from samples of the decimated meshes):
- p95: 0.016–0.017 H;
- max: 0.033–0.056 H.

The p95 is about the same size as the full-vs-rest p95 (about 0.017 H), so it is mostly remeshing difference.

What the hybrid shows:
- **Regenerating at the finalised position fixes the movement tissue.** The moved teeth's tissue meets the seal and papilla targets in the two moves without collisions. A collision still shows up as a computed defect, which is correct.
- **Local regeneration matches full regeneration** to within the remeshing difference. It costs 50–67% of the full wall time.
- **Its seam isn't perfect.** It leaves 0.0204–0.0221 seal residuals at the region boundary.
- **Neither mode is interactive on this machine:** about 5 minutes local, 9–10 minutes full, at the final voxel. Regeneration therefore suits a "finalise" action, not dragging.
- **Possible speedups (not done):** a GPU field, a coarser voxel for previews, or narrower boxes. Each would need its own validation.
- **Visually** (`d6d-3-movement-board.jpg`):
  - in the rotated, extruded and diastema poses, the regenerated tissue follows the new margins without tearing or exposed crown;
  - the diastema forms a low saddle across the gap;
  - the D6D-2 LBS result at the same moves (second column) shows the stretched flap that motivated this change.

## Part B: complete upper arch (17–27), `build_full_arch.py`

The D6D-2 volumetric approach is extended to the whole arch. The tissue is one signed-distance field of:
- per-tooth collar and papilla wedges;
- an alveolus built from roots, a swept ridge, and tuberosity pads;
- the palate.

This field is cut by the per-tooth margins, then trimmed, meshed with marching cubes, smoothed, and decimated to a browser budget. Every dimension is a fraction of the tooth's own O→G length (h), or of the anterior mean H.

### Anatomy

- **Margins:** individual per tooth, from that crown's cervical extent per 5° bin. Since D6D-3 the extent is taken from 60k dense surface samples rather than vertices; see the fixes below.
- **Papillae:** anterior and posterior. The tip height is computed from each pair's contact and cervical line. At open contacts (diverging molars), the margin cone is released inside the papilla wedge, so the papilla still forms.
- **Eminences:**
  - canines have a larger root scale;
  - a smooth alveolar eminence relief lies over each root (amplitude 0.035 H for incisors, 0.065 H canines, 0.04 H premolars, 0.03 H molars);
  - the buccal ridge half-width is narrower than the lingual, so the facade is not a flat wall.
- **Mucogingival junction and mucosa:** the junction follows a smooth blended line, with low-amplitude mucosal relief.
- **Palate:**
  - a vault that rises from the palatal ridge (capped);
  - an incisive papilla;
  - subtle rugae and a faint median raphe;
  - inside/outside determined from the arch polygon, so the vault is continuous with no midline facet.
- **Posterior border:** one transverse trim plane behind the last molars, perpendicular to the line joining their distal-most points, with rounded tuberosities.
- **Base:** a clean trimmed base.

### Defects found and fixed during D6D-3 (each one measured, none hidden)

| Defect | Cause | Fix |
|---|---|---|
| No tissue at lower 47/37; tissue islands; broken palate | Far teeth carried a constant field value, so their margin terms leaked into the cut everywhere. The margin cone was also unbounded. | Each tooth's field is bounded below by its distance to that crown, minus the crown radius. The cone is capped at 0.22 h. |
| Molar collars clipped | The grid's occlusal limit ignored the leaning molars' margin zones. | The grid now clears every tooth's margin zone. |
| Wedge, then a triangular facet, in the palatal vault | Leaked cut terms, plus the blended cut switching at the midline. | Cut fades out far from the crowns, on the gingival side only. Inside test uses the arch polygon. |
| Root columns above the crowns after the fade | The fade was also applied on the occlusal side. | Fade restricted to the gingival side. |
| False facial notch at 27 (margin dragged to 0.32 h) | Large triangles spanning a bin made the vertex maximum understate the crown's extent. | Extent taken from dense surface samples. |
| Missing papilla tips at open molar contacts (17-16, 26-27, 36-37) | The cone removed the wedge where crowns diverge. | Cone released inside the papilla wedge. |
| Flat buccal facade | Ridge width tuned only for coverage. | Narrower buccal ridge; explicit eminence relief. |

## Part C: complete lower arch (37–47)

The lower arch uses the same generator. Differences from the upper:
- an open horseshoe, with no mandibular palate;
- lingual coverage from the lingual ridge half-width;
- retromolar pads;
- each side trimmed behind its own last molar (along that molar's mesiodistal axis).

## Part D: validation and visual QA

`validate_full_arch.py` keeps the D6D-2 thresholds unchanged. Tolerances are fractions of each tooth's own O→G length:
- margin seal p95 ≤ 0.02;
- facial coverage median within [0.05, 0.15];
- biting side: no tissue vertex more than 0.03 incisal of the measured margin;
- papilla tip between the contact and the cervical line.

Added checks:
- **Tissue presence:** for each tooth, how many of 3000 crown samples are inside the tissue.
- **Opposing arch:** no tissue inside the opposing crowns or the opposing gingiva.
- **Appliance clearance:** 4000 samples per bracket or tube, none of which may lie inside the tissue.

The inside test is the exact generalised winding number (libigl). Reports: `outputs/d6d-3-full-arch-gingiva/case{N}/validation-{upper,lower}.json`. Final voxel is 0.015 H.

| Check | Case 1 upper | Case 1 lower | Case 0 upper | Case 0 lower |
|---|---|---|---|---|
| Topology (watertight, 1 body, 0 boundary/non-manifold) | pass | pass | pass | pass |
| Triangles / GLB bytes | 78,400 / 1.41 MB | 62,720 / 1.13 MB | 78,400 / 1.41 MB | 62,720 / 1.13 MB |
| Hash binding (case, arch, crown and frame SHA-256, params) | pass | pass | pass | pass |
| Anatomical and GLB orientation | pass | pass | pass | pass |
| Tissue presence (every tooth) | pass | pass | pass | pass |
| Dome concealment | pass | **fail**: 47 (2 samples), 37 (3) | pass | **fail**: 47 (5), 37 (2) |
| Coverage continuity | pass | **fail**: 31 (2 samples) | pass | **fail**: 44 (1), 31 (2) |
| Margin seal p95 ≤ 0.02 | **fail**: 17, 16, 15, 14, 24, 25, 26, 27 (0.021–0.034) | **fail**: 47 0.050; 46, 45, 44, 35, 36, 37 (0.020–0.035) | **fail**: 17, 16, 15, 14, 13, 24–27 (0.022–0.037) | **fail**: 47 0.055; 46, 35, 36, 37 (0.021–0.028) |
| Facial coverage median in [0.05, 0.15] | **fail**: 27 0.048 (range 0.048–0.094) | pass (0.055–0.095) | **fail**: 27 0.047 (0.047–0.089) | pass (0.063–0.098) |
| No tissue on biting side | **fail**: 13 (1 vertex), 12 (2), 23 (3); max 0.039 | **fail**: 11 teeth; max 0.082 at 47 | **fail**: 7 teeth; max 0.054 at 22 | **fail**: 8 teeth; max 0.075 at 47 |
| Papilla tips | pass | pass | **fail**: 26-27 (no tip) | pass |
| Opposing arch | pass | pass | pass | pass |
| Appliance clearance (0 samples inside tissue) | pass | pass | pass | pass |
| Overall | fail | fail | fail | fail |

No overall pass is claimed.

### What the failures are

- **Margin seal.** The failures are concentrated in premolars and molars. The final voxel (0.015 H) is about 0.025 of a molar's own O→G, larger than the 0.02 threshold itself. The margin follows each crown's cervical extent per 5° bin, and on the bulbous, leaning molar crowns that extent changes fast within a bin. The anterior teeth pass.
- **Biting-side vertices.**
  - Most are single vertices 0.03–0.04 O→G below the margin.
  - The large ones (0.05–0.08) sit at the lower 47, 46 and 43 and the upper 22 (case 0). There, the tissue stands 0.1–0.24 O→G off the crown, in open embrasures or where the crown face recedes. This is papilla tissue in a wide gap, not tissue on enamel.
- **Lower 47/37 dome and seal.** These molars' frame axes lean 31–47° (case 1, 47: u = [−0.58, −0.81, −0.05]), and the frames are unverified. Their facial crown extends only about 0.07 h beyond the design margin, so the cervical dome and the margin are close together.
- **27 facial coverage.** It is 0.047–0.048 against the 0.05 minimum, in both cases.
- **Case 0 26-27 papilla.** The contact is open (gap 0.33 h) and the molars diverge, so the wedge does not form a measurable tip.

### Inspected visually (renders in `case{N}/renders/`)

- **Upper arch, both cases:**
  - continuous facade with readable eminences; clean palate with incisive papilla and rugae, no facet;
  - straight trimmed posterior border.
- **Lower arch:** open horseshoe with a facial and lingual cuff.
- **Appliances:** they sit on enamel and don't touch the tissue, which matches the computed clearance.
- **Visible defects** (also in the boards):
  - ragged tissue at the lower posterior ends (47/37) and at the upper posterior border;
  - in side views the lower arch ends in a tall, square trimmed block behind the last molars, an abrupt rather than tapered retromolar ending;
  - small dark dimples on the lower buccal side at open molar embrasures (46/47, 36/37);
  - creased tissue at case 0's open 13-12 embrasure, where 12 is labially displaced (contact gap 0.82 h);
  - case 0's 11/21 papilla is present but low;
  - small dark nicks in the upper facade, high above the margins (case 1 detail-12 view, case 0 frontal view);
  - from the side, molar crowns look as if they sit on top of the tissue, because their leaning, bulbous crowns hide the neck.

## Deliverables

- `D6D-3_Case{0,1}_Full_Arch_Gingiva_Master.blend`: editable masters, each holding both gingiva arches and the protected crowns. Appliances are added only by the separate render pass (`--appliances`) and are not saved into the masters.
- `outputs/d6d-3-full-arch-gingiva/case{N}/case{N}.gingiva-{upper,lower}.glb`: separate gingiva GLBs. Each carries binding extras (case, arch, crown/frame/params SHA-256, `bm_illustrative_soft_tissue_only`, `bm_not_biological_prediction`, `bm_clinical_approval: false`).
- `outputs/d6d-3-full-arch-gingiva/case{N}/validation-{upper,lower}.json`; `case{N}/renders/` (final, gingiva-off, appliances).
- `outputs/d6d-3-full-arch-gingiva/d6d-3-case{0,1}-full-arch-board.jpg`, `d6d-3-case-comparison-board.jpg`, `d6d-3-movement-board.jpg`.
- `outputs/d6d-3-full-arch-gingiva/movement-study/` and `movement/`: Part A evidence.
- Scripts: `arch_common.py`, `build_full_arch.py`, `validate_full_arch.py`, `arch_scene.py`, `appliance_placement.mjs`, `movement_study.py`, `make_poses.py`, `run_movement_regeneration.py`, `make_d6d3_boards.py`, `summarize_validation.py`, `probe_field.py`, `run_d6d3_final.ps1`.

## Reproduce

From `reconstruction/gingiva`, with `..\.venv\Scripts\python.exe`:

```
powershell -ExecutionPolicy Bypass -File run_d6d3_final.ps1          # generate, render, export, validate (cases 1, 0)
python movement_study.py --case 1                                   # Part A study
python make_poses.py --case 1
python run_movement_regeneration.py --case 1 --arch upper           # needs _work/upper/rest/volume.npz
python make_d6d3_boards.py
```

Timing on this machine (16 GB):
- about 8–11 minutes per arch at the final voxel;
- about 1 minute per Blender render pass.

## D6D-4 recommendation: browser integration

1. **Load the separate gingiva GLBs** as static meshes next to the crowns, with the binding extras checked against the loaded case. Hide them if the extras don't match.
2. **During drags, use the D6D-2 skin (LBS), and only within the measured safe range:** about 3° of rotation and about 0.02–0.04 O→G of translation. Outside it, fade the tissue to a neutral proxy while dragging; don't stretch it.
3. **When the move is finalised, regenerate the tissue** with local regeneration as a server or worker job (timings above), and swap the mesh in when it arrives. A full rebuild on every frame is not needed and not feasible.
4. **Before the tissue is shown as anything more than illustrative:**
   - verify the posterior frames;
   - add a finer posterior voxel, or a margin-snapping pass, for the molar seal;
   - decide how wide open embrasures should look.
5. **Keep the visible boundary text and the illustrative flags.** Visual and clinical approval remain with the founder.
