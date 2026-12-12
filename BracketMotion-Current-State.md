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

**Repository migration is COMPLETE. Domain/Vercel cutover remains before clinical visual work resumes. D6C-2R1 remains open and is not yet frozen.**

On 12 December 2026, active BracketMotion source moved to `omariwest/BracketMotion` on `main`; standalone GitHub CI passed. The old DentAIstudy `bracketmotion` branch is now historical fallback only. The founder owns `bracketmotion.com`.

Vercel cutover is currently blocked only because the Vercel GitHub App has not yet been granted access to the new repository. Once that repository permission is enabled, create/link the dedicated `bracketmotion` Vercel project, attach `bracketmotion.com` + `www.bracketmotion.com`, then complete Namecheap DNS. After infrastructure is stable, visual development resumes with the planned Blender-capable worker workflow.

**D6C-2R1 — repeat long-axis / bracket orientation correction — ENGINEERING COMPLETE; FOUNDER BROWSER VISUAL APPROVAL PENDING.**

D6C-1 is **PASSED** and remains frozen.

The first D6C-2 attempt was **REJECTED by the founder on 11 December 2026** after browser review. It over-rotated multiple brackets/tubes and made several appliances read less centered than the previously approved D6C-1b baseline. That rejected orientation logic must not be restored.

D6B remains **PASSED**.

## Last completed task — D6C-2R1

Implemented on 11 December 2026. **Engineering/build complete; founder browser visual approval pending.**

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

The validator explicitly rejects the failed vertex-band D6C-2 logic and protects the conservative D6C-2R1 contract.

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

- D6C-2R1 requires founder visual approval;
- D6C-1 appliance proportions are frozen and should not be reopened during this orientation review;
- molar tubes intentionally retain their accepted D6C-1b orientation in this repeat;
- the public research crown reconstruction remains visibly faceted and must not drive unnecessary appliance redesign;
- natural tooth color/material presentation remains a later task.

## Next allowed task

### Founder visual review — D6C-2R1

Review:

`https://bracketmotion-preview-f5skuzz7w-amarsaaliomer-6121.vercel.app/appliance-preview`

Judge **orientation and visual centering only** against the accepted D6C-1b baseline.

If approved:

**D6C-3 — whole-arch final visual calibration review only.**

## Remaining planned gates

**10 gates remain including the current D6C-2 founder approval gate. Once D6C-2 is approved, 9 planned gates remain:**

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

## Immediate handoff sentence

If this file is current, the next assistant should continue from:

**Active repository is now `omariwest/BracketMotion` / `main`. First verify the Vercel GitHub App can access this repository, create/link the dedicated Vercel project, attach `bracketmotion.com` and `www.bracketmotion.com`, and verify DNS. D6C-2R1 remains open. After infrastructure is stable, resume visual development using the new Blender-capable execution workflow.**
