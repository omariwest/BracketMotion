# V1-05 follow-up: approval after a change of subject, and going back to a view

Status: **both problems corrected · founder review pending.** Branch `claude/v1-05-in-view-assistant`, from `790d67f`. Code: `55d98fc`. Prepared examples and synthetic requests only. Local commits, nothing pushed, merged or deployed.

## Answer

1. **"Yes" and "do it" no longer approve after another appliance has been discussed.** The preview stays open and nothing applied changes. "Approve" and the Approve button still apply it.
2. **Going back to a view no longer undoes an approval.** All four reported phrases move only the camera. Undo still works.
3. **The message is now true when something is already applied:** *This preview is still awaiting approval. Press Approve or type "approve".*
4. **A third fault was found and fixed.** After a question was asked during a preview and the preview was then approved, Undo could leave the replacement in place.

Both problems were reproduced in the published version, in both prepared cases, before being compared with the correction. Layout, geometry, fit rules and the matcher are unchanged.

**Start with `v1-05-follow-up-board.jpg`:** both problems, before and now.

## 1. Approval after a change of subject

**Cause.** The assistant checked only that the last subject was *an* appliance, not that it was the one being previewed. Asking about the 16–43 elastic therefore left "yes" able to approve the 13–23 chain.

**Now.** "Yes", "do it" and "apply it" count only if the last exchange was about exactly what is previewed. An appliance named in the approval must also be the one previewed.

Chain 12–22 is applied and chain 13–23 is being previewed:

| Said | Before | Now |
| --- | --- | --- |
| Why is 16–43 blocked? → yes, do it, apply it, ok go ahead | Applied | Still waiting |
| Another chain, a spring, or elastics in general → yes | Applied | Still waiting |
| A question about one tooth → yes | Still waiting | Still waiting |
| Any of these → approve, approve the chain, or the button | Applied | Applied |
| A question about the previewed appliance itself → yes | Applied | Applied |
| Approve the elastic, while a chain is previewed | Not applied | Not applied |

The same holds with a spring or an elastic on preview.

## 2. Going back to a view

**Cause.** "Back", "return" and "previous" were always read as undo, whatever followed them.

**Now.** If a request to go back names a view or the camera, it moves the view and undoes nothing.

| Said after approving 13–23 | Before | Now |
| --- | --- | --- |
| zoom back out · return to front view · go back to front | Approval undone | That view. The chain stays |
| previous view · back to the previous angle · undo the zoom | Approval undone | The earlier view. The chain stays |
| go back to the left side · return to the upper view | Approval undone, wrong view | That view. The chain stays |
| undo · put it back · undo that please | Undone | Undone |
| go back, and nothing more | Approval undone | Asks, with an Undo button |

"Go back" alone can mean either. If it would remove an approved appliance, the assistant says so and offers Undo. Otherwise it acts as before.

## 3. The Undo fault

With 12–22 applied: preview 13–23, ask about something else, approve, then undo. The published version kept all six brackets of 13–23. It now returns to the four of 12–22.

## 4. Understanding

Set J has 102 new turns about these two problems. Its expected outcomes were written first. It was run once, and the language code was not changed afterwards.

| Set J, first run | Right | Asked or declined | Acted wrongly | Approved wrongly |
| --- | --- | --- | --- | --- |
| Published (`790d67f`) | 71 | 8 | 18 | 5 |
| **Now** | **99** | **2** | **1** | **0** |

- **The one wrong action:** "does this one touch anything" lists the findings instead of explaining the previewed chain. The published version does the same. It changes nothing applied.
- **Two refusals:** "yes, go ahead" just after that misreading, and "ok then yes". Both ask for "approve".

**The earlier 1,028 turns:** 1,002 are right, against 1,003 before, and none approves wrongly. Three readings changed:

| Said | Before | Now | |
| --- | --- | --- | --- |
| too close, go back out | Undid a change and closed | Zooms out | Better |
| return to the earlier view | Undo | Previous view | Follows this assignment. Set D expected undo, and that expectation is left as it was, so it counts as an error |
| yes do it please, after a word it did not understand | Applied | Still waiting | Stricter: one more step |

The same engineer wrote the rules and the requests. Real wording will score lower.

## 5. Checks

| Check | Result |
| --- | --- |
| Validator, TypeScript, public and gated builds | Pass |
| Node suites | 252 of 252, none skipped. 38 are for the assistant, 6 of them new |
| Python contracts | 25 of 25 |
| **Both problems in the browser, both cases** | **298 of 298** |
| Approval checks from the first correction | 310 of 310 |
| Set G requests in the browser | 64 of 64 |
| Teeth picked by hand during a request | 56 of 56 |
| Original demonstrations | 283 of 285, explained below |
| Seven screen sizes and settings, and the answer at six sizes | 247 of 247, and 62 of 62 |
| Gated build: conversation, offline, nothing sent | 64 of 64 |
| Inherited viewer checks | 632 of 632 in 23 runs, chosen as explained below |
| Public build | No assistant file or text, and no prepared case |

- **The new checks can fail.** On the published version the same checks fail on the reported phrases in both cases. Some of its runs stop early because the preview has already gone.
- **The two failures** are one older keyboard check in Case 0. It sometimes presses Tab and Escape before the preview is ready, which cancels the request. Of two plain repeats, one passed 12 of 12 and one failed the same way. A copy that waits for the preview passed 12 of 12 four times. The original check is unchanged.
- **One existing assistant test changed,** only to expect the new message.
- **The inherited set was not repeated in full.** The viewer itself gained one line, which lets the assistant use the existing Back. The 23 runs most relevant to that were repeated. All 75 passed in the previous correction.

**Speed is unchanged.** Measured in turn with the published build, both answer in about 40 ms at first and 32 ms after that. Answers that read the checks and move the camera take about 0.63 s in the middle, and up to 0.9 s here against 1.1 s before. The assistant's file grew from 120 kB to 124 kB.

## 6. Limits

- "Go back" alone, straight after an approval, takes one more press to undo.
- After any change of subject, "yes" is not enough, even if you still meant the preview. The message says what to type.
- "Previous view" returns the camera only. A selected tooth stays selected, as with the viewer's Back button.
- English only. Tablet and phone were emulated in Chrome.
- Two prepared cases, whose true bite is unverified. No clinician has used it.

## Reproduce

```
npm run validate:v1
npm run test:assistant
node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/v1-05-in-view-assistant/corrections/tests/understanding.mjs
```

- `results/all-sets.csv`: every request in A to J, with its expected and actual reading.
- `results/set-j-first-run.txt`: the first run of J, and the published version on the same requests.
- `../held-out/requests-j.json`: set J. `../tests/browser/follow-up.mjs`: the new browser check.

The earlier report, sets, expected outcomes and evidence are unchanged.
