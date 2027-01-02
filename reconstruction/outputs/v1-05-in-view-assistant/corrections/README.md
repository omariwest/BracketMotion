# V1-05 correction: approval and misread requests

Status: **correction complete · founder review pending.** Branch `claude/v1-05-in-view-assistant`, from `3498c77`. Code: `824a5c2`. Prepared examples and synthetic requests only. Local commits, nothing pushed, merged or deployed.

## Answer

1. **A question no longer approves.** All five reported phrases now leave the preview open and what is applied unchanged. Only a plain instruction such as "approve" or "yes, do it", or the button, applies a preview.
2. **All six wrong actions in set G are fixed.** None of its 73 turns acts wrongly now.
3. **On fresh wording: 126 of 132 right first time**, 2 wrong and no wrong approval. The delivered version, on the same requests, gets 108 right, 11 wrong and 8 wrongly approved.
4. **One more fault was found and fixed.** A tooth picked by hand just as a request began could be overlooked, and an answer about the old tooth then arrived about a second later.

Layout, geometry, fit rules, the matcher and the knowledge library are unchanged. No service or model was added.

## Boards

1. `v1-05-correction-board1-approval.jpg`: **start here.** "Is it approved?", before and now.
2. `v1-05-correction-board2-readings.jpg`: four of the six wrong readings in set G, before and now.

## 1. Approval

**Cause.** Any sentence with "approve", "yes" or "apply" in it counted as approval, unless a few listed words stood beside it. The browser confirmed the effect: with a chain 12–22 applied, each of the five phrases replaced it with the previewed 13–23.

**Now.** The rule is reversed. The whole request has to be assent, what is being approved, and courtesy. Anything else leaves the preview open and says: *Nothing is applied yet. Press Approve or type "approve".*

| Said over an open preview | Before | Now |
| --- | --- | --- |
| Is it approved? · How do I approve this? · Can I approve? · Yes or no? · Maybe yes | Applied | Still open |
| I'm not sure · yes, when the wire is off · approve? | Applied | Still open |
| Can I undo this? · How do I cancel | Preview withdrawn | One button offers it |
| Approve · yes please · looks good, apply it | Applied | Applied |
| Decline · no thanks · cancel · undo | Withdrawn | Withdrawn |

- **"Yes" answers what was said last.** If another question is open, or something else was discussed since, "yes" does not approve. "Approve" still does.
- **"Yes, hide the gums"** hides the gums and approves nothing.
- **A preview asked for and approved in one sentence** is shown first and waits.
- **The preview has to be current.** If the selected tooth, a tooth position or an applied appliance has changed since, it is withdrawn and nothing is applied.

## 2. The six wrong actions in set G

| Said | Before | Now |
| --- | --- | --- |
| Would a chain from 43 to 33 clear the teeth | Hid the lower chain | Explains that chain from the check |
| The patient is 13 | Went to tooth 13 | Nothing moves |
| Compare it with 23 | Compared the bites | Shows both teeth |
| Show me 43 with the brackets off | Lost 43 | Does both |
| Tell me about the problem at 14 | Only went there | Explains the current finding |
| I'd like to see a power chain | Tried to show one | Asks from which tooth to which |

These are general rules, not a list of sentences. Ages, times, dates and room numbers are not teeth. "Clear" is read as removing, passing without contact, or a colour, by what surrounds it.

## 3. Understanding

Expected outcomes were written before each first run. Set H was run once, and the rules were then improved from it. Set I was written after that and run once. **Set I is the figure to use.**

| Set | Version | Turns | Right first time | After one tap | Asked or declined | Acted wrongly | Approved wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G, regression | Delivered | 73 | 57 | 3 | 7 | 6 | 0 |
| | Corrected | 73 | 65 | 3 | 5 | 0 | 0 |
| H, first run | Delivered | 140 | 104 | 0 | 13 | 15 | 8 |
| | Corrected | 140 | 130 | 0 | 6 | 4 | 0 |
| **I, fresh** | Delivered | 132 | 108 | 0 | 5 | 11 | 8 |
| | **Corrected** | **132** | **126** | **1** | **3** | **2** | **0** |

