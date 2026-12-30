# V1-02a — Power-chain silhouette

Status: **engineering complete · founder visual approval pending.** Branch `claude/v1-02a-power-chain-silhouette`, from `10c71ac` (V1-01, approved). Implementation `1fc2d6a` and `11448dd`.

Illustration only · unverified reconstruction · uncalibrated model units · clinician review required.

## Answer

1. **The chain now reads as one moulded ribbon at normal distance.** A rim shows all round each bracket. It opens into broad shoulders and narrows to a flat waist, on both arches and in both cases.
2. **11–21 is where the change is largest.** It was a cord about 5 units wide between two rings. It is now a ribbon that leaves each bracket at about three quarters of the rim's height and is 9.8 wide at the waist. (A bracket is 26.4 of these units tall.)
3. **The seat has not moved.** The rim sits in the same undercut behind the wings. The bracket face, slot and hooks stay open.
4. **Nothing else was reshaped.** Teeth, gums, brackets, wires, ligatures and pads match V1-01 byte for byte. Springs and elastics keep their own shapes, but fit themselves to the wider chain.
5. **Case 0's known problems remain, and the wider chain goes slightly deeper into them.** See Trade-offs.

## Review the boards

1. `v1-02a-board1-normal-front.jpg`: **start here.** Both cases and arches, before and after, same camera and zoom.
2. `v1-02a-board2-close.jpg`: 11–21, 41–31 and the lower incisors.
3. `v1-02a-board3-oblique-side.jpg`: oblique 12, side, from the gum side, and rectangular wires.
4. `v1-02a-board4-long-spans.jpg`: 15–25 and 45–35, with both ends.
5. `v1-02a-board5-combined-both-bites.jpg`: every appliance applied, in both bites.

The boards are unretouched pictures of the viewer. The target is a concept picture and is kept apart from them: [power-chain-front-founder.webp](../../../docs/references/power-chain-front-founder.webp), upper pink chain.

**For founder approval:** the look of the chain alone.

## Why it looked like rings on a cord

The old loop reached only 1.1 units beyond the wings, so from the front the brackets hid most of it. The connector left from the middle of each ring's side, at less than half the ring's height. Widening that connector in BFP-2 could not change the outline.

| Bracket-local units | V1-01 | V1-02a |
| --- | --- | --- |
| Rim showing above and below the wings (incisors) | 1.1 | 4.0 |
| Ribbon where it leaves the bracket, share of rim height | under half | 71 to 80% |
| Waist width, wide spans such as 11–21 | 5.0 | 9.8 |
| Waist width, 41–31 | 5.0 | 11.0 |
| One closed surface | No: separate rings and connectors, overlapping | Yes |

One set of rules shapes every tooth, arch and case. There are no tooth-specific or case-specific adjustments, and no camera, light or material change.

## Clearances

Measured on scenes exported from the viewer: both cases, round and .019 × .025 wires, both bites, with springs and with Class II and III elastics. Negative means inside.

| | V1-01 | V1-02a |
| --- | --- | --- |
| **Case 1:** parts entered by a chain | None | None |
| **Case 0:** chain inside a bracket or wire | None | None |
| Case 0, both bites: lower chain inside crown 44 | −0.67 | −0.89 |
| Case 0, original bite: deepest upper crown (15) | −0.99 | −1.13 |
| Case 0, original bite: lower chain and crown 23 | Clear | −0.08 |
| Case 0, bite-raiser preview: upper crowns entered | None | None |
| Closest a chain comes to its own bracket (bracket units) | 0.08 | 0.10 |

**Elastic routes.** Every elastic that was drawn before still is. Case 0 16–43 still has no clear path, as before. The tightest gap between a chain and an elastic is now 0.004, in Case 0 with Class III and rectangular wires; it was 0.016.

## Trade-offs and limits

- **Case 0, original bite.** The lower chain already ran inside the upper crowns with its brackets. The wider ribbon goes up to 0.2 deeper and now also enters crown 23 slightly, by 0.08. In the bite-raiser preview it clears every upper crown.
- **Case 0, 43–44.** The wire itself runs through crown 44 (1.11, unchanged), so the chain does too, in both bites. The lower spring beside it was already inside that crown and is now 0.02 to 0.03 deeper.
- **Springs next to a chain are 3 to 6% shorter,** because they end against the wider rim. Their clearance from the chain is about the same (0.08 to 0.18) and none is lost.
- **At a free end, the side of the rim is slimmer where the wire turns sharply forward,** so that it stays clear of the wire. This shows at 43 in Case 0.
- **Case 1's right Class II elastic overlaps the hook on 46 by 0.042,** exactly as in V1-01.
- The shape follows a concept picture, not a measured product.

## Corrected during review

- Folded faces on the hidden side of the first versions, found by measurement and not visible in the pictures.
- A small jump in shape when a tooth moved slightly, found by the existing viewer suite.
- Two light contacts with the wire near 43 in Case 0, found in the exported scenes. The suite now checks both.

## Speed

Dragging a tooth with every appliance applied runs at about the same speed. Frame rates were between 10% lower and 5% higher than V1-01, depending on the tooth.

| Frames per second, V1-01 → V1-02a | 12 | 41 | 14 | 46 |
| --- | --- | --- | --- | --- |
| Case 0 | 30 → 29 | 23 → 21 | 30 → 30 | 36 → 36 |
| Case 1 | 29 → 27 | 24 → 25 | 31 → 31 | 34 → 36 |

- One frame in twenty takes longer than 67 to 167 ms, depending on the tooth, in both versions.
- Building a full 15–25 chain for the first time takes 52 ms instead of 34 ms. Edits reuse most of it: 8 ms instead of 6 ms.
- Another program kept about 3 of the computer's 8 cores busy during these runs, so compare the two versions only with each other.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, production build | Pass (existing notice about large chunks remains). The build's download step was not run; nothing here uses it |
| Node suites | **141 of 141**: the earlier 138, plus 3 new |
| Python contracts | **25 of 25** |
| Inherited browser checks, both cases | **836 of 836**, after repeating three runs |
| V1-01 bite and window-size checks | **488 of 488** |
| New browser checks | **64 of 64** |

**Repeats.** Three inherited runs (elastic re-planning in each case, and the smoke test) stopped at once because they were started without a server address. They passed when repeated. The first version of the new browser check reported 8 failures because it wrongly expected springs to stay identical byte for byte. It was corrected and run again in full. Drag timing was repeated after a fault in the timing script.

The inherited browser checks ran on `1fc2d6a`. `11448dd` removes one unused field, and its geometry is identical bit for bit.

**Changed expectations** in `scripts/test-power-chains.mjs`, all following from the new shape:

- A linked run must be **one** closed surface. It used to be separate overlapping parts.
- The old rule capped the rim's height to keep it off the hook. The rim now passes behind the hook, so its distance to the real hook is checked instead.
- New checks cover the visible rim, the open bracket face, the narrowing from shoulder to waist, and clearance from the wire at ribbons and free ends.
- In Case 0's lower chain, 2 of about 62,600 faces still turn the wrong way, both on the hidden side near 41–31. One is a sliver too small to count, and the check allows the other and no more. V1-01 had 197 to 253 in each chain.

**Not compared:** the V1-01 check that the whole scene matches its predecessor byte for byte cannot pass, because the chain changed on purpose. The new checks compare everything except the chain.

## Reproduce

Scripts are in `checks/`, results in `measurements/` and `verification/`. They run against two dev servers, `10c71ac` and this branch, placed together with the check folders of V1-01, BFP-1 and D6K, which hold the shared harness.
