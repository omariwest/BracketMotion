# BracketMotion — Current State

> **Authoritative execution state.**
>
> **Repository:** `omariwest/BracketMotion`
>
> **Stable branch:** `main`
>
> **Legacy source:** `omariwest/dentaistudy-site` branch `bracketmotion` is frozen as migration fallback; new work belongs here.
>
> **Historical snapshot:** legacy DentAIstudy branch `bracketmotion-archive-v135`.

## Current gate

**Standalone repository migration and production domain/Vercel cutover are COMPLETE. D6C-2R1 was REJECTED by the founder on 13 December 2026. D6C-2R2 lower-canine correction is ACCEPTED and frozen.**

On 12 December 2026, active BracketMotion source moved to `omariwest/BracketMotion` on `main`; standalone GitHub CI passed. The old DentAIstudy `bracketmotion` branch is now historical fallback only. The founder owns `bracketmotion.com`.

Production infrastructure cutover completed on 13 December 2026. The dedicated Vercel project, custom domains, Namecheap DNS and TLS are now configured. Visual development may resume with the planned Blender-capable worker workflow.

**D6C-2R1 — REJECTED by founder visual review on 13 December 2026. Multiple brackets remain visibly misaligned with the clinical long axis of their crowns. Do not freeze or restore this result.**

D6C-1 is **PASSED** and remains frozen.

The first D6C-2 attempt was **REJECTED by the founder on 11 December 2026** after browser review. It over-rotated multiple brackets/tubes and made several appliances read less centered than the previously approved D6C-1b baseline. That rejected orientation logic must not be restored.

D6B remains **PASSED**.

## Last completed infrastructure task — standalone production cutover

Completed on 13 December 2026.

- Vercel GitHub App access is installed for the standalone repository;
- dedicated Vercel project `bracketmotion` is linked to `omariwest/BracketMotion` / `main`;
- initial standalone production deployment from commit `15b99a67eeba774a46c34be95dff0290b468f170` reached **READY**;
- `bracketmotion.com` is the primary custom domain;
- `www.bracketmotion.com` is verified and configured as an HTTP 308 redirect to the apex domain;
- Namecheap apex DNS uses Vercel A records `216.198.79.1` and `64.29.17.1`;
- Namecheap `www` uses CNAME `b98dc2277ec4e071.vercel-dns-017.com`;
- existing Zoho verification, SPF, DKIM and MX records were preserved;
- Vercel reports both custom domains correctly configured and has auto-renewing TLS certificates for both hostnames.

Infrastructure no longer blocks clinical visual work.

### Deferred housekeeping — CephViT release hosting

The verified CephViT ONNX browser model is still hosted as a GitHub Release asset in `omariwest/dentaistudy-site` and is fetched by `scripts/fetch-ceph-model.mjs` using fixed size/SHA verification. This is intentional for now: it is stable, it does not couple the model to the BracketMotion Supabase/Gemini clinical-reasoning function, and moving the binary adds avoidable migration work/risk while core product gates remain unfinished. Re-home the release asset into `omariwest/BracketMotion` only after the site is otherwise complete, then verify identical bytes/build behavior before retiring the legacy release.

## Rejected clinical task — D6C-2R1

Implemented on 11 December 2026 and visually reviewed on 13 December 2026. **REJECTED by founder.**

This is a clean repeat from the accepted D6C-1b placement baseline, not a patch on top of the rejected D6C-2 result.

The rejected D6C-2 approach used extreme gingival/occlusal vertex-band averages. On the faceted research crowns those bands could be asymmetric and produced exaggerated rotations.

D6C-2R1 now:

- uses the accepted D6C-1b orientation as the default baseline;
- leaves all molar tubes exactly on that baseline;
- estimates bracket long-axis direction from the whole projected crown silhouette rather than extreme vertex bands;
- applies no correction when the crown does not show a clearly dominant vertical axis;
- clamps any accepted correction to a maximum of 10 degrees;
- preserves the existing mesiodistal measurement axis, family handedness, D6C-1b scale map, frozen geometry and slot/lumen anchoring.

Code commit:

- `d86400a3976fdd26e7d6be2fbd66d94e7a2f0bda`

Verification:

- GitHub Actions run `48808374567` — **SUCCESS**;
- Vercel preview deployment `dpl_BbXns3wf3YtAmEx25vaGC5T1TGQX` — **READY** from the exact code commit;
- review URL: `https://bracketmotion-preview-f5skuzz7w-amarsaaliomer-6121.vercel.app/appliance-preview`.

