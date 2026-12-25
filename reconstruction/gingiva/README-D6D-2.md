# D6D-2: refined, case-adaptive upper anterior gingiva with tooth-movement adaptation

Research prototype for founder and lead-assistant review: illustrative soft tissue only. It is **not** visually or clinically approved and is not integrated into the viewer. The movement prototype is geometric adaptation, not biological tissue prediction.

Photo-guided approximation · clinician review required.

## Inputs (read-only, protected)

For case 0 and case 1, the scripts read:
- `public/appliance-preview/case{N}.glb`: crowns 13–23, with 14 and 24 used as distance obstacles;
- `public/appliance-preview/case{N}.appliance-frames.json`: per-tooth O, G, long axis, facial and mesiodistal directions.

Both SHA-256 hashes and the case number are written into every exported GLB. The validators reject a GLB bound to the wrong case.

## Part A: anatomical refinement (same volumetric architecture as D6D-1R)

`build_static_volume.py` changes, with all dimensions as fractions of each tooth's own O→G length:
- **Margin cone:** tissue may exist at distance d outside a crown only gingival of that crown's margin plus 0.5·(d − 0.045 O→G). Every margin is a thin rolled edge from which the surface rises. This removes the flat biting-side ledges, including the palatal slit beside 23 and the continuous fold behind the incisors.
- **Alveolus:** recessed at the margin and grown smoothly to the full eminence over 0.5 O→G, so no step appears where bone begins.
- **Canines:** larger root scale, which gives clearer canine eminences.
- **Root cover:** thinner facial root cover overall.
- **Facial zenith:** keeps the covered cervical band within 0.06–0.10 O→G (design).
- **Papilla wedge:** rounded edges; its faces draw inward apical of the cervical line, so papillae merge into the alveolus.
- **Papilla tip:** tapered (exponent 1.5), so the 11/21 tip is no longer flat.
- **Mucogingival line:** follows a smooth blended height, with no per-tooth waviness.
- **Mucosal relief:** deterministic low-amplitude relief, 0.012 mean O→G at a 0.42 O→G spacing.
- **Cameras:** the three-quarter (and other overview) cameras are solved so the projected subject is centred and fills the same fraction of the frame.

`validate_static_gingiva.py` keeps every D6D-1R threshold. It changes in three ways:
- **Inside test:** exact generalised winding number from libigl, used for all points. It replaces the slower numpy version and is about 30× faster.
- **Coverage continuity:** measured against the local margin within ±1.25° of each sample's own angle. The D6D-1R 5° bins counted samples just below a steep papilla-flank margin as holes. The binned value is still reported for comparison.
- **Biting-side tissue:** containment is tested against every crown. D6D-1R tested only the nearest crown, so tissue buried in a neighbouring crown was counted as outside.

## Part B: automatic case adaptation

Both cases are generated directly from their own crowns and frames by the same code and parameters (`--case 0|1`). Nothing is case-specific.

The alternative, deforming the case 1 master onto case 0 with the per-tooth skin (`adapt_by_deformation.py`, which maps similarity transforms between tooth frames), was measured with the same checks (`adaptation-by-deformation-case1-to-case0.json`). It fails coverage continuity at 21, contains 40 inverted triangles, and inherits case 1's papilla heights instead of deriving them from case 0's contacts.

Direct generation is therefore used. Each generated mesh receives its own skin weights automatically, so it remains compatible with movement.

## Part C: tooth movement with tissue adaptation

The mechanism is a glTF 2.0 skin:
- one joint per tooth, with its pivot at the cervical centroid and its axis along the anatomical long axis, plus a static base joint;
- at most 4 influences per vertex;
- LINEAR node animation clips.

three.js evaluates this natively (`SkinnedMesh`, `AnimationMixer`), so no custom browser code is required. Each crown stays an independent node parented to its own joint.

Weights (`skinning.py`):
- **Tooth share:** inverse-square distance to each crown, with 0 inside a crown and the static neighbours 14 and 24 included. The share is multiplied by a mobility term that eases to the static base by 0.85 mean O→G.
- **Rejected alternative:** harmonic (cotangent-Laplacian) weights were also implemented and measured. They reduced some inversions but exposed crown surface at intermediate poses (`case1/weights-evidence/movement-validation-harmonic-*.json`).

Tests:
- `rotate_12`: 12 rotated 15° about its own long axis.
- `diastema_11_21`: 11 and 21 moved distally by 0.15 of their own O→G.

