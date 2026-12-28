# D6H — Interactive short-link elastomeric power chains

Status: **engineering complete · manager review and founder visual approval pending.** Branch `claude/d6h-power-chains`, from D6G base `f5e8b28`. The implementation is commit `d71524a`, followed by `52bf49a` (drag performance and status fixes); this evidence is in the commit after that.

Photo-guided approximation · clinician review required. The chain is illustrative only. It implies no calibrated dimensions, force, activation, anchorage, tooth movement, treatment outcome or manufacturing suitability.

## What changed

`/appliance-preview` (cases 0 and 1) now offers one conventional continuous **short-link** elastomeric chain per arch. Upper and lower are independent and can be used together. The default is none, and the state is session-local only, with no persistence or backend.

A chain runs between two inclusive end teeth along the archwire sequence:

- upper: 15, 14, 13, 12, 11, 21, 22, 23, 24, 25;
- lower: 45, 44, 43, 42, 41, 31, 32, 33, 34, 35.

Each bracket in the span has one occupied module, and each pair of neighbours is joined by one solid bridge. N brackets give N modules and N−1 bridges; at most 10 modules and 9 bridges per arch. Molar tubes are never engaged, and a span never bridges an absent bracket.

| File | Change |
| --- | --- |
| `src/powerChains.ts` (new) | State helpers: sequence, range validation, `setPowerChain`, label, layout and ligature coverage (`visibleLigatures`). Geometry: module ring, bridge loft and the merged per-arch mesh with a per-arch bridge cache. |
| `src/PowerChainSettings.tsx` (new) | The Power chain control. |
| `src/ClinicalViewer.tsx` | One never-picked mesh per arch (`BM_PowerChain_upper` / `_lower`), rebuilt only when the range, the wire path or a chained pose changes. Covered brackets show the chain instead of their ligature. |
| `src/oTies.ts` | Non-behavioural: exports `OTiePath`, `ElasticSection` and `controlLoop` (optional section argument). **O-tie geometry is unchanged:** 648 geometries are byte-identical to D6G (`verification/o-tie-parity-output.txt`). |
| `src/LigatureSettings.tsx` | `covered` brackets leave individual and bulk editing. The status reports "· N under power chain", and a covered tooth explains that its stored ligature returns when the chain is removed. |
| `src/ViewerPopover.tsx` | `Choice` accepts a per-option class, and keeps one tab stop when nothing is chosen yet. |
| `src/App.tsx` | `useState<PowerChainAssignments>({})`, with a type-only import. |
| `src/styles.css` | Power chain trigger, panel, tooth rows and status. |
| `scripts/test-power-chains.mjs` (new, 20 tests) | Plus `npm run test:power-chains`. |
| `scripts/validate-v1.mjs` | D6H contracts. Strings, type-only import, no concealment tricks, no persistence, no force or activation values. |

Nothing else changed. GLBs, landmark frames, slot anchors, the archwire path, O-tie and steel geometry, colours and materials, teeth, gingiva, lighting, camera and bite are all as in D6G. With no chain, D6H renders pixel-identically to D6G (below).

## Geometry

All dimensions are in the bracket's own local frame (X along the slot, +Y gingival, −Z facial). Each part is placed by the bracket's live matrix. The arch mesh is merged in world space, one draw per arch.

### Module

Each module is one occupied loop per bracket, a closed elastic ring that uses the O-tie's shared control loop (`controlLoop`) at a chain strand section.

- **Seat.** The gingival and occlusal runs sit in the same tie-wing undercuts as the D6F O-tie: `top/bottom ±12.4 / ±10.9 / ±11.5` for standard, canine and premolar.
- **Legs.** The mesial and distal legs stand just outside the wings, at `side 14.0 / 12.75 / 12.9`. Each leg passes facial to the archwire at its **live** crossing, with the O-tie's corner and clearance rules. The slot and the wire stay readable between the legs.
- **Section.** Elliptical: 1.35 × 1.9 on the runs and 1.55 × 1.6 on the legs, thinner than the O-tie, as a moulded chain strand is. 160 × 14 vertices per module.
- **Hooks.** The module stays clear of the hooks. Its top is at 12.86 on the canine (hook base 13.84, gap 0.98) and 13.46 on the premolar (hook base 16.34, gap 2.88).
- **Mirroring.** Left brackets use the mirrored module. Crossings and legs are both expressed in the actual frame, so the bridge always meets the facing leg.

