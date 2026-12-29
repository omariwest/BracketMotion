# V1-01 — Bite raisers and reversible bite opening

Status: **engineering complete · manager and founder review pending.** Branch `claude/v1-01-bite-raisers`, from `61cbd2e` (BFP-3, approved). Implementation `2ff7ed7` and `f504748`.

Illustration only · unverified reconstruction · uncalibrated model units · clinician review required.

## Answer

1. **The clinician can switch between Original bite and Bite-raiser preview** at the same camera and zoom. The viewer always starts in the original.
2. **Case 0 improves.** Seven lower brackets and tubes and five stretches of lower wire are inside upper teeth in the original. In the preview none are.
3. **Two Case 0 problems remain, as expected.** The lower wire still runs 1.11 units deep through crown 44 (43–44), and the 16–43 elastic still has no clear path. Both lie within the lower arch, so opening the bite cannot change them.
4. **Case 1 has no such contact in either bite.** Only its crowns overlap in the original.
5. **Returning to the original is exact.** Every mesh matches BFP-3 byte for byte, also with every appliance applied and after teeth are moved.

## Review the boards

1. `v1-01-board1-case0-original-vs-preview.jpg`: front, right and left, same camera.
2. `v1-01-board2-pad-seats.jpg`: all four pads close up.
3. `v1-01-board3-case1.jpg`: Case 1.
4. `v1-01-board4-restored-and-unresolved.jpg`: the restored original, 45 against 15, and 43–44.
5. `v1-01-board5-elastics-and-full-load.jpg`: every appliance applied, and the elastic status.
6. `v1-01-board6-controls.jpg`: desktop, tablet and phone.

**For founder approval:** the look of the composite (Boards 1 and 2), the 2° illustration, and the wording of the Bite panel (Board 6).

## Before and after

Measured on the scenes the viewer draws, by a method separate from the viewer's own check. Negative means inside.

| Case 0 | Original | Preview |
| --- | --- | --- |
| Bracket 45 to 15 | −1.31 | **+0.47** |
| Bracket 31 to 21 | −1.07 | +1.39 |
| Tube 47 to 17 | −0.97 | +0.54 |
| Bracket 41 to 11 | −0.95 | +1.59 |
| Bracket 42 to 12 | −0.94 | +1.74 |
| Bracket 44 to 14 | −0.24 | +0.98 |
| Bracket 32 to 21 | −0.12 | +2.82 |
| Lower wire to 15 (deepest of five) | −0.64 | +1.54 |
| Deepest crown overlap (31 and 21) | −1.51 | +0.85 |
| Closest pair of opposing crowns | −1.51 | +0.72 (47 and 17) |
| **Lower wire through 44 (43–44)** | **−1.11** | **−1.11** |

| Case 1 | Original | Preview |
| --- | --- | --- |
| Closest bracket or tube to an opposing crown | +0.04 | +1.24 |
| Closest lower wire to an opposing crown | +1.00 | +2.20 |
| Deepest crown overlap (37 and 27) | −0.96 | +0.59 |

| Pad | Rests on | Gap at the contact | Rim sunk into enamel | Tallest above enamel |
| --- | --- | --- | --- | --- |
| Case 0, 46 | 16 | 0.011 | 0.07 to 0.13 | 2.1 |
| Case 0, 36 | 26 | 0.017 | 0.08 to 0.13 | 4.0 |
| Case 1, 46 | 16, 15 | 0.008, 0.023 | 0.06 to 0.13 | 3.5 |
| Case 1, 36 | 26 | 0.014 | 0.08 to 0.13 | 3.6 |

No pad enters an opposing crown. Every pad is at least 1.2 from the neighbouring crowns and 1.4 from the nearest metal.

## Design choices

**Lower first molars, both sides.** 90 to 94% of each chewing surface has an upper tooth over it. An anterior palatal pad does not work here: in Case 1 the lower incisors pass clear of the upper ones, and in Case 0 most of the palatal surfaces slope 38 to 53° there, with gaps of 1.2 to 2.9 to fill. Lower second molars are tipped 31 to 43°.

**How the pad is shaped.** It is computed from the molar's own enamel and the upper cusps above it, by the same rules in both cases. If a believable pad cannot be made, for example after a tooth is moved, neither pad nor opening is shown and the panel gives the reason.

**How the jaw opens.** The whole lower arch, with its gums and appliances, turns 2° as one body. The axis sits behind and above it by average jaw proportions, because the joints are not in the model. The lower front teeth drop about 2.7 units in Case 0 and 2.5 in Case 1. Real opening also involves sliding, which is not shown.

**The amount is fixed, not calculated.** It is the same 2° for every case. I had already seen that contacts in Case 0 end between 1.5° and 1.75° when I settled on it. So the preview shows what an opening of this size does. It does not find the height a patient needs.

**Editing.** Teeth move in the original bite only. In the preview the handles are off, and a button returns to the original with the same tooth selected. After an edit, contacts are checked again and new pads are made.

**Elastics** are planned again for the bite on show, around the displayed hooks, teeth, appliances and pads.

## Corrected during review

- The first pads were star-shaped or covered nearly the whole tooth. They were reshaped.
- Elastics were being planned against tooth positions one frame old, so 16–43 wrongly appeared after returning to the original. Fixed and covered by a check.
- On a phone or tablet, the open panel changed height with the bite and moved the model. It now keeps one size.

## Speed

Production builds, one laptop with integrated graphics. Another program was using about two of its eight logical cores throughout.

| | Brackets and wires | Every appliance |
| --- | --- | --- |
| Longest pause on switching the bite | 17 ms | about 100 ms (150 ms at worst) |
| Turning the model, either bite | 60 fps | 60 fps |

Dragging a tooth with every appliance applied is as in BFP-3: 26 to 32 fps, against 26 to 32. It still stutters. The viewer is ready in 1.1 to 1.3 s on a first visit in both builds. The viewer's code grows by 8 kB compressed.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | Pass (existing notice about large chunks remains) |
| Node suites | **138 of 138**: the earlier 125, plus 13 new |
| Python contracts | **25 of 25** |
| Inherited browser checks, both cases | **836 of 836**, after four repeats |
| New browser checks | **436 of 436** |

**Repeats.** Two elastic-replanning runs stopped because the setup needs a server address, as in BFP-3. One run lost its connection to the test server. The smoke check showed the known 868-pixel text difference on `/app` once, then 0 twice.

**Changed contracts.** Four existing source checks quoted lines that V1-01 changed: two in `validate-v1.mjs` and two in the elastics suite. They now quote the new lines. The behaviour they guard is the same.

## Limits

- **45 against 15 is borderline.** With the assumed axis a fifth nearer, 45 touches 15 again by 0.03 to 0.05. Every other contact stays clear when the axis moves a fifth in any direction tested.
- **The bite itself is unverified.** The overlapping crowns suggest a reconstruction error, which belongs to V1-03.
- **The panel lists brackets, tubes and wires only.** Ligatures and chains are not listed. In Case 0 some are also inside upper teeth in the original, and all measured clear in the preview. Listing them could be considered in V1-02.
- The viewer's depths run up to 0.12 shallower than the figures above, because it samples fewer points. Contacts under 0.02 are not listed.
- The pad on 36 is tall, up to 4.0 units, because the molar is tipped and sits low.
- The Bite button adds a toolbar row on phone and tablet. The toolbar layout belongs to V1-04.
- Touch was tested with Chrome's emulation, not on a real device. Safari and Firefox were not tested.

Evidence: `measurements/`, `verification/`. Reproduce with `checks/`, placed together with the D6K, BFP-1, BFP-2 and BFP-3 check folders they build on.