The validator rejects the earlier vertex-band D6C-2 logic, but D6C-2R1 is also visually rejected and must not be treated as an accepted orientation contract. Founder review showed that the whole-crown silhouette/PCA-style heuristic still produces clinically obvious long-axis errors on multiple crowns.

### Rejected D6C-2 attempt — do not restore

Rejected code commit:

- `21f90d806d050ca2fb43d5b0bb189e3f37dc6fcd`

Reason for rejection:

- excessive appliance rotation;
- visually poorer centering on several crowns;
- molar tube orientation worsened despite D6C-1b already being acceptable.

### D6C-1 passed

Founder-approved and frozen values:

- upper central + lateral incisors → `0.84`;
- upper canine → `0.82`;
- upper + lower premolars → `0.76`;
- upper + lower molar tubes → `0.86`;
- lower central + lateral incisors → `0.94`;
- lower canine → `1.02`.

### D6B passed

Stainless appliances and the mirror-polished round NiTi wire are founder-approved and protected from unrelated D6C changes.

## Frozen appliance geometry — do not casually reopen

The appliance-geometry phase is complete.

### Standard twin
**D2R2 — FROZEN**

Used for incisors.

### Canine
**D2R3A-R7 — FROZEN**

Dedicated rhomboidal canine body with handed variants and approved hook language.

### Premolar
**D2R3B-R1 — FROZEN**

Common first/second premolar family, straight rather than rhomboidal, with handed variants.

### Molar
**D4B — FROZEN**

Handed generic direct-bond molar buccal-tube family for first and second molars.

Do not change these meshes merely to compensate for bad lighting, material response, provisional viewer placement, or wire presentation.

## Canonical family mapping

- incisors → D2R2 standard twin
- canines → D2R3A-R7
- first + second premolars → D2R3B-R1
- first + second molars → D4B

The current viewer uses the frozen local GLB assets and actual slot/lumen landmarks.

## Current visible problems

Known remaining issues / review boundaries:

- D6C-2R2 is accepted and frozen for 33/43; no further canine orientation changes are authorized in this pass;
- D6C-1 appliance proportions are frozen and should not be reopened during this orientation review;
- molar tubes intentionally retain their accepted D6C-1b orientation in this repeat;
- the public research crown reconstruction remains visibly faceted and must not drive unnecessary appliance redesign;
- natural tooth color/material presentation remains a later task.

## Current worker environment — ready

The new bounded-worker setup is complete on the founder's Windows machine.

- clean local clone: `D:\Business\BracketMotion\BracketMotion-live\BracketMotion`;
- Codex is opened on this clone and has read `AGENTS.md` plus all four project handoff documents;
- Antigravity is opened on the same clone and has independently read the same project documents;
- both workers correctly identified `omariwest/BracketMotion` / `main`, the frozen appliance families and the D6C-2 gate;
- Antigravity imported the existing Blender MCP as plugin `blender-mcp`;
- Blender MCP was upgraded and verified at protocol `19`, addon `2.3`, connected to Blender `5.3.0`;
- no worker should edit the same files/assets concurrently; use isolated task branches/worktrees once parallel editing begins.

Worker roles are controlled, not autonomous:
- lead assistant = director / task splitter / reviewer;
- Codex = primary engineering/code inspection + implementation worker;
- Antigravity = browser/visual inspection + second bounded worker, with Blender MCP available;
- founder = final clinical/visual approval.

### Temporary worker availability — 16 December 2026

Antigravity/Gemini is currently near its weekly usage limit and has a multi-day reset window. Do not stop the project waiting for it.

Until its quota returns:
- Codex is the active implementation/engineering worker;
- use the existing Antigravity visual findings as frozen evidence where already sufficient;
- for new visual acceptance, the lead assistant + founder should review the live preview/screenshots directly;
- do not let Codex make an unreviewed clinical/visual acceptance decision merely because Antigravity is unavailable;
- resume normal strength-based two-worker routing when Antigravity access returns.

## D6C-2R2 diagnosis completed

Independent visual and engineering diagnosis was completed after the D6C-2R1 rejection.

### Antigravity visual findings

Antigravity inspected the live preview itself in Front, Right, Left, Upper and Lower views.