Each clip runs 24 fps: rest at frame 1, full movement at frame 21, returned at frame 41.

`validate_movement.py` reads the exported GLB with its own glTF reader and evaluates the skin per the glTF specification. It compares the result with Blender's own evaluated deformation and with three.js (`three_skin_check.mjs`, run in Node with the repository's three.js). It measures:
- crown motion against the specification, at every intermediate pose;
- crown rigidity;
- strain and inversion of visible tissue, located by region;
- all static soft-tissue checks at five intermediate poses;
- exact recovery after the return.

## Measured results (final exports)

Static gingiva: every computed check passes for both case 1 and case 0 (`case{N}/validation-report.json`).

Movement:
- **Met in both cases, both tests:**
  - crowns move exactly as specified (15.0° and 0.15 O→G at full, linear in between);
  - crown shapes are preserved (RMS below 1e-7 O→G) and the other crowns stay static;
  - exact recovery on return;
  - deformation survives export (GLB, Blender and three.js agree).
- **Not met, case 1:**
  - `rotate_12`: visible edge stretch peaks at 2.6 (limit 0.60), in the tight 13–12 and 12–11 embrasures.
  - `diastema_11_21`: 52 visible inverted triangles at full movement, in the 12–11 and 21–22 embrasures. The test drives 11 and 21 about 0.17–0.19 O→G into 12 and 22, which already overlap at rest. Stretch peaks at 4.4 in the opening papilla, which must widen by roughly 0.3 O→G.
- **Not met, case 0:** the same stretch and inversion pattern. In addition, at full movement only:
  - a small local coverage hole on the proximal side of 12 next to the open 13–12 embrasure, plus one tissue sample 0.03 O→G below 12's margin;
  - in the diastema test, one papilla sample left 0.04 O→G below 21's margin in the opened gap.

These are limits of linear blend skinning for large local moves at tight or colliding contacts. They are not export or binding errors.

## Reproduce (from `reconstruction/gingiva`, reconstruction virtualenv)

```powershell
..\.venv\Scripts\python.exe -m pip install numpy scipy trimesh scikit-image pillow libigl
foreach ($c in "1","0") {
  ..\.venv\Scripts\python.exe -u build_static_volume.py --case $c --voxel 0.015
  & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P static_scene.py -- --stage final --engine CYCLES --samples 64 --case $c
  ..\.venv\Scripts\python.exe validate_static_gingiva.py --case $c
  ..\.venv\Scripts\python.exe rig_prepare.py --case $c
}
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P rig_scene.py -- --case 1 --renders
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P rig_scene.py -- --case 0
foreach ($c in "1","0") {
  node three_skin_check.mjs ..\outputs\d6d-2-adaptive-gingiva\case$c\case$c.gingiva-13-23.rigged.glb ..\outputs\d6d-2-adaptive-gingiva\case$c\_work\three-eval.json
  ..\.venv\Scripts\python.exe validate_movement.py --case $c --three ..\outputs\d6d-2-adaptive-gingiva\case$c\_work\three-eval.json
}
..\.venv\Scripts\python.exe adapt_by_deformation.py --source 1 --target 0
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P static_scene.py -- --stage preview --engine EEVEE --case 0 --scale 50 --raw ..\outputs\d6d-2-adaptive-gingiva\case0\_work\deformed-from-case1.glb --prefix deformed --views=frontal
..\.venv\Scripts\python.exe make_d6d2_boards.py
```

Development aids:
- `--stage preview --engine EEVEE` renders quick previews into `_work/`.
- `--stage final --export-only` exports without rendering.
- `section_probe.py` draws tissue and crown cross-sections.

## Outputs: `reconstruction/outputs/d6d-2-adaptive-gingiva/`

For each case, `case{N}/` contains:
- `case{N}.gingiva-13-23.glb` (static);
- `case{N}.gingiva-13-23.rigged.glb` (skinned, with both test clips);
- `validation-report.json`;
- `movement-validation-report.json`;
- final Cycles renders (gingiva on/off, isolated, details).

In the output root:
- `movement/`: movement renders;
- the boards: refinement before/after, case 0 adaptation and movement;
- `adaptation-by-deformation-case1-to-case0.json` (preview render: `case0/adaptation-by-deformation-frontal.png`).

The editable masters are `reconstruction/gingiva/D6D-2_Case1_Adaptive_Gingiva_Master.blend` and `D6D-2_Case0_Adaptive_Gingiva_Master.blend`. Each holds the crowns, the gingiva, the armature, the skin and both actions.
