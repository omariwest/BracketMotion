# D6D-4 · stationary gingiva in the interactive viewer · review evidence

Photo-guided approximation · clinician review required. Illustrative stationary soft tissue only: not a biological prediction, physical units unverified, clinical approval false. Engineering is complete. Founder visual approval is pending.

Every image here is an actual browser screenshot of `/appliance-preview`. None is a Blender render.

| Board | Content |
| --- | --- |
| `d6d-4-board1-case0.jpg`, `d6d-4-board2-case1.jpg` | Front, Right, Left, Upper, Lower × gums off (appliances on) / gums on without appliances / gums on with appliances and wire. Each row uses one camera. |
| `d6d-4-board3-interaction.jpg` | Case 0, original → tooth edited (that arch's tissue hidden) → Reset tooth (tissue restored). Shown for a translation of 11 and a rotation of 45. |
| `d6d-4-board4-closeups.jpg` | Inspection points: case 0 43–44 facial with gums on and off, lingual 33–37 and 43–47, 37/26, 47/16 and palatal; case 1 lingual and 37/26. |

## Environment and URLs

- Windows 11, Chrome 159.0.8154.113, hardware WebGL: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11)`. SwiftShader was not used. Driven by Playwright (`playwright-core` 1.66 installed outside the repository) against the system Chrome, service workers blocked.
- Tested URLs: `http://localhost:5317/appliance-preview?case=0` and `http://localhost:5317/appliance-preview?case=1`. The server was `npx vite --port 5317 --strictPort`; plain `npm run dev` prints its own port. Also tested: `/app`, `/research-correction` with `case1.glb` uploaded, and an LF-only checkout served on port 5318.

## Measurements (case 0 / case 1)

| Measure | Result |
| --- | --- |
| Tissue assets | upper 1,412,268 / 1,412,408 B; lower 1,130,172 / 1,130,120 B (78,400 + 62,720 triangles) |
| Ready time, local dev server, warm | 1.1–1.6 s with tissue vs 1.3–1.8 s with tissue requests blocked. No measurable added time: the tissue downloads in parallel with the crowns. First cold load 2.0–2.4 s. |
| Tissue delayed by 2.5 s | Ready at 3.8 s. Tissue is shown once with the crowns (no flash, no camera jump). |
| Draw calls / triangles per frame | Gums on: 61 / ~953k. Gums off: 59 / ~810k. Crowns only: 28 / ~165k. One render per frame. Gums add exactly 2 draws and 141,120 triangles. |
| 1280×800 @1× | 60 fps (16.7 ms median, ≤17 ms p95) idle and while orbiting, in every layer state |
| 1920×1080 @1.5× (canvas capped at 1.5× by the existing `dpr`) | Gums + appliances: ~39–41 fps (vsync-quantised 16.7/33.3 ms). Gums off: ~46–52 fps. Crowns only: ~57–59 fps. Fill-rate bound. Gums cost about 15% of frame time at this size, and the dense bracket meshes cost most. |

## Verified in the browser

Alignment and crown emergence (no recentring, rescaling or double lower pose). Gums, Brackets and Wire toggles keep the camera, edits and placement. Upper/Lower isolation shows only crowns, tissue, appliances and wire of that arch, viewed from the biting side. A hidden selection is cleared, and hidden teeth and tissue cannot be picked. Tissue clicks never select a tooth. Translation, rotation, several edited teeth, partial reset and full reset all behave as specified. An intentional Gums-off survives an edit and its reset. Case switching ×6 gives identical draw counts. 390 px and 768 px layouts have no horizontal overflow. The console is clean apart from dev-only StrictMode aborts of the discarded first load (`net::ERR_ABORTED`).

The tissue is rejected with a concise notice, while crowns, appliances and editing stay usable, for: a missing file (404), corrupt and truncated GLBs, case 1 tissue served for case 0, lower served as upper, a changed crown hash, a changed frame hash, a clinical-approval flag set to true, and modified manifest content. An LF manifest, a CRLF manifest and the LF-only checkout all bind. An invalid appliance manifest still fails strictly, as before.

## Re-running

`browser-checks/` holds the scripts that produced this evidence. Install `playwright-core` in a scratch folder, start the dev server on port 5317 and run with Node from that folder:

- `interact.mjs`: edits, reset and isolation.
- `failures.mjs <repo>`: rejected inputs.
- `perf.mjs`: timing and frame rate. Set `W`, `H` and `DPR` for other sizes.
- `evidence.mjs` and `boards.mjs`: screenshots and boards.

The click coordinates assume a 1280×800 viewport.
