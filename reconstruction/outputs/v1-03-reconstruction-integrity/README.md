# V1-03: Reconstruction integrity review

Status: **engineering complete · manager review and founder approval pending.** Branch `claude/v1-03-reconstruction-integrity`, from `2f530f9`. Investigation only: no product file, asset, tooth, bite or appliance was changed.

Unverified reconstruction · uncalibrated model units · clinician review required.

## Answer

1. **Our own processing adds no error that we could find.** From the saved fit to the live viewer, every tooth keeps its identity, size and place. The lower jaw's pose is applied exactly once.
2. **The false-looking contacts begin in the saved fit itself.** The fit matches tooth outlines in photographs and has no rule against teeth passing through each other. Neighbouring crowns overlap by more than 0.2 in 10 places in Case 0 and 15 in Case 1. The authors' reference crowns of the same teeth: none.
3. **43–44 in Case 0 is mainly wrong tooth position, not bracket placement.** On the reference crowns the wire goes from 1.12 inside tooth 44 to 0.15, and both ligatures come clear.
4. **The bite is the weakest part of both models.** The photographs fix its height only to about 0.8 units, and no permitted record holds the bite in 3D. Whether opposing teeth really touch cannot be decided from this model.
5. **Case 0 has a records question.** Its two side photographs fit neither patient's reference crowns. Its other three photographs, and all five of Case 1, fit the right patient.

## Boards

1. `v1-03-board1-both-cases.jpg`: **start here.** Both cases at normal distance, teeth numbered.
2. `v1-03-board2-photo-outlines.jpg`: the photographs' tooth outlines against the model.
3. `v1-03-board3-sections.jpg`: cuts through 43/44, 21/31 and 27/37, fitted beside reference.
4. `v1-03-board4-bite-raisers.jpg`: the pads on 36 and 46.

## What can be relied on

| Feature | Rely on it? |
| --- | --- |
| Which tooth is which, left and right, which patient | Yes |
| General arch form and tooth order | Yes, for illustration |
| One crown's position and turn | Roughly. Typically 0.7 units out, up to 1.0 in Case 0 and 1.8 in Case 1; 43 and 44 in Case 0 about 21° turned |
| Contact or overlap between neighbouring teeth | No |
| Contact between upper and lower teeth, overbite depth, side-to-side bite height | No |
| Brackets and tubes on the tooth as drawn | Yes, they follow the approved rule exactly |
| Millimetres | No. Scale is not established |

"Out" means against the authors' reference crowns after matching each whole arch.

## The records

| Record | Used for | Limits |
| --- | --- | --- |
| Saved demonstration fits, `demo-tag=0.h5` and `demo-tag=1.h5` | The source of both prepared cases | Published by the authors (MIT, commit `4754279`). Our copies are byte-identical |
| The authors' own exported meshes of those fits | Independent check of our export | |
| Reference crowns, 28 per case | Tooth shape and same-arch position | Each arch has its own origin, so **they hold no bite** |
| Tooth outlines published with the five photographs | Photo comparison | Some teeth are not outlined in side and front views |
| The photographs | **Not opened** | Viewing them here would send them to an external service |

**Our own five-photo refits are separate and were not used.** The original refit files were not found on this computer. Their recorded hashes differ from the saved demonstration fits, so they cannot have been swapped in.

## Findings

Depths are how far one closed surface lies inside another in the model. That is not proof of clinical contact.

### 1. Processing from saved fit to viewer: no error found

- **Measured.** File hashes match. All 28 crowns per case lie on their own fitted tooth and match no other tooth better. They equal the authors' own export to four decimals. The live viewer matches the files within 0.000001, and its attachments match the poses used here within 0.00001. Landmark frames rebuilt from the fit equal the published ones exactly.
- **Controls.** The check rejects the pose applied zero times or twice, a mirrored model and the other patient's file.
- **Confidence: high.**
- **Next action:** none for the model. See test gaps.

### 2. Case 0, 43–44

One shared problem with one main cause.

| Inside crown 44 | As fitted | Lower arch moved as one | Reference 43 only | Reference 44 only | Reference 43 and 44 |
| --- | --- | --- | --- | --- | --- |
| Crown 43 | 0.82 | 0.82 | 0.33 | 0.40 | clear |
| Archwire | 1.12 | 1.12 | 0.22 | 0.81 | 0.15 |
| Elastic / steel ligature on 43 | 0.51 / 0.24 | same | clear | 0.71 / 0.43 | clear |
| Chain round 43 / chain 43–44 | 0.55 / 0.89 | same | clear / 0.04 | 0.75 / 1.27 | clear / 0.31 |
| Spring 43–44 | 1.46 | 1.46 | 0.56 | 1.16 | 0.47 |
| Class III elastic 16–43 | blocked by 44 | blocked by 44 | clear path | blocked | blocked |