### Bridge

There is one solid moulded bridge per neighbouring pair.

- **Shape.** Each bridge is a lofted stadium section (flat faces, round edges): 44 stations × 28.
- **Ends.** Each end is rooted *inside* the facing module leg, at that leg's live wire-crossing height (kept 0.4 clear of the module corners). Over the first 3.0 units of length the root follows the leg's own profile at full width (half-width 5.0) and thickness 1.53, just inside the leg's 1.55 depth.
- **Taper.** Quarter-ellipse fillets narrow the bridge to a waist (half-width 2.0, thickness 1.25) over 5.5 units from the leg's outer face.
- **Path.** Between the ends the bridge rides facial to the actual archwire, by the wire's half-depth plus a 0.04 gap, so it follows the arch rather than a straight chord.
- **Joints.** The bridge blends smoothly into both legs: no separate joints, floating rings, cylinders or flat ribbon.

There are no booleans, no elasticity solver and no tooth- or case-specific offsets. The shape is one illustrative relaxed form, with no stretch, force or activation.

### Material

The chain uses the eight existing O-tie elastic materials, shared rather than new. A colour change is a material swap and rebuilds nothing. No render-order, depth, transparency or polygon-offset tricks are used; the validator enforces this.

## Controls

The **Power chain** control sits beside Ligatures. Its trigger shows engaged-colour dots and the engaged bracket count.

- **Arch.** Upper or Lower.
- **From / To.** The ten teeth of the arch, in archwire order, with the proposed span highlighted. Teeth without a bracket are marked. While the panel is open, picking a tooth in the model also sets the next end, and a pick on the other arch switches to it.
- **Colour.** The eight elastic colours (one tab stop, arrow keys).
- **Status.**
  - "Choose the first and last tooth." (a neutral prompt)
  - "Proposed · Upper · 13–23 · 6 brackets · Purple"
  - "Applied · …"
- **Invalid spans** keep the earlier chain and say why. Apply stays unavailable, and the status is styled as invalid in text, not by colour alone:
  - "Choose two different teeth: a chain joins at least two brackets."
  - "Tooth 16 has a molar tube: chains run 15–25."
  - "Tooth 43 is not on the upper arch."
  - "Tooth NN has no bracket: a chain cannot bridge it."
- **Actions.** Apply/Update (in place) and Remove, per arch. Either direction gives the same chain (23–13 = 13–23).
- **Preserved.** Escape, focus return and outside-click behaviour come from the shared popover. The footnote reads "Illustrative short-link chain · no force or activation implied".

### Ligatures and restoration

Stored ligatures are never changed by a chain.

- **Coverage.** A covered bracket shows the chain instead of its O-tie or steel ligature. Covered brackets leave individual and bulk ligature editing ("14 of 14 tied · Blue O-ties · 6 under power chain").
- **Restoration.** Shrinking or removing the chain restores each uncovered bracket's stored ligature, identical in shape.
- **Covered during a bulk edit.** A bracket that was covered during a bulk ligature edit keeps what it had before. With no chain, the Ligatures control behaves exactly as in D6G.

## Live behaviour

All of the following were checked in the browser (`verification/verify-d6h-output.txt`: 92 passes, 0 failures):

- **Edits.** Chains follow tooth translation and rotation and return exactly on Reset tooth.
- **Wire changes.** Chains re-fit to every wire size and material. A material-only change rebuilds nothing.
- **Visibility.** Brackets hidden ⇒ chains hidden. Wire hidden ⇒ chains stay, same geometry. Gums are independent. The Upper and Lower presets hide the other arch's chain.
- **Hidden tooth.** A hidden tooth inside a span leaves its neighbours' modules and no bridge across the gap.
- **Picking.** Chain meshes never raycast: a click on a bridge selects the tooth behind it, and the gizmo is unaffected.
- **Case switch.** A case switch starts empty.
- **Rebuild policy.** A chain is rebuilt only when its range, the wire path key or a chained bracket's pose changes. Idle, orbit and colour changes cost 0 buffer uploads and 0 program links.
- **Resources.**
  - Applying a 6-bracket chain costs 3 buffer uploads and no program link.
  - Live GL buffers are flat over repeated apply → recolour → shorten → remove cycles: 236 → 236 (6 cycles, verify) and 238 → 238 (10 cycles, perf).