- **Of the 64 turns in I that clearly ask for an action,** 60 were right, against 54 before. The other 68 are questions, doubts and remarks, where 66 were right against 54.
- **Still wrong in I:** "too close, go back out" closed the assistant and undid the last change. "Both back" brought back one of two hidden parts. Both affect only the view.
- **Still not understood in I:** "no gums", "I'd prefer it without the archwire", "what can you actually do". "Looking for the upper right lateral" needs one tap.
- **Older sets:** A to F now read 674 of 683 with no wrong action, against 675 with one. That one was "approve" with no preview open, which now says there is none. "Hmm not sure" now gets the approval message instead of "not understood". Neither changes anything in the viewer.
- **Do not read this as clinician performance.** The same engineer wrote the rules and the requests, many of them around the reported faults, and several accept more than one outcome. Real wording will score lower.

After I was run, one ordering fault was mended and one message shortened. Neither changes any reading in A to I.

## 4. Checks

| Check | Result |
| --- | --- |
| Validator, TypeScript, public and gated builds | Pass |
| Node suites | 246 of 246, none skipped. 32 are for the assistant, 10 of them new |
| Python contracts | 25 of 25 |
| Approval in the browser, both cases | 310 of 310 |
| The set G requests and their neighbours, both cases | 64 of 64 |
| Teeth picked by hand at 56 moments, both cases | 56 of 56 |
| The original demonstrations, both cases | 285 of 285 after two repeats, explained below |
| Seven screen sizes and settings | 247 of 247, and 62 of 62 for the new answer |
| Gated build: conversation, offline, nothing sent | 64 of 64 |
| Inherited viewer checks | 1,552 of 1,552 in 75 runs, no repeats |
| Public build | No assistant file or text and no prepared case. Its page check: 14 of 14 |

**The checks can fail.** On the delivered version, the 10 new assistant tests all fail, 21 of 52 approval checks fail in Case 0, and 39 of 64 set G checks fail. Picks in the first frames of a request went wrong in 5 of 28.

**Repeats and test faults**

- **Keyboard, Case 0:** 2 of 12 failed once. This older check did not wait for the preview, so its Escape cancelled it. 12 of 12 on both repeats.
- **Picking a tooth during a check, Case 1:** failed once. This older check can pick after the answer has arrived. 9 of 9 on both repeats. The new check times the pick exactly.
- **Two expectations in my own new checks** were wrong on their first run and were corrected. Changing the case without leaving the page keeps what was applied, as it did before. A real change of case clears it.
- **One existing assistant test changed.** It described an open preview that had never been spoken of. It now uses the state the viewer really has. What it expects is the same.

**Speed is unchanged.** On the gated build an answer takes 31 to 37 ms at first and about 32 ms after that. One that reads the checks and moves the camera takes up to 0.7 s. The assistant's file grew from 111 kB to 120 kB, about 51 kB compressed. No other file in the gated build changed size.

## 5. Limits

- English only, and unusual wording can still be misread, as above.
- Tablet and phone were emulated in Chrome. No real device, screen reader or other browser was tried.
- On a phone held sideways, the new answer covers about a fifth of the model area and can hide the end of the chain. Upright it covers about a quarter to a third, below the teeth.
- "Can I undo this?" shows "Decline the preview" above the usual Decline button. It is clear, but doubled.
- Two prepared cases, whose true bite is unverified. No clinician has used it.

## 6. For founder review

1. Is *Nothing is applied yet. Press Approve or type "approve"* the right answer to a question about approval?
2. Is it right that "yes" stops approving once something else has been discussed?
3. Can you type ten requests in your own words? That is still the first real measure.

## Files

| Changed | For |
| --- | --- |
| `src/assistantLanguage.ts` | Approval, doubt, ages, comparing teeth, two-part requests |
| `src/assistantWords.ts` | The senses of "clear", and words for findings |
| `src/ViewerAssistant.tsx` | Approving only a current preview, and teeth picked by hand |
| `scripts/assistant-reader.mjs`, `scripts/test-assistant.mjs` | Regression tests |

## Reproduce

```
npm run validate:v1
npm run test:assistant
node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/v1-05-in-view-assistant/corrections/tests/understanding.mjs
```

Every request with its expected and actual reading is in `held-out/results/corrected.csv`. The first runs of H and I, for both versions, are in `held-out/results/first-runs.txt`. The original sets, expected outcomes and evidence are untouched. The browser checks in `tests/browser/` run from one folder together with `../tests/browser/` and the inherited checks.
