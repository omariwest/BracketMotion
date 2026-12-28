# D6J — Interactive interarch elastics

Status: **engineering complete · manager review and founder visual approval pending.** Branch `claude/d6j-interarch-elastics`, from `4581a31`. The implementation is commit `21ba521`; this evidence and the Current State update are in the commit after it.

Photo-guided approximation · clinician review required. The elastics are illustrative examples chosen by the clinician. They imply no diagnosis, recommendation, force, wear, activation, tooth movement, anchorage or outcome, and their dimensions are not calibrated.

## Result

`/appliance-preview` (cases 0 and 1) now offers one optional elastic per patient side. Both sides are off by default, independent, session-local and cleared by a case switch.

| Side | Class II | Class III |
| --- | --- | --- |
| Patient right | 13–46 | 16–43 |
| Patient left | 23–36 | 26–33 |

Case 1 shows all four. Case 0 shows three: **Case 0 16–43 cannot be shown credibly.** Crown 44 and the gum beside it stand in front of 43's hook (inherited crowding, Board 5, last row). The choice is kept, nothing is drawn, and the panel says why. Moving 43 about 2 model units facially, out from behind 44, makes the elastic appear.

## Review the boards

1. `d6j-board1-d6i-vs-d6j.jpg`: D6I, D6J with elastics off, D6J with bilateral Class II; matched cameras, both cases.
2. `d6j-board2-class2-anatomy.jpg` (**primary**): 13–46 and 23–36, full routes, both hooks, the two runs.
3. `d6j-board3-class3-anatomy.jpg`: 16–43 and 26–33, the same views.
4. `d6j-board4-clinical-configurations.jpg`: unilateral, bilateral and asymmetric; Front, Right and Left.
5. `d6j-board5-combined-appliances.jpg`: with O-ties, steel ligatures, power chains and coil springs; the Case 0 limitation.
6. `d6j-board6-controls-editing.jpg`: control, replacement, removal, tooth edits, reset, isolation, visibility, 390 and 768 px.

All are genuine screenshots of the real viewer, scaled and laid out only.

## Files

| File | Change |
| --- | --- |
| `src/interarchElastics.ts` (new) | Assignments, hook seats, route planner, loop mesh, material values |
| `src/ElasticSettings.tsx` (new) | The Elastics control |
| `src/ClinicalViewer.tsx` | One never-picked mesh per side, one shared material, rebuild and visibility rules |
| `src/App.tsx`, `src/styles.css` | Session state; styles joined to the existing popover rules |
| `scripts/test-interarch-elastics.mjs`, `.poses.json` (new) | 18 tests on the frozen GLBs, both cases' crowns and the live viewer's rest poses |
| `scripts/validate-v1.mjs`, `package.json` | D6J contracts; `test:interarch-elastics` |

No GLB, landmark frame, placement, wire, ligature, chain, spring, gingiva, enamel, light or camera value changed.

## Geometry

**Hook seats** were measured from cross-sections of the frozen GLBs, in each appliance's own frame (left variants are exact mirrors). There are no world coordinates and no tooth- or case-specific offsets. One local unit is about 0.10–0.12 model units.

| Hook | Shape | Seat centre | Shaft radius |
| --- | --- | --- | --- |
| Canine | Straight post under a cap of radius 2.3 | 8.66, 14, −8.2 | 1.18 |
| Molar tube | Shaft curving distally to a ball tip of radius 1.55 | −7.3, −8.75, −8.0 | 1.20 |

The tube's wire lumen anchor is not used.

**Loop.** One closed, seamless tube: two runs and a return round each hook. The section is slightly flattened, 1.56 × 2.10 local (half 0.78 × 1.05), constant along the loop. Each run is on the facial side of one hook and the lingual side of the other, so the pair makes half a turn and lies side by side in the middle, 3.2 local apart, centre to centre.

**Route.** Each run is the shortest facial path over whatever stands between the hooks, like a taut band: attachments, crowns, both wires, and any ligature, chain or spring shown. The run that starts behind the molar hook first follows the tube outward. If a turned tooth closes that way, it tries wider exits. If none works, nothing is drawn.

**Material.** `BM_Interarch_Elastic`: opaque warm ivory `#e6c88f`, metalness 0, roughness 0.42. No render-order, depth or transparency setting is used (validator-enforced).

## Live behaviour

