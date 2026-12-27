# D6D-5 · natural enamel, gingival material and inspection lighting · review evidence

Photo-guided approximation · clinician review required. Illustrative crowns and stationary soft tissue: not a scan, not a biological prediction, physical units unverified, clinical approval false. Engineering is complete. **Founder visual approval is pending.**

Every image here is an actual browser screenshot of `/appliance-preview`, without retouching or post-processing. None is a Blender render or a generated image. Before and after pairs use the same preset and the same mouse input. "Before" is an exact export of the approved D6D-4 commit `8129d82`, served side by side on its own port.

| File | Content |
| --- | --- |
| `d6d-5-board1-case0-before-after.jpg` | Case 0, complete appliance model. Front, Right, Left, Upper, Lower, D6D-4 beside D6D-5. |
| `d6d-5-board2-case1-before-after.jpg` | Case 1, the same views and cameras. |
| `d6d-5-board3-natural-both-cases.jpg` | Final dentition and gingiva without appliances, both cases, five views, plus a gums-off Front row. |
| `d6d-5-board4-closeups-before-after.jpg` | Nine matched close-up pairs: incisors, canine and cervical margins (gums on and off), posterior occlusal anatomy, palatal contours and papillae, steel brackets and molar tubes, NiTi wire against enamel and tissue, Case 0 right buccal (gums on and off). |
| `d6d-5-viewer-controls.png` | The full interactive viewer with a selected tooth, its gizmo and the Move, Rotate and Reset controls. |

## Causes of the D6D-4 appearance

- **Metallic crowns.** The crown GLBs have no material. GLTFLoader therefore applies the glTF default material, which is fully metallic (metalness 1, roughness 1). The viewer then wrote roughness 0.55 on every selection change. The result is polished metal with nothing to reflect. Metal has no diffuse response, so ambient and fill light cannot reach it, and every surface not facing a direct light turned black.
- **Faceting and speckle.** The GLBs have no NORMAL attribute, so GLTFLoader enables `flatShading`.
- **Colour.** COLOR_0 is a uniform placeholder (235, 230, 219) stored in glTF's linear slot. Read as linear it is a 0.92 albedo, chalk white on any dielectric.
- **Dark upper occlusal view.** The lights were fixed in the world. Looking up from below meant looking away from every light, and D6D-4 patched this with mirrored lights shown in the Upper view only.

The crowns are indexed, closed, manifold meshes with shared vertices. Fewer than 0.06% of edges exceed 45° (none exceed 120°) and there are no hard cervical creases, so smooth vertex normals are correct and no crease splitting is needed.

## Final choices

- **Enamel.** One `MeshStandardMaterial` per crown on the viewer copy: dielectric (metalness 0), roughness 0.30, ivory `#e3d9c6`. Area-weighted vertex normals are computed on the copied geometry; no position, index or triangle is changed. A generic cervical-to-incisal shade progression replaces the placeholder colour attribute on the copy: slightly warmer at the cervical third, marginally cooler at the incisal or occlusal third. It uses the same rule for every tooth in both cases, so there is no painting and no patient detail. The base colour is the only colour multiplier, so nothing is multiplied twice.
- **Selection.** Selection now only sets the emissive tint, which is a uniform, so the finish is kept and no shader is rebuilt. Fifteen select and deselect cycles linked no new programs.
- **Gingiva.** One illustrative soft-tissue material, `#c27d7a`, roughness 0.56, dielectric. It replaces the temporary D6D-4 pink. R2 geometry is unchanged.
- **Lighting.** For this route only, the lights are carried with the camera. Key and back light keep the approved direction and strength; ambient, hemisphere and fill are reduced, and the hemisphere's ground colour is neutral. Every preset and every orbit angle therefore receives the same light. The D6D-4 view-gated mirrored lights are removed. Renderer, ACES tone mapping, exposure, background and steel and NiTi materials are unchanged.
- **Alternatives considered.**
  - Neutral tone mapping darkened the approved steel, so it was rejected.
  - The approved studio light energy blew out dielectric enamel, so it was rebalanced.
  - A camera-locked `RoomEnvironment` reflection on enamel and tissue looked marginally richer but cost about 10% of frame time on Intel UHD. A brighter enamel base under direct lights gives a near-identical result, so the environment was removed.
