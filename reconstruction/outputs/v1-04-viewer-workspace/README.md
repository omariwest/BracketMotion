# V1-04: Clinical viewer workspace

Status: **engineering complete · founder review pending.** First assignment within V1-04. Branch `claude/v1-04-viewer-workspace`, from `7c5fa67` (V1-03 approved). Implementation `d886e61`.

Illustration only · unverified reconstruction · uncalibrated model units · clinician review required.

## Answer

1. **The model is larger, and nothing covers it.** Views sit above it, the appliances are listed at the left, and one inspector opens at the right. The view buttons stay in one row at 1280 pixels with every appliance applied.
2. **A click on a tooth selects it and cannot move it.** The tooth is named by number and in words. Focus brings it closer, and Back returns to the exact previous framing.
3. **A tooth moves in one named direction at a time,** as a preview with Keep and Cancel. Undo and Reset tooth follow. The 3D handles remain under Advanced.
4. **Any appliance can be hidden and shown again.** The camera, selection, teeth and the choice itself stay as they were.
5. **Findings are listed by kind:** attachment conflicts, an obstructed appliance, neighbouring crown overlaps, upper and lower crown overlaps, uncertain findings, and hidden parts.
6. **No crown, appliance shape, clinical frame, bite calculation or availability limit changed.**

## Review the boards

1. `v1-04-board1-before-and-after.jpg`: **start here.** The workspace before and after.
2. `v1-04-board2-select-and-focus.jpg`: select 13, focus, and return.
3. `v1-04-board3-adjust-and-recover.jpg`: preview, Keep and Undo, and the directions on all four canines.
4. `v1-04-board4-spring-comparison.jpg`: Case 1 with and without its coil spring.
5. `v1-04-board5-case0-findings.jpg`: tooth 44, the blocked 16–43 elastic, and both bites.
6. `v1-04-board6-responsive.jpg`: desktop, tablet and phone.

**For founder approval:** the layout, the direction names, Keep and Cancel before a movement stays, and the first two points under Trade-offs.

## Before the redesign

- Fourteen buttons of equal weight were always in view. With every appliance applied they took a second row at 1280 pixels. Phones had four rows.
- Clicking a tooth put 3D handles on the crown at once. The viewer did not say which tooth it was.
- The handles follow the model's own axes. The nearest one is a median 21° (Case 0) or 25° (Case 1) away from the tooth's mesial direction, and 44° at most.
- Comparing with and without an appliance meant removing it and choosing it again.
- Overlaps between neighbouring crowns were not reported.

## Where things went

| Always in view | For what is selected or open | Under Advanced |
| --- | --- | --- |
| Five views. A row for each appliance, with an eye to hide it. Bite and findings. "Photo-guided approximation · clinician review required" | Tooth name, Focus, directions, Keep, Cancel, Undo and Reset. One appliance's settings, with reasons and Inspect | 3D Move and Rotate handles |

Below 1100 pixels the rows become a bar along the bottom. On phones the inspector becomes a sheet above it.

| Width of the crowns at Front, Case 1, inspector open where there is room | Before | After |
| --- | --- | --- |
| 1920 × 1080 | 871 px | **1054 px** |
| 1440 × 900 | 726 px | **802 px** |
| 1366 × 768 | 619 px | **728 px** |
| 1280 × 800 | 645 px | **664 px** |
| 1024 × 768 | 619 px | **654 px** |
| 768 × 1024 | 656 px | 654 px |
| 390 × 844 | 328 px | 326 px |
| 844 × 390 | 314 px | **339 px** |

## Directions

The four choices are Mesial – distal, Palatal or Lingual – facial, Incisal or Occlusal – gingival, and Rotate. They come from each tooth's own clinical frame. Tests compare them with where the crowns stand in the model, on all 56 teeth.

**A direction is offered only when the tooth's frame agrees within 35° with the arch around it.** Otherwise it is withheld with a reason, and the 3D handles remain:

| Case | Tooth | Withheld |
| --- | --- | --- |
| 0 | 37 | Lingual – facial, Rotate |
| 0 | 47 | Lingual – facial, Occlusal – gingival, Rotate |
| 1 | 47 | Occlusal – gingival, Rotate |

A step is 2% of the crown's own width, or 2° of turn. A preview goes ten steps each way, or less where the existing correction limit is reached first. The viewer states no millimetres and implies no root movement, force or outcome.

## Common tasks before and after

| Task | Before | After |
| --- | --- | --- |
| Select 13 and see which tooth it is | 1 action, tooth not named | 1 action, named |
| Turn the model by dragging around the selected crown | **11 of 25 drags moved the tooth** | **0 of 25** |
| Move 13 mesially and keep it | 2 actions, unlabelled handle | 4 actions: tooth, direction, step, Keep |
| Take back the last movement | Reset only, which also loses earlier movements | 1 action, exact |
| Look closely at 13 and come back | 3 actions, own framing lost | 2 actions, same framing |
| See the view without the spring and with it again | 5 actions | 2 actions |
| Case 0: find the obstruction and look at 44 | 2 actions | 1 action |

