# D6D-3R2: final focused gingival refinement (posterior fit) and geometry acceptance

Research prototype for founder and lead-assistant review. It is illustrative soft tissue only, not a biological prediction. It is **not** visually or clinically approved, and it is not integrated into the viewer.

Photo-guided approximation · clinician review required.

Branch: `claude/d6d-3r2-posterior-fit`, based on 90af7b8 (D6D-3R1). Nothing was pushed, merged or deployed.

**Unchanged and protected:**
- original crown assets, clinical landmarks, tooth positions and frames;
- frozen brackets and molar tubes, appliance geometry, automatic placement (`appliance_placement.mjs`) and the archwire;
- production viewer and app code, authentication, Supabase and deployment configuration.

`git diff 90af7b8 HEAD` touches only `reconstruction/gingiva/` and `reconstruction/outputs/`. No app code changed, so `npm run validate:v1` and `tsc -b` were not required. The appliance GLB and placement JSON produced in this run are byte-identical to R1 (SHA-256 checked). No roots, materials, dynamic deformation or viewer work were started.

Outputs: `reconstruction/outputs/d6d-3r2-posterior-fit/`. The R1 outputs are intact and are the baseline throughout.

## Part A: root cause

### What was wrong, in plain terms

**The posterior crowns are closed reconstructions.** Each premolar and molar crown ends at its neck in a flat, synthetic cap. That cap is tilted relative to the tooth's protected clinical frame axis:

| Teeth | Cap normal vs frame axis |
|---|---|
| Premolars | 26–37° |
| Leaning end molars (37/47) | 28–37° |

The cap itself is nearly level: 0–16° from the arch vertical (`diagnose_caps.py`, `diagnostics/caps-*.json`).

**R1 designed the premolar margin along the frame axis.** That had two consequences:

1. **Exposed caps.** On the side where the tilted cap rises in frame coordinates, the designed margin sat below the cap rim. The cap was left exposed on 42–67% of its area for every premolar (`measure_cervical.py`), almost entirely lingually. Case 0 45 was the visible example.
2. **Steps and nicks between neighbours.** Neighbouring teeth's margin planes were tilted differently. Where the nearest crown changes, the cut stepped, producing lingual steps and nicks.

**Three further, separate causes were found (probes and cross-sections, `section_field.py`, `probe_lingual.py`, `probe_points.py`):**
- **43–44 vertical lingual crease.** Behind the tight 43–44 bend, the ridge offset (nearest point on the arch curve) forms a cusp. R1's wider canine and premolar ridge pushed that offset past the local radius of curvature.
- **Dark lingual nicks at 45-46 and 46-47.** The papilla tip cut was measured along the pair's mean frame axis (27° from vertical at 46-47) and was unbounded facio-lingually. It cut a vertical-walled slot into ordinary lingual tissue.
- **Retromolar block and vertical end wall.** The heel envelope was a quarter superellipse, which ends with a vertical tangent. It was long and flat (lower 1.15 H), and the pad was large.

**37/47 distal "climbing" is mostly the crowns themselves.** The reconstructed end molars are truncated distally. Their underside rises toward the distal by about 0.3 H, ending in a rounded fillet. Tissue that seals the crown must follow that edge.

### The seven candidate causes

| Candidate | Verdict | Evidence |
|---|---|---|
| 1. Artificial cervical caps | **Primary cause** of exposure (premolars) | Cap exposure R1 42–67% → R2 0–12% once the margin follows the cap (tables below) |
| 2. Crown inclination and frame | **Primary cause** of steps, nicks and most validator failures | Margin planes along axes 26–37° off the cap. The validator measures in the same axes (Part C) |
| 3. Margin construction | Cause (papilla tip cut; scallop along the frame) | Probe: tip-cut slot removed → nicks gone (`diagnostics/sections-p6` vs `sections-p7`) |
| 4. Posterior ridge / retromolar envelope | Cause of crease, block and end wall | Ridge-grid smoothing and power-profile heel (Part B) |
| 5. Voxel / surface reconstruction | Not a cause | Defects are present in the field sections before meshing. R1 dense = budget seal |
| 6. Validation assumptions | Cause of most remaining failures | Biting side, tip, seal and dome are measured along the protected frame axes (Part C) |
| 7. Genuine incompatibility | **Yes, for end molars and strongly tipped premolars** | Truncated distal 37/47 crowns. On case 0 34/35/44/45 the lingual cap rim sits near half crown height, so concealing it means tall lingual tissue (limitations) |

