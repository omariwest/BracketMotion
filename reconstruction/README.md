# Task 18 — five-photograph dental reconstruction

**Status: v112 dev-only correction test integrated with EXISTING ClinicalViewer/PhotoMatchWorkspace. Research GLB tooth-centered pivots, scale-aware native-unit edit limits, 28-FDI node loading, and local-only FDI edit export now implemented; TypeScript/V1 contracts and separate actual-GLB correction geometry checks pass. Real clinician hands-on test still PENDING.** Original v108 case-0 model preserved, optimizer unchanged. No patient data, live app or deployment.

## Source and permitted reuse

- Original work: Yizhou Chen, Shuojie Gao, Puxun Tu, Xiaojun Chen,
  *Automatic 3D Teeth Reconstruction from Five Intra-oral Photos Using
  Parametric Teeth Model*, IEEE TVCG (2023), DOI: 10.1109/TVCG.2023.3277914.
- Source: https://github.com/SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images
- **Pinned commit:** `4754279119ae871579b31877b2b24a308c73fc6d`
  (do not follow moving `main` in a repeatability test).
- License: MIT; retain the supplied copyright/license notice. Model training
  images, patient data and third-party assets need separate authorization.

The upstream source provides: five-view boundary segmentation network/weights,
28-tooth statistical shape priors, a five-camera parametric optimization
implementation, saved results for research cases `0` and `1`, and example
input photos. It does **not** provide a drop-in production API for arbitrary
patients or a validated clinical accuracy claim. Its README explicitly
describes its supplied boundary model as not accurate enough.

## Current reproducible contract

The active BracketMotion photo keys and upstream PHOTO enum are **not ordered
the same way**. `source_contract.py` maps them deliberately:

| Upstream PHOTO enum | BracketMotion photo slot |
|---|---|
| 0 UPPER | `upperOcclusal` |
| 1 LOWER | `lowerOcclusal` |
| 2 LEFT | `leftBuccal` |
| 3 RIGHT | `rightBuccal` |
| 4 FRONTAL | `frontal` |

Only the five intraoral images belong to this geometry contract. Facial
photographs and radiographs remain part of the diagnosis workflow; do not
silently mix them into this five-view reconstruction algorithm.

The research HDF5 artifact is `EMOPT/UPPER_PRED` and `EMOPT/LOWER_PRED`.
The published demo uses **14 teeth per arch, each represented by 1,500
surface points**, ordered by FDI `11–17,21–27` and `31–37,41–47`.
`export_emopt.py` validates both arrays and converts them into a **single
GLB containing 28 separately named tooth nodes**, plus a JSON manifest with
their exact FDIs, counts, source commit, and explicit unvalidated status.

GLB node names match BracketMotion's current `ClinicalViewer` tooth ID
convention (for example, `upper-right-central-incisor`). That agreement is
only a *data contract*; this stage **does not** switch ClinicalViewer to the
new model, change its camera axes, or assert the units match. The exported
research teeth do not include periodontal structures or gingiva.

## Research-only reproduction instructions

This is intended for a separate machine/environment with sufficient CPU,
memory, and permissions. Do not add these scientific dependencies to Vite,
Vercel, the Supabase Edge Function, or the DentAIstudy project.

```bash
git clone https://github.com/SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images.git sjtu-five-photo
git -C sjtu-five-photo checkout 4754279119ae871579b31877b2b24a308c73fc6d

# Create an isolated Python environment compatible with your installed Open3D.
# h5py, numpy, open3d, and trimesh are needed ONLY for this saved-H5 exporter.
python -m pip install numpy h5py open3d trimesh

# Run from the BracketMotion repository root; use saved upstream case 0 first.
python bracketmotion-site/reconstruction/export_emopt.py \
  --h5 sjtu-five-photo/demo/h5/demo-tag=0.h5 \
  --glb /tmp/bracketmotion-demo-0.glb \
  --manifest /tmp/bracketmotion-demo-0.json

# Standard-library unit tests (no clinical images or scientific packages required).
python -m unittest discover -s bracketmotion-site/reconstruction -p 'test_*.py'
```

The repository's full *photo-to-H5* optimizer has a different and much older
environment (`tensorflow-gpu==2.6.0`, Keras 2.6, Open3D 0.16,
Ray 2.0.1, NumPy 1.19.5, etc.). **Do not blindly pip-install this legacy
list in the application environment.** The published `main.py` also defaults
to tag `3` even though only demo tags `0` and `1` are included, uses a
Windows-style path for the pretrained weights, and reads demo-only reference
meshes when initializing its evaluation flow. These are actual portability
and generalization blockers for Stage 18B, not hypothetical restrictions.