These are automated demonstrations of each path. **No clinician has tested the new workspace.**

## Trade-offs and limits

- **Moving a tooth takes two more actions than before.** That is the price of naming the direction and confirming the movement.
- **Neighbouring crown overlaps are now visible: 10 pairs in Case 0 and 17 in Case 1.** They come from the reconstruction and do not show that the patient's teeth overlap.
- **Recovery after an edit is no faster.** Appliances and conflicts are answered 1.2 to 1.3 s after a reset with everything applied, as before. Neighbouring crowns follow about 0.3 s later.
- **Fully loaded dragging still runs at 22 to 33 frames per second,** as before.
- **Not tested on real phones or tablets, Safari or Firefox.** Small windows were tested in Chrome, partly with touch emulation.
- The Case 0 findings are longer than a laptop screen at 1366 × 768 and scroll inside the inspector.
- Undo covers the current visit. Nothing is saved.
- The preview gate is unchanged: a public build answers `/appliance-preview` with "Page not found". `/app`, sign-in and patient records are untouched.

## Corrected during review

- **A finding could outlive the teeth it described.** The new neighbour comparison runs after the bite check. If a tooth moved between the two, the old conflict count stayed up until the next check. It is now withdrawn at once.
- **Letting go of a 3D handle over another crown could select that crown.** The earlier viewer had the same flaw.
- While neighbours are still being compared, the findings row now says so. "0 attachment conflicts" no longer stands alone.
- Seen end-on, the right end of the direction slider could move the tooth left. The buttons now always match the direction on screen.
- A click near the bottom of a narrow window could scroll the viewer and hide half of the "photo-guided approximation" line.
- On a phone, closing a sheet opened another one. After widening a narrow window, the inspector stayed closed.
- From above, an arrow could cover the tooth's number.

## Speed

Production builds, V1-03 → V1-04. Another program used about 3 of the computer's 8 logical processors throughout, so compare the two versions only with each other.

| Fully loaded drag, frames per second | 12 | 41 | 14 | 46 |
| --- | --- | --- | --- | --- |
| Case 0 | 26 → 27 | 21 → 22 | 29 → 29 | 31 → 32 |
| Case 1 | 25 → 26 | 23 → 22 | 27 → 28 | 32 → 33 |

| | V1-03 | V1-04 |
| --- | --- | --- |
| First visit, ready to use (Case 0 / Case 1) | 1.27 / 1.14 s | 1.32 / 1.29 s |
| Repeat visit | 0.88 / 0.90 s | 0.91 / 0.93 s |
| Turning the model, everything applied | 60 fps | 60 fps |
| Typical longest pause when switching bite, everything applied | 100 to 117 ms | 100 to 117 ms |
| Appliances and conflicts answered after a reset (Case 0 / Case 1) | 1.35 / 1.24 s | 1.27 / 1.22 s |
| Viewer download, compressed | 74.8 kB | 85.3 kB |

The first visit is 0.05 to 0.15 s slower.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, production build | Pass. The build's download step was not run; nothing here uses it |
| Node suites | **169 of 169**: the earlier 154, plus 15 new |
| Python contracts | **25 of 25** |
| Inherited browser checks, both cases | **1,554 of 1,554**, in 75 runs on the final source |
| New interaction checks | **535 of 535**, on the final source |
| Touch and ordinary pages | **15 of 15**, on the final source |

**Repeats.** The final run had no failure. An earlier full run passed 1,511 checks and stopped or failed in 15 of 75 runs:

- **Two faults in the viewer, now fixed:** the 3D handle that selected another crown, and the inspector that stayed closed.
- **Checks that expected the old layout** or clicked at old positions. They were updated; see Changed expectations.
- **Test timing:** one check allowed 1.2 s for a retry, too little with four browsers at once. One long run reached its time limit.

**`/app`.** The new and old builds look the same in 100 loads, apart from a known 868-pixel difference in text smoothing. The unchanged old build shows it too, as BFP-3 recorded.

**Changed expectations.** Each follows from the new layout:

- A click no longer shows the 3D handles. The older checks now turn them on under Advanced first.
- Controls stay open when the keyboard moves on, and on phones they close with their close button.
- The findings panel may scroll. On wide windows it is the resting inspector, so Escape leaves it open.
- The two failed-download checks predate V1-02, which stops anything unchecked from being chosen. The one tried on V1-03 stops in the same place. Both now test that rule.

**Not run:** real devices, Safari, Firefox, and clinician usability testing.

## Reproduce

Scripts are in `checks/`, results in `measurements/` and `verification/`. They need two dev servers, `7c5fa67` and this branch, and the shared harness in the check folders of V1-02, V1-02a, V1-01, BFP-3 and D6K. Files of the same name here replace the older ones.