**R1's claim, independently checked:** "the protected crowns and frames would need changes". It is confirmed, with one correction:
- **The caps and the truncated end molars are real geometric limits.**
- **But most of the exposure was a design choice, not a hard limit.** Margins can follow each crown's own cap without touching any protected asset, and that is what R2 does.

### Did missing roots matter?

**No.** The root bodies sit inside the alveolus, well apical of every defect. In each probed defect the limiting terms were the margin cut, cone, papilla tip cut or heel envelope, never the root or alveolar volume. All improvements below came without any root change.

### Were hidden cervical extensions necessary?

**No.** None was built.
- The caps are concealed by margins designed in the crown's own cap frame.
- What remains on 37/47 is the visible crown's own distal fillet. A hidden extension under the tissue cannot lower it without changing what is visible.

## Part B: corrections (`build_full_arch.py`)

All rules are expressed in each tooth's own O→G (h) or the anterior mean H, by tooth family. There are no per-tooth or per-case values.

| Problem | Change |
|---|---|
| Premolar and molar caps exposed (case 0 45, all premolars) | **Cap frame.** Margin designed around the crown's own cap normal (`cap_normal`, from crown geometry only) with a small lingual cover above the cap rim. The ring is then re-expressed as heights along the arch vertical (`vertical_margin`). Neighbouring posterior margins share one axis, so the cut no longer steps between them. Roots keep the R1 axis. |
| Premolar facial side and appliance clearance | **Premolars keep the R1 margin facially** (blend 60–100° from facial). Up to 110–150°, and only 0.06–0.12 H or more away from the crown, the stricter of the two margins applies. The cap frame alone governs the lingual core. *Why:* in case 0, 44 stands facial of 43, so the 43 bracket lies on 44's lingual-mesial side, where the high cap-frame margin had let the papilla onto the bracket (54 samples, run 2). |
| Flat lingual ledge at 45 (after the cap frame) | At posterior embrasures the cone-free zone applies **only between the crowns** (distance ratio 0.15–0.40). It had reached over the teeth's own lingual faces. The lingual cone is steeper on cap-frame teeth, with a rounder cap blend, so the lingual tissue falls away as a convex shoulder. That rounder blend fixed a wall-and-shelf at case 1 47 in run 1. |
| Dark lingual nicks 45-46, 46-47 | **Posterior papilla tip cut** measured along the arch vertical, keeping the frame-axis bound within 0.3 h facio-lingually of the tip. |
| 43–44 lingual crease | **Ridge offsets** sampled from a Gaussian-smoothed grid (σ 0.15 H). Removes the nearest-point cusp at tight bends; elsewhere the change is negligible. |
| Retromolar block, vertical end wall, distal climbing | **Heel envelope:** lower arch uses a power profile (exponent 1.6, floor 0.30), with no vertical end tangent. Lower length 1.15 → 0.85 H. Ridge narrows and descends from the end tooth (lower 1.1 H, drop 0.3 H). Pad 0.42/0.32/0.30 → 0.36/0.28/0.26 H, shifted 0.03 H lingually. Lower trim 1.20 → 1.00 H. Upper unchanged in shape. |

### Self-review of the full runs (defects found and fixed before acceptance)

Four full runs; each was inspected (renders, validator, probes) before the next.
1. **Run 1 (case 1).**
   - *Wall and shelf at 47 lingual:* the steep lingual cone hit its cap with a sharp corner. *Fix:* rounder cap blend, slope extra 0.9 → 0.6.
   - *A flat lingual lip:* from the widened palatal cone-free zone. *Fix:* reverted to R1's 0.20 h.
   - *Papilla-tip failure at 44-45:* measurement only (Part C).
2. **Run 2 (both cases).** Case 0 43 bracket inside the 43-44 papilla (appliance clearance failed). *Fix:* premolar facial margin from R1, and the stricter margin outside the lingual core.
3. **Run 3 (case 0).** Clearance restored, but the 45 cap was 20% exposed again (stricter band at the crown). *Fix:* stricter margin only away from the crown.
4. **Run 4** is the delivered result.

