# D6K — Final appliance integration and regression

Status: **engineering complete · manager review and founder visual approval pending.** Branch `claude/d6k-appliance-integration`, from `5caf436`; approved baseline `224eb49` (D6J). One correction, commit `40b9fe2`. This evidence and the Current State update are in the commit after it.

Photo-guided approximation · clinician review required. The configurations are visual integration examples, not treatment recommendations. They imply no force, activation, tooth movement or outcome, and dimensions are not calibrated.

## Result

The complete appliance system works as one interactive viewer on `/appliance-preview`, in Case 0 and Case 1. Wires, ligatures, chains, springs and elastics can be combined, changed, refused, edited, hidden and removed in any tested order without losing a selection, disturbing another appliance or breaking the view.

Testing found **one integration defect**, a performance one. It is corrected. Nothing drawn has changed: 0 differing pixels against D6J in 20 of 20 matched views. There is no unresolved blocker.

## Review the boards

1. `d6k-board1-case1-complete.jpg` (**primary**): Case 1, a readable example and the demanding one; front, right, left, obliques.
2. `d6k-board2-case0-complete.jpg`: the same configurations in Case 0, with its known limitations in view.
3. `d6k-board3-close-ups.jpg`: wire, brackets, ligatures, chain, springs and elastics where they meet.
4. `d6k-board4-interaction-sequence.jpg`: one session of additions, changes, refusals and removals.
5. `d6k-board5-isolation-layers-editing.jpg`: single arches, layers, tooth edits, reset.
6. `d6k-board6-responsive-controls.jpg`: the complete toolbar at 1920, 1280, 768 and 390 px.

All are genuine screenshots of the real viewer, scaled and laid out only.

| | Readable example | Demanding example |
| --- | --- | --- |
| Wires | .016 NiTi | .019 × .025 SS, both arches |
| Ligatures | Blue O-ties | Blue and purple O-ties; steel on 15, 24, 45, 34 |
| Chains | 13–23 | 13–23 and 43–33 |
| Springs | 44–45 | 13–14 and 43–44 |
| Elastics | Class II, both sides | Class II, both sides |

## A. Defect found and corrected

**Editing a tooth on one side also re-planned the elastic on the other side.**

- **Seen as:** with everything applied, dragging a tooth fell to about 23 fps, with stalls of about 130 ms. D6J measured dragging with elastics alone (48–50 fps), not with chains or springs as well.
- **Reproducer** (`replan-d6k.mjs`, D6J source): with a chain or spring present, a 24-step drag of 14 rebuilt the *left* elastic 24 times. Its shape changed 0 times. With elastics alone it was rebuilt 0 times.
- **Cause:** `src/ClinicalViewer.tsx`. Each elastic is planned again only when something on its side changes, but its key held the geometry ids of each arch's whole chain and spring. Every edit in the arch replaces those.
- **Correction:** the key now names a chain by its span and this side's modules, and a spring by its pair and fit. A few lines, with no new state. `validate-v1.mjs` rejects the old form.
- **Retest:** the other side's elastic is rebuilt 0 times in both cases. After 60 different changes (appliances, wires, ligatures, layers, isolation, tooth edits, resets), the drawn elastics equal freshly planned ones exactly.

| Demanding, continuous drag, 1280 × 800 | D6J | D6K |
| --- | --- | --- |
| Case 1: 14 · 24 · 46 | 23.0 · 23.1 · 28.6 fps | 28.3 · 29.7 · 36.0 fps |
| Case 0: 14 · 24 · 46 | 24.9 · 25.3 · 29.6 fps | 30.9 · 32.1 · 36.4 fps |
| 95th-percentile frame | 100–133 ms | 67–100 ms |

The remaining cost is ordinary work: the chain, spring, ligatures and near elastic really do follow the dragged tooth.

## Verification

| Check | Result |
| --- | --- |
| `validate:v1`, `tsc -b`, `npm run build` | pass (existing chunk-size warning only) |
| Node tests | gingiva 7/7, archwire 12/12, o-ties 14/14, steel 18/18, power-chains 20/20, coil-springs 16/16, interarch-elastics 18/18 |
| Python contracts | 22/23; the one error is the known Windows CRLF landmark test |
| Browser checks, corrected source | 836 passes, 0 failures: 756 general (`functional-checks.txt`), 80 for the correction (`elastic-replanning.txt`) |
| Parity with D6J | 0 differing pixels: both cases, five views, default and demanding (`parity-d6j-vs-d6k.txt`) |
| Ordinary routes (`/`, `/app`, two research pages) | same text and pixels as D6J, no appliance controls |
| Elastic clearance, demanding | no penetration except the documented seating on its own molar hook (`world-clearances.txt`) |

