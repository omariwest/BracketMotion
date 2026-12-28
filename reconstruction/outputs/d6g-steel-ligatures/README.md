# D6G — Individual stainless steel ligatures

Status: **engineering complete · founder visual approval pending.** Branch `claude/d6g-steel-ligatures`, from D6F approval commit `2fa7e89`. Implementation is commit `3c64f31`; this evidence is in the commit that follows it.

Photo-guided approximation · clinician review required. The ligatures are illustrative only. They imply no force, friction, torque, activation, fit, biological response or manufacturing suitability.

## What changed

`/appliance-preview` (cases 0 and 1) now offers one conventional individual stainless steel ligature next to the eight D6F O-tie colours. Every twin bracket carries at most one ligature: none, an O-tie or steel. The 8 molar tubes and any absent tooth never carry one.

| File | Change |
| --- | --- |
| `src/steelLigatures.ts` (new) | Steel path, twist, sweep, gauge and material. |
| `src/oTies.ts` | `Ligature` is now `{ type: "o-tie", colour } \| { type: "steel" }`. Adds `setLigatures` (replace, never stack, keep teeth outside the scope) and `ligatureSummary`; the D6F facial-hull helpers are now exported. Renames: `oTieEligible` → `ligatureEligible`, `O_TIE_FDIS` → `LIGATURE_FDIS`, `oTieScopeTeeth` → `ligatureScopeTeeth`. **O-tie geometry is unchanged:** 648 geometries are byte-identical to D6F (`verification/o-tie-parity-output.txt`). |
| `src/LigatureSettings.tsx` (git mv of `OTieSettings.tsx`) | The unified Ligatures control. |
| `src/ClinicalViewer.tsx` | A ligature is rebuilt only when its type, its live wire crossing or its pose changes. The steel gauge is fixed per arch. Steel and the O-ties share one per-bracket mesh slot (`BM_OTie_<fdi>`, never raycast). |
| `src/styles.css` | Steel button, heading and swatch. |
| `src/App.tsx` | One comment. |
| `scripts/test-steel-ligatures.mjs` (new, 18 tests) | Plus the `npm run test:steel-ligatures` script and `scripts/node-ts-resolve.mjs`, a test-only resolver for the extensionless TypeScript imports. |
| `scripts/test-o-ties.mjs` | Adapted to the renamed helpers. Its assertions are unchanged. |
| `scripts/validate-v1.mjs` | Carries the D6F contracts forward and adds the D6G contracts. |

Nothing else changed: GLBs, landmark frames, slot anchors, the archwire path, O-tie geometry and colours, teeth, gingiva, lighting, camera and bite are all as in D6F.

## Geometry

All dimensions are in the bracket's own local frame. The mesh copies the bracket's live matrix, so scale is applied once.

### Gauge

The nominal wire is .010″ against the existing .016″ archwire reference. Its world radius is the arch's fixed reference radius × 10/16:

| Arch | Case 0 (world units) | Case 1 (world units) |
| --- | --- | --- |
| Upper | 0.0927 | 0.0920 |
| Lower | 0.0866 | 0.0848 |

In each bracket's local units this gives a radius of 0.72 (lower canine) to 1.07 (lower central incisor); `verification/steel-gauge-per-bracket.txt` has the per-bracket values. The gauge does not change with the wire selected (browser check: 0.09196 → 0.09196). The steel is finer than the O-tie: its diameter is under 0.7 of the O-tie's thinnest dimension and its cross-section under 0.4 of the O-tie's.

### Loop

Measured sections of the frozen GLBs give the seat for each family:

| Family | Stem top / bottom | Wing extent (x) | Undercut depth |
| --- | --- | --- | --- |
| Standard | ±10.4 | 12.25 | −2.7 |
| Canine | ±8.9 | 11.2 | −2.8 |
| Premolar | ±9.5 | 11.15 | −2.3 |

- The gingival and occlusal runs sit in the wing undercuts, with a 0.15 seat gap.
- Each leg passes facial to the live archwire at the mesial and distal planes. It follows the same facial hull as the D6F O-tie legs, built at steel thickness, with a 0.04 contact gap.
- Hull points closer than 0.35 r are merged, so no bend is tighter than the wire. A 0.03 sag allowance keeps the merged chords off the wire.
- The bends are circular fillets: 1.8 r at the wing corners and 2.2 r where a leg meets the wire.
- The wire is swept with rotation-minimising frames, 10 sides, with length-weighted tangents so the tube never folds where an arc meets a short straight.

### Twist

This is the primary visual requirement.

- **Position.** Both ends meet at the **mesio-gingival corner**, on the side opposite the disto-gingival hooks of the canines and premolars. Strand A leaves the gingival run and strand B the mesial leg. They lie side by side, touching (2 r apart), along the outward diagonal.
- **Shape.** The pair is twisted into a two-strand pigtail, about 1.3 turns:
  - a 2.8 r straight;
  - a lingual tuck of 5 r radius through 65°;
  - a 0.8 r tail.
  The twist builds up over its first 1.2 r. Its pitch is 6.6 r.
