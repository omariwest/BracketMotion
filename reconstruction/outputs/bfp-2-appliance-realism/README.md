# BFP-2 — Appliance realism and seating

Status: **engineering complete · manager and founder review pending.** Branch `claude/bfp-2-appliance-realism`, from `080f25d` (BFP-1). Implementation `48bbce2` and `369f78a` (a speed-up with bit-identical geometry).

Photo-guided approximation · clinician review required. Distances are uncalibrated model units. "Local" means a bracket's own units (1 local is 0.08 to 0.12 model units).

## Answer

1. **Power chains now read as one moulded band**, at normal distance and close up. The narrow tube and the visible joint at each loop are gone.
2. **Interarch elastics are broader, flatter and softer.** The two runs start close at the canine and open toward the molar. Every route available in BFP-1 is still available, and Case 0 Class III 16–43 is still withheld with its explanation.
3. **Steel ends are trimmed slightly shorter** and no longer touch the enamel of 21. **O-ties were rechecked and left alone.**

No new contact between appliances and teeth, brackets or wire was introduced. Two existing ones are about 0.01 deeper (see Compromises).

## Review the boards

1. `bfp2-board1-chains-normal-view.jpg` (**primary**): chains at normal distance, both cases.
2. `bfp2-board2-chains-close.jpg`: 11–21, tooth 12 oblique, a tight span, and .019 × .025 SS.
3. `bfp2-board3-elastics.jpg`: elastics at normal distance, along the route, and at 13, 46 and 36.
4. `bfp2-board4-steel-ties-combined.jpg`: steel ends, O-ties at 43 and 45, everything applied together.

All are captures of the real viewer with identical cameras, teeth, bite, colours and lighting.

## What changed

| Appliance | BFP-1 | BFP-2 |
| --- | --- | --- |
| Chain between brackets | Widened over a fixed short length, then a uniform tube | Wraps the loop's leg and narrows over its whole half of the span, so the span decides the taper |
| Chain thickness | Nearly constant | Thins evenly from the loop to the middle |
| Elastic section along the runs | 2.10 wide, 1.56 thick (local), oval | 2.80 wide, 1.16 thick, flat with soft edges |
| Elastic section at a hook | the same | 2.14 wide, 1.52 thick: gathered, with the same cross-sectional area |
| Spacing of the two runs (half) | 1.6 throughout | 1.7 at the canine, rising to 2.2 at the molar |
| Elastic finish | Roughness 0.42 | Roughness 0.55, a gentler highlight; colour unchanged |
| Steel ends | 2.8 straight, 0.8 tail (wire radii) | 2.4 straight, 0.2 tail; same twist, bend and tuck angle |

One rule applies to every tooth in both cases. There are no tooth- or case-specific values and no rendering tricks. Loop seats, hooks, archwire path, assets, landmarks, poses and bite are unchanged.

**One measuring error was corrected.** The elastic's fit check treated a round wire beside the band as closer than it is, by an amount that grows as the band gets flatter. Left as it was, it would have wrongly withheld two Class III routes in Case 1. It now measures the true distance.

## Contacts against BFP-1

Measured on scenes exported from the live viewer, with .016 NiTi throughout and .019 × .025 SS for chains, O-ties and Class II elastics. Contacts of 0.004 or less are not counted.

| Appliance | Case 0 contacts | Case 1 contacts | Notes |
| --- | --- | --- | --- |
| Chains | 12 → 12 | 0 → 0 | All 12 are the known Case 0 overlaps |
| Elastics | 5 → 5 | 6 → 6 | Each is the elastic against its own molar hook |
| Steel | 8 → **7** | 0 → 0 | 21: 0.004 inside → 0.070 clear (Case 0); 0.018 → 0.087 clear (Case 1) |
| O-ties | 16 → 16 | 0 → 0 | Identical |

- **Elastic against itself:** never touches. The smallest gap with everything applied is 0.023 (Case 1 13–46).
- **Tipping:** all 84 tested 12° tips and rotations of the end teeth keep their elastic.
- **O-ties at Case 1 43 and 45:** after the BFP-1 wire correction the ties sit snug and even around the wire. No reproducible fault, so no change.
- **Coils:** code unchanged. All 90 live conflict checks between chains, springs and ligatures pass.

Evidence: `measurements/contacts-bfp1-vs-bfp2.txt`, `measurements/elastic-clearances.txt`.

## Compromises and unresolved items

- **Return at Case 1 tooth 46.** The elastic presses 0.042 into its own curved hook; it was 0.031. A looser seat reduced this but lost Class III routes when an end tooth was tipped, so availability was kept. The inner run still curves visibly as it comes out from under the tube wing.
- **Case 0 43–44.** The wider chain band runs 0.67 inside crown 44; it was 0.66. The wire itself runs through that crown. This is the known reconstruction conflict and was not hidden with an offset.
- **Steel ends still look alike** from tooth to tooth. The local geometry gave no reason for more variety, and arbitrary variation was excluded.
- Other Case 0 deep-bite overlaps are unchanged.

## Checks

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | Pass (existing notice about large chunks remains) |
| Seven Node suites | **119 of 119** (115 baseline + 4 new) |
| Live browser checks, both cases | **836 of 836**, after one repeat (below) |
| Python contracts | 22 of 23: the same documented Windows line-ending failure as BFP-1 |
| Dragging a tooth with every appliance applied | 26–32 fps against 26–35 in BFP-1, with the same median frame time (17 ms) |

**Repeat.** In the first full run the `/app` page differed from BFP-1 by 868 pixels. It was identical on repeat, and BFP-1 compared with itself was identical twice. BFP-2 changes nothing on that page. The cause was not found.

**New tests.** Chain band narrows and thins steadily, with a waist on every span; elastic is flat along the runs, gathered at the hooks and opens toward the molar; a round wire beside the band is not counted as contact; every steel end stands off its own tooth. All four fail on the BFP-1 source.

**Changed expectations.**

- Chain: the band now starts on the bracket side of the loop's leg, inside the leg, rather than on its centre plane.
- Elastic: the test follows the section at each station, and the width limit went from 0.30 to 0.33 for the broader band.
- Steel: a shorter end holds fewer turns, so the minimum went from 1.25 to 1.1. The length limit became stricter (9.6 to 9 wire radii).

Evidence: `verification/`. Reproduce with `checks/`, together with the BFP-1 and D6K check folders they build on.