- **Narrow screens.** At 390 px and 768 px the panel fits the viewport with no page scroll, the smallest button is 24 × 28 px, and applying works.
- **Console.** Clean in both cases, at desktop, 768 px and 390 px.

### Rebuild cost while dragging a tooth inside a chain

A full 10-bracket chain originally took about 55–78 ms to rebuild in Node, which would have run on every frame of a tooth drag. Two changes bring it down, with output identical to a fresh build (`verification/chain-rebuild-timing.txt`, unit-tested bit for bit):

- **Direct merge.** The merge now writes into preallocated typed arrays with inline matrix and normal maths: about 5 ms for the full arch.
- **Bridge cache.** Each arch caches its bridges by their resolved ends: pose, facing leg, height, wire parameter, wire section and the archwire stretch. Dragging 11 inside 15–25 rebuilds about 1.8 modules and 5 of 9 bridges per frame, about 18–25 ms in Node.

In the browser at 1280×800, dragging 11 on the translate gizmo inside a full upper chain averages **44 fps** (median frame 16.7 ms, p95 50 ms). Without a chain the same drag runs at 59.8 fps. Idle and orbit are unaffected (below).

## Verification

| Check | Result |
| --- | --- |
| `npm run validate:v1` | passes (D6F and D6G contracts carried forward, D6H contracts added) |
| `./node_modules/.bin/tsc -b` | exit 0 |
| `npm run test:gingiva` / `test:archwire` / `test:o-ties` / `test:steel-ligatures` | 7/7, 12/12, 14/14, 18/18 |
| `npm run test:power-chains` (new) | 20/20 |
| `npm run build` | passes (pre-existing chunk-size warning only) |
| Python contracts | 22/23; the one failure is the known Windows CRLF landmark binding test (Bug Fix Plan, not reopened) |
| O-tie parity vs D6G | 648 O-tie geometries byte-identical |
| Pixel parity vs D6G, no chain | 0 differing pixels at all 18 matched captures: both cases × Front, 12–22, 43–45 × none, Pearl O-ties, stainless steel |
| Offline check against the frozen GLBs | 36 runs (6 variants × .016 / .019 × .025 × local radius 0.72 / 0.85 / 1.07): 0 module vertices inside a bracket (parity-confirmed). Wire clearance ≥ 0.03, bracket clearance ≥ 0.08 local, hook gaps 0.98 (canine) and 2.88 (premolar) |
| Browser functional checks | 92/92 |

The 20 power-chain unit tests cover:

- the empty default and the sequences;
- every valid range (11–21 = 2, 13–23 = 6, 23–13 the same, 15–25 = 10, 43–33 = 6, 45–43 = 3);
- invalid ranges and their messages;
- one chain per arch, independent, changed in place and removed;
- coverage without changing stored ligatures, and Ligatures control coverage;
- modules: closed, consistent orientation, legs at both planes, legs facial to the wire, hook clearance;
- N modules and N−1 bridges, one valid mesh per arch;
- bridges rooted inside the facing legs, narrow at the waist and facial to the wire;
- terminal modules, and a hidden tooth leaving no connector;
- translate, rotate and reset;
- wire sizes;
- the bridge cache: a dragged tooth rebuilds only the bridges it reaches, the chain ends are reused, and the output is bit-identical to a fresh build;
- viewer and control contracts.

### World-space intersections

Source: `verification/world-intersections-chain.txt`, with pink chains 15–25 and 45–35 on both cases, .016 NiTi and .019 × .025 SS. Every module and bridge vertex is checked against the crowns, gingiva, wire and appliances near it (closest-face sign).

**Case 1:** no chain vertex inside any crown, gingiva, bracket or wire, with either wire. Closest approaches (world units):