## Part C: validation (final GLBs, both cases, all four arches)

The existing R1 suite (`validate_gingiva.py`, with R1's replacement evidence `seal_exact` and `biting_side_classified`) was run unchanged on the final GLBs. Every threshold is R1's. The full per-check tables, generated from the computed reports, are in `outputs/d6d-3r2-posterior-fit/summary.md`. The raw comparison is in `validation-comparison-r1-r2.{json,txt}`.

### Checks that pass in every arch, R1 and R2

| Check | Result |
|---|---|
| Export topology | pass |
| Asset size | pass. 78,400 / 62,720 triangles; GLBs 1.41 / 1.13 MB, unchanged |
| Binding | pass |
| GLB and anatomical orientation | pass |
| Tissue presence | pass |
| Opposing arch | pass |
| Appliance clearance | pass. 0 samples inside; minimum clearances below |

### Checks that changed, R1 → R2

| Arch | Check | R1 | R2 | Class |
|---|---|---|---|---|
| case 0 upper | facial coverage | **fail** (26: 0.173) | pass | fixed |
| case 0 upper | coverage continuity | pass | **fail**, values ≤ 0.00054 | C |
| case 0 upper | seal_exact 26 | 0.028 | 0.072 | C. Covered points; in 26's own cap frame, ring p95 0.0249 (R1 0.0238) |
| case 0 upper | biting-side vertices | 62 | 165 | C, partly B (below) |
| case 0 upper | appliance clearance min | 0.41 | 0.77 | better |
| case 0 lower | facial coverage | **fail** (47 0.031, 46 0.152, 37 0.043) | **fail** (47 0.031, 37 0.037) | 46 fixed; 37/47 B |
| case 0 lower | coverage continuity 45 | 0.151 | 0.076 | better; C |
| case 0 lower | dome concealment 45 | 41 | 45 | C (frame axis), B residual |
| case 0 lower | papilla tips | pass | **fail** 47-46 −0.073, 34-35 −0.043 | C |
| case 0 lower | biting-side vertices | 256 | 467 | C, partly B |
| case 0 lower | appliance clearance min | 0.453 | 0.208 | pass, lower margin |
| case 1 upper | coverage continuity | pass | **fail**, values ≤ 0.00025 | C |
| case 1 upper | seal_exact 16 | 0.040 | 0.026 | better |
| case 1 upper | biting-side vertices | 71 | 125 | C |
| case 1 lower | facial coverage | **fail** (47 0.021) | **fail** (47 0.0095, 37 0.041) | B |
| case 1 lower | papilla tips | pass | **fail** 45-44 −0.021 | C |
| case 1 lower | seal_exact 47 | 0.048 | 0.065 | C. Cap-frame ring p95 0.0206 |
| case 1 lower | biting-side vertices | 157 | 288 | C |

`margin_seal_and_alignment` and `no_tissue_on_biting_side` failed in R1 and still fail in R2, in all four arches. Both are measured along the protected frame axes, which are 26–37° off the cap on premolars and end molars.

### Independent evidence behind the C classifications

These measures do not use the protected frame axes. The original validator results above are kept unchanged beside them.

1. **Papilla tips** (`locate_tip_seal.py`). In each failing pair, the validator's "tip" is a lingual vertex 0.6–1.0 h from the contact, not the papilla. The tip column (within 0.15 h of the contact) stands well above the contact. A frame-tilt effect at the lowest lingual point.

   | Pair | Validator "tip" (s along u) | Lingual offset | Tip column |
   |---|---|---|---|
   | case 0 47-46 | −0.073 | 1.0 h | +0.30 |
   | case 0 34-35 | −0.043 | 0.65 h | +0.14 |
   | case 1 45-44 | −0.021 | 0.61 h | +0.17 |

2. **Seal** (`locate_tip_seal.py`). On the crown's own cap frame, with the same 0.02 h reference, the seal ring p95 is ≤ 0.02 h on most posterior teeth. Exceptions:
   - 26: 0.025 (case 0) and 0.029 (case 1), essentially as in R1. B.
   - case 1 47: 0.0206.
   - case 0 27: 0.27, an artefact. The tuberosity covers 27's distal surface, so the "lowest covered sample" is far up the crown. It is not used as evidence.
3. **Biting side.** Most of the added vertices are the new lingual cuff on premolars and molars. In the cap frame it sits +0.02 to +0.12 h above the cap rim (90th percentile; `measure_cervical.py` lingual climb). Above the rim measured along the tilted frame axis, it counts as "toward the biting surface". The rest is real tissue climbing:
   - case 0 15 and 13 (46 and 23 vertices);
   - case 0 45 lingual, where the cap rim is near half crown height (B).
4. **Dome 45, case 0.** In the cap frame, cap exposure falls from 0.533 to 0.121. The remaining dome count follows the frame axis on a 37°-tipped crown; the residual 12% exposure is B.
5. **Continuity.** The new failures are ≤ 0.0009, at single 5° bins, the size of mesh noise.

### Cervical closure: cap exposure, R1 → R2 (`measure_cervical.py`, crown's own cap frame)

| Teeth | R1 | R2 |
|---|---|---|
| Premolars 14/15/24/25/34/35/44 (both cases), 45 (case 1) | 0.42–0.67 | 0.00–0.07 |
| Case 0 45 | 0.533 | 0.121 |
| Case 0 27 | 0.683 | 0.000 |
| Case 1 27 | 0.723 | 0.021 |
| Case 1 46 | 0.245 | 0.000 |
| Case 0 36 | 0.068 | 0.004 |
| 16/17/26/37/47, all incisors | ≤ 0.09 | unchanged within ±0.01 |
| Canines 13/23/33/43 | 0.37–0.49 | unchanged. Canines are not in the cap frame (pre-existing, B) |

Per-tooth lingual, facial and distal climb tables are in `summary.md`.

### Movement compatibility (regression check only, not a full benchmark)

Case 0 lower, 45 rotated 10° (`run_d6d3r2_movement.ps1`):

| Measure | Result |
|---|---|
| Preview time | 15.2 s (incremental context 9.2 s, projection 5.1 s); 5,316 of 31,348 vertices projected |
| Field residual after projection | p95 0.0125 H |
| Preview vs offline regeneration | p95 0.0215 H, max 0.344 H |
| Flipped faces | 493 |

The p95 lies within R1's benchmark range (0.017–0.032 H). The cap-frame normal rotates with the tooth (`preview_movement.py`).

### Visual result (own inspection of all three boards)

**Improved**
- Premolar lingual caps concealed in both cases.
- 45 cervical closure, case 0: largely closed.
- 43–44 lingual crease gone.
- 45-46 and 46-47 lingual slots and nicks gone.
- Lower retromolar heels slope gradually, without the vertical end wall or flat block.
- Case 1 37 lingual shoulder improved.
- Case 0 26 facial coverage restored.

**Unchanged**
- Anterior and papilla quality.
- Upper tuberosities.
- Arch isolation and appliance visibility.

**Regressed or new**
- Case 0 34/35 lingual: a tall, flat lingual wall with a small pit. 45 lingual is similarly tall.
- Case 0: a deeper facial pit below the 43-44 papilla.
- Small papilla tags at 46-47 lingual.

## Remaining issues (A / B / C)

**A (blocking): none found by me.**

The founder should judge one trade-off explicitly: **case 0 34/35/45 lingual height.** On these strongly tipped premolars, concealing the artificial cap means tissue up to near half crown height lingually. R1 showed less tissue, but the cap was visible. If that is judged blocking, the smallest fix that leaves protected assets unchanged is to cap the lingual cover height for premolars tipped more than 30°. That would accept partial cap exposure there.

**B (acceptable cosmetic, evidenced)**

| Issue | Cause | Smallest further fix |
|---|---|---|
| Case 0 34/35 lingual wall and pit; a small detached island lingual of 34-35 (area 4.5) dropped by component filtering | Lingual cap rim near half crown height; stricter-margin band | Restrict the stricter rule to the facial side of the arch curve |
| Case 0 43-44 facial pit | Stricter premolar margin near the 43 bracket | Same as above |
| Case 0 45: 12% cap still exposed | 37° tip; the stricter band, kept for 43 bracket clearance | Accept, or use the lingual-height cap above |
| Canine caps 0.37–0.49 exposed (pre-existing) | Canines use the R1 tooth frame | Extend the cap frame to canines (one family entry) |
| 37/47 distal tissue follows the truncated crown underside; 37/47 facial coverage just under threshold | Crown reconstruction (protected) | Only a crown-asset change can remove it |
| 46-47 lingual papilla tags; deep 36-37 lingual groove (pre-existing) | Embrasure cone at very wide lingual embrasures | Local embrasure smoothing |
| Narrow retromolar tongues in the occlusal view (pre-existing) | Ridge-end narrowing | Wider ridge end |
| 26 seal 0.025–0.029 h in its own frame | As in R1 | — |

**C (measurement limitation, evidenced above)**
- Papilla tips at lingual vertices (3 pairs).
- `seal_exact` on covered and cap-ring points (26, 47).
- Biting-side counts (frame tilt; new lingual cuff).
- Dome 45 measured along the frame axis.
- Continuity values ≤ 0.0009.
- The original `margin_seal_and_alignment` failures, also present in R1.

## D6D-4 readiness recommendation

**Geometrically ready for D6D-4, subject to the founder's visual decision on the case 0 lingual premolar trade-off above.**

The reasons:
- Topology, size, binding, orientation, appliance clearance and the opposing arch pass in all four arches.
- Every remaining validator failure is evidenced as a measurement limitation or a documented cosmetic issue.
- The movement preview holds R1's accuracy.

This is a technical recommendation, not visual or clinical approval. D6D-4 must not begin without explicit founder approval.

## Deliverables

All in `reconstruction/outputs/d6d-3r2-posterior-fit/` unless noted.

| Item | Location |
|---|---|
| Board 1 (case 0) | `d6d-3r2-board1-case0.jpg` |
| Board 2 (case 1) | `d6d-3r2-board2-case1.jpg` |
| Board 3 (posterior review) | `d6d-3r2-board3-posterior-review.jpg` |
| Final GLBs | `case{0,1}/case{0,1}.gingiva-{upper,lower}.glb` |
| Validation | `case{0,1}/validation-{upper,lower}.json`, `validation-comparison-r1-r2.{json,txt}`, `summary.md` |
| Evidence | `cervical/`, `diagnostics/` (caps, sections-r1, sections-final, tip and seal), `movement-preview/` |
| Renders | `case{0,1}/renders/`, `r1-reference-renders/` |
| Blender masters | `reconstruction/gingiva/D6D-3R2_Case{0,1}_Full_Arch_Gingiva_Master.blend` |

**Scripts in `reconstruction/gingiva/`**

| Status | Scripts |
|---|---|
| Changed | `build_full_arch.py`, `preview_movement.py`, `arch_common.py` |
| New, analysis | `measure_cervical.py`, `diagnose_caps.py`, `probe_lingual.py`, `probe_points.py`, `locate_tip_seal.py`, `locate_dropped.py`, `summarise_d6d3r2.py` |
| New, pipeline | `run_d6d3r2_final.ps1`, `d6d3r2_views.ps1`, `render_r1_reference.ps1`, `run_d6d3r2_evidence.ps1`, `make_poses_r2.py`, `run_d6d3r2_movement.ps1`, `make_d6d3r2_boards.py`, `preview_batch.ps1` |

Large intermediates (`volume.npz`, dense GLBs, context caches `*.pkl`, iteration folders `_work/*/p*`) are regenerated by the pipeline and are not committed.

## Reproduce

From `reconstruction/gingiva`, with `..\.venv` and Blender 5.3:

```powershell
.\run_d6d3r2_final.ps1 -Cases 0,1   # placement, generation, renders, validation
.\render_r1_reference.ps1           # R1 baseline renders, same cameras
.\run_d6d3r2_movement.ps1           # movement regression check
.\run_d6d3r2_evidence.ps1           # cervical, sections, tip/seal, comparison, summary, boards
```

Set `BM_GINGIVA_OUT` to write to another output folder.

Photo-guided approximation · clinician review required.
