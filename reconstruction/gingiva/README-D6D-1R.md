# D6D-1R — static upper anterior gingiva, case 1, FDI 13–23

Research prototype for founder and lead-assistant visual review. It is illustrative soft tissue only. It is **not** visually or clinically approved, it is not integrated into the viewer, and it has no rig and no movement.

Photo-guided approximation · clinician review required.

## Inputs (read-only, protected)

- `public/appliance-preview/case1.glb`: the six segment crowns. 14 and 24 are used only as distance obstacles.
- `public/appliance-preview/case1.appliance-frames.json`: O, G, long axis and facial direction per tooth.

Both SHA-256 hashes are written into the GLB extras and the parameter file. The validator rejects a GLB whose hashes do not match.

## Frames

The frame data, the case GLB and the exported gingiva share one frame, the glTF frame:
- +X runs across the arch; 11 is at −X.
- +Y is occlusogingival.
- +Z is facial.

Blender's glTF importer maps (x, y, z) to Blender (x, −z, y). Upper gingival therefore becomes Blender +Z and facial becomes Blender −Y, which is the standard Front view. The exporter reverses this mapping, so the gingiva GLB lines up with `case1.glb` directly.

## Method

The generator builds a signed-distance volume around the actual crowns:
- **Crown-conforming collars.** Each collar is cut at that tooth's own circumferential margin, scalloped from its measured contacts and cervical extremity.
- **Papillae.** Interdental wedges are bounded by the measured facial and palatal embrasure chords.
- **Roots.** Tapered roots produce the canine and incisor eminences.
- **Palate.** A continuous palatal shelf carries the incisive papilla and rugae.
- **Mucogingival junction.** A shallow groove marks the junction.

The volume is then meshed with marching cubes and smoothed with Taubin smoothing. Blender decimates the mesh to at most 25,000 triangles, exports it, renders the views and saves the master. Every dimension is a fraction of a tooth's own O→G length, because model units are unverified.

## Reproduce (from the repository root)

```powershell
# one-time: the generator also needs scikit-image (and Pillow for the board)
reconstruction\.venv\Scripts\python.exe -m pip install numpy scipy trimesh scikit-image pillow

reconstruction\.venv\Scripts\python.exe -u reconstruction\gingiva\build_static_volume.py --voxel 0.015
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P reconstruction\gingiva\static_scene.py -- --stage final --engine CYCLES
reconstruction\.venv\Scripts\python.exe reconstruction\gingiva\validate_static_gingiva.py
reconstruction\.venv\Scripts\python.exe reconstruction\gingiva\make_static_board.py
```

- `--stage preview --engine EEVEE` renders quick iteration previews into the ignored `_work/` folder.
- `--debug-skip papilla|alveolus|palate` builds without one tissue term, to locate a surface defect.

## Outputs

`reconstruction/outputs/d6d-1r-static-gingiva/` contains:
- `case1.gingiva-13-23.glb`
- the gingiva-on and gingiva-off renders
- the isolated gingiva renders
- the comparison board and the isolated/detail sheet
- `d6d-1r-validation-report.json`

The editable master is `reconstruction/gingiva/D6D-1R_Static_Gingiva_Master.blend`.