| Contact | .016 NiTi | .019 × .025 SS |
| --- | --- | --- |
| Module ↔ wire | 0.0025 | 0.0012 |
| Module ↔ own bracket | ≥ 0.006 | ≥ 0.007 |
| Bridge ↔ wire | 0.013 | 0.010 |
| Bridge ↔ own bracket | 0.14 | 0.14 |
| Module ↔ crown | 0.22 | 0.22 |

**Case 0: only conditions that come from the brackets and wire, not new.**

- **Deep-bite overlaps.** Lower modules 45, 44, 42, 41, 31, 32 and bridges 45–44 … 31–32 reach the upper crowns, deepest at module 45 vs 15, −0.99. The lower brackets themselves already sit inside those crowns, by up to −1.04. D6F O-ties reached −1.02 and D6G steel −0.90 at the same places.
- **43–44.** Module 43 and bridge 44–43 meet the lower right first premolar crown (−0.44 and −0.34) where the D6E archwire itself runs 0.71–0.85 inside it: the 43–44 deviation.
- **False positive on 43.** One module-43 vertex reported "inside own bracket" lies at local x = 14.31, outside the canine GLB's bounds (|x| ≤ 11.72). The parity test confirms it is outside (`verification/parity43-output.txt`). It is a closest-face sign artefact, not a contact.

None of these is concealed or offset. They remain Bug Fix Plan items.

### Performance

Measured on Intel UHD (ANGLE D3D11), Chrome 159, with research-preview production builds of D6G (git archive `f5e8b28`) and D6H. Raw outputs are in `verification/perf-*.txt`.

| State | 1280×800 | 1920×1080 ×1.5 |
| --- | --- | --- |
| No chain, D6G → D6H | 60 fps, 61 draws, ~953 k tris (identical) | 44.6–45.6 → 44.3–44.4 fps idle (fill-rate bound; within run-to-run variation) |
| One anterior chain 13–23 | 60 fps, 62 draws, ~992 k tris | 43.3–43.6 fps idle, 40.0–40.6 orbit |
| Both full arches 15–25 + 45–35 | 60 fps idle and orbit, 62 draws, ~1,081 k tris (+1 draw per arch) | 41.9–42.6 fps idle, 38.4–40.8 orbit |
| Mixed: 14 ligatures + 2 partial chains | 60 fps, 72–73 draws | 42.2–42.6 fps idle |
| Mixed + both .019 × .025 SS | 60 fps | 40.4–41.2 fps |
| Drag 11 inside a full upper chain | 44 fps (median 16.7 ms, p95 50 ms) | not measured |
| Apply (one-time frame that builds the chain) | 50–117 ms | 133–233 ms |
| Recolour (material swap) | 17 ms frame | 51–67 ms |
| 10 apply → recolour → shorten → remove cycles | heap 28.5 → 28.9 / 31.8 → 30 MB; GL buffers 238 → 238 | GL buffers 182 → 182 |

The "off after cycles" line in the perf logs shows about 10 extra draws. Those are the ligatures that were under the chains when the bulk removal ran: they were excluded from it by design and returned when the chains were removed. No resources leaked.

## Evidence boards

All six are genuine screenshots of the real viewer: Vite dev servers of each build, with read-only scene access for exact cameras. Nothing is retouched or generated, and the only post-processing is scaling and layout. The founder's reference photographs are not in the repository.

1. `d6h-board1-d6g-vs-d6h.jpg`: D6G vs D6H with no chain vs D6H with pink chains on both arches. Both cases, Front, 12–22 and 43–45, plus anterior close-ups (11, 13, 41).
2. `d6h-board2-chain-anatomy.jpg` (**primary**):
   - 11–21, 13–23 and 15–13 in frontal, oblique, side and occlusal views;
   - bridge close-ups and the terminal module;
   - mirrored 21, 23 and 33;
   - lower 43–33 and 45–43.