- **Tucked and trimmed.** The bend turns the pigtail toward the enamel. Each strand ends in a domed cap: trimmed, pointing lingually, never facially.
- **Size.** The pigtail reaches about 9.4 r from the corner, roughly 1.2 mm at the nominal gauge.
- **Bend limit.** The bend radius and pitch are chosen so the strands stay a full wire diameter apart on the inside of the tuck (constraint in `STEEL_TWIST`).
- **Handedness.** Left brackets mirror the loop exactly. The twist keeps the same handedness, as a real twist would.
- **Placement confirmed in the browser.** `verification/twist-and-hook-sides-case*.txt` confirms the twist is mesial and the hook distal on every bracket in both cases.

Each ligature has 1,042–1,172 vertices and 2.1–2.4 k triangles.

### Material

`BM_Steel_Ligature` is its own satin stainless material: #a9b0b8, metalness 0.78, roughness 0.27. It is darker and finer-reading than the silver-grey elastomer, and separate from the bracket and archwire finishes. Approved materials and lights are untouched.

## Controls

The D6F panel became one **Ligatures** popover beside the wire control. The trigger shows "Ligatures", a steel or colour dot and the tied count.

- **Scopes.** Both arches, Upper, Lower, or Tooth NN (the tooth selected in the model).
- **Choices.**
  - **Stainless steel** (one button).
  - **O-tie**: the eight colours, arrow-key navigable at one tab stop.
  - **Remove** for the current scope.
- **Applying** replaces whatever the scope's teeth carried and never stacks. Teeth outside the scope keep their ligature.
- **Status line.**
  - "20 of 20 tied · stainless steel"
  - "20 of 20 tied · 10 steel, 10 O-ties"
  - "Tooth 34 · Red O-tie"
  - "No ligature on tooth 12."
  - A molar selection: "Tooth 36 has a molar tube: no ligature.", with every choice disabled.
- **Mixed arrangements** show no choice as pressed.
- **Preserved from D6F:** keyboard flow, Escape and focus return, outside-click behaviour (the shared `ViewerPopover`, unchanged), session-local state and the empty default.

## Live behaviour

All of the following were verified in the browser (`verification/verify-d6g-output.txt`, 85 checks, all passing):

- **Edits and wire changes.** Ligatures follow tooth translation and rotation and return exactly on Reset tooth. They re-fit to every wire size and material. A material-only change rebuilds nothing.
- **Visibility.** Brackets off hides the ligatures. Wire off keeps them with the same geometry. Arch isolation hides the opposite arch. A hidden tooth shows no ligature.
- **Case switch.** Switching case starts clean.
- **Resources.**
  - Camera orbits and idle frames: 0 uploads and 0 program links.
  - Applying steel to 20 brackets costs 30 buffer uploads once.
  - GL buffers are stable over six steel → O-tie → none cycles (202 → 202).
  - The console is clean on desktop, 768 px and 390 px.

## Verification

| Check | Result |
| --- | --- |
| `npm run validate:v1` | passes (D6F contracts carried forward, D6G contracts added) |
| `./node_modules/.bin/tsc -b` | exit 0 |
| `npm run test:gingiva` / `test:archwire` / `test:o-ties` | 7/7, 12/12, 14/14 |
| `npm run test:steel-ligatures` (new) | 18/18 |
| `npm run build` | passes (pre-existing chunk-size warning only) |
| Python contracts | 22/23; the one failure is the known Windows CRLF landmark test (Bug Fix Plan, not reopened) |
| O-tie parity vs D6F | 648 O-tie geometries byte-identical |
| Pixel parity vs D6F | 0 differing pixels at all 18 matched cameras (both cases × front, 12–22, 43–45 × off, Pearl, Silver grey) |
| Offline check against the frozen GLBs | 36 runs (6 variants × .016 / .019 × .025 × local radius 0.72 / 0.85 / 1.07): 0 vertices inside a bracket, parity-confirmed; wire gap ≥ 0.05; bracket clearance ≥ 0.20 local |
| Browser functional checks | 85/85 |

The 18 steel unit tests cover:

- eligibility and the empty default;
- exclusivity, scopes, mixed arrangements, replacement and removal;
- the gauge and the material;
- closed, connected, outward, fold-free meshes;
- smoothness, and no self-intersection at more than 1.9 r;
- the twist: strands touching, more than 1.25 turns, compact, in the corner, ends lingual;
- legs facial to and touching the wire;
- hook clearance;
- mirror and chirality;
- geometry keys and rigid transforms;
- viewer and control contracts.

They run at the measured span of bracket scales. The stress crossings are those of the O-tie contract; case 1's 45 offset is kept in proportion to each family's stem height.

### World-space intersections

Source: `verification/world-intersections-steel.txt`, both cases, .016 NiTi and .019 × .025 SS.

**Case 1:** no steel vertex inside any crown, gingiva, bracket or wire. Closest approaches:

| To | Closest (world) | Closest (local) |
| --- | --- | --- |
| Wire | 0.005 | 0.06 |
| Own bracket | ≥ 0.016 | 0.2 |
| 21 crown | 0.018 | — |

