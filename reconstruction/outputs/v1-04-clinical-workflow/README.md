# V1-04: Clinical workflow corrections

Status: **engineering complete · founder and manager review pending.** Branch `claude/v1-04-clinical-workflow`, from `fefa04f`. All records, accounts and AI answers used here are synthetic or mocked. The previous report is kept as [history](README-v1-04b-historical.md), with its `v1-04b` boards.

## Answer

1. **A save can no longer say "Saved" while storage holds something else.** The manager's race is reproduced on `fefa04f` and gone here.
2. **"Improve my smile." is still there and editable on new cases.** Until the clinician approves the diagnosis, the AI is told it is a suggested draft, not the patient's own words.
3. **Without patient 3D, 3D Setup is a review of the five photographs.** Nothing promises a fit, an approval or Mechanics. The prepared examples stay out of the public build.
4. **Routine notes are off the working screens** and on the Clinical disclaimer and Privacy pages, one step from Settings.
5. **While the bite moves, no count is shown.** The button says "opening…" or "closing…" until the arch arrives.
6. **Tooth 37 is not a frame defect.** Its facial direction is 30.8° from its neighbour, inside the 35° limit. The 65° came from a reference that does not suit second molars.

No appliance, crown, clinical frame, bite calculation, availability limit or backend function changed.

## Boards

1. `v1-04c-board1-saving.jpg`: **start here.** Every save state, on desktop and phone.
2. `v1-04c-board2-interface.jpg`: diagnosis, plan and 3D Setup before and after.
3. `v1-04c-board3-bite.jpg`: the bite at rest, on its way and raised.
4. `v1-04c-board4-tooth-37.jpg`: the direction drawn on the model.
5. `v1-04c-board5-screen-sizes.jpg`: tablet and phone.

**For founder approval:** the shorter screens, the wording moved to the Clinical disclaimer and Privacy pages, and the "opening…" state.

## 1. Saving

Each write was held back on purpose, and the value in the mocked database was compared with the screen.

| Situation | `fefa04f` | Now |
| --- | --- | --- |
| A saved, B being written, back to A | Says Saved, storage holds **B** | Storage holds A |
| A, then B (slow), then C | B can land last | One write at a time, C is last |
| A failed save, then back to the old value | Not written again | Written again |
| Sign out just after typing | Last edit lost | Saved first. If that fails, the clinician is asked |
| Another account signs in on the same tab | First account's case stays open and is **sent as the second account** | Case closed, nothing sent |
| Typing while another case is loading | Edit can be lost | Saved before the case changes |

- The states are Unsaved changes, Saving…, Saved, Save failed with Try again, Offline, and Offline · not saved.
- A write is now limited to the signed-in account's own case. If no case was stored, it counts as failed.
- **Remaining limit.** A write that gets no answer within 30 seconds counts as failed. The server could still store it later, after a newer one. Closing that gap needs a version check in the backend, which was out of scope.

## 2. Draft record

- A stored case without a chief complaint now shows an empty field. Before, it was shown the suggestion, which could then be saved as if it had been entered.
- Stored values are never rewritten, and an edited entry is sent exactly as written.
- There is no case export, and no summary quotes the chief complaint.

## 3. No patient 3D

- The photo review, going back to the records and forward again, and replacing a photograph all work. Mechanics stays closed and says why.
- A case never requests a prepared example file. The public build has no link to the examples, and their address opens no viewer. The model files themselves are still part of the public download folder, as before.
- The Patients list no longer says "3D setup approved". It says "Plan approved".

## 4. Interface

- **Kept beside the action:** what is sent for AI review, that images are not saved, missing requirements, errors with recovery, "Patient 3D unavailable", "The bite as reconstructed, unverified", "Check the bite against the records" and the model credit.
- **Moved to the Clinical disclaimer:** no force, wear or outcome implied, nominal sizes, what a step means, how the bite preview turns, and findings of the model rather than the patient.
- **Also corrected:** the retry button was 14 pixels high, and "Save failed" was cut off on a phone.

## 5. Tooth directions

Case 1, tooth 37, lingual – facial, compared with estimates that never read the clinical frames:

| Reference | Difference |
| --- | --- |
| Neighbour 36 | **30.8°** |
| Bend of the arch carried on to 37 | 32.6° |
| Tooth 47, mirrored | 32.2° |
| Shape of the crown itself | 32.1° |
| Line from the middle of the arch (the old check) | 65.5° |
| Reversed direction | 149.2° |

- **Why the old check misled.** At the end of the arch, a line from its middle points backwards rather than towards the cheek. Tooth 17 in Case 0 is within 2.5° of its neighbours and still 54° from that line.
- **Most of the 30.8° is lean.** The direction tilts 29.6° out of the horizontal.
- **All teeth.** 54 of 56 facial directions are offered. The largest difference from the neighbours is 34.3°, tooth 47 in Case 1. Every reversed direction is at least 145.7° off and fails.
- **Reported separately, not changed.** Tooth 47 in Case 1 is close to the limit, and two of its four estimates are over it (36.1° and 40.4°). It stays offered because the limit is set against the neighbouring crown. In Case 0, teeth 37 (36.6°) and 47 (42.5°) stay withheld because their frames lean steeply.

**The three missing spring checks** in Case 0 now run and pass. The spring at 13–14 is blocked by 14 single steps of tooth 14, and the position is identical on each run.

## 6. Checks

On the final source.

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, production build | Pass |
| Node suites | **196 of 196**, 19 of them new, none skipped |
| Python contracts | **25 of 25** |
| Delayed writes | **52 of 52**. The same script gives 10 failures on `fefa04f` |
| `/app`: gates, leaving, account, recovery, keyboard, draft record, photo review, wording | **162 of 162** |
| `/app`: every screen at seven sizes, 360 to 1920 pixels wide | **441 of 441** |
| Public build | **14 of 14** |
| Bite animation: both directions, rapid input, reduced motion | **88 of 88** |
| Transitions and pair inspection: both cases, mouse, touch, reduced motion | **256 of 256** |
| Every offered direction, all 28 teeth in both cases | **2,043 of 2,043** |
| Blocked spring, Case 0 | **7 of 7** |
| Other viewer interaction | **248 of 248** |
| Failed loads, Case 0 | **26 of 26**. Case 1 is part of the next row |
| Inherited viewer checks, both cases | **1,552 of 1,552** in 75 runs |

**Not clean the first time.** Each cause is listed in `corrections/verification/summary.txt`.

- Three viewer runs looked for wording or timing that this assignment replaced. The checks now assert the new behaviour.
- One wording check read the page before a section had loaded. It now waits.
- Four timing runs failed beside other browsers on a busy computer. They passed on repeat without any change.
- One run was started by mistake: Case 0's obstruction checks on Case 1, where they cannot pass. It is not counted.

## Not tested

Real phones and tablets, Safari, Firefox, the real Supabase service and use by a clinician. Small windows were tested in Chrome with touch emulation.

## Carried forward

- Photographs are never saved, and a reopened case needs its approvals again. Existing behaviour.
- The home page still says "patient's own dentition". It was left alone because landing-page work was excluded.

## Reproduce

Scripts, measurements and logs are in `corrections/`. They need a dev server of `fefa04f` and one of this branch, and the harness named in the [previous report](README-v1-04b-historical.md#reproduce). Files of the same name in `corrections/checks/` replace the older ones.