3. `d6h-board3-colours-spans.jpg`: all eight colours on 13–23; Pink and Purple close-ups; spans 11–21, 13–23, 15–25, 43–33 and 45–43; upper Purple with lower Teal.
4. `d6h-board4-ligatures-restoration.jpg`: Blue O-ties with steel canines → Purple 13–23 → shortened to 12–22 → removed (restored). Then a chain alongside uncovered Red O-ties and steel.
5. `d6h-board5-presets-wires.jpg`: both cases, all five presets, both full arches; 43–45 lower right; .016 NiTi vs .019 × .025 SS with the wire shown and hidden.
6. `d6h-board6-controls-editing.jpg`:
   - the toolbar and panel states (default prompt, proposed, applied, two invalid, recolour);
   - ligature coverage and a covered tooth;
   - translate, rotate, Reset tooth and Remove;
   - 390 px and 768 px.

## Reproducing

Browser checks live in `browser-checks/`, a playwright-core harness for Chrome (`d6flib` exposes the scene read-only by patching the served three.js chunks of a Vite dev server). D6G runs from `git archive f5e8b28` with its own node_modules.

```
BM_BASE=<D6H dev> node verify-d6h.mjs <out>
BM_BASE=<D6H dev> BM_D6G=<D6G dev> node captures-d6h.mjs <captures> && PARITY="..." node compose-d6h.mjs <captures> <out>
node pixdiff.mjs <captures> b1-c1-front-d6g-off.png:b1-c1-front-d6h-off.png ...
BM_BASE=<research-preview build> W=1280 H=800 DPR=1 node perf-d6h.mjs   (W=1920 H=1080 DPR=1.5 for the second column)
node wexport-chain.mjs <case> [default|"ss:.019 × .025"] <json> && node wcheck-chain.mjs <json>...
BM_BASE=<D6H dev> node tooth11-point.mjs   (the crown point perf-d6h clicks on the production build)
```

A research-preview build is `VITE_BM_RESEARCH_PREVIEW=1 vite build --outDir <dir>`, served with `vite preview --outDir <dir>`. The ordinary production build does not expose `/appliance-preview`.

Offline checks are in `verification/`. Run them from the repo root:

- `node reconstruction/outputs/d6h-power-chains/verification/o-tie-parity.mjs`
- `node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6h-power-chains/verification/chaincheck.mjs <local radius>`
- `node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6h-power-chains/verification/chainprof.mjs 40`
- `node reconstruction/outputs/d6h-power-chains/verification/parity43.mjs`

`glb.mjs` holds the repo path (`BM_REPO` overrides it).

## Limitations

New in D6H:

- **Uniform illustrative shape.** One relaxed module per bracket family and one bridge profile. There is no stretch, link-length variation, force, activation or space closure, and the bridge length simply follows the bracket spacing. Only the short-link style exists: no closed or long chain, free loops, skipped teeth, multiple segments, molar or hook anchorage, or cross-arch chains.
- **Leg-to-bridge junction at extreme close range.** The leg tube stands slightly proud of the bridge root's facial face, so very close cameras show a soft line where the web leaves the leg (Board 2 bridge close-ups). At normal viewing distances the joint reads as moulded, and the rings standing proud of the links matches the green reference photograph.
- **Modules use the O-tie seats.** The ring follows the D6F O-tie seat and wire-clearance rules at a thinner section. It does not model how a chain's rings sit differently from single O-ties.
- **Drag cost.** Dragging a tooth inside a long chain rebuilds the nearby modules and bridges every frame: about 44 fps for a full arch on the Intel UHD test machine, against 60 without a chain. Idle, orbit and colour changes cost nothing.
- **One-time frame on Apply.** 50–117 ms at 1280×800 (up to about 230 ms at 1920×1080 ×1.5) for the frame that builds a chain.
- **Small tooth buttons.** At 390 px and 768 px the tooth buttons are 24 × 28 px, below the 44 px touch guideline. Picking the tooth in the model is the alternative.

Inherited, not changed by D6H:

- **The wire is not moved.** The modules and bridges follow the live D6E archwire. Where the wire departs from the slots (case 1's 43/45, case 0's 43–44 segment), the chain follows it.
- **Case 0 overlaps.** The deep-bite and 43–44 overlaps are unchanged; see the world-space section above.
- **Python CRLF test.** The known Windows CRLF landmark binding test still fails (22/23).