Most important orientation failures:
- lower canines **43 and 33** show a symmetric long-axis failure: crowns visibly incline mesially while brackets remain too upright / counter-rotated;
- upper molars **16 and 26** show visible tube-tip errors;
- second molars **17, 27, 37 and 47** show repeated mesial/occlusal placement problems, with 47 also showing a stronger tip error;
- lower molar **36** shows a milder tube-tip/centering problem;
- **25** has a pronounced vertical/occlusal step, but this is a height/whole-arch issue and must not be mixed blindly into the current long-axis correction task.

Placements reported as broadly acceptable and worth protecting include upper incisors 11/21/12, upper canines 13/23, lower incisors 31/32/41/42, lower first premolars 34/44, lower second premolar 35 and lower first molar 46.

### Codex engineering findings

Codex confirmed that `crownFacialLongAxis()` is not a true clinical crown-axis measurement. It projects **all crown vertices** into a 2D frame and derives a covariance/PCA-style dominant direction. Lingual geometry, occlusal anatomy, cusps, faceting and asymmetric reconstruction therefore influence an axis that should represent the visible facial clinical long axis.

Founder-approved fixed matrices bypass the automatic orientation only for:
- 11
- 13
- 14
- 15
- 16

The remaining case-1 teeth still depend on automatic orientation logic.

Codex initially proposed removing the PCA correction and falling back to the global gingival baseline. **That proposed fix is NOT approved** because the visual evidence on 33 and 43 proves that a globally upright bracket would preserve an existing clinical long-axis error.

## D6C-2R2 facial-surface investigation result — rejected before implementation

Codex completed the read-only validation of the proposed facial-visible-surface / centerline replacement.

Result: **NOT YET STABLE. No implementation was approved.**

Key findings:

- on many visually acceptable teeth, the proposed facial centerline stayed close to the current whole-crown PCA result;
- on the known lower-canine failures 33 and 43, the validated facial centerline also stayed close to the current result and would change orientation by only about 1 degree;
- therefore it does **not** naturally recover the clinically visible 8–12 degree canine discrepancy;
- the earlier exploratory approximately ±34 degree values came from an arbitrary extreme-depth subset and are not valid correction angles;
- lower canine facial halves and first premolars showed unstable split-axis behavior, so confidence is insufficient for automatic use;
- no production thresholds, correction caps, source files, Blender assets or project state were changed.

This validation successfully prevented another blind implementation.

## D6C-2R2 automatic-axis investigations — stopped before implementation

Three read-only replacement strategies were tested after the D6C-2R1 rejection. None was allowed into production.

### 1. Facial-visible-surface centerline
**Rejected — NOT YET STABLE.**

It stayed close to the current PCA result on the known lower-canine failures 33/43 and showed unstable gingival-vs-occlusal behavior on some canines/premolars.

### 2. True frontmost facial depth envelope / deepest ridge
**Rejected — NOT YET STABLE.**

The depth envelope was numerically convergent, but the ridge often followed cusps or local facial prominences rather than a clinical crown axis. It did not naturally correct 33/43 and moved some acceptable controls by several degrees.

### 3. Clinically grounded geometric landmarks
**Rejected — NOT YET STABLE.**

The reconstructed crown meshes do not expose a consistent semantic cervical margin. Several are closed manifold meshes with no boundary edges; others contain inconsistent fragments. Occlusal/cusp extrema are often single vertices rather than reliable regions. The endpoint stress test again failed to correct 33/43 and could disturb acceptable controls.

**Conclusion:** stop iterating generic automatic crown-axis heuristics on these reconstructed meshes. The evidence now shows that the available crown geometry does not contain a sufficiently trustworthy generic clinical long-axis signal for this gate. No source files, Blender assets, production thresholds or viewer behavior were changed by these investigations.

This investigation phase saved full implementation/deploy/visual-review cycles by rejecting weak methods before code changes.

## D6C-2R2 visual target confirmed

Antigravity re-inspected the live preview across Front, Right, Left, Upper and Lower views, focusing only on non-molar bracket long-axis orientation.

High-confidence visual target:

- **43** — rotate clockwise approximately **10–15°**;
- **33** — rotate counterclockwise approximately **10–15°**.

All other non-molar teeth were visually acceptable enough to protect for this bounded step.

- **22** showed only a mild possible 4–6° correction with Medium confidence and is intentionally deferred;
- molars remain excluded because their visible problems mix orientation, placement and height and should not be folded into this canine-only correction.

