# V1-04: Clinical workflow

> **Historical, kept as written.** It describes `fad1d5d`. The current report is [README.md](README.md).

Status: **engineering complete · founder and manager review pending.** Second assignment within V1-04. Branch `claude/v1-04-clinical-workflow`, from `222b369`. Viewer refinements `c15babc`, clinical workflow `fad1d5d`.

Illustration only · photo-guided approximation · uncalibrated model units · clinician review required. All records, accounts and AI answers in this report are synthetic or mocked.

## Answer

1. **Every step shows what is done, what is missing and one next action.** The five steps stay in view with their state. A short "This step" list replaces the status cards.
2. **The model stands in the middle of the free canvas.** At the size of the founder's capture it was 155 pixels off. It is now within 2.
3. **The inspector and the 2° bite preview move smoothly and can be reversed at any moment.** Both end exactly where they did before.
4. **Bite & findings is a list of counts.** Each opens in place to its tooth pairs, and any pair can be seen close and returned from.
5. **No input check or approval was weakened.** Diagnosis still needs all ten images, a draft is never an approval, and the whole route can still be completed by hand without AI.
6. **No crown, appliance, clinical rule, bite calculation, availability limit, account service or stored data format changed.**

## Review the boards

1. `v1-04b-board1-workflow.jpg`: **start here.** The five steps before and after.
2. `v1-04b-board2-patients-and-account.jpg`: Patients, Settings and sign in.
3. `v1-04b-board3-screen-sizes.jpg`: wide desktop, tablet and phone.
4. `v1-04b-board4-centring.jpg`: the measured centre, inspector open and closed.
5. `v1-04b-board5-findings.jpg`: the shorter findings and one pair seen close.
6. `v1-04b-board6-motion.jpg`, with the recording `v1-04b-motion.webm` (19 s).

**For founder approval:** the step list at the left, "This step" at the right, the Patients page without its summary column, and the shorter findings.

## Clinical workflow

| Before | After |
| --- | --- |
| Status in up to three places: a banner, a card at the right and the header | One list for the step, one state for each step |
| Two "Continue" buttons on a page, often greyed out without a reason | One next action. If something is missing, it goes to that field |
| Pressing a closed step opened an earlier one without a reason | It says what the step is waiting for |
| "Local preview", "Local only" | "Not saved · this tab only", "Saving…", "Saved", "Save failed" with "Try again" |
| Opening another case dropped photographs without asking | Asks first. A pending edit is saved before the case is left |
| A signed-out clinician saw a disabled settings form | One line and "Sign in" |

- **Approvals.** Once approved, the button is replaced by "Any later edit withdraws it."
- **3D Setup and Mechanics** always state the boundary and whether the model is generic, a draft or approved. Mechanics is marked "Illustration only".
- **Narrow screens** have the steps above and the next action in one line below. On a phone held sideways the whole model now fits.

**Reading load at 1366 × 768**

| Visible words on the page | Before | After |
| --- | --- | --- |
| Records, complete | 200 | **153** |
| Diagnosis, draft | 245 | 239 |
| Treatment plan, approved | 124 | 111 |
| 3D Setup, draft | 82 | 96 |
| Mechanics | 78 | 91 |
| Patients | 183 | 166 |
| Settings | 73 | 90 |

Records became clearly shorter. **3D Setup, Mechanics and Settings carry 13 to 17 more words,** because the state of all five steps is now always shown. Before, the next action was out of view on the diagnosis draft and after the 3D approval. It is now always in view.

## Viewer refinements

**Centring.** Distance between the middle of the visible model and the middle of the free canvas, inspector open:

| Window | Before, five views | After |
| --- | --- | --- |
| Case 1, 1918 × 829 | 82 to 186 px | **1 to 6 px** |
| Case 0, 1534 × 663 at 125% | 107 to 141 px | **0 to 6 px** |
| Case 0, 2558 × 1105 at 75% | 75 to 192 px | **0 to 11 px** |
| Case 1, 1366 × 768 | 5 to 16 px | **1 to 6 px** |

Margin, scale and the five views are kept. A view the clinician has turned to is never taken back, and Focus and Back stay exact.

**Transitions.** The inspector takes 240 ms and the bite 460 ms, in steps of one screen frame. Movement starts 40 to 90 ms after the press. Quick repeated presses never jump and leave no drift. With reduced motion both change at once.

**Counts while the bite moves** belong to the bite that was chosen, not to a position on the way. For up to half a second the raised counts therefore stand beside a bite that is still opening.