- **Observed.** These are the .016 wire figures. With .019 × .025 the wire is 1.17 inside. Withheld parts were built offline with the product's code. The availability rules were not touched.
- **Persists when the lower arch moves as a whole:** everything in the table, so neither the bite nor the bite raisers can cause or cure it.
- **Earliest cause: the fitted position of 43 and 44 (stage A).** They are the two most turned teeth in the case, about 21° each. In the fit's own terms, tooth position alone gives 0.68 of the 0.82 overlap and tooth shape alone 0.37; the average starting arch already has 0.21.
- **Not bracket placement.** Both brackets follow the landmarks to 0.00°. Of 60 trial changes to one bracket, up to 15° or 1 unit, none cleared the wire. The best left 0.52 inside.
- **What remains on reference crowns** (wire 0.15, chain 0.31, spring 0.47, elastic blocked) may be real crowding or a side effect of carrying the brackets across. This review cannot separate them.
- **Case 1:** crowns overlap by 0.25, but the wire clears 44 by 0.69 and every part fits.
- **Confidence:** high that it starts before any appliance; high that position is the main driver; low on the true remaining clearance.
- **Rely on:** the warnings are right about this model. They do not show that the patient cannot wear a spring, chain or elastic there.
- **Next action:** keep the warnings. Do not adjust brackets or wire to hide them.

### 3. Case 0, 21/31 overlap in the original bite

- **Measured.** 1.51 as fitted, 0.04 with reference crowns in the same bite. Changing how the reference is placed gives anything from a 0.75 gap to 0.50 inside. Replacing only 21 leaves 1.21, only 31 leaves 0.53.
- **Earliest cause: crown position and size (stage A).** Lower central incisors sit 0.7 to 0.9 too far forward and are about 8% too large. Upper ones sit 0.4 to 0.5 too far back. This explains at least about 1.0 of the 1.51.
- **Why the photographs cannot settle the rest.** The model's own lower incisor edges are at most 3% visible in every photograph that shows both arches. The upper teeth hide them.
- **Confidence:** high that most of it is not real; the true contact is unknown.
- **Rely on:** Case 0 looks like a deep bite from the front. Not the overlap depth.
- **Next action:** a scan or bite registration of the closed bite, if one is permitted.

### 4. Case 1, 27/37 overlap while the counter reads zero

- **Measured.** 0.96 as fitted, 0.07 with reference crowns, 0.70 gap to 0.55 inside across placements.
- **The counter is correct but narrow.** It counts brackets and tubes against opposing teeth, and there are none. The Bite panel does list the 12 overlapping pairs, including 27/37, without their depth.
- **Earliest cause: crown position (stage A), with bite uncertainty (stage B).** 27 is the worst-placed tooth in either case, 1.8 units out. Second molars are used only in the two chewing-surface photographs, so nothing ever compared how 27 meets 37.
- **Confidence:** high that the photographs do not support this contact; low on the true relation.
- **Rely on:** nothing about second-molar contact in either case. The same limit covers 17/47: 0.77 in Case 0 and 0.65 in Case 1.
- **Next action:** say in the viewer that second-molar contact is not supported by the photographs.

### 5. The bite as a whole

- **Measured.** Moving the lower arch 0.8 up or down, then letting everything else readjust, changes the photo match by at most 0.5 pixels a view. The best bite for the reference crowns puts the lower molars 0.6 to 1.0 units higher than published on at least one side.
- **Earliest cause: stage B.** Three outline photographs do not hold enough depth information.
- **Confidence:** high that it is uncertain by about 0.8 units at the molars. The direction of the error is not established.

### 6. Case 0, pad on 36 taller than on 46

- **Measured.** Up to 4.26 units thick against 2.22. Case 1: 3.83 against 3.79. V1-01 recorded 4.0 and 2.1 by its own measure.
- **Earliest cause: the registered bite (stage B).** The closed bite already leaves 36 just touching and 46 overlapping its upper tooth by 0.48. With reference crowns on both arches the difference stays (3.93 against 1.90), so crown shape is not the reason. Rolling the lower arch by 0.8 at each side, within the bite's uncertainty, brings them to 3.47 and 3.01.
- **The pad rule works as designed.** It fills whatever space it is given.
- **Confidence:** high on the cause in the model; whether the patient's bite is tilted is unknown.
- **Rely on:** the pads as illustration only, never their heights or the difference between sides.
- **Next action:** none in the pad code.

### 7. Case 0, bracket 45 to tooth 15 with raisers

| Assumed axis, 2° opening | Clearance |
| --- | --- |
| As the preview: 1.8 arch depths behind, 0.85 above | **+0.47** |
| 1.2 / 1.44 / 2.16 / 2.4 depths behind | −0.37 / −0.04 / +0.99 / +1.34 |
| 0.4 to 1.3 depths above | +0.40 to +0.64 |
| Tilted or turned 3° sideways | +0.41 to +0.53 |
| Opening 1.5° / 2.5° | −0.09 / +1.06 |