This visual target was implemented as the smallest controlled public-case correction, without inventing another generic crown-axis heuristic.

The bounded case-1 implementation was completed on branch `codex/d6c-2r2-case1-canine-correction`, commit `43cd696c8a9f6932f12be3e7f685572afa5435aa`, and passed read-only visual verification:

- 33: **PASS**;
- 43: **PASS**;
- all other non-molar teeth remained visually unchanged;
- 22 remained unchanged;
- molars were not part of this acceptance and remain outside this bounded pass.

The case-1 lower-canine correction is now **ACCEPTED and FROZEN**:

- 33 → approximately `-12°`;
- 43 → approximately `+12°`.

This is a public case-1 visual calibration correction, not a universal clinical crown-axis algorithm.

## D6C-P2 landmark-transfer proof — research-only

On branch `codex/d6-landmark-transfer-proof`, the corrected canonical landmark patches were transferred through the pinned SSM point correspondence into public case 1 and held-out public case 0. The proof averages each stored patch, applies the existing fitted lower-arch `RELA_R`/`RELA_T` transform, derives an O→G / M→D / landmark-plane facial frame, and renders frozen bracket silhouettes beside a research reconstruction of the current production frame.

Outputs are under `reconstruction/outputs/d6-landmark-transfer-proof/`. This proof does not modify `ClinicalViewer.tsx`, appliance meshes, materials, wire, D6C-1 scales or approved production matrices. It is evidence for the landmark architecture only; it does not advance a founder visual/clinical gate or integrate the method into production.

## D6C-P3-0a complete — 28-tooth canonical picker, research-only

On branch `codex/d6c-p3-28-tooth-annotation`, the canonical SSM payload now contains all 28 supported permanent teeth with 1,500 original points per tooth. The picker supports O/G/M/D on every tooth, BG on all eight molars, version-scoped localStorage persistence, undo/reset and confirmed clear-all. The existing 11 canonical arrays were verified unchanged, and the frozen 11-tooth landmark JSON was not imported or modified. No landmark transfer or production integration was added.

## D6C-3 visual review result — bounded correction required

Antigravity completed the read-only whole-arch review across Front, Right, Left, Upper and Lower views after the accepted D6C-2R2 canine correction.

Protected regression status:
- 33 / 43 remain **PASS**;
- all other non-molars remain unchanged;
- 22 remains unchanged.

High-confidence **must-fix before D6C-3 can pass**:

- **25** — moderate-to-severe vertical height error creating a pronounced upper-left archwire step;
- **16** — moderate tube tip error, approximately 10–15°;
- **47** — moderate mesiodistal centering + vertical height error and moderate tip error, approximately 10–12°;
- **17** — moderate mesiodistal centering + slight vertical height error with mild tip, approximately 3–5°;
- **27** — moderate mesiodistal centering + slight vertical height error with mild opposite tip, approximately 3–5°;
- **37** — moderate mesiodistal centering + vertical height error with mild tip, approximately 5°;
- **36** — mild-to-moderate mesiodistal centering + tip error, approximately 6–8°;
- **26** — mild-to-moderate tube tip error, approximately 6–8°.

Minor/acceptable findings are deferred: 22, 15, 45 and negligible 14/44/34 variation.

## Next allowed task

### D6C-3 — read-only engineering mapping before correction

Use Codex on **Medium**, read-only first.

Map each of the eight must-fix visual findings to the existing case-1 placement/orientation implementation and determine the smallest safe correction structure before editing:

- identify which issues are rotation-only versus translation/height;
- identify the exact local axes/signs that correspond to AG's visual directions;
- determine whether the existing case-specific matrix/override structure can be extended cleanly;
- protect frozen 33/43, 22 and all visually acceptable teeth;
- do not reopen appliance geometry, D6C-1 scale, materials, wire or slot/lumen anchors;
- do not invent another universal crown-axis heuristic;
- explicitly flag the special status of 16 because it already has an approved case-1 matrix and should only be reopened if the D6C-3 visual evidence requires a bounded case-specific refinement.

After the mapping is reviewed, implement in the smallest bounded wave(s), deploy a preview, and use founder/lead-assistant visual review while Antigravity is quota-limited.

## D6C-3 engineering mapping result — code paths confirmed, signs still to resolve

Codex completed the read-only D6C-3 mapping.