**Findings.** The obstruction at 44 comes first with Inspect. Conflicts, neighbouring overlaps, opposing overlaps and uncertain findings follow as counts. A pair is called "as supplied" only while its teeth are unmoved. Case 0 still goes from seven attachment conflicts to none in the preview, and 16–43 stays blocked with its reason.

## Faults found and corrected

Already there before this assignment:

- "Check your email to confirm it" disappeared after sign-up before it could be read. So did "Profile saved."
- A failed save was not tried again until the next edit.
- Opening another case within a second of typing could lose the last edit.

Introduced here and corrected during the final checks:

- An edit could be saved twice when a case was left at the wrong moment.
- After a sheet opened on a narrow screen, the first bite change shifted the picture by 0.0004 pixels. It now stays exactly still.
- On wide desktops the diagnosis left a third of the page empty.

## Trade-offs and limits

- **Not tested on real phones or tablets, Safari or Firefox,** and no clinician has tried the workflow. Small windows were tested in Chrome with touch emulation.
- **Switching the bite has a slightly longer pause,** typically 117 to 150 ms with everything applied, from 83 to 117 ms.
- **Case 1, tooth 37:** the palatal/lingual – facial direction runs 65° from the arch in this check. The previous version does the same. The earlier evidence tested only some teeth. It needs a decision on whether to withhold that direction, as for the other second molars.
- **A case started without "New patient" is never saved,** even after signing in. The page now says so. This is the existing storage behaviour.
- **Photographs are never saved, and a reopened case needs its approvals again.** Existing behaviour, kept.
- Changing only the patient's label does not withdraw an approval. Existing behaviour, kept.
- New cases still start with "Improve my smile." as the chief complaint. A default can pass for something the patient said. Recommended: start empty.
- In Mechanics, brackets on the generic model can lie over the gums. Fitting to the patient belongs to V1-07.

**Conflict with the future workflow.** 3D Setup needs only the five intraoral photographs, but it opens after the diagnosis, which needs all ten images. The gate was kept.

## Speed

Production builds, `222b369` → this branch, one browser at a time.

| Fully loaded drag, frames per second | 14 | 24 | 46 |
| --- | --- | --- | --- |
| Case 0 | 27 → 28 | 29 → 30 | 30 → 32 |
| Case 1 | 26 → 26 | 28 → 27 | 32 → 33 |

Turning the model runs at 60 frames per second in both. The viewer download is 87.1 kB compressed, from 85.3, and the styles 16.6, from 17.7.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, production builds | Pass. The model download step of `npm run build` was not run |
| Node suites | **177 of 177**: the earlier 169, plus 8 new |
| Python contracts | **25 of 25** |
| `/app`: gates, corrections, leaving, saving, account, recovery, keyboard | **124 of 124**, final source |
| `/app`: every screen at six window sizes | **306 of 306**, final source |
| Transitions and pair inspection, both cases, mouse, touch, reduced motion | **186 of 186**, final source |
| Tooth directions, all 28 teeth in both cases | 1,933 of 1,935. The two are tooth 37 above |
| Other viewer interaction | 141 of 141, final source |
| Inherited browser checks, both cases | **1,551 of 1,551** in 75 runs |
| `/appliance-preview` | Closed in the public build, opens in the research preview build |

**Which source.** Of the 75 inherited runs, 32 used the final source: every layout, loading and window-size check among them. The other 43 used the viewer commit `c15babc`. After it, the viewer changed only in its background colour on `/app` and in rounding the measured panel edges.

**Three inherited checks were not reached in Case 0.** They follow a coil spring that no longer fits. The automated drag took another handle than before, and tooth 14 reached its limit with the spring still fitting. The limit is identical in the previous version, 3.6384 units. The same checks pass in Case 1.

**Repeats.**

- Two checks of `/app` failed under load. One led to the double save above. The other did not wait long enough for a message.
- Two transition runs failed beside other browsers and pass alone.
- Older checks counted a panel that was still sliding out as open. They now ignore it. It can be neither reached nor read while it leaves.

**Changed expectations.** The validator looked for the removed status card and duplicate buttons. It now looks for the step list, the case safeguards, the visible boundary and the generic-model label.

## Reproduce

Scripts are in `checks/`, results in `measurements/` and `verification/`. They need two dev servers, `222b369` and this branch, and the harness in the check folders of V1-04 (viewer workspace), V1-02, V1-01, BFP-3 and D6K. Files of the same name here replace the older ones.
