# D6D-1 upper anterior gingiva proof

Branch: `codex/d6d-1-gingiva-proof`  
Scope: offline Blender proof only, upper anterior FDI 13–23. Existing crowns, landmarks, frame manifests, appliance GLBs, viewer code and placement mathematics were not modified.

## Delivered

- Editable master: `reconstruction/gingiva/D6D-1_UpperAnterior_Gingiva_Master.blend`
- Reproducible transform fitting: `reconstruction/gingiva/fit_transforms.py`
- Reproducible Blender authoring/fitting/render/export: `reconstruction/gingiva/build_gingiva.py`
- Comparison-board generator: `reconstruction/gingiva/make_boards.py`
- Validator: `reconstruction/gingiva/validate_gingiva.py`
- Transform evidence: `reconstruction/gingiva/fit-transforms.json`
- Validation evidence: `reconstruction/outputs/d6d-gingiva-proof/d6d-1-validation-report.json`
- Separate skinned proof GLBs: `case0.gingiva.glb`, `case1.gingiva.glb`, `rotate12.gingiva.glb`, `diastema.gingiva.glb`
- Four high-resolution comparison boards: `case1-comparison-board.jpg`, `case0-comparison-board.jpg`, `rotate12-comparison-board.jpg`, `diastema-comparison-board.jpg`

## Engineering evidence

- Canonical-to-fitted transforms were calculated from the committed case H5 files using all 1,500 points per tooth. Case 0 maximum RMS residual: 0.1559; case 1 maximum RMS residual: 0.0991 model units.
- The master contains one root control plus one control bone for each tooth 13, 12, 11, 21, 22 and 23.
- Case 0 is fitted through relative bone transforms only. No case-0 sculpt or offset was authored.
- Case 1 movement outputs use the same rig: 12 rotated 15° around its own O→G axis; 11 and 21 are moved distally by 0.15 of each tooth's O→G length.
- Each GLB reimports in Blender as one mesh with 5,082 vertices, one skin, and seven joints. Trimesh confirms 10,160 faces, zero non-two-incidence edges and watertight topology.

## Visual limitations requiring founder review

This is a reusable proof template, not a finished clinical gingiva asset. The current scripted sculpt has continuous facial/palatal coverage, scalloped contact transitions, convex papilla regions, canine alveolar bulges and a trimmed segment base, but it remains smoother and more generalized than a commissioned premium anatomical sculpt. The boards also use temporary materials and studio lighting. The rendered tissue is illustrative and does not establish a true patient gingival margin, periodontal anatomy, roots or bone. The next action is founder visual approval or a bounded sculpt refinement request; do not integrate it into the viewer yet.
