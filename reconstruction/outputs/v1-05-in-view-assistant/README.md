# V1-05: In-view assistant

Status: **engineering complete · founder review pending.** Branch `claude/v1-05-in-view-assistant`, from `9422af7` plus the handoff commit `25d446d`. Code: `110ac0a`, then the correction `4d1fabb`. Prepared examples and synthetic requests only. No Gemini, Groq or other service is called.

## Answer

1. **The clinician can type to the prepared viewer and it acts.** One small Ask button opens a one-line entry. The answer stands beside the tooth it is about and goes away when dismissed.
2. **It explains from the viewer's own checks.** "Why is 16–43 blocked?" names tooth 44 in Case 0, and says that nothing is in the way in Case 1.
3. **Nothing is applied without Approve.** A preview can be approved, declined and undone. "Put it back" returns the camera, selection, bite and layers exactly.
4. **It understands about four in five requests worded in a way it has never seen** (57 of 73, and 3 more after one tap). It did nothing for 7 and acted wrongly on 6. All six changed only what was in view, and "put it back" reverses them.
5. **No AI model ships.** all-MiniLM-L6-v2 was built and tested. It gained one request in 88 for about 38 MB more to download.

Tooth geometry, appliance geometry, fit rules and clinical logic are unchanged.

## Boards

1. `v1-05-board1-ask-and-put-back.jpg`: **start here.** Hide a chain, look at 13, put it back.
2. `v1-05-board2-why.jpg`: the same question in both cases, and both bites.
3. `v1-05-board3-previews.jpg`: clear, to look at first, blocked, approved.
4. `v1-05-board4-questions-and-limits.jpg`: when it asks and when it declines.
5. `v1-05-board5-screen-sizes.jpg`: desktop, tablet and phone.

A 34-second recording of the transitions is kept outside Git, as Case 0 footage has been so far: `BracketMotion-Review-Media/v1-05-in-view-assistant/`.

## 1. What it can do

| Ask for | What happens |
| --- | --- |
| A tooth, a view, the whole model | The camera moves there. It can be interrupted |
| Hide or show gums, brackets, wires, ligatures, chain, spring, elastics | For one arch or side where the part allows it. Hiding never removes an appliance |
| The other bite, or both compared | Attachment conflicts are counted in each bite. An obstruction is reported separately |
| Why something is blocked, or what was found at a tooth | The current result, with the camera at the site |
| A power chain, coil spring or interarch elastic | A preview, marked "Preview, not applied", with Approve and Decline |
| Put it back, undo everything | Only what the assistant changed. Anything the clinician changed since stays, and it says so |

- **It asks one short question** when a tooth, side, class or span is missing or contradictory.
- **It declines** treatment questions, loops and other appliances, moving teeth, records, and choices that belong to a settings panel.
- **An answer is marked out of date** when the model changes, with "Check again". A preview is withdrawn when another tooth is selected, a tooth is moved or an applied appliance changes.
- **Changing the case** ends every check and preview, and nothing from the old case can be put back over the new one.

## 2. Understanding

A request becomes one of 14 typed operations, or nothing. The text itself is never run, stored or sent.

Seven sets of requests were written and each was run once before anything was changed because of it. After a set had been run, the rules were corrected for what it showed, and the next set was written fresh.

| Set | Turns | Right first time | After one tap | Nothing done | Acted wrongly |
| --- | --- | --- | --- | --- | --- |
| A | 171 | 167 | | 4 | |
| B, harder on purpose | 119 | 74 | | 45 not right, not divided further | |
| C | 128 | 108 | | 20 not right, not divided further | |
| D | 78 | 56 | 2 | 14 | 6 |
| E | 88 | 59 | 3 | 15 | 11 |
| F | 99 | 85 | 1 | 6 | 7 |
| **G, the delivered version** | **73** | **57** | **3** | **7** | **6** |

- **G is the figure to use.** How requests are read has not changed since it was run. The delivered version now reads A to F almost completely (675 of 683), but it was corrected on those, so that says little.
- **The six wrong ones in G:** "show me 43 with the brackets off" hid the brackets without going to 43. "Would a chain from 43 to 33 clear the teeth" was read as clearing the chain away. "Tell me about the problem at 14" and "the patient is 13" went to that tooth. "I'd like to see a power chain" tried to show one instead of asking which. "Compare it with 23" compared the bites.
- **The same engineer wrote the rules and the requests.** Real clinicians will word things differently, so expect a lower figure until they have tried it.

Every request with its expected and actual reading is in `held-out/results/delivered.csv`. First runs are in `held-out/results/first-runs.txt`.

## 3. Model decision

The rules read a request first. Where they cannot place it, a small matcher may offer one button, "Did you mean this?". It never acts by itself.

| Second opinion, on set E | Right | After one tap | Wrong suggestion | Download |
| --- | --- | --- | --- | --- |
| None | 59 of 88 | 0 | 0 | 0 |
| **Word and letter matcher, shipped** | 59 | 3 | 0 | **26 kB** |
| all-MiniLM-L6-v2 | 60 | 2 | 2 | about 38 MB with its runtime |

- **In fairness to the model:** on its own at naming the kind of request (sets C and D together) it did better than the matcher, 131 of 144 against 119. That advantage did not survive in the finished assistant, where the rules already handle most of what it knows.
- It ran locally in ONNX Runtime Web: 1.1 to 1.6 s to start, a median of 13.5 to 20 ms per request. The tokenizer matched the reference on all 579 texts. The licence is Apache-2.0. Nothing of it is in the repository or in a build.