The browser checks cover:

- every wire alloy and size in each arch;
- individual ligature changes, and cover, shrink and restore under a chain;
- chain and spring refusals in both orders, and shared end brackets;
- all nine elastic combinations;
- moves and rotations of eight teeth, each reset;
- layers and isolation, including edits made while something is hidden;
- a spring without room and an elastic without a path, each kept, explained and restored;
- removal in different orders;
- case switches;
- three random sessions of 60 steps, compared with fresh builds.

**D6I blank frame:** not reproduced. Tooth 14 was translated and reset 53 times with a 13–14 spring, 14 of them with everything applied and 28 at the original close camera: 14,012 frames. The frame was read back after every render, with no blank frame, lost context or WebGL error (`blank-frame.txt`).

**About three checks.** Two failed on the first full run and one was changed earlier:

- One expected a Case 0 spring to change when 46 moved. The spring equals a freshly applied one there, and D6J behaves the same, so the check now makes that comparison.
- One found 1,121 differing pixels on the landmark picker page. They come and go between loads of the *same* build, and that page does not use the viewer. The repeat was identical.
- After an edit, an O-tie or chain module may keep its shape for a very small change of the wire (the documented reuse step). It can differ from a new build by up to 0.031 model units along its surface, and by 0.0018 between surfaces. The edit check reports this and does not count it as a failure.

## Performance

Intel UHD, production build, one browser at a time (`performance.txt`).

| Corrected source | Case 1, 1280 × 800 | Case 0, 1280 × 800 | Case 1, 1920 × 1080 ×1.5 |
| --- | --- | --- | --- |
| Ready, after the first load | 1.09–1.15 s | 1.08–1.16 s | 1.48–1.52 s |
| Idle · orbit, default | 60 · 60 fps | 60 · 60 fps | 45 · 44 fps |
| Drag 22 or 13, default | 59–60 fps | 59–60 fps | 47–48 fps |
| Idle · orbit, demanding | 60 · 60 fps | 60 · 60 fps | 40 · 41 fps |
| Drag 24, 14, 13 or 46, demanding | 31–37 fps | 30–36 fps | 26–30 fps |
| GL buffers after 1 and 4 full cycles | 252, 252 | 252, 252 | — |
| Heap after the same | 43.4, 43.6 MB | 43.2, 43.5 MB | — |

A cycle removes and applies everything. At 1920 × 1080 the viewer is limited by the graphics hardware, as in D6J; the correction raises demanding drags there from 22–24 to 25–32 fps.

## B. Known limitations, unchanged

All are in the Bug Fix Plan: the Case 0 strap-up, wire, ligature, chain and spring overlaps; the Case 0 right Class III that cannot be shown; "Elastics 2" counting a kept but undrawn elastic; wire depth in the slots; chain silhouette; steel pigtails; stationary gingiva; the Windows CRLF test.

## C. New observations for the Bug Fix Plan

- **Dragging with everything applied** runs at about 28–36 fps with brief 70–130 ms stalls. A spring is also checked again on any edit in its arch, even away from its interval.
- **390 px framing:** the camera presets crop the posterior teeth, and the complete toolbar takes four rows (136 px).
- **Ligatures under a chain:** Remove on both arches keeps the ligatures stored beneath a chain, so they reappear when the chain is removed. This follows the approved restoration rule, but the count does not show it.

Teeth can pass through one another at the editing limits. No collision handling is intended.

## D. Unresolved blockers

None.

## Files

| File | Change |
| --- | --- |
| `src/ClinicalViewer.tsx` | The elastic's reuse key (section A) |
| `scripts/validate-v1.mjs` | One contract against the old key |
| `BracketMotion-Current-State.md` | D6K result and new observations |

No GLB, landmark frame, placement, wire, routing, material, gingiva, light, camera or wording changed.

## Reproducing

Scripts are in `browser-checks/` (playwright-core and Chrome). D6K runs on a Vite dev server on port 5350, and D6J from `git archive 224eb49` on 5351. The performance builds set `VITE_BM_RESEARCH_PREVIEW=1`.

```
node run-all.mjs <logs> [filter]                    every functional check, three browsers at a time
node replan-d6k.mjs <case> <url>                    the defect
node captures-d6k.mjs <captures> <b0..b6>           b0 is the D6J parity run; TIP=1 adds Board 5's last row
node compose-d6k.mjs <captures> <out>
BEFORE=<D6J build> AFTER=<D6K build> node perf-drag.mjs <case>
BM_BASE=<D6K build> CASE=1 node perf-d6k.mjs
```