Confirmed correction structures:

- **25** — automatic premolar path; vertical translation only; move gingivally.
- **16** — approved case-1 matrix; rotation-only refinement must be applied after the matrix and pivoted around the slot/lumen anchor.
- **47** — automatic molar path; distal + gingival translation + tip rotation.
- **17 / 27 / 37** — automatic second-molar path; distal + gingival translation + small tip rotations.
- **36** — automatic first-molar path; distal centering + tip rotation.
- **26** — automatic first-molar path; tip rotation only.

Recommended implementation waves remain:

1. 25 alone;
2. 16 alone;
3. 17 / 27 / 37 / 47;
4. 26 / 36.

Before editing, convert the accepted visual clockwise/counterclockwise directions into exact local-axis signs and derive a conservative geometry-based translation magnitude for 25. No broad re-diagnosis is needed.

## D6C-3 signed calibration mapping — Wave 1 authorized

Codex completed the read-only signed calibration mapping against the actual case-1 GLB.

Key accepted engineering targets:

- **25** — vertical translation only; move approximately **+2.04 model units along `gingival`**. This is geometry-derived from the current slot height and the neighboring 24/26 wire path, and is the minimum measured shift to remove the pronounced local archwire step.
- **16** — approximately **+12°** slot/lumen-pivoted post-matrix rotation; translation 0.
- **47** — approximately **+10°** rotation and approximately **+2.68 units gingival**; distal direction is known but distance remains unresolved.
- **17** — approximately **+4°** rotation and approximately **+0.84 units gingival**; distal distance unresolved.
- **27** — approximately **+4°** rotation and approximately **+1.02 units gingival**; distal distance unresolved.
- **37** — approximately **-5°** rotation and approximately **+1.69 units gingival**; distal distance unresolved.
- **36** — approximately **-7°** rotation; distal direction known but distance unresolved.
- **26** — approximately **-6°** rotation only.

All rotations are to be applied around the existing slot/lumen pivot. Translation moves the complete appliance pose so the wire anchor follows automatically.

Because molar mesiodistal distances are not geometry-supported yet, do not implement those translations blindly.

### Next allowed implementation

**D6C-3 Wave 1 — tooth 25 only**

Implement only the case-1 gingival translation for 25, approximately **+2.04 model units**, with:

- no rotation;
- no mesiodistal translation;
- no changes to 24, 26 or any other tooth;
- no changes to 33/43, 22, approved matrices, frozen meshes, scale, materials, wire appearance, slot/lumen anchors or viewer architecture.

Create an isolated task branch, run validation/build, commit locally, then stop for preview publication and founder/lead-assistant visual review before proceeding to Wave 2.

## Remaining planned gates

**9 planned gates remain after accepted D6C-2R2:**

1. D6C-3 whole-arch final visual calibration review.
2. Natural tooth material/color presentation.
3. Archwire material/size/cross-section controls.
4. O-ties.
5. Steel ligatures.
6. Power chains.
7. Coil springs.
8. Interarch elastics.
9. Final mechanics integration/regression.

## Blocked until D6C calibration approval

Do not advance to auxiliaries or final mechanics integration until D6C-1 through D6C-3 are accepted.

## Active repository layout

The active branch has been cleaned so takeover does not require reading historical debris.

- `BRACKETMOTION-START-HERE.md` — first takeover file.
- `BracketMotion-Product-Identity.md` — stable identity and permanent boundaries.
- `BracketMotion-Current-State.md` — this living execution state.
- `BracketMotion-Decision-History.md` — concise reasoned history.
- `frozen-assets/` — canonical final appliance sources only.
- `public/appliances/` — served viewer copies.
- `bracketmotion-archive-v135` — exact pre-cleanup historical snapshot.

Repository cleanup completed on 10 December 2026:

- 129 legacy master trackers and obsolete handoff/report documents were removed from the active branch;
- the old `bracketmotion-site/folder/` research tree was removed from the active branch;
- only canonical final appliance inputs remain under `frozen-assets/`;
- the real viewer and validator paths were updated in place;
- GitHub Actions run `48364776335` passed the active viewer V1 validation + TypeScript job on the cleaned layout.

Old v7–v135 trackers, obsolete handoffs, rejected Blender iterations, proof screenshots and diagnostics are intentionally absent from the active branch.

## Existing viewer architecture that should be preserved