- **It depends on how far back the assumed axis is.** Its height and tilt hardly matter. Bite uncertainty of about 0.8 is also larger than the whole margin.
- **Case 1:** 45 is more than 1.5 clear throughout.
- **Confidence:** high in the sensitivity. The real axis is unknown.
- **Rely on:** raisers open space here in the illustration. Do not read it as a promise that 45 will clear.
- **Next action:** call 45/15 borderline when bite results are shown.

### 8. Case 0's two side photographs

- **Measured.** Each patient's reference crowns were aimed at each photograph's outlines. The number is the average miss in pixels, best of three starts.

| Photograph | Case 0: own crowns / other patient's | Case 1: own crowns / other patient's |
| --- | --- | --- |
| Upper | 2.3 / 6.3 | 2.5 / 6.6 |
| Lower | 2.0 / 8.9 | 2.2 / 8.1 |
| Front | 2.8 / 5.0 | 3.1 / 5.3 |
| Left side | **6.4 / 9.2** | 3.1 / 6.6 |
| Right side | **8.7 / 6.3** | 2.3 / 5.9 |

- **Tested, and did not fix it:** other starting positions, swapped or mirrored sides, and a stretched image. None brought either photograph near the 2 to 3 pixels of the others.
- **Still possible:** photographs from another date or person, strong lens or mirror distortion, or faulty outlines.
- **Why it matters.** The fit had to compromise between photographs that do not agree. That probably contributes to findings 2 and 3, but proving it needs a refit without the side photographs.
- **Confidence: moderate.** The misfit is large and repeats from every start, but these two photographs have only four or five complete upper outlines each. The reason is unknown.
- **Next action:** Ammar compares Case 0's side photographs with its front photograph, on a local computer.

### 9. Similar overlaps the viewer never reports

- **Case 0:** 13/14 1.32, 24/25 1.24, 34/35 0.90, 11/21 0.76, 31/41 0.75. Three of these are deeper than 43/44 but no wire happens to run through them.
- **Case 1:** 15/16 0.61, 44/45 0.59, 31/41 0.52, 21/22 0.49, and 11 more above 0.2.
- **The product compares upper with lower crowns only.** It never compares neighbours.

## Recommended corrections, not implemented

Smallest first. Each needs founder approval.

1. **Report overlapping neighbours** in the Bite panel as a property of the model. Test: 43/44 is listed in Case 0, and two crowns that only touch are not.
2. **Mark which contacts the photographs support.** Test: every pair with a second molar reads "not supported by the photographs".
3. **Make skipped tests visible** in continuous integration. Test: a run without the fit files reports what was skipped.
4. **Tighten the wrong-patient check.** Test: each tooth of the other patient's file is rejected, not only the file as a whole.

Correcting the teeth means refitting with a rule against overlap. That belongs to V1-07 and should wait for finding 8.

## Existing tests: what they do and do not prove

- The two tests that check the real cases **skip without a message in continuous integration**, because the fit files are not in the repository. They ran here.
- The per-tooth limit of 0.5 units accepts 8 to 9 of 28 teeth from the **wrong** patient. The whole-file check still rejects it.
- "Lower pose applied once" is tested only on made-up points. The real-case version is one of the two that skip.
- The viewer placement test checks source text and hashes, not geometry. The live comparison here fills that gap once, not permanently.

## Checks

| Check | Result |
| --- | --- |
| New offline checks, regenerated from a clean start | 75 runs, all completed. Every provenance check and control passed |
| `validate:v1`, `tsc -b`, production build | Pass. The build ran outside the repository, without its model download step |
| Node suites | 154 of 154 |
| Python contracts | 25 of 25, none skipped here |
| Live viewer, prepared files against what is drawn | Exact in both cases, original and raised |
| Live availability, unchanged behaviour | 71 of 71: Case 0 refusal 51 and comparison 10, everything offered 5 in each case |

- **One run was mine to discard.** I started the refusal check on Case 1, where it reported 36 failures. It expects the choices blocked in Case 0, and nothing is blocked in Case 1. The check meant for both cases then passed.
- **Not run:** the rest of the inherited browser checks, because no product file changed. Speed, touch devices, Safari and Firefox.
- **Not available:** the closed bite in 3D, a measured scale, and the original refit files.
- **Unchanged:** product code, models, landmarks, tests and expected results are identical to the approved viewer `af46d84`.

## Reproduce

`checks/run_all.py` regenerates `measurements/`. It needs two folders outside the repository: the upstream files at the pinned commit (`demo/`, `seg/valid/label/`), and viewer scenes from the V1-02a exporter (`plain` and `raised`). `checks/captures.mjs` and `checks/boards.py` make the boards. The boards contain no photograph.

Reference crowns, outlines and fits: SJTUzhou, five-photo tooth reconstruction, MIT licence.
