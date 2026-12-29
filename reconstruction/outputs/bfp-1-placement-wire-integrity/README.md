# BFP-1 — Placement and archwire integrity

Status: **engineering complete · manager review and founder visual approval pending.** Branch `claude/bfp-1-placement-wire-integrity`, from `035b039` (D6K). Case 0 investigated, Case 1 as the control.

Photo-guided approximation · clinician review required. Distances are uncalibrated model units. "Local" means a bracket's own units (1 local is 0.08 to 0.12 model units).

## Answer

Case 0 looks wrong for two separate reasons.

1. **The archwire was drawn wrongly, in both cases.** It was sunk into the slot floors and crossed turned slots at an angle, cutting the metal of 26 to 27 of the 28 brackets and tubes. **Corrected by one general rule: no wire of any size now cuts any bracket or tube in either case.**
2. **Case 0's reconstructed teeth overlap each other, in a deep bite.** Its brackets are placed correctly, but upper crowns occupy the space the lower brackets and wire need. **Not correctable here** without moving teeth, changing the bite or changing the accepted placement. It is unchanged and shown as it is.

No bracket touches another bracket in either case.

**One figure got worse.** In Case 0 the wire between 43 and 44 now runs 1.11 units inside the crown of 44; it was 0.66. The old wire missed part of that crown only by cutting through the metal of both brackets. See section C.

## Review the boards

1. `bfp1-board1-both-cases-normal-view.jpg` (**primary**): both cases at normal distance, before and after.
2. `bfp1-board2-isolated-arches.jpg`: each arch alone.
3. `bfp1-board3-wire-in-slot.jpg`: the correction close up.
4. `bfp1-board4-dependent-appliances.jpg`: springs, chains, ligatures and elastics on the new wire.
5. `bfp1-board5-unresolved-case0.jpg`: what remains in Case 0, beside Case 1.

All are captures of the real viewer at identical cameras, teeth and bite.

## Findings

| Finding | Before | After | Status |
| --- | --- | --- | --- |
| Wire inside bracket and tube metal, both cases, all six sizes | up to 3.32 local; 26–27 of 28 cut | 0; none cut | **Resolved** |
| Case 0 upper wire in crown 27 | 0.10 (.016), 0.19 (.019 × .025) | none | **Resolved** |
| Case 1 springs 21–22, 22–23, and 11–12 with Pearl ties, touching a crown | 0.014, 0.019, 0.007 | clear by at least 0.1 | **Resolved** |
| Case 0 spring 12–13 touching 13 | 0.03 | clear by at least 0.1 | **Resolved** |
| Case 0 lower wire in upper 14 | 0.68 | 0.40 | Improved; deep bite remains |
| Case 0 lower wire in upper 21 and 11 | 0.36, 0.30 | 0.27, 0.28 | Improved; deep bite remains |
| Case 0 spring 44–45 in upper 14 | 0.99 | 0.73 | Improved; deep bite remains |
| Case 0 lower brackets in upper crowns (45, 31, 47, 41, 42, 44, 32) | 1.31 to 0.12 | the same | Infeasible with these teeth |
| Case 0 ligatures and chain modules on those brackets | up to 1.00 | up to 1.00 | About the same (steel tie on 45: 0.88 to 0.91); follows the brackets |
| Case 0 wire 43–44 in crown 44 | 0.66 | **1.11** | **Deeper**; infeasible with these teeth |
| Case 0 lower wire in upper 15 and 12 | 0.30, none | **0.64, 0.09** | **Deeper**; deep bite |
| Case 0 spring, and chain bridge, 43–44 in crown 44 | 0.98, 0.44 | **1.46, 0.66** | **Deeper**; follows the wire |
| Case 0 spring 42–43 in upper 12 | 0.06 | **0.42** | **Deeper**; deep bite, where bracket 42 is already inside 12 |
| Case 0 Class III 16–43 | blocked, explained | the same | Unchanged: 44 covers the hook of 43 |
| Case 0 steel tip at 21 | about 0.004 in enamel | the same | Unchanged: bracket and tie did not move. BFP-2 |

Contacts in the "before" column that D6F to D6K reported were reproduced on the original build first.

## A. Reconstruction and bite: no code defect

- Each model matches its source files. The lower jaw's bite position is applied exactly once and at the right scale. Applying it zero times or twice misses by 2 to 5 units; once fits within 0.18.
- **The overlap is already in the reconstructed teeth, before any appliance is added.** Case 0 opposing crowns overlap by up to 1.51 (21/31), 1.46 (11/41) and 1.33 (12/42), and neighbours 43/44 by 0.82.
- The upper incisors cover 29–54% of the height of the lower incisor crowns in Case 0, against 6–18% in Case 1. A lower incisor bracket stands about 1.3 units proud. Only 0.4 to 0.7 is free in front of 31 and 41.

Evidence: `measurements/reconstruction-and-bite.txt`.

## B. Brackets and tubes: placed correctly

All 56 attachments, including 31, 32, 41, 42, 43, 44 and 45, follow the approved landmark rule.

- Tooth axis and facing direction match the landmarks to 0.0°. Left and right variants, hook sides and scale are correct.
- Pads are seated at their centre. Their rims enter the tooth's own enamel by 0.05 to 0.29 in both cases alike, as the frozen pads meet curved crowns.
- No attachment enters a neighbouring crown. The closest opposing pair is 17/47, 0.14 apart.
- **What the Front view shows is upper crowns in front of, and partly occupying, lower brackets.** It is real contact between brackets and opposing crowns, not between brackets.