## 4. Checks

| Check | Result |
| --- | --- |
| Validator, TypeScript, public and gated builds | Pass |
| Node suites | 236 of 236, 22 of them new |
| Python contracts | 25 of 25 |
| The required demonstrations, both cases | 285 checks in 22 runs, all met. One run needed a repeat, explained below |
| Eight screen sizes and settings, keyboard and reduced motion | 340 of 340. Tablet and phone emulated |
| Gated build: conversation, offline, nothing sent | 50 of 50 |
| Inherited viewer checks | 1,551 passes in 75 runs, and one failure from a missing wait in the test |
| Inherited V1-04 workspace, app and site checks | Pass after the retries below |

**Found and corrected**

- Buttons were too small for touch.
- On phones a line crossed the tooth number.
- Cancel did not put back what the request had already changed.
- During a comparison the previous answer briefly said "The model has changed since this was answered". It now says "Checking…" beside the tooth.
- The first answer slid in from the corner, so a quick press on Cancel could miss. It now appears in place.

The last two were found while recording and are in the second code commit. After it, everything about the assistant was run again, and four inherited runs (141 of 141). The full inherited set was not repeated, because only the assistant's own file and its styles changed.

**Retries and test faults**

- The Case 1 bite check read the comparison before it was ready. This is the wait already recorded at the V1-04 approval. With the wait added it passes, 46 of 46.
- Closing the assistant during a check failed once in the demonstrations. The press had landed after the answer. Pressed 48 times at different moments, it restored the bite all 24 times during the check and kept the comparison all 24 times after the answer.
- The site checks timed out when run all at once. Run in parts, they pass: public 786 of 786, gated 761 of 764 with the film and install parts passing on repeat.
- The app checks needed an emulated installed window, since `/app` now opens installation first. Then 122 of 122.

**Already there:** the page loads its typeface from Google Fonts. That is assigned to V1-08. Nothing is sent when a question is asked.

## 5. Measurements

Chrome on one laptop, 1366 × 768, production builds. "Before" is `9422af7`. All figures are automated. None is clinician feedback. Full figures are in `measurements.txt`.

| | Before | Now |
| --- | --- | --- |
| Page opens, bite counted, Case 0 | 3.59 s | 3.57 s |
| Page opens, bite counted, Case 1 | 3.24 s | 3.24 s |
| Dragging a tooth with everything applied, six drags | 26 to 33 fps | 27 to 32 fps |
| Longest pause in those drags | 200 ms | 200 ms |
| Downloaded with the prepared viewer | 12.26 MB | 12.38 MB, about 50 kB more when compressed |

- **Answers.** 44 to 48 ms for the first and 32 ms after that. An answer that reads the checks and moves the camera takes 0.1 to 0.9 s.
- **Offline.** It answers without a connection. If its file cannot load, the rest of the viewer works as before.
- **Bubble size.** It covers 2 to 4% of the model area on desktop and tablet, and 11 to 25% on phones.

**Asking against pressing.** Both ways ended in the same state in all four tasks and both cases, with no errors.

| Task, Case 0 | By hand | By asking |
| --- | --- | --- |
| See both bites and return | 2 presses, 1.2 s | 3 presses and 13 characters, 1.5 s |
| Why 16–43 is blocked, at the tooth | 2 presses, 1.0 s | 2 presses and 20 characters, 0.9 s |
| Purple upper chain 13 to 23, applied | 6 presses, 1.0 s | 3 presses and 36 characters, 0.7 s |
| Look at 13 without gums and wire, then back | 8 presses, 3.6 s | 3 presses and 46 characters, 2.9 s |

The times are the computer's only. A person also reads and types, so **asking is not shown to be faster.** Its advantage is fewer controls to find. For a single step, the buttons are quicker.

## 6. Limits

- English only. Unusual wording can be misread, as the table above shows.
- It knows only what this viewer already checks. That something can be drawn does not mean it is indicated.
- Two prepared cases. Their true bite remains unverified.
- On a phone held sideways there is little free space, and the answer can touch the end of the appliance it describes.
- Tablet and phone were emulated in Chrome. No real device, screen reader or other browser was tried.
- It is in development and the gated build only. The public build does not contain it.
- No clinician has used it yet.

## 7. For founder review

1. Is the small Ask button at the top right of the model the right place, and is "Ask" the right word?
2. Is the answer beside the tooth short enough, and is "Preview, not applied" clear enough before Approve?
3. Should a preview keep the camera on the whole span, as now, or stay where the clinician was looking?
4. Is it right that it declines "which elastic should I use" with one sentence and no list of options?
5. Can you type ten requests in your own words, without looking at the examples? Those would be the first real measure of its understanding.

## Reproduce

```
npm run validate:v1
npm run test:assistant
node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/v1-05-in-view-assistant/tests/understanding.mjs
```

The matcher is learned by `scripts/train-assistant-guess.mjs`, and the suite fails if its file is not what the examples give. The browser checks are in `tests/browser/`. They run from one folder together with the inherited checks in `v1-04-clinical-workflow/corrections/checks/`. The comparison with MiniLM is in `tests/model/` and needs its files downloaded again.