The source contract, Python exporter and independent verification **were
executed** with an isolated Python 3.11 scientific runtime in GitHub Actions
[run 46430876204](https://github.com/omariwest/dentaistudy-site/actions/runs/46430876204)
on the `bracketmotion` branch. The job succeeded without any Vercel deployment.

### Actual Stage 18B measurements (30 November 2026)

| Published saved case | GLB with named tooth nodes | Faces | Watertight tooth meshes | GLB size |
|---|---:|---:|---:|---:|
| `demo-tag=0.h5` | 28 / 28 | 159,900 | 28 / 28 | 3,124,144 bytes |
| `demo-tag=1.h5` | 28 / 28 | 159,780 | 28 / 28 | 3,121,052 bytes |

Python unit tests, the pinned HDF5 downloads, GLB integrity, unique FDI
node names, separate meshes and geometry-only QA image generation succeeded.
The scientific mesh pass took approximately 25 seconds per saved case on
the shared CI runner (not a measured photo-to-3D inference runtime).

- SHA256 `demo-tag=0.h5`:
  `67928512bf4af731fb35a57f8ef0b1a045351f7832250f2fb36845cb87cdda9f`
- SHA256 `demo-tag=1.h5`:
  `89b381cde932ccab4cf9fdbccf9d2366902a30db1142508f3deb7af482c2309a`
- **QA images/reports:** GitHub Actions artifact
  `task18b-public-demo-mesh-qa` (short retention, three days). Images are
  generated *only from geometry* and not from clinical photographs. Geometry
  previews were successfully generated but **not independently visually
  inspected in this handoff**. Source coordinates/clinical orientation are
  still uncalibrated and no clinical resemblance score was established.

The CI uses Open3D 0.19.0, NumPy 1.26.4, h5py 3.11.0, trimesh 4.5.3 and
matplotlib 3.9.2 on Python 3.11, for **saved-result conversion only**. This
does **not** modernize or execute the upstream TensorFlow 2.6 segmentation
and EM optimization runtime. The general-patient inference gate remains closed.

## Stage 18C1 — real public-photo boundary inference (30 November 2026)

**This is an actual inference run, not saved-H5 conversion.** An isolated Ubuntu GitHub Actions runner cloned the exact upstream commit, installed TensorFlow CPU 2.15.1, used the original upstream `ASPP_UNet` layers and H5 network weights, and called the original `seg.utils.predict_teeth_contour` on the **10 published photographs from original cases 0 and 1** (five views each). The generated edge masks were verified as nonempty and compared with the original authors' public boundary annotations. No arbitrary patient, private OJIMBA photograph, external SaaS endpoint, or web frontend was involved.

- Source-only Python runner: `evaluate_public_boundaries.py`; synthetic metric/contract tests: `test_boundary_evaluation.py`; independent GitHub Actions workflow: `.github/workflows/bracketmotion-18c-photo-boundaries.yml`.
- **Verified SUCCESS**: [GitHub Actions run 46435509495](https://github.com/omariwest/dentaistudy-site/actions/runs/46435509495), job `public-five-view-segmentation`. Ten nonempty original-model binary masks generated and saved. The workflow compiled source-only unit tests and archived ten image-only edge masks plus a metadata report under artifact `task18c1-public-boundary-report` (artifact ID `15386793721`, limited GitHub retention).
- Boundary prediction pixel counts in source contract order (UPPER, LOWER, LEFT, RIGHT, FRONTAL) for case 0: **3,553, 3,735, 3,075, 2,812, 3,048**; case 1: **3,513, 3,398, 2,921, 3,336, 4,217**.
- Tolerant F1 scores (radius 4 px; author annotations resized to each output) for case 0: **0.98701, 0.99740, 0.98556, 0.95893, 0.99684**; case 1: **0.98025, 0.99371, 0.96448, 0.97096, 0.91027**. Arithmetic average approximately **0.97454**. This is a tolerant pixel-boundary metric on the supplied public demonstration set, **not** proof of clinically accurate segmentation of unseen patient photos, teeth surfaces or occlusion; training/test overlap is not independently ruled out.
- Scientific compatibility: upstream Keras architecture and original H5 weights loaded successfully with **Python 3.11, TensorFlow CPU 2.15.1, SciPy 1.11.4, NumPy 1.26.4, scikit-image 0.22.0 and Pillow 10.4.0**. No TensorFlow, CPU/GPU inference code, or medical images were added to the Vite browser or Supabase Edge.
- No copy of image data, mask output, model weights or license-protected geometry is committed; all intermediate paths are GitHub runner temporary storage. GitHub retains brief report/mask artifacts separately for **3 days**. Software attribution remains in the research README and MIT license record.
- **18C1 result: PASS** for boundary detection on both original public five-photo cases. **Next real gate: 18C2**, load parametric statistical shape priors and run at least an initial reproducible 5-view fitting/optimization on those inferred masks, then compare actual optimized geometry to upstream saved cases. Do not claim 3D reconstruction, calibrated dimensions or general patient support until that has passed. The upstream default demo has hardcoded all-teeth-present masking and uses legacy Ray/cycpd/NumPy/Open3D behavior; preserve deterministic tests and isolate any porting work.

## Stage 18C2 — genuine original optimizer initialization on learned public-photo masks

**18C2 isolated result: PASS for initial five-view optimizer E-step only, NOT full 3D reconstruction.**

- [GitHub Actions run 46436353547](https://github.com/omariwest/dentaistudy-site/actions/runs/46436353547) completed successfully. The one-time research runner re-cloned original pinned source, ran the **actual original pretrained boundary network** on both public cases, then passed the inferred case-0 edge masks to the **original `EMOpt5Views`** class. No saved demo H5 was read as a shortcut.
- Added `preflight_parametric_fit.py`, which loads the 28 original tooth means, eigenvalues, deformation bases, covariance matrices and tooth normals from the 2023 research archive, checks their real dimensions, constructs five-camera optimizer state, executes `em.expectation_step_5Views(-1)` and validates finite objective values.
- **Actual result:** 28 tooth priors successfully initialized. All five learned edges accepted. Initial five-view objective **549.40819696368** (arbitrary original optimizer units, *not* a clinical similarity/accuracy score). Measured initialization and E-step compute time **4.939 seconds** inside the CI runner after the inference and dependency steps. No new H5 or GLB was produced.
- Original scientific dependencies were demonstrably import-compatible in an isolated Python 3.11 environment with the working pinned set including Open3D 0.19.0, Ray 2.20.0, cycpd 0.28 and Shapely 2.0.7 alongside the 18C1 TensorFlow CPU 2.15.1 stack. Nothing was installed in BracketMotion Vite, Vercel or Supabase.
- Added `.github/workflows/bracketmotion-18c2-optimizer-preflight.yml`, `contents: read` only, public source/images/SSM weights only, bounded initial E-step, no database writes. Result stored as short-retention research JSON artifact `task18c2-public-optimizer-preflight`, ID **15386889035**.
- This proves the core numerical class can start from actual photo-derived boundaries on current infrastructure. **It does not show convergence, customized tooth shape, clinically meaningful positioning, verified 3D appearance, or any general-patient support.**
- **Next gate 18C3:** run limited, observed stage 0–3 M-step optimization on inferred masks; export *newly calculated* tooth coordinates to H5, convert them to 28 named meshes via existing exporter, and compare overlay and source H5 only as research references. Stop and report concrete errors instead of substituting a saved H5. Handle per-tooth presence with clinical approval when generalizing beyond all-28-tooth demo cases.

## Stage 18C3A — original bounded stage-0 M-step (30 November 2026)

**PASS, research-only:** [GitHub Actions run 46444326046](https://github.com/omariwest/dentaistudy-site/actions/runs/46444326046) independently completed with the original pinned SJTU EM optimizer using learned edge masks from the five original public case-0 photographs. The same edited Python file's unchanged, E-step-only default independently passed in [run 46444297741](https://github.com/omariwest/dentaistudy-site/actions/runs/46444297741).

- Existing `preflight_parametric_fit.py` accepts optional `--stage0-maxiter 3`, invokes original `maximization_step_5Views(stage=0, step=-1)`, and recomputes the five-view expectation. SciPy's optimization is capped at three iterations, not claimed converged.
- Initial expected objective in CI: **549.40819696368**, 28 loaded tooth priors. The bounded stage-0 optimizer returned finite numerical outputs and nonzero camera/relative-arch parameter changes. Explicit verification confirmed the **3D tooth coordinates were unchanged**, as they must be in this camera-only stage.
- The report stores the post-optimization E loss, M loss and full parameter deltas: artifact `task18c3a-public-stage0-report`, ID `15391312020` (short retention through December 3). No numbers are assumed to represent clinical accuracy.
- This is **not** patient-matched 3D reconstruction; 18C3B subsequently confirmed tooth-pose changes, documented below. Shape fitting, geometry export and visual review still remain.
- Public upstream photos only. Browser app, legacy scan-import retirement, DentAIstudy main, Supabase and Vercel unchanged.

## Stage 18C3B — original bounded 28-tooth position, rotation and scale fitting (30 November 2026)

**Research PASS:** [GitHub Actions run 46446137142](https://github.com/omariwest/dentaistudy-site/actions/runs/46446137142) executed with actual inferred boundaries from five published case-0 photos, original 28-tooth statistical priors and the unchanged original `EMOpt5Views` implementation. The previous 18C2 E-only and 18C3A stage-0 behaviors remain available as defaults in the same script.

- Original stage 0 camera fitting: first E objective **549.408197**, after bounded stage 0 **410.968759**. Original stage 1 arch scaling proposal accepted at E objective **280.050452**. Converted stage-2 pre-pose objective **281.216768**.
- Original bounded stage 2: tooth translation E objective **133.833986** → rotation **83.471879** → scale **72.818234**, all three accepted as improvements, with five SLSQP iterations maximum per M-step (not a convergence claim).
- **28 of 28 separately labeled FDI teeth moved** in memory (1,500 surface points each). All 28 rotation and scale parameter arrays changed. Largest tooth centroid displacement **1.157747** and largest point displacement **1.335106** in **uncalibrated upstream coordinate units**, *not verified millimetres*.
- Machine-readable 28-tooth diagnostics: `task18c3b-public-tooth-pose-report`, GitHub Actions artifact **15392990099**. Original shape coefficients remained zero and no Stage 3 deformation ran. No new H5, GLB or clinical model has yet been exported.
- **Next after founder approval: 18C3C.** Run bounded original stage-3 tooth shape fitting, export *new* geometry computed from photographic boundaries and use the existing 28-FDI mesh integrity checks. Do not substitute authors' published saved H5 results.
- This successful optimization fits the same original public photographs used as input, so it does **not** establish accuracy on unseen patients, real dimensions, missing teeth, occlusion, or clinical suitability. No patient materials or live BracketMotion frontend/backend were used.

## Stage 18C3C — new photo-derived 28-tooth H5/GLB (30 November 2026)

**Research PASS, not clinical validation:** [Final GitHub Actions run 46449391158](https://github.com/omariwest/dentaistudy-site/actions/runs/46449391158) executed the original pinned SJTU segmentation on case 0's five published photographs, followed by the original bounded EM stages 0–3, newly saved H5 and 28 FDI-labelled GLB teeth. **No saved author case H5 was used as a shortcut.**

- Stage-3 shape-fitting E objective **72.8182343652081 → 62.35350248192435** in internal nonclinical loss units, five SLSQP iterations maximum, 28/28 individual shape deformations, maximum point displacement **0.244656667 native units** relative to the pose-only model; original feature coefficient maximum absolute **0.269088**. Neither full numerical convergence nor actual accuracy is established.
- Original model's `EMOPT/UPPER_PRED` and `EMOPT/LOWER_PRED` contain 14×1,500×3 points per arch and 28×1×10 nonzero fitted shape coefficients. H5 **2,032,320 bytes**, SHA256 `52b94a7b7a4d9ad98992eea909c8fb877cd8e0b1b06796333a67787d2cee15ae`.
- New GLB **3,089,252 bytes**, SHA256 `954b02d37102ec74bd1e291b14bcca5937cb68e9057d257cddcf6911b82bdce2`, 28 individually named FDI tooth nodes, **158,556 triangles, 28/28 watertight**, verified with the original FDI naming contract and mesh geometry integrity checks. The model is not calibrated to millimetres, and the crown/occlusal fidelity has not been measured.
- **Real defect caught/fixed:** upstream `RELA_R` and `RELA_T` were saved separately in the new H5. The initial GLB conversion rendered lower teeth without their relative jaw position. Updated the existing `export_emopt.py` to apply this exact original fitted lower-arch rigid pose to GLB node transforms while leaving H5 source teeth and individual tooth nodes unchanged; updated existing `verify_saved_cases.py` to verify the transforms directly against H5. New manifest marks `coordinate_frame=upper_row_with_fitted_lower_relative_pose` and `lower_relative_pose_applied=true`. The independent QA report confirms **fitted_lower_relative_pose_verified=true**.
- Preserved compatibility with Task 18B's saved-case exports. Corrected a pre-existing GitHub Actions test-order regression by installing already declared NumPy dependencies before running existing NumPy tests; no new scientific tools. Final [18B regression run 46449391048](https://github.com/omariwest/dentaistudy-site/actions/runs/46449391048) PASS.
- Public research-only model ZIP, manifest, stage loss report, QA JSON and native-axis image in artifact `task18c3c-new-public-photo-fitted-model`, GitHub Actions artifact **15394285703** (expires **December 3, 2026**). No patient photos are in the archive; the image is **3D mesh preview only**, not a five-photo silhouette or occlusal validation.
- **Next 18C3D after founder approval:** independently project the newly fitted teeth through the five original view cameras, compare rendered/observed contours with the original public photographs, inspect arch orientation, crown appearance and occlusion. Current research success **must not** be marketed as patient-matched, scanner-equivalent, prediction-grade or clinically approved.

## Stage 18C3D — independent five-public-photo reprojection QA (30 November 2026)

**Execution PASS, visual-fidelity gate HOLD.** [Research CI run 46452124079](https://github.com/omariwest/dentaistudy-site/actions/runs/46452124079) re-ran the original pinned public-five-photo fitting pipeline and reprojected vertices from the **NEW** exported GLB using saved H5 camera parameters, original upstream FDI per-view tooth visibility and the correct lower-relative-arch convention. [18B regression run 46452124184](https://github.com/omariwest/dentaistudy-site/actions/runs/46452124184) also PASS; no old export behavior changed.

| Actual public photo | Four-pixel tolerance F1 vs inferred edges | Eight-pixel tolerance F1 | Symmetric mean contour distance, px |
|---|---:|---:|---:|
| Upper occlusal | 0.39757 | 0.67849 | 6.695 |
| Lower occlusal | 0.54135 | 0.80119 | 4.897 |
| Left buccal | 0.27932 | 0.50238 | 11.513 |
| Right buccal | 0.19524 | 0.40429 | 14.558 |
| Frontal | 0.34586 | 0.59021 | 8.154 |

- The original five public photos and overlays were reviewed. Occlusal arch silhouettes broadly resemble their photo boundaries, while **both buccal views show greater tooth/posterior displacement**, particularly the right view. The frontal view is intermediate. The 28 named teeth remain individually 3D editable, but the export cannot yet be claimed patient-matched or anatomically validated.
- The output uses 2D **depth-sorted per-tooth convex hulls**, a simplified representation of 3D crown edges, and compares to photo-derived original model masks as well as author's own annotated edges. This is **not a true ray-traced 3D render, millimetre error, new-case clinical test, independent ground-truth surface reconstruction, or guarantee of occlusal correctness**. Both reference masks and model were derived from the same published case; training overlap is possible.
- Research artifact `task18c3d-five-public-photo-projection-qa`, ID **15395550033**, retains H5, GLB, manifest, QA reports, **five public image overlays**, the five-view montage and the per-view JSON (three-day retention to **3 December 2026**). Public photographs and fitted results have not been committed to GitHub.
- **Engineering judgment:** do not move directly to 18C4 (missing teeth/unseen patients), 18D (backend) or 18E (deployment). First determine if the visible contour error is an artifact of the simplified convex-hull drawing versus the **original optimizer's actual concave visible-tooth contour algorithm**. If source-model contour mismatch persists, only then refine original camera initialization/iteration on the same public benchmark. Preserve one optimized research engine, no invented CAD workflow.

## Stage 18C3E — identify original-optimizer vs GLB-contour error (1 December 2026)

**Diagnostic PASS; image fidelity still HOLD:** [Research run 46459017594](https://github.com/omariwest/dentaistudy-site/actions/runs/46459017594) used the unchanged original optimizer's `P_pred` arrays after photo fitting (not author-saved H5 results), compared their visible 2D points against original public model-inferred edges, and separately against the existing GLB hull silhouettes. [18B regression 46459017610](https://github.com/omariwest/dentaistudy-site/actions/runs/46459017610) PASS.

| View | Original source F1 (4 px) vs inferred | GLB F1 (4 px) vs inferred | Original source vs GLB F1 (4 px) |
|---|---:|---:|---:|
| Upper occlusal | 0.4176 | 0.4330 | 0.9898 |
| Lower occlusal | 0.5039 | 0.5622 | 0.9880 |
| Left buccal | 0.2499 | 0.2680 | 0.9738 |
| Right buccal | 0.1811 | 0.1940 | 0.9708 |
| Frontal | 0.3159 | 0.3550 | 0.9998 |

- Original `P_pred` is a **sparse** original visible-contour point set (1,004–1,362 points/view) and GLB is a **dense** convex-hull raster. F1 and recall are sample-density dependent, not a rigorous claim of identical contours. Their symmetric mean mismatch remains only **~0.8–1.3 resized-image pixels**, so the GLB export is not causing the large 11–15px buccal source-to-inferred discrepancies.
- The same published five input photographs were used to optimize and evaluate. Original source mean-to-inferred contour distance in the **right buccal view is ~15.1px**, F1(4px) **0.1811**, so **the principal mismatch precedes the GLB exporter**. Root cause may include short/locally suboptimal camera/pose/shape fitting, edge segmentation or source model limitations. No unseen-patient/generalization claim.
- Archive `task18c3e-upstream-contour-diagnosis`, artifact **15398505262**, expires **3 December 2026**, stores source visible contours, measured QA JSON and green-source-vs-cyan-edge overlays alongside red-GLB overlays.
- **Next controlled experiment:** improve only the ORIGINAL staged optimizer's bounded iteration budget, then rerun the same five photos and compare all five original `P_pred` edges. If fidelity remains poor, investigate the upstream camera initialization/grid search and segmentation evidence. Do not add a replacement model, alter the GLB renderer, or advance 18C4/18D/18E.

## Stage 18C3F — original optimizer extended SLSQP inner-iteration benchmark (1 December 2026)

**Research experiment completed; photo-fidelity still HOLD:** [GitHub Actions run 46459907376](https://github.com/omariwest/dentaistudy-site/actions/runs/46459907376). Only the existing research script's allowed inner optimizer caps and isolated workflow flags changed from stage 0/2/3 **3/5/5 → 15/20/20**, with the original `EMOpt5Views`, same five public case-0 photos and previously verified shape priors. Original direct P_pred F1 (4px) improved in all five views:

| Public original view | v105 one-pass, original P_pred F1 | v106 longer-inner-iteration P_pred F1 |
|---|---:|---:|
| Upper occlusal | 0.41759 | 0.45824 |
| Lower occlusal | 0.50392 | 0.59149 |
| Left buccal | 0.24994 | 0.36585 |
| Right buccal | 0.18110 | 0.22917 |
| Frontal | 0.31592 | 0.40749 |

- Fitted E objective **62.35350→59.58445** and new GLB still contains **28 independently named watertight teeth**, mesh regression PASS. However **right-buccal original contour mean distance worsened from 15.117px to 16.168px**; lateral/posterior photo fidelity remains poor, so longer SLSQP alone is not enough.
- The original boundary segmentation itself agrees strongly with the authors' public manually annotated edges in 18C1 (**right 0.95893; left 0.98556** for 4px tolerance) on this same case; this comparison has possible training overlap and is not clinical validation.
- The pinned upstream `main.py` runs three camera/relative-jaw initialization grid searches and **repeated original EM outer stages** (10 camera, 5 row scale, 10 alternating tooth-rotation, scale, shape, translation loops). The BracketMotion research runner still uses only **one outer pass**. Next: test a few **rollback-safe** original camera E/M passes under the same five-photo metrics, then consider the full initialization search only if justified. Do not create a second 3D engine, replace the GLB or start clinical backend integration.
- Research artifact `task18c3f-extended-original-optimizer-public-benchmark`, ID **15398536199**, has source masks/contours, GLB, all overlays, metric JSON and H5 (3-day retention). **Do not claim clinical accuracy or generalization.**

## Stage 18C3G — three rollback-safe original camera E/M passes (1 December 2026)

**Research PASS, visual-fidelity still HOLD:** [GitHub Actions run 46460997577](https://github.com/omariwest/dentaistudy-site/actions/runs/46460997577) ran three original camera M-steps (at most 15 SLSQP iterations each), each followed by fresh original five-photo E-step, preserving only improved source states. All three passes accepted. Stage-0 E loss **393.72→286.25→158.88**, final fitted E loss **59.584→34.046** versus v106. Original P_pred 4px F1 for the same case:

| Original public view | v106 single camera E/M pass | v107 three camera E/M passes |
|---|---:|---:|
| Upper occlusal | 0.45824 | 0.58521 |
| Lower occlusal | 0.59149 | 0.70440 |
| Left buccal | 0.36585 | 0.38937 |
| Right buccal | 0.22917 | 0.29022 |
| Frontal | 0.40749 | 0.42404 |

All original source-to-inferred mean distances improved, including right buccal **16.17→12.34 resized pixels**, though visible posterior mismatch remains. The new research GLB preserves 28 watertight named teeth and lower-relative-arch pose. Source contour result, five overlays, H5/GLB, model metrics: 3-day CI artifact `task18c3g-camera-outer-em-public-benchmark`, ID **15398413082**. No patient images were processed and no clinical generalization established.

**Next:** test six original camera passes with the same rollback rule; consider the upstream authors' complete search/outer-cycle recipe only once the added work justifies it. Do not advance 18C4/18D/18E without independent anatomical review.

## Stage 18C3H — six-pass camera fit rejected after quantitative comparison (1 December 2026)

**Execution PASS; model choice REJECTED:** [six-pass research run 46461927466](https://github.com/omariwest/dentaistudy-site/actions/runs/46461927466) used the same original public five photos and existing source optimizer (15 SLSQP iterations for each of 6 Stage-0 camera E/M passes, stage 1/2/3 caps 20). All six passes decreased original Stage-0 E loss **158.875→68.800** from the prior three-pass checkpoint. However full Stage-3 fitted E loss **rose 34.046→34.618**, and direct source visible P_pred 4px contour F1 degraded in **four of five views**:

| View | Better v107 three-pass | v108 six-pass |
|---|---:|---:|
| Upper occlusal | **0.58521** | 0.56716 |
| Lower occlusal | **0.70440** | 0.63048 |
| Left buccal | **0.38937** | 0.34945 |
| Right buccal | **0.29022** | 0.27643 |
| Frontal | 0.42404 | **0.48486** |

- Source-to-inferred mean distance also worsened upper/lower/right, while left and frontal mean distances improved; model selection therefore cannot rely on median F1, a single view, or lower Stage-0 optimization loss. Same public case, no independent patient test.
- All 28 FDI GLB meshes remained watertight and fitted lower-jaw relative pose verified. Artifact `task18c3h-six-camera-outer-em-public-benchmark` ID **15397864173** (3-day retention).
- **Decision:** restored existing GitHub QA workflow to **three camera E/M passes**. Six-pass remains an opt-in scientific repeatability flag but **not** the chosen workflow model. Additional camera passes are not automatically safer. **Next investigation** should use the upstream authors' originally intended camera/relative-pose grid-search initialization and alternating tooth pose/shape outer E/M cycles, in separate controlled, rollback-safe research tasks. No 18C4/18D/18E or live app/backend changes.

- **Restored preferred workflow verified:** [run 46462797328](https://github.com/omariwest/dentaistudy-site/actions/runs/46462797328) SUCCESS. Original fitted H5 is byte-identical to the selected v107 three-pass H5, and all five source `P_pred` contour scores match exactly. The Poisson GLB binary differs slightly across runners, but all 28 named and watertight meshes and saved lower-jaw pose passed geometry QA. Artifact `bracketmotion-preferred-3pass-public-fidelity-qa`, ID **15398559986**. Recommended next isolated task: authors' alternating tooth pose/shape E/M with the selected three-pass camera state, not further camera passes.

## Stage 18C3I — alternating tooth pose/shape E/M vs selected v108 (1 December 2026)

**Execution PASS; model selection REJECTED:** [GitHub Actions run 46465872831](https://github.com/omariwest/dentaistudy-site/actions/runs/46465872831) tested two extra original `rotation → scale → shape → translation → E-step` cycles after the selected three-pass original camera initialization, with complete rollback protection, fixed source and same published five photos. Both cycles passed original E-loss acceptance; loss changed **34.51861→30.52521→29.74549**. The 28 FDI teeth and lower jaw pose pass geometry QA.

| Public view | Preferred v108 F1(4px) | v109 alternating cycles F1(4px) |
|---|---:|---:|
| Upper occlusal | 0.58521 | **0.62783** |
| Lower occlusal | **0.70440** | 0.69110 |
| Left buccal | **0.38937** | 0.38512 |
| Right buccal | **0.29022** | 0.26311 |
| Frontal | 0.42404 | **0.46410** |

**Decision:** despite better upper and frontal F1, lower/left/right F1 regressed, including the highest-risk right buccal. Mean contour distances were mixed (lower worse, other four better). The selected model remains v108 three-pass camera, with **zero additional** alternating cycles. The existing CI workflow has been restored; the optional research flag `--pose-shape-cycles 1/2` retains default `0` so past scripts remain unchanged. **Preferred rollback verified:** [run 46466858453](https://github.com/omariwest/dentaistudy-site/actions/runs/46466858453) SUCCESS; fitted H5 SHA256 `688178776c6e17ed7cfdf14e2316efcfe12a62b364661aec96ccdd3f8c04931e` byte-identical to v108, all five source F1 values unchanged, 28/28 named watertight tooth meshes and original fitted lower-jaw pose intact. Research artifact `bracketmotion-preferred-3pass-v109-regression` ID **15402080593** (3-day retention). Numerical fit is not clinical quality or anatomical validation.

Short-lived original public artifacts (newly calculated H5 and GLB, five source and GLB overlays, per-view JSON, cycle diagnostics): `bracketmotion-18c3i-alternating-pose-shape-research`, artifact **15401401324**. Suggested next measured gate: original research camera/relative-pose grid initialization, not an alternate optimizer. **18C4/18D/18E blocked.**

## Stage 18C3J — original z=3 lower-jaw initialization tested and rejected (1 December 2026)

**Research execution PASS; selection REJECTED:** [GitHub Actions 46469009603](https://github.com/omariwest/dentaistudy-site/actions/runs/46469009603), same pinned original source, case-0 five public photo masks, 28 statistical tooth priors, 3 camera E/M passes and no additional pose/shape cycles. Original author’s `searchDefaultRelativePoseParams` uses initial `rela.t.z` candidates 0, 3, 6; v110 tested **3 only**, versus the verified default **0**.

| View | Selected original z=0 4px P_pred F1 | Candidate z=3 4px P_pred F1 |
|---|---:|---:|
| Upper occlusal | **0.58521** | 0.52240 |
| Lower occlusal | **0.70440** | 0.65482 |
| Left buccal | **0.38937** | 0.38234 |
| Right buccal | **0.29022** | 0.28801 |
| Frontal | 0.42404 | **0.43811** |

- Candidate z=3 final fitted original E objective **34.41206**; all **28 independently named watertight teeth** and lower-relative-jaw transform passed the existing model QA. The original five contour overlays were inspected; a slightly better frontal result does not justify weaker occlusal and lateral performance.
- The original author's full three-part camera/relative-jaw *grid search* is **not** implemented, and z=6 has **not** been tested. We are not trying to achieve perfect photo contours by endlessly tuning research hyperparameters.
- The preferred CI workflow is restored to default `z=0` and three camera E/M passes; `--initial-relative-z` remains an optional reproducibility flag. Do not combine view-specific parts from competing three-dimensional fits.
- Research artifact `bracketmotion-18c3j-original-jaw-depth-3-probe`, ID **15402657762**, includes new H5/GLB, original source contour points, all five overlays, fitted camera and mesh QA reports. Temporary retention. No real patient data or application changes.
- **Rollback execution audited:** [GitHub run 46469798724](https://github.com/omariwest/dentaistudy-site/actions/runs/46469798724) PASS with z=0, three original camera passes, 28/28 watertight teeth and saved lower relative-pose integrity. But output H5 SHA256 `692c8e6b0dd0a18fff72bd561f51f290af5dab7c1d0f7cd151947905f1f48fcb` differs from selected v108 `688178776c6e17ed7cfdf14e2316efcfe12a62b364661aec96ccdd3f8c04931e`. Its source P_pred F1(4px) **0.56265 / 0.71181 / 0.38495 / 0.29755 / 0.47972** also differs from v108 **0.58521 / 0.70440 / 0.38937 / 0.29022 / 0.42404**. This is a research numerical reproducibility limitation with unconfirmed cause. Retain the **saved v108 artifact**, not the new output, as the selected reference and avoid claiming bit-exact determinism.
- **Next product judgment:** define a pragmatic *approximate visualization* acceptance standard and test independent public examples before planning broader application integration. Current cases and overlays do **not** establish patient-matched clinical surface accuracy or occlusal relations.

## Stage 18C4A — second public case, practical photo-to-model usefulness (1 December 2026)

**Research technical PASS; real clinician-workflow validation PENDING:** [GitHub Actions case-1 run 46472837029](https://github.com/omariwest/dentaistudy-site/actions/runs/46472837029) used **five different published photos** from the upstream authors' case 1 with the **unchanged** segmentation network and existing three-pass BracketMotion reconstruction parameters. Do not call case 1 genuinely held out from the research authors' training: that cannot be established from these materials. The already selected case-0 v108 H5 is preserved separately.

- Newly computed `NEW-photo-fit-case1.h5` and `NEW-photo-fit-case1.glb`, original public photograph contour comparisons, JSON manifests and native-coordinate 3D plot archived as `bracketmotion-v111-second-public-case-evaluation`, artifact **15402189707** (short-lived). Both arches, **28 separately named watertight FDI crown meshes**, 158,750 triangles, and saved fitted lower-jaw relative pose pass source geometry QA. No patient models, scanner/CAD formats, or front-end modifications.
- Engineering photo-overlay review: **upper occlusal, frontal, left/right buccal broad tooth placement resembles the pictures** well enough to support the potential for an *initial visual illustration*. **Lower occlusal poor**, especially lower crowded incisors and posterolateral image boundaries; model-to-photo orientation and tooth-overlap correction needed. For context only, the original source lower-occlusal contour F1 at 4px was **0.18810**, whereas upper 0.58864, left 0.59783, right 0.51199, frontal 0.55878. These are **not clinical accuracy scores and not the next optimization target**.
- The reconstruction currently has **no gingiva**, and its diagnostic 3D snapshot is just a native-point-cloud view. The separately named GLB teeth have not yet been tested for rapid clinician corrections, bracket placement or safe mechanics illustration in the **existing** product viewer. Technical ability to export 28 named tooth meshes does not establish clinically usable interaction.
- **Decision:** keep v111 as **research approximation technical PASS / clinician-usefulness pending**. Do **not** migrate clinical UI, imply automated patient-matching precision, simulate biological force or run further F1-optimization sweeps. The next smallest meaningful experiment is an *isolated public-case interaction review*: can an orthodontist visually correct the lower anterior arrangement with individual tooth transforms and reference images quickly enough to justify the photo-first product? Report time/effort and obvious anatomy mistakes; no new backend or full viewer rewrite.
- **Founder/clinician decision pending** before any product feature integration, private patient processing, or marketing claims. More truly independent public cases require a separate appropriately licensed source and source-provenance review; this one is a second case from the same research authors.

## Stage 18C4B — isolated real-GLB tooth correction review (1 December 2026)

- Development-only React route: `http://localhost:5173/research-correction` after `cd bracketmotion-site && npm install && npm run dev` on `bracketmotion`. **Not deployed**, and in the production Vite build the route is gated by `import.meta.env.DEV`. No new frontend frameworks, CSS, inline overrides, backend records or cloud uploads.
- The route reuses **existing** `ClinicalViewer` selection, Move, Rotate and Reset and existing `PhotoMatchWorkspace` five-photo reference rail. Choose `NEW-photo-fit-case1.glb` extracted from the published case-1 research artifact. In research mode only, the viewer recenters each tooth's own GLB geometry before rotation so a lower incisor does not swing around arch origin; movement is limited to 40% of that tooth's bounding extent in **UNCALIBRATED native coordinates**, and rotation is bounded to 0.55 radians. Generic production viewer URL and normal behavior are unchanged.
- Test target FDIs: **31, 32, 41, 42** (crowded lower anterior). Independent actual-GLB Python contract verified exactly **28 separate tooth nodes**, correct pivot-center transform logic, four independently editable lower incisors and **24 untouched other teeth**, using original case-1 GLB SHA256 `ad2152a752b931f10537d26787ae8ba5e0e5eab5d0ab2a1e112f8b0a276bf674`. Zero-offset resets are removed from tracked corrections.
- Existing V1 frontend validation and TypeScript passed [CI run 46476662345](https://github.com/omariwest/dentaistudy-site/actions/runs/46476662345) along with the existing saved two-case geometry QA. Final [run 46477008520](https://github.com/omariwest/dentaistudy-site/actions/runs/46477008520) PASS in both jobs after the reset-count correction: frontend TypeScript/V1 and two published saved-case mesh regressions. Mouse-driven browser interaction and a clinician’s assessment are **NOT YET TESTED**.
- The review screen saves **only a local JSON download** with FDI offsets, elapsed seconds and the reviewer's subjective choice/notes. It does **not** change upstream H5, build a corrected production 3D artifact, upload patient material, validate bracket bonding positions, approve biomechanics or alter the app's patient treatment records.
- Acceptance cannot be automated: ask an orthodontist to use the isolated route, compare lower incisors with the public five photos, attempt correction, then return the local JSON and subjective observation. If editing is frustrating, make only targeted fixes to existing controls; do not retry optimizer F1 sweeps or add alternative geometry engines.

## Stage gates (one small reviewed step at a time)

1. **18A — Research artifact/geometry contract:** pinned source, FDI labels,
   five-photo naming contract, saved-H5 to individual tooth GLB exporter,
   source license and regression tests. Code implemented; runtime proof pending.
2. **18B — Reproduce genuine upstream saved cases:** **Automated conversion PASSED for both original H5s**, each with 28 individually named, watertight GLB teeth; geometry-only image artifacts generated. Human visual orientation and likeness review remains open. **No photo-to-3D inference has run yet.**
3. **18C — Five-photo engine, staged:**
   - **18C1 PASS:** reproduced the original pretrained segmentation model on both public five-photo research cases; tested all ten original photos, generated ten masks and bounded metric reports in isolated CI.
   - **18C2 PASS (initialization only):** the original EMOpt5Views class loaded all 28 actual tooth shape/pose priors, accepted inferred case-0 edges and computed a finite initial five-view loss.
   - **18C3A PASS:** real bounded stage-0 M-step on learned public-case edges; finite M/E outputs and camera parameters updated without tooth-geometry changes.
   - **18C3B PASS:** original bounded stage-1/2 camera/arch-scale and 28-tooth pose fitting, reduced source objective and genuine per-tooth changes on the original case.
   - **18C3C PASS:** bounded original statistical tooth-shape fitting produced a newly calculated 28-tooth H5 and pose-corrected GLB from original public five-photo inferred masks, 28/28 watertight named teeth; general-patient accuracy untested.
   - **18C3D REVIEW COMPLETE / FIDELITY HOLD:** independent exported GLB reprojections measured vs all five original public images. Lateral buccal fit notably weaker than occlusal fit, and simplified rasterization may contribute. Diagnose source visible contours vs exported silhouette before approving 18C4.
   - **18C4:** remove demo-only presence/reference assumptions, guard missing teeth, and benchmark on legally authorized unseen cases (never automatically commit patient data). Only then consider a secure clinician-facing backend.
4. **18D — Controlled BracketMotion integration:** create authenticated,
   explicit-consent processing and ephemeral result handling; translate
   model coordinates and 28 FDI tooth nodes into the existing clinician
   editor. **Do not make the GitHub repository, public web bundle, or shared
   DentAIstudy backend store patient images.** Preserve correction/approval
   and the current approximate reference as a fallback until validation.
5. **18E — Clinician QA and final preview:** independent cases with spacing,
   crowding, missing teeth, rotations and mixed occlusions; inspect each
   reconstructed crown against five views, test large/small screens, verify
   license obligations, security/privacy, 3D editing and honest limitations.
   Only after all gates: final Vercel preview and founder acceptance.

### Separate appliance asset permission

The founder has received **direct written permission** from Sketchfab creator
**CriisMora** to use and modify the linked *Teeth 3D Print Model* for
BracketMotion. The original reply is retained privately by the founder; do not
commit private correspondence or imply that this is the MIT research license.
The public asset listing describes a Blender scene and a printable model; the
actual downloadable package and its bracket, wire and ligature parts have
**not yet been inspected**. Until an authorized package is obtained and verified,
do not import, redistribute, or claim that its exact appliance geometry is
integrated. Verify distinct object names/materials, suitability for optimization,
and web rendering size before inclusion. Keep the existing illustrative layers
until that separate integration passes.

## Strict scope

Do not claim a clinical digital impression, roots, calibrated dimensions,
orthodontic forces, treatment-duration prediction, reliable automatic
impaction or missing-tooth detection, or exact surface reconstruction solely
from five views. Do not silently treat a demo H5 as a successful run of the
five-photo inference pipeline. Original anonymized demo/test materials stay
in their upstream repository; do not commit copies or patient output models.