**Case 0, conditions that come from the brackets and wire (not new):**

- **Deep-bite overlaps.** The lower ligatures on 31, 41, 42, 44 and 45 reach the upper crowns because those brackets already sit inside the upper crowns, by up to 1.04. The deepest steel contact is 45 vs 15 at 0.90 world; D6F O-ties reach 1.02.
- **43 vs the 44 crown.** The 43 ligature meets the 44 crown where it wraps the D6E archwire, which itself runs 0.71–0.92 inside that crown (the 43–44 deviation).

**Case 0, one new marginal contact:** the tip of the 21 pigtail rests against its own enamel, 1 vertex 0.004 world (0.036 local) inside. The 21 bracket itself already sits 0.286 inside that crown.

All of these remain Bug Fix Plan territory. No tooth-specific offset was added to hide them.

### Performance

Measured on Intel UHD (ANGLE D3D11), Chrome 159, with research-preview production builds of D6F (git archive 2fa7e89) and D6G. Raw outputs are in `verification/perf-*.txt`.

| State | 1280×800 | 1920×1080 ×1.5 |
| --- | --- | --- |
| Off, D6F → D6G | 60 fps, 61 draws, ~953 k tris (identical) | 41.0–42.9 → 42.0–42.4 fps |
| 20 Pearl O-ties, D6F → D6G | 60 fps, 81 draws, ~1,044 k tris (identical) | 39.4–40.9 → 39.1–41.9 fps |
| 20 steel | 60 fps, 80–81 draws, ~992 k tris (+20 draws, about +39 k tris, half the O-ties' +90 k) | 40.6–42.3 fps |
| 20 steel + both .019 × .025 SS | 60 fps | 39.7–40.8 fps |

At 1920×1080 ×1.5 the integrated GPU is fill-rate bound in every state, including D6F with nothing applied. Steel adds no measurable cost.

## Evidence boards

All six are genuine screenshots of the real viewer: Vite dev servers of each build, with read-only scene access for exact cameras. Nothing is retouched or generated, and the only post-processing is scaling and layout.

1. `d6g-board1-d6f-vs-d6g.jpg`: D6F Pearl, D6G Pearl and D6G steel, both cases, three matched cameras.
2. `d6g-board2-steel-anatomy.jpg`: 11, 13 and 14 in frontal, oblique, side and occlusal views, with twist close-ups. Left and lower variants: 21, 23, 33, 41, 44, and 45's steep inherited crossing, plus mirrored twists.
3. `d6g-board3-twist-engagement-wires.jpg`: .016 NiTi vs .019 × .025 SS, wire shown and hidden, including a twist close-up.
4. `d6g-board4-comparison-mixed.jpg`: none, Pearl, Silver grey and steel; mixed by arch, and alternating tooth by tooth.
5. `d6g-board5-full-appliance-both-cases.jpg`: both cases, 20 steel ligatures, five views plus lower right.
6. `d6g-board6-controls-editing.jpg`: the panel states (default, all steel, mixed, molar); tooth replacement and removal; translate, rotate and Reset tooth; 390 px and 768 px.

## Reproducing

Browser checks live in `browser-checks/`, a playwright-core harness for Chrome. Run them against `npx vite` (the D6G checkout) and, for the comparisons, against a dev server of `git archive 2fa7e89` with its own node_modules `.vite` cache:

```
BM_BASE=http://localhost:5330 node verify-d6g.mjs <out>
BM_BASE=<D6G> BM_D6F=<D6F> node captures-d6g.mjs <captures> && node compose-d6g.mjs <captures> <out>
node pixdiff.mjs <captures> b1-c1-front-d6f-off.png:b1-c1-front-d6g-off.png ...
BM_BASE=<research-preview build> W=1280 H=800 DPR=1 node perf-d6g.mjs
LIG=steel node wexport-lig.mjs <case> [ss:.019 × .025] <json> && node wcheck.mjs <json>...
node sides.mjs <case> ; node gauge.mjs
```

Offline checks are in `verification/`. Run them from the repo root:

- `node reconstruction/outputs/d6g-steel-ligatures/verification/o-tie-parity.mjs`
- `node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/d6g-steel-ligatures/verification/steelcheck.mjs <local radius>`

`glb.mjs` holds the repo path.

## Limitations

- **Uniform shape.** The steel is illustrative and has one relaxed shape per family. Pitch, number of turns and pigtail length do not vary, and there is no tightening, activation or wire deflection.
- **No other styles.** No figure-eight, Kobayashi, laceback or continuous ligation.
- **Pigtail on the enamel.** It is tucked toward the enamel by a fixed bend. Where a bracket is already sunk into its crown (case 0's 21), the tip can touch the enamel (0.004 world).
- **The wire is not moved.** At the tie planes the inherited D6E wire is up to 6.6 local units off the slot line in case 1 (45, 43), and further in case 0's 43–44 segment. The legs follow the live crossing around it. A later wire fix will straighten them with no D6G change.
- **Inherited case 0 overlaps.** The deep-bite and crowding overlaps are unchanged; see the world-space table above.