`src/ClinicalViewer.tsx` remains the real viewer foundation.

Preserve:

- React Three Fiber / Three.js architecture;
- existing tooth traversal;
- selectable/movable individual teeth;
- corrected tooth-relative appliance transforms;
- absent-tooth filtering;
- upper/lower arch grouping;
- FDI anatomical wire ordering;
- real bracket slot / molar lumen wire anchors;
- existing five camera views;
- existing clinical controls and responsive layout.

Do not resurrect old procedural box-style appliance geometry.

## D6C-P3 outcome - landmark-driven placement accepted

D6C-P3-0 through P3-3 completed the 28-tooth canonical annotation, offline frame export, viewer integration, surface seating and handedness correction. The landmark-driven architecture is accepted for the research preview. It uses transferred clinical frames, preserves frozen appliance families/scales/materials, keeps tooth-relative parenting and retains the generic PCA fallback only for models without a frame manifest.

The earlier case-specific calibration waves and temporary legacy preview comparison are superseded and removed from production viewer code. The committed case-0 and case-1 preview pairs remain research assets; reconstruction accuracy is independently unverified, units remain unverified and `clinical_approval` remains false.

Known limitation: the case-0 lower 43-44 wire segment still intersects a crown in the independent placement report. This is documented for review and does not authorize wire redesign. Molar O-landmark review remains deferred.

## Clinical/product truth

BracketMotion is currently a **photo-first, clinician-reviewed visual orthodontic planning and communication tool**.

The five-photo reconstruction is an approximation, not a scan or digital impression.

Current appliance placement and mechanics are illustrative and clinician-reviewed. Do not claim:

- manufacturing accuracy;
- bracket prescription accuracy;
- exact mm placement;
- exact force/torque/stress/strain;
- biologic movement prediction;
- treatment-time prediction;
- autonomous treatment planning.

The visible product label/boundary remains:

**Photo-guided approximation · clinician review required.**

## Historical D6C-3 handoff - superseded by D6C-P3

If this file is current, the next assistant should continue from:

**Active repository is `omariwest/BracketMotion` / `main`. D6C-2R2 is accepted and frozen. D6C-3 visual review and engineering mapping are complete. The next allowed action is D6C-3 Wave 1 implementation for tooth 25 only: approximately +2.04 model units along the existing gingival direction, with 0 rotation and 0 mesiodistal translation. The founder has already run GitHub Desktop Fetch origin → Pull origin on `main` and has NOT yet sent the implementation prompt to Codex. Do not repeat setup or diagnosis first. Continue the same Codex conversation on Medium, create an isolated task branch, implement tooth 25 only, run TypeScript + validator, commit locally, do not terminal-push, and stop for preview/visual review. Antigravity/Gemini is temporarily quota-limited, so Codex is the active worker; use founder + lead-assistant visual review until AG returns.**

### Exact next Codex task contract

The next assistant should preserve this bounded implementation contract:

- task: **D6C-3 Wave 1 — tooth 25 only**;
- create an isolated task branch from current `main`;
- apply approximately `+2.04` model units along existing `gingival`;
- rotation = `0`;
- mesiodistal translation = `0`;
- purpose: remove the pronounced local upper-left archwire step between 24, 25 and 26;
- protect 24, 26, 33, 43, 22 and all other accepted teeth;
- protect approved matrices, D6C-1 scales, frozen meshes, materials, wire appearance, slot/lumen anchors, tooth-relative behavior and viewer architecture;
- use the existing responsible case-1 placement structure; do not create a new generic heuristic or parallel placement system;
- run `./node_modules/.bin/tsc -b`;
- run `npm run validate:v1`; if it reaches the known unrelated cephalogram SVG clipping failure, report it accurately rather than treating it as a D6C regression;
- commit locally on the task branch;
- **do not push from terminal** because local Git authentication has been unreliable;
- do not update documentation yet;
- do not proceed to molars;
- report exact file changed, exact correction, scope, TypeScript result, validator result, branch name, full commit SHA and git status;
- then stop for visual review.

### GitHub Desktop state at handoff

At the moment of this handoff:

- current local branch should be `main`;
- latest `main` was already pulled by the founder;
- **do nothing else in GitHub Desktop before sending the Codex Wave 1 prompt**;
- after Codex commits locally, the lead assistant must explicitly tell the founder the next GitHub Desktop action, expected to be **Publish branch** if the implementation is clean.
