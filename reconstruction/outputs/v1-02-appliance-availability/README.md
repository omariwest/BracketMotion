# V1-02: Appliance availability

Status: **engineering complete · founder approval pending.** Branch `claude/v1-02-appliance-availability`, from `098f66e` (V1-02a approved). Implementation `7e30704`.

Illustration only · unverified reconstruction · uncalibrated model units · clinician review required.

## Answer

1. **The viewer now says what can be shown, what needs a look, and what cannot be shown.** Unavailable choices are greyed out and cannot be applied by mouse, keyboard or touch. The reason and an **Inspect** button stay within reach.
2. **In Case 0, everything blocked comes from tooth 44.** Spring 43–44, any lower chain that includes 43 or crosses 43–44, and the right Class III elastic 16–43 are unavailable in both bites. Everything beside them stays available. In Case 1 no tooth blocks anything; only stretches already used by an applied chain or spring are greyed out.
3. **Opposing contact alone never blocks.** It asks for a review and offers the other bite to compare.
4. **Nothing chosen is lost.** A choice that becomes blocked is kept but not drawn, and returns by itself once it fits. If it was removed or replaced meanwhile, it stays that way.
5. **The Bite button counts attachment conflicts:** Case 0 original 7, Case 0 with raisers 0, Case 1 original 0.
6. **No appliance shape changed.** Everything compared with V1-02a is identical, to the last bit.

## Review the boards

1. `v1-02-board1-blocked-and-inspect.jpg`: **start here.** Case 0, blocked options and Inspect.
2. `v1-02-board2-both-bites.jpg`: a review and a blocked choice, each in both bites.
3. `v1-02-board3-recovery.jpg`: usable, blocked, usable again, and removed while hidden.
4. `v1-02-board4-case1-available.jpg`: the same appliances in Case 1.
5. `v1-02-board5-small-windows.jpg`: tablet, phone and phone on its side.

Every state and message is listed in [state-reason-matrix.md](state-reason-matrix.md).

**For founder approval:** the three states and their wording, Inspect, and the first point under Trade-offs.

## How it decides

- **Springs and chains** are built exactly as they would be drawn and compared with the crowns, using the crown shapes from the bite check. Each stretch between two brackets is checked once, and a chain takes the answers of all its stretches.
- **Elastics** keep their existing route planner. When a path is blocked, the viewer names a tooth only if leaving that tooth out gives a clear path.
- **No tooth number, case, wire size or material is listed as forbidden.** The same checks run on every tooth. No AI or server is involved.
- **Answers are for the teeth as they stand now.** After an edit they are checked again, and nothing new can be applied until the answer is current.

| Depth inside a crown of the same arch | Result |
| --- | --- |
| Up to 0.02 | Ignored: sampling noise, as in the bite check |
| 0.02 to 0.1 | Review |
| More than 0.1 | Unavailable |

In the prepared cases nothing comes near these limits. Every part is at least 0.2 clear or more than 0.5 inside, for all six wire sizes. The borderline results are tested on made-up positions instead.

| Case 0, model units inside | Crown 44, both bites | Opposing crowns, original bite | Result |
| --- | --- | --- | --- |
| Spring 43–44 | 1.41 to 1.47 | Not needed | Unavailable |
| Chain between 43 and 44 | 0.80 to 0.91 | Not needed | Unavailable |
| Chain round 43 alone | 0.55 to 0.58 | Not needed | Unavailable |
| Spring 42–43 | Clear | Meets 12 | Review |
| Spring 44–45 | Clear | Meets 14 | Review |
| Chain 44–45 | Clear | Meets 14 and 15 | Review |
| Archwire 43–44 | 1.11 to 1.17 | None | Always drawn, flagged |

With raisers, no spring, chain or wire meets an opposing crown.

## Trade-offs and limits