- Follows either end tooth and the teeth between; Reset tooth restores the identical loop.
- Hidden with the brackets or when one arch is isolated. Hiding only the wire keeps it. It returns without being rebuilt.
- Never picked: a click on it reaches the tooth or bracket behind it.
- Rebuilt only when that side's assignment, poses, wire size or attachments change, never for the camera.
- Other appliances are never changed. The chain/spring conflict rules and ligature restoration work as in D6I.

## Verification

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | pass (existing chunk-size warning only) |
| Node tests | gingiva 7/7, archwire 12/12, o-ties 14/14, steel 18/18, power-chains 20/20, coil-springs 16/16, **interarch-elastics 18/18** |
| Python contracts | 22/23; the one failure is the known Windows CRLF landmark test |
| Browser checks | 139 passes, 0 failures, console clean (`verification/functional-checks.txt`) |
| D6I parity, elastics off | 0 differing pixels in 24 of 24 matched views: both cases, bare, ligatures, chains, coils with .019 × .025 (`parity-d6i-vs-d6j.txt`) |
| Edited poses | 584 of 588 keep the elastic: turns to ±20° and moves to ±1.5 units of every end tooth. The four losses are 20° tips in Case 1 (`pose-tolerance.txt`) |

Repository checks: `verification/automated-checks.txt`. No blank frame occurred in any run.

### Clearance

Exact world-space distances from the drawn elastic to the live meshes, gums included, for every drawable configuration in both cases with nothing added, O-ties, steel, chains, coils and .019 × .025 wires (`world-clearances.txt`, model units).

- **No penetration** of any crown, gum, wire, O-tie, steel ligature, chain, spring or intervening attachment.
- Closest approach: attachments 0.011, O-ties 0.017, coil springs 0.007, wires 0.094, chains 0.168, the elastic to itself 0.015.
- **Seating contact only at its own molar hook.** The elastic overlaps the hook surface by 0.008–0.014 (about 0.1 local). On Case 1 tooth 46 it reaches 0.031 (0.28 local, about a third of the strand's half thickness), where a steep pull seats the loop deepest in the hook's curve.
- The canine post is not touched (gap 0.0125–0.013).

In the log, "OVERLAP" on "own hook/body" is this contact; ">0.06" means nothing nearer.

## Performance

Intel UHD, production builds, one browser at a time (`performance.txt`).

| 1280 × 800 | D6I | D6J |
| --- | --- | --- |
| Ready, after the first load | 1.19–1.24 s | 1.18–1.23 s |
| Idle and orbit, nothing applied | 60 fps | 60 fps |
| Idle and orbit, both elastics | — | 60 fps |
| Idle and orbit, steel, chain and coil (D6J: plus both elastics) | 60 fps | 60 fps |
| Dragging tooth 13 | 59–60 fps | 60 fps; **48–50 fps** at an elastic's end |
| Longest frame on choosing an elastic | — | 33–67 ms |

- At 1920 × 1080 ×1.5 both builds are fill-rate bound: D6I 42–45 fps, D6J 38–46 fps. Orbiting with everything applied is the lowest, 38 against 42.
- Live GL buffers stay flat over repeated change and removal (270 → 270), and heap moves by 0.2 MB at most.
- Idle and orbit upload nothing. Each elastic is one mesh of 9,016 vertices.

## Limitations

- The shape is a geometric illustration: no stretch, force or friction is modelled, and the strand does not thin with length.
- Case 0 16–43 is not shown (above). Other Case 0 wire and strap-up overlaps visible on the boards are inherited and unchanged.
- The lingual run bends visibly where it comes out from behind the molar hook, most on Case 1 tooth 46. It is noticeable only very close up.
- While a tooth is dragged the exit beside the molar hook can switch, so that part of the strand may jump slightly.
- Dragging an end tooth costs about 10 fps.
- The pose sweep, and the Case 0 step that brings 43 forward, move the crown object in the test harness. Moves, turns and Reset on 13, 46, 45, 26 and 33 were also done with the viewer's own gizmo.

## Reproducing

Scripts are in `browser-checks/` (playwright-core and Chrome). D6J runs on a Vite dev server on port 5340, and D6I from `git archive 4581a31` on 5341.

```
node verify-a.mjs <configs|views|narrow> <out>      node verify-b.mjs <edit|coexist0|coexist1|buffers> <out>
node parity.mjs <case>      node matrix.mjs      node tolerance.mjs <case>
node captures-d6j.mjs <captures> <b1..b6>      node compose-d6j.mjs <captures> <out>
BM_BASE=<research-preview build> CASE=1 node perf-d6j.mjs
```