- **Other routes.** The generic `/app` viewer and `/research-correction` keep their world-fixed lights and materials. Both are pixel-identical to D6D-4 (0 differing pixels).

## Environment and URLs

Windows 11, Chrome 159.0.8154.113, hardware WebGL `ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11)`, headless, driven by Playwright (`playwright-core` 1.66, installed outside the repository). After: `http://localhost:5317/appliance-preview?case=0` and `?case=1`, served by `npx vite --port 5317 --strictPort`. Before: a `git archive` of `8129d82` served on port 5318.

## Measurements (before → after)

| Measure | D6D-4 | D6D-5 |
| --- | --- | --- |
| 1280×800 @1×, every layer state | 60 fps | 60 fps |
| 1920×1080 @1.5×, gums + appliances | 38.8–41.3 fps | 41.2–46.4 fps |
| 1920×1080 @1.5×, gums off | 47.0–51.8 fps | 46.0–54.8 fps |
| 1920×1080 @1.5×, crowns only | 60 fps | 60 fps |
| Draw calls / triangles per frame | 61 / ~953k | 61 / ~953k (unchanged) |
| Warm ready time, 1280×800 | 1.22–1.30 s | 1.27–1.37 s |
| Retained JS heap after forced GC | 25.9–30.2 MB | 27.4–31.8 MB (+1.5 MB of normal and shade attributes) |

Frame rates are vsync-quantised (16.7 or 33.3 ms) and fill-rate bound at the large size. Both builds show the same small heap creep across reloads on the dev server.

## Verified in the browser

Both cases and all five views. Free orbit, pan and zoom, including continuous rotation out of both occlusal presets. Upper and Lower isolation, which clears a hidden selection. Gums, Brackets and Wire toggles. Selection and its tint, translation, rotation, Reset tooth, several edited teeth and a partial reset. The edited arch's tissue hides with its notice and returns on reset. A user-chosen Gums-off survives an edit and its reset. A tissue click deselects. Appliances stay attached during edits. Six case switches give identical draw counts. 390 px and 768 px layouts show no horizontal overflow. Behaviour and draw counts at every step match D6D-4 run through the same script. The console shows only the pre-existing `THREE.Clock` deprecation.

## Re-running

Put these scripts together with D6D-4's `browser-checks/*.mjs` (`sheet.mjs`, `pixels.mjs`, `lib.mjs`, `perf.mjs`) in one scratch folder that has `playwright-core` installed. Serve the working tree on port 5317 and, for before shots, a `git archive` of `8129d82` on port 5318.

- `capture.mjs <url> <out> all` produces the matched view, close-up and orbit screenshots. `boards5.mjs <before> <after> <out>` composes the boards.
- `verify5.mjs <url> <out> <repo>` runs the interaction, toggle, program-count, switching, narrow-layout and legacy-route checks.
- `memgc.mjs <url>` measures retained heap. `pixdiff.mjs a.png b.png` compares two screenshots pixel by pixel.
- For performance, run D6D-4's `perf.mjs` with `BM_BASE`, and with `W`, `H` and `DPR` for other sizes.

## Remaining limitations

- The recorded R2 tissue compromises, the Case 0 strap-up overlap and the 43–44 wire observations are unchanged and visible. They are in the Bug Fix Plan, and no material, transparency, depth or camera change conceals them.
- At extreme zoom, some molar surfaces still show the crown mesh's own fine triangle structure. That is geometry resolution, not shading.
- Camera-relative light keeps every view readable, but surfaces facing down-screen, such as a tilted palatal vault, render a deeper coral than up-facing tissue.
- The enamel shade progression is generic illustration, not patient colour.