- **Case 0 loses the lower chain 43–33 it could draw before.** The chain's rim round 43 already enters crown 44. The nearest front chain is 42–33. The approved V1-02a boards still show the old one.
- **On a 1280-pixel window with ligatures, a chain and a spring applied, the toolbar takes a second row** where V1-02a fitted in one. The longer wording, "attachment conflicts", is 59 pixels wider. It belongs with the toolbar work in V1-04.
- **A blocked spring or chain returns after a short check, not instantly:** 250 ms after the teeth come to rest, plus the check. This took 1.0 to 1.3 s on a fully busy computer.
- **A hidden choice still holds its place.** While spring 43–44 is kept but not shown, a chain over that stretch is refused. The message says so and tells the clinician to remove it.
- **The ligature on 43 in Case 0 already sits about 0.5 inside crown 44.** Ligature rules were to stay as they are, so it is still drawn.
- **Available means it can be drawn.** It says nothing about whether the choice suits the patient. The Case 0 crowns still need the V1-03 reconstruction review.
- Touch was tested in Chrome's phone and tablet modes, not on real devices. Safari and Firefox were not tested.

## Corrected during review

- On a phone held sideways, Move and Rotate covered the open panel, and the panel ran 10 pixels off the screen. V1-02a did this too, but Inspect made it common.
- Inspect first made the Bite panel scroll on a phone. It now sits beside its finding.

## Speed

Production builds, V1-02a → V1-02. Another program used about 3 of the computer's 8 logical processors throughout, so compare the two versions only with each other.

| Fully loaded drag, frames per second | 12 | 41 | 14 | 46 |
| --- | --- | --- | --- | --- |
| Case 0 | 25 → 26 | 21 → 22 | 29 → 28 | 32 → 31 |
| Case 1 | 25 → 25 | 21 → 22 | 27 → 27 | 32 → 32 |

| | V1-02a | V1-02 |
| --- | --- | --- |
| First visit, ready to use (Case 0 / Case 1) | 1.37 / 1.18 s | 1.44 / 1.17 s |
| Repeat visit | 0.86 / 0.83 s | 0.89 / 0.86 s |
| Longest pause when switching bite, everything applied | 117 ms | 117 ms |
| Longest pause when opening Elastics | 333 ms | 300 ms |
| Viewer download, compressed | 70.3 kB | 74.8 kB |

After opening a control, every choice on the lower arch is answered in about 0.2 s for springs, 0.4 s for chains and 0.8 s for elastics. At rest, nothing is recalculated.

For Case 0, both versions were timed with chain 42–33 and spring 44–45, because the earlier test set is now blocked.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, production build | Pass. The build's download step was not run; nothing here uses it |
| Node suites | **154 of 154**: the earlier 141, plus 13 new |
| Python contracts | **25 of 25** |
| Inherited browser checks, both cases | **841 of 841**, after repeats |
| V1-01 bite and window sizes | **554 of 554**, after repeats |
| BFP-3 status and controls | **151 of 151** |
| V1-02a live chain checks | **75 of 75**, after repeats. Includes every mesh against V1-02a, in both bites and after edits |
| New browser checks | **170 of 170**, after repeats |

**Repeats.** Nothing failed on its last run. What was repeated, and why:

- **Found a fault in this work, now fixed:** the phone Bite panel had to scroll in Case 0.
- **Faults in the checks:** four of the new parts tested the wrong thing or did not reset the scene. Several inherited checks still expected the old Case 0 choices or read the panel while it said "checking".
- **Setup:** two elastic re-planning runs were started without a server address, and the smoke test lost its connection once.
- **Not explained:** one Case 1 camera check failed once while four browsers ran together. It passed on all three repeats.

Most of the inherited set ran just before the last small layout edits. `verification/browser-checks.txt` marks which runs were on the final source.

**Changed expectations.** Each follows from the new behaviour:

- Case 0 checks that used the lower chains 43–33 and 45–35 or the spring 43–44 now use 42–33, 42–35 and 44–45. The old ones are tested as refused, then as usable once 44 is moved aside.
- Right Class III in Case 0 can no longer be chosen, so the elastic chosen before it stays.
- Checks wait for "checking" to finish before applying or comparing. After a reset they wait for a hidden spring to return, then compare it exactly.
- "Contacts" became "attachment conflicts". A review note may differ between bites.
- Two validator rules quoted code in the wire control that now carries Inspect. They were widened for that, and new rules were added for V1-02.

**Not run:** the V1-01 whole-scene comparison with its predecessor. The V1-02a live checks compare every mesh instead.

## Reproduce

Scripts are in `checks/`, results in `measurements/` and `verification/`. They need two dev servers, `098f66e` and this branch, and the shared harness in the check folders of V1-02a, V1-01, BFP-3 and D6K. Files of the same name here replace the older ones.
