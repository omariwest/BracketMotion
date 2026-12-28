# D6I — Interactive open-coil springs

Status: **engineering complete · manager review and founder visual approval pending.** Branch `claude/d6i-open-coil-springs`, from `62f8a6c` (D6H evidence `024b0ae` plus the D6H approval documentation). The implementation is commits `ac982cb` (springs) and `6db9c8b` (seating outlines sampled on first use instead of at setup, which removed a 0.4–1.1 s load-time cost); this evidence and the Current State update are in the commit after them.

Photo-guided approximation · clinician review required. The spring is illustrative only. It implies no calibrated dimensions, force, compression, activation, space opening, tooth movement, treatment outcome or manufacturing suitability.

## What changed

`/appliance-preview` (cases 0 and 1) now offers **one optional open-coil spring per arch**. Upper and lower are independent. The default is none, the state is session-local (no persistence or backend) and a case switch clears it.

A spring sits between two **neighbouring present twin brackets** in archwire order, midline included:

- upper: 15, 14, 13, 12, 11, 21, 22, 23, 24, 25 (9 intervals);
- lower: 45, 44, 43, 42, 41, 31, 32, 33, 34, 35 (9 intervals).

Molar tubes, missing sites, skipped teeth and cross-arch pairs are refused with a reason. Closed traction coils, eyelets, crimpable stops, multiple springs per arch, catalogues and force or activation controls are not part of V1.

| File | Change |
| --- | --- |
| `src/coilSprings.ts` (new) | State helpers (`setCoilSpring`, `coilSpringCheck`, labels, layout), the chain/spring conflict rules, nominal dimensions and lumen clearance, attachment surface sampling, the planner (`planCoilSpring`) and the mesh (`buildCoilSpringGeometry`). |
| `src/CoilSpringSettings.tsx` (new) | The Coil spring control. |
| `src/ClinicalViewer.tsx` | One never-picked mesh per arch (`BM_CoilSpring_upper` / `_lower`) with one shared material; per-bracket-family attachment outlines sampled once, on the first spring that needs them; re-planned only on a change of pair, wire path, end-bracket pose or what is shown at either end; room reported to the control. |
| `src/PowerChainSettings.tsx` | A chain over an applied spring's interval is refused with a reason (`chainSpringConflict`). Nothing else in D6H changed. |
| `src/App.tsx` | `useState<CoilSpringAssignments>({})`, type-only import. |
| `src/styles.css` | Coil spring trigger, panel, pair row and status, joined to the existing toolbar popover rules. |
| `scripts/test-coil-springs.mjs` (new, 16 tests) | Plus `npm run test:coil-springs`. |
| `scripts/validate-v1.mjs` | D6I contracts: strings, type-only import, no concealment tricks, no persistence, no force or activation values. |

Nothing else changed: GLBs, landmark frames, slot anchors, the archwire centreline and materials (NiTi and SS), O-tie, steel and power-chain geometry, colours, teeth, gingiva, enamel, lighting, environment, camera and bite are as in D6H. With no spring D6I renders pixel-identically to D6H (below).

## Geometry

### Proportions

Nominal dimensions follow a common open-coil specification, **.010 in strand wound around a .036 in lumen**, converted with the arch's own wire reference (the same per-arch scale as the D6E wire: `.016 in ↔ 2 × reference radius`). Physical units are not calibrated; the proportions are what matters.

- Strand radius .005, inner (lumen) radius .018, mean radius .023, outer radius .028 (nominal inches).
- The lumen clears every wire section offered, including the rounded corners of rectangular wire: the wire envelope radius is `hypot(half-height − r, half-depth − r) + r`. For .019 × .025 the clearance is about .0036 in; for .016 round .010 in. The wire is never moved.

### Path and frame

The helix follows the **live** archwire (the same centripetal Catmull–Rom curve through the slot anchors), sampled at 240 segments between the two anchors. A rotation-minimising frame transported along that curve, seeded from the first bracket's gingival axis, keeps the turns from twisting where the arch curves. The helix is right-handed.

### Seating

The spring's ends come from the **facing attachment surfaces**, not from tooth-specific offsets:

- each frozen bracket GLB is sampled once over its triangle faces (step 0.4 local, 0.3 cell de-duplication), so large flat faces and the hooks count, not just mesh vertices;
- any O-tie, steel ligature or chain module shown on that bracket is added to its obstacles;
- every obstacle point within the coil's outer reach of the wire (outer radius + 0.25 strand radius) is projected onto the wire across the whole span; the closest one on each side fixes where that end turn sits, 0.25 strand radius clear.

### Turns

- Each end closes to a tighter **0.6 turn** (pitch 1.12 strand diameters), blending over 0.9 turn into the open body.
- The open body uses whole turns where it can, at 1.9–4.4 strand diameters (aim 3.0), so the turns stay visibly separated. Curvature on the inside of the arch is allowed for.
- Shorter rooms get fewer turns (for example 5 on Case 1 lower 41–31), down to a minimum of **2.5 turns**. Below that the room is reported as too little and **nothing is drawn**; the spring is never squeezed into an impossible fit.
- Turn count and spacing follow the room only. They imply no compression or activation.
- Both cut ends are phased to finish on the lingual side of the wire and closed with hemispherical caps, so no sharp tip points outward.

### Mesh and material

One closed tube per arch: 10 vertices round the strand, 28 stations per turn, capped ends; one connected component with outward normals (unit-tested). A Case 1 upper 13–14 spring is 3,432 vertices; a 2.5-turn one under 1,000.

`BM_Open_Coil_Spring` is a dedicated `MeshStandardMaterial`: colour `#cfd4da`, metalness 0.66, roughness 0.3, a satin steel lighter than the brackets so the turns stay legible against them and against the wire. No render order, depth, transparency or polygon offset is used (validator-enforced). The NiTi and SS wire finishes, lighting, environment and enamel are unchanged.

## Controls

The **Coil spring** control sits beside Power chain. Its trigger shows how many arches have a spring.

- **Arch.** Upper or Lower.
- **Between.** The nine neighbouring pairs of that arch in archwire order (`14–15 … 11–21 … 24–25`; lower `44–45 … 41–31 … 34–35`), one tab stop with arrow keys. Missing brackets are struck through and the applied pair is underlined. While the panel is open, two picks in the model choose a pair; a pick on the other arch switches to it.
- **Status.**
  - "Choose two neighbouring teeth." and "Choose its neighbour: 14 or 12." (neutral prompts)
  - "Proposed · Upper · 13–14", "Applied · Upper · 13–14"
  - "Too little room between the 13–14 attachments to show a spring." (Apply unavailable)
  - "Applied · Upper · 13–14 · not shown: too little room between the attachments" (a later edit removed the room: the assignment stays)
- **Refused pairs** leave the applied spring as it was and say why, styled as invalid in text:
  - "Tooth 16 has a molar tube: springs sit between 15 and 25."
  - "11 and 13 are not neighbours: a spring sits between two adjacent brackets."
  - "Tooth NN has no bracket: a spring needs a bracket at each end."
  - "The upper power chain 13–23 already runs over 12–13: a spring needs its own interval."
- **Actions.** Apply, Update (relocate in place) and Remove, per arch.
- **Shared popover.** Escape, focus return, outside click closing, and a canvas click keeping it open (so teeth can be picked) come from the existing popover. The footnote reads "Illustrative open-coil spring · no force or activation implied".

### Coexistence

- **Ligatures.** O-tie and steel assignments and geometry are never changed. The spring seats against whatever is shown at each end and is re-seated when that changes.
- **Power chains.** A chain and a spring never share an interval. Chain 13–23 with spring 12–13 is refused in the Coil spring control; spring 21–22 then chain 13–23 is refused in the Power chain control ("The upper coil spring sits on 21–22: a chain cannot run over it. Choose a span that leaves it."). Chain 13–23 with spring 13–14 is allowed: they share bracket 13, where the spring seats against the chain module. Removing a chain still restores every stored ligature exactly (D6H), and the spring returns to its ligature-seated shape.
- **Other arch.** Every edit is per arch.

## Live behaviour

Checked in the browser (`verification/verify-d6i-output.txt`: 101 passes, 0 failures):