No placement was changed. Evidence: `measurements/placement-audit.txt`, `wire-and-attachments.txt`.

## C. Archwire: two defects, both corrected

| Cause | Effect |
| --- | --- |
| **Depth.** The wire's centre, not its back, was put on the slot floor | Half of every wire was inside the bracket. This confirms the D6E finding for standard and canine brackets, and partly for premolars |
| **Path.** The wire was a curve through one point per bracket, free to cross at any angle | It crossed 43 at 30° and 27 at 28° in Case 0, and 43 at 23° in Case 1. This also pierced molar tubes, whose depth was already right |

Each was tested alone. Fixing depth only still left 3.28 local of cut metal, and path only 1.71. Only both together reach zero.

**The correction (`src/archwire.ts`).** The whole section rests on the measured slot floor, or in the centre of the tube, so a larger wire sits further out. The wire runs straight through each slot and makes one smooth bend between brackets. There are no tooth-, case- or size-specific terms. Teeth, bite, landmarks, brackets and tubes are untouched: crowns, gums and attachments are byte-identical before and after. Wire sizes, thickness and finishes are unchanged.

**What to approve visually.** At normal distance the wire now shows gentle bends between brackets, as an engaged wire does on teeth that are not yet level. Before, it looked smoother because it cut across the slots.

**Why 43–44 cannot be solved with the wire.** The slot of 43 opens straight into the crown of 44, about 0.1 units away. The only free path leaves 43 completely, 12.5 local units in front of its slot. In Case 1 the same span is clear. Of 52 spans in the two cases, this is the only one blocked by neighbouring teeth.

Evidence: `measurements/wire-and-attachments.txt`, `slot-anatomy.txt`, `path-feasibility.txt`.

## D. Appliances that follow the wire

Three assumptions did not hold once the wire was seated. Each is fixed generally, without changing any appliance's look.

- **Power chain (`src/powerChains.ts`).** A bridge was offset along the brackets' facing direction, so it could touch the wire where the wire turns sharply. It is now offset square to the wire. All 36 bridges clear it in both cases, with .016 and .019 × .025.
- **Elastics (`src/archwire.ts`, `src/ClinicalViewer.tsx`).** Rectangular wires were treated as thick cylinders, which wrongly blocked the Case 1 right Class III 16–43. Elastics now route around the wire's real section. The clearance limit is unchanged. Every wire size offers the same elastics as D6K, and Case 0 16–43 stays blocked.
- **Elastics over steel ties (`src/ClinicalViewer.tsx`).** The router saw a tie only at its mesh vertices, which stand far apart along a straight steel strand. On the new route, the Case 1 left Class II 23–36 cut the tie on 24 by 0.011. The router now sees the tie's whole surface, and the elastic clears it by 0.009.

Moving a tooth now bends the wire only as far as the next bracket on each side. Before, it could shift one bracket further.

Evidence: `measurements/dependent-appliances.txt`, `verification/elastic-clearances.txt`.

## Verification

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | Pass |
| Gingiva and appliance Node suites | 115 of 115 (D6K: 105) |
| Python reconstruction contracts | 22 of 23. The one failure is the documented Windows line-ending issue, the same as D6K |
| Live browser checks, both cases | 836 pass, 0 fail. Covers combined setups, visibility, editing, undo, reset, arch isolation, random sessions and four screen sizes |

The new Node tests check the wire against the frozen bracket meshes, every tooth and every size in both cases. The validator lines that required the old curve now require the new rule. One browser expectation changed: moving 46 no longer alters the tie on 44.

An unused field was removed after the full browser run. The build, ligature, elastic and smoke checks were then repeated: 183 pass, 0 fail.

Evidence: `verification/`.

## Remaining limitations

- Case 0's deep-bite and 43–44 contacts remain, some deeper as listed.
- At 43–44 in Case 0 the wire bends tightly, with a radius of about 0.84 units.
- Dragging a tooth with every appliance applied is slower than D6K: 27–34 frames per second against 29–37. The new bends need twice as many wire segments.
- Slot contact is drawn, not simulated: no play, friction, force or torque.
- `reconstruction/gingiva/appliance_placement.mjs`, used only to build the archived D6D gums, still has the old wire path. The gums are not rebuilt, and the wire stays at least 0.87 units from them.

## Decision owed, separately

Nothing in this branch waits for it. Case 0 can only be made free of contact by changing what BFP-1 was told not to change. The choices are:

- **Keep Case 0 as an honest difficult case**, labelled as a crowded deep bite. This is my recommendation, with Case 1 as the presentation case.
- Review the Case 0 reconstruction and bite against its photographs.
- Show a clinical arrangement, such as bite opening, or leaving 43 or the lower incisors unbonded at first. That is a clinical planning choice.

## Reproduce

`checks/` holds the scripts. Serve this branch on one port and `035b039` on another, export with `export-scene.mjs`, then run `measure.py`, `measure_dependents.py` and `tables.py`. `captures-bfp1.mjs` and `compose-bfp1.mjs` make the boards. The browser scripts reuse the harness in `../d6k-appliance-integration/browser-checks/`.
