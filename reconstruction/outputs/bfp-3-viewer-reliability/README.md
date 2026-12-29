# BFP-3 — Viewer reliability and clarity

Status: **engineering complete · manager and founder review pending.** Branch `claude/bfp-3-viewer-reliability`, from `8d42cfb` (BFP-2, reviewed). Implementation `05f8d02` (line endings), `2915a0b` (viewer) and `8bb4ba4` (white loading page).

Photo-guided approximation · clinician review required. No appliance shape, asset, bite, landmark, wire route or case changed. The power chain is as BFP-2 left it, pending V1-02a.

## Answer

1. **The viewer background is now white.** Enamel, gums, brackets and wires stand out more than on the old blue-grey. Ivory elastics are about as clear as before.
2. **The whole model stays in view** in all five presets on desktop, tablet and phone, in both cases, also with a panel open. BFP-2 cut off up to 195 px on each side of a phone. The desktop view is unchanged.
3. **The controls say what is and is not on show.** A blocked elastic, a hidden layer, an isolated arch and ligatures under a chain are each named, and nothing chosen is lost.
4. **Interrupted loading can be tried again**, and the viewer is ready sooner.
5. **The Windows line-ending failure is fixed** with the strict check kept.

**Still open:** dragging a tooth with every appliance applied still stutters visibly. The longest stalls are fewer than in BFP-2, but the overall pace is about the same.

## Review the boards

1. `bfp3-board1-background.jpg` (**your choice of background**): #EDF1F7, #FFFFFF and #F5F5F5 side by side.
2. `bfp3-board2-framing.jpg`: presets on phone, tablet and desktop, BFP-2 beside BFP-3.
3. `bfp3-board3-panels.jpg`: the model with a panel open.
4. `bfp3-board4-status-and-loading.jpg`: what the controls say, and interrupted loading.

## Background

Contrast between an outline and the background, Case 1 from the front, median (higher is clearer):

| | #EDF1F7 (before) | **#FFFFFF** | #F5F5F5 |
| --- | --- | --- | --- |
| Enamel, gums off | 17.5 | **20.4** | 17.2 |
| Gums | 41.4 | **44.1** | 41.4 |
| Brackets | 26.6 | **31.6** | 28.2 |
| Wire | 30.9 | **35.9** | 32.4 |
| Ivory elastic | 28.7 | **29.1** | 26.9 |

White is highest in every view and both cases, except for the elastic. From the right it is level with before (23.4 → 23.3 in Case 1, 21.7 → 21.5 in Case 0), and its faintest edges lose up to 0.6. Neutral is weakest for enamel edges and elastics. Selection was judged on Board 1. The loading screen is white too. `/app` keeps its background.

## What changed

| Area | BFP-2 | BFP-3 |
| --- | --- | --- |
| Presets | One fixed distance, whatever the window | Same distance if the model fits, otherwise the nearest that does, clear of the toolbar and any open panel |
| Your own zoom | Kept | Kept. A preset refits only while you are still on it |
| Panels on a phone | Dropped over the model | Open along the bottom, with larger touch targets |
| Blocked choice | Explained in the panel only | Also in the toolbar: "Elastics 2 · 1 not shown" |
| Ligatures under a chain | Counted with the rest | "8 · 12 under chain" |
| Hidden brackets, wire or arch | No explanation | Count dimmed, reason in the panel, choice kept |
| Failed or stalled download | An error, or endless loading | "Try again", with choices kept. A notice after 12 seconds |

The viewer has no Undo control. Remove and Reset tooth are the ways back, and both restore the earlier scene exactly.

## Speed

Production builds, one laptop with integrated graphics, 1280 × 800.

| Time to a usable viewer (median of 5) | BFP-2 | BFP-3 |
| --- | --- | --- |
| First visit, Case 1 / Case 0 | 1.84 / 1.85 s | **1.18 / 1.13 s** |
| Repeat visit, Case 1 / Case 0 | 1.14 / 1.17 s | **0.90 / 0.91 s** |
| First visit on a slow link (1.6 Mbit/s), Case 1 | 56.7 s | 56.2 s |

Brackets now download as soon as the crowns and gums have arrived. The crowns alone appear 0.1 to 0.2 s later than before.

Dragging one tooth back and forth:

| Everything applied | BFP-2 fps | BFP-3 fps | BFP-2 p95 / longest | BFP-3 p95 / longest |
| --- | --- | --- | --- | --- |
| Case 1, tooth 14 | 25.0 | 26.2 | 133 / 150 ms | 116 / 150 ms |
| Case 1, tooth 24 | 25.4 | 26.8 | 117 / 150 ms | 117 / 150 ms |
| Case 1, tooth 46 | 31.7 | 31.9 | 83 / 100 ms | 83 / 117 ms |
| Case 0, tooth 14 | 26.0 | 26.6 | 133 / 183 ms | 117 / 167 ms |
| Case 0, tooth 24 | 29.3 | 28.5 | 100 / 117 ms | 100 / 150 ms |
| Case 0, tooth 46 | 31.1 | 31.9 | 83 / 117 ms | 83 / 117 ms |

- The median frame is 17 ms in both builds. Frames over 100 ms fell from 46 of 746 to 30 of 763. An earlier run showed the same direction (66 of 714 to 36 of 745).
- With brackets and wires only, both builds hold 60 fps.
- With everything applied, about a quarter of frames still take over 50 ms. The largest single costs are replanning elastics (about 28% of the time) and springs (about 14%).
- One safe saving was made: the spring check skips points that cannot affect its result. 300 random springs are identical to the last digit. Going further means restructuring how appliances are replanned, which was out of scope.

## Verification gaps

**Windows line endings.** Git was converting the landmark file on Windows, which changed its hash. One line in `.gitattributes` keeps its committed bytes. The hash check is untouched, and two new tests confirm that converted line endings, one changed digit or one added space are still rejected. Fresh Windows and LF checkouts both pass 25 of 25.

> **Existing Windows folders need one step.** Git does not rewrite a file already on disk. In a folder last checked out before BFP-3, delete `reconstruction/landmarks/bracket-landmarks-v2.json` and run `git checkout -- reconstruction/landmarks/bracket-landmarks-v2.json`. This was done in the folder used for this work.

**Editing 13 and 14 against a fresh rebuild (Case 1).** Identity, visibility, material and mesh layout match exactly, and so do the wires. Moving a tooth and resetting it is identical throughout. After other edits, a few O-ties and one chain differ slightly, because a shape is reused while its wire crossing barely moves:

| | Largest found | Limit |
| --- | --- | --- |
| Travel of a point | 0.278 | 0.4 |
| Distance between surfaces | 0.040 | 0.08 |

Units are bracket units; a bracket is 26.4 tall. The limits come from comparing 90 pairs of each kind that share a reused shape (largest 0.361 and 0.072). A spring and an elastic resting on those ties follow by up to 0.0015 model units.

**The 868-pixel `/app` difference.** No code change is needed to cause it: two loads of the *unchanged* BFP-2 page differ by exactly 868 pixels too, all of them soft edges of ordinary text. That points to how Chrome draws text. What triggers it was not found, and it did not recur in 131 further loads. No blank frame was seen in any check.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | Pass (existing notice about large chunks remains) |
| Node suites | **125 of 125**: the seven suites at 119, plus 6 new for the viewer |
| Python contracts | **25 of 25** (BFP-2: 22 of 23) |
| Inherited browser checks, both cases | **836 of 836**, after two repeats (below) |
| New browser checks | **304 of 304** |

**Appliances are unchanged.** All 86 meshes on screen were compared with BFP-2 byte for byte, in both cases and three states: everything applied, two teeth moved, and Class III elastics. Shape, position, visibility and material are identical.

**Repeats.** The two replan runs first stopped on a wrong server address in the test setup, before any check ran, as in BFP-2. Repeated, they pass 14 of 14. An earlier BFP-3 run of the smoke check showed the 868-pixel `/app` difference once. In the full run it was 0.

**Adapted checks.** Three inherited scripts changed: the blank-frame check also recognizes white, the touch check taps where the model now stands on a phone, and the blocked-spring check also reads the toolbar.

**Which source.** The inherited checks ran on `2915a0b`, apart from the two repeats. The Node, Python and new browser checks, the builds and the timings ran on `8bb4ba4`, which after that changes only the page colour behind the loading message. The background was measured on unchanged BFP-2.

## Not covered

- Touch was tested with Chrome's touch emulation, not on a real phone or tablet. Safari and Firefox were not tested.
- Slow-link timing is one round per build.
- Steel ligatures were left out of the tolerance check on 13 and 14, which carry O-ties there. Two steel shapes sharing a reuse key can be meshed with a different number of points (surfaces within 0.059).

Evidence: `measurements/`, `verification/`. Reproduce with `checks/`, together with the BFP-1, BFP-2 and D6K check folders they build on.