- **Edits.** The spring follows translation and rotation of an end tooth and returns exactly on Reset tooth.
- **No room, then room again.** Moving 14 onto 13 in steps reduces the turns (slot gap 8.4 → 6.7 → 5.4 world units: 2,312 → 1,472 → 912 vertices with ligatures on), then at 4.3 nothing is drawn and the panel says why. Restoring the position restores the identical spring. (The gizmo's world axes cross the arch near the canine, so this step moves the crown object in the harness.)
- **Wires.** Every size and material: the spring is re-evaluated and stays shown. A material-only change rebuilds nothing. Back to .016 NiTi gives the identical spring.
- **Visibility.** Brackets hidden or wire hidden ⇒ spring hidden, assignment kept, the same spring on return. Gums are independent. The Upper and Lower presets hide the other arch's spring. A hidden end tooth releases the spring; shown again, the identical spring.
- **Picking.** The spring mesh never raycasts: a click on it selects the tooth behind it.
- **Case switch.** Starts empty.
- **Rebuild policy.** Idle, orbit and pan cost 0 buffer uploads and 0 program links. Applying a spring costs 3 buffer uploads and no program link. Live GL buffers are flat over repeated apply → relocate → remove cycles.
- **Narrow screens.** At 390 px and 768 px the panel fits the viewport, the control row does not overflow, the smallest panel button is 49 × 28 px and applying works.
- **Console.** Clean in both cases at desktop, 768 px and 390 px.

## Verification

| Check | Result |
| --- | --- |
| `npm run validate:v1` | passes (D6F–D6H contracts carried forward, D6I contracts added) |
| `./node_modules/.bin/tsc -b` | exit 0 |
| `npm run test:gingiva` / `test:archwire` / `test:o-ties` / `test:steel-ligatures` / `test:power-chains` | 7/7, 12/12, 14/14, 18/18, 20/20 |
| `npm run test:coil-springs` (new) | 16/16 |
| `npm run build` | passes (pre-existing chunk-size warning only) |
| Python contracts | 22/23; the one failure is the known Windows CRLF landmark binding test (Bug Fix Plan, not reopened) |
| Pixel parity vs D6H, springs off | 0 differing pixels in all 24 matched captures: both cases × Front, upper right, lower right, 13–14 oblique × nothing / Pearl O-ties / chains (`verification/parity-d6h-vs-d6i.txt`) |
| Every interval, both cases | 72 plans (2 cases × 2 arches × 9 intervals × .016 / .019 × .025) with bare ends and with O-ties: all fit, 3–13 turns (`verification/fit-table.txt`) |
| Browser functional checks | 101/101 (`verification/verify-d6i-output.txt`) |

Command output for the rows above, run on the final code (`6db9c8b`): `verification/automated-checks.txt`.

The 16 coil-spring unit tests cover: the empty default; the 9 intervals per arch and their labels; every refusal message; one spring per arch, apply, relocate, remove and repeat; layout with missing brackets; chain conflicts in both directions (and the Power chain control contract); nominal dimensions and lumen clearance for all six wire sizes at three wire scales; the finish; every interval of both cases with .016 and .019 × .025 (finite, mean radius exact, turns at least a strand diameter apart, pitch within range, at least 2.5 turns); no spring vertex inside the frozen bracket GLBs (ray parity), bare and with O-tie or steel ends; strand clearance from O-tie and chain-module points; lingually tucked ends, pitch adaptation and refusal on a synthetic straight wire; a closed, single-component, outward-facing mesh; viewer source contracts.

### World-space intersections

Source: `verification/world-intersections-coil.txt`. Each of the 18 intervals per case is applied in turn in the real viewer, and every spring vertex is checked against the crowns, gingiva, wire and appliances near it (closest-face sign, with ray parity to confirm anything reported inside). Runs: both cases × .016 NiTi and .019 × .025 SS; both cases with Pearl O-ties; Case 1 with steel ligatures; Case 1 with chains 13–23 / 43–33 beside springs 13–14, 43–44, 23–24, 33–34.

- **No new contact.** Across every run there are 0 spring vertices inside their own brackets, the wire, an O-tie, a steel ligature or a chain module.
- **Closest clearances, Case 1.**
  - Own bracket: 0.027 world units.
  - Wire: 0.166 for .016 NiTi and 0.060 for .019 × .025 SS (its corners).
  - O-ties: 0.063; steel ligatures: 0.008; chain modules: 0.066.
- **Crown contacts.** All 31 are classified **INHERITED wire proximity**. The D6E wire surface already sits closer to that crown than the coil's radial reach (0.375 beyond the wire surface at .016), so no correctly sized coil around that wire can clear the crown.
  - Case 1: 21–22 against crown 21 (−0.014, 3 vertices) and 22–23 against canine 23 (−0.020, 9 vertices). With Pearl O-ties, also 12–11 against crown 11 (−0.008).
  - Case 0: the lower springs reach into the upper crowns in the deep bite, and 44–43 reaches into crown 44 (to −1.09) where the D6E wire itself runs 0.21–0.86 inside that crown. Smaller contacts at 13–12, 43–42 and 31–32.
- **Inherited strap-up.** The bracket-in-crown entries in the log are the D6E strap-up, unchanged by D6I.

## Performance

Setup:
- Hardware: Intel UHD Graphics (ANGLE D3D11) on Chrome 159, headless with a hardware GPU.
- Builds: research-preview builds of D6I (`6db9c8b`) and D6H (`62f8a6c`), measured with the same script (`perf-d6i.mjs`).
- Logs: `verification/perf-*.txt`.
  - D6H at 1280 × 800 was run twice; both runs are kept.
  - `perf-d6i-*-eager-outlines.txt` is the first D6I measurement. Its outline sampling at setup cost 0.4–1.1 s of load time and led to `6db9c8b`.

**1280 × 800 @1×**

| | D6H | D6I |
| --- | --- | --- |
| Ready (3 loads per case) | 1.0–2.3 s | 1.2–2.0 s |
| Idle / orbit, nothing applied | 55–60 / 60 fps | 58–60 / 59–60 fps |
| One spring: idle / orbit | — | 59–60 / 53–60 fps (+1 draw) |
| Both arches: idle / orbit | — | 57–60 / 57–60 fps (+2 draws) |
| Ligatures + 2 chains (+ 2 springs): idle / orbit | 59–60 / 60 fps | 60 / 60 fps |
| The same with both wires .019 × .025 SS | 58–60 fps | 60 fps |
| Dragging tooth 11 | 59.5–59.8 fps | 59.5 and 56.0 fps at the 11–21 spring end (58.8 with no spring in that run) |
| Longest frame on apply | — | 33–50 ms for the first spring (includes the one-time outline sampling), 17 ms afterwards |
| 10 apply → relocate → remove cycles | — | live GL buffers 232 → 232 and 220 → 220; heap flat |

**1920 × 1080 @1.5×:** fill-rate bound and noisy. D6H runs at 34–39 fps in every state; D6I at 35–45 fps in every state, springs included. Apply frames there are 50–100 ms; GL buffers stay flat (176 → 176).

**At rest:** idle, orbit and pan perform no rebuild (0 buffer uploads and 0 program links in the browser checks).

**Offline timings** (`verification/coil-timing.txt`, Node on the same machine):
- One plan: median 14.4 ms, max 24.5 ms.
- One mesh: median 1.4 ms, max 5.1 ms.
- Outline sampling: 74–93 ms per bracket family, once per session.

"Off after cycles" in the D6I logs has more draws than the opening "off" (69 vs 61). The harness removed the O-ties before the chains, so D6H's restoration correctly put back the ligatures stored under the chains; no spring remains.

## Evidence boards

All six are genuine screenshots of the real viewer (Vite dev servers of each build, read-only scene access for exact cameras). Nothing is retouched or generated; the only post-processing is scaling and layout.

1. `d6i-board1-d6h-vs-d6i.jpg`: D6H vs D6I springs off vs D6I springs on (13–14 and 43–44), both cases, Front, upper right, lower right and a 13–14 oblique, matched cameras. Case 0's lower right is included.
2. `d6i-board2-spring-anatomy.jpg` (**primary**): upper 13–14 in frontal, oblique, side, occlusal and mirrored views, from below with the wire visible inside the lumen, both end seats, with Pearl O-ties and with steel ligatures, at normal viewing distance; lower 43–44.
3. `d6i-board3-locations.jpg`: anterior (11–21, 41–31), lateral–canine (12–13, 32–33), canine–premolar (13–14, 43–44, 23–24, 33–34) and premolar (14–15, 44–45), group and close views; Case 0 lower 43–44 and 44–45, upper 11–21 and 13–14, and the Lower and Right presets.
4. `d6i-board4-wire-compatibility.jpg`: .014, .016, .018 round; .016 × .022, .017 × .025, .019 × .025 SS, each oblique, occlusal and from below.
5. `d6i-board5-combined-appliances.jpg`: ligatures with springs; compatible chains beside springs; both refusals; restoration after removing a chain; Case 0 with steel ligatures, two springs and a chain.
6. `d6i-board6-controls-editing.jpg`: toolbar and panel states, relocation, tooth movement and Reset, no room and its return, arch isolation, removal, 390 px and 768 px.

## Reproducing

Browser checks are in `browser-checks/` (the D6H playwright-core harness for Chrome plus `d6ilib.mjs`). D6H runs from `git archive 62f8a6c` with the live `public/` and `node_modules` linked in.

```
BM_BASE=<D6I dev> node verify-d6i.mjs <out>
BM_BASE=<D6I dev> BM_D6H=<D6H dev> node captures-d6i.mjs <captures> && PARITY="..." node compose-d6i.mjs <captures> <out>
node pixdiff.mjs <captures> b1-c1-front-d6h-off.png:b1-c1-front-d6i-off.png ...
BM_BASE=<research-preview build> W=1280 H=800 DPR=1 node perf-d6i.mjs   (W=1920 H=1080 DPR=1.5 for the second column)
[LIG=pearl|steel] [CHAIN=upper:13:23,...] [PAIRS=upper:13:14,...] node wexport-coil.mjs <case> [default|"ss:.019 × .025"] <json> && node wcheck-coil.mjs <json>...
```

A research-preview build is `VITE_BM_RESEARCH_PREVIEW=1 vite build --outDir <dir>`, served with `vite preview --outDir <dir>`.

Offline checks, from the repo root:

- `node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6i-open-coil-springs/verification/fit-table.mjs`
- `node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6i-open-coil-springs/verification/coil-timing.mjs`

## Limitations

- **Illustrative only.** Nominal .010 / .036 proportions, uncalibrated. Turn count and spacing follow the room between the attachments; nothing models compression, activation or force. The seat is geometric (0.25 strand radius clear of sampled attachment points), not a contact simulation.
- **One lumen for every wire.** The spring keeps its .036 lumen, so changing the wire size does not change the spring. The tightest case is the .019 × .025 corners, at about .0036 in clearance.
- **Crowns near the wire (inherited).** Where the D6E wire already runs within about one coil radius of a crown, the outer turns touch it: Case 1 21–22 and 22–23 (≤ 0.021 world units, a few vertices). This is reported in the Bug Fix Plan, not patched.
- **Case 0 (inherited, deferred).**
  - In the deep bite the lower springs reach into the upper crowns.
  - The D6E wire runs inside crown 44, so lower 43–44 and 44–45 sit partly inside crowns 44/45 and look fragmented (Boards 1 and 3).
  - No Case 0 cosmetic workaround was made.
- **First-spring cost.** The first spring on a bracket family samples its outline (75–95 ms offline per family): one longer frame, once per session.
- **Measurement noise.** Intel UHD frame rates are noisy. One Case 1 run gave 53 fps orbiting one spring and 56 fps dragging at the spring end, while other runs and the other case held 59–60. At 1920 × 1080 @1.5× both builds are fill-rate bound.
- **Small pair buttons.** At 390 px the smallest pair button is 49 × 28 px, below a 44 px touch target.
- **Isolation presets.** The Upper/Lower presets frame the whole arch, so the spring reads small there.
- **Harness-only steps.**
  - The no-room demonstration moved 14's crown object in the harness, because the gizmo's world axes cross the arch near the canine.
  - Some close cameras sit inside the viewer's zoom limit.
  - A few occlusal cells show the edge of the toolbar.
- **One unexplained blank frame.** In one of five Board 6 capture runs, the viewer frame was blank after the harness's translate drag on 14, so the gizmo-finding step stopped. It did not recur in 4 further full runs or 2 isolated repeats of the same steps, none of which had a console error. The failed run's console log was not kept, so the cause is unknown; it is recorded here rather than dismissed.
