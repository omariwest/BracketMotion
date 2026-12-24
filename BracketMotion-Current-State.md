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

## Resume here — 24 December 2026, Manila

**Paused before D6C-P3-0a. The founder has taken no action since the picker prompt was prepared.** Claude's plan is still at “Accept this plan?” in VS Code. Neither Yes option was selected. The next Codex prompt below is **unsent**. Only the picker task is queued. No P3 code has been reported and annotation, integration and merge remain pending.

| Item | Verified handoff state |
| --- | --- |
| Stable docs and production | `omariwest/BracketMotion` on `main`. Use these handoff files even if the worker's branch has an older copy. |
| Research code to continue | [codex/d6-landmark-transfer-r1](https://github.com/omariwest/BracketMotion/tree/bd694ecfaf320612d44fb3e9dbe0770b3da4dff9) at `bd694ecfaf320612d44fb3e9dbe0770b3da4dff9`. Verified on GitHub. Last local Codex report was clean and the founder's screenshot showed this branch. Verify locally before editing. |
| Proposed new branch | `codex/d6c-p3-28-tooth-annotation`. No published P3 branch found at handoff. Base it on R1. Starting from stable main alone would omit the picker and proof. |
| Claude Code | Opus Medium, Plan mode, read-only review delivered. The architecture is accepted in principle with the corrections below. No Claude implementation. |
| GitHub Desktop | **Do nothing now.** No pull, switch, publish, merge or PR before the prompt. The new handoff on main leaves R1 pinned. Resolve the older branch's state-file changes deliberately during later integration. |

### First response from the next manager

After the requested takeover reading, give a short findings summary and the immediate action together. If nothing has changed, tell the founder to select **No, keep planning** in Claude Code and leave it idle. Open the **same Codex thread that completed R1, Medium**, and send the prompt below once. If the founder has since sent it, review the new result first. No setup rerun, new architecture review, AG task or annotation yet.

The old D6C-3 tooth 25 Wave 1 prompt in historical chats **was executed and rejected**. The canonical frame investigation, landmark picker and two-case proof were also completed. Do not send any of them again. [Decision History](BracketMotion-Decision-History.md) sections 19–21 explain the pivot. [START HERE](BRACKETMOTION-START-HERE.md) covers team routing, modes and quota fallback.

## Ready-to-send Codex prompt — P3-0a only

The following is the queued task. Read the latest handoffs from `main` without switching the working branch. This assignment supersedes the old Wave 1 instructions on R1. Preserve local changes if the observed state differs.

```text
Continue BracketMotion D6C-P3-0a — Complete canonical landmark picker.

The senior architecture review is complete. We have approved
the landmark-transfer architecture for further development.

This task is ONLY preparation of the complete 28-tooth
annotation tool. No production integration.

Start from the existing clean branch:
codex/d6-landmark-transfer-r1

Expected base commit:
bd694ecfaf320612d44fb3e9dbe0770b3da4dff9

Create a new branch:
codex/d6c-p3-28-tooth-annotation

Read AGENTS.md and required handoffs first. Read current GitHub
main docs without switching branches (fetch origin main and use
git show origin/main:<path> if needed). Ignore the
obsolete Wave 1 instructions in the older R1 handoff. If the
working tree is dirty or the base differs, report it and stop.

TASK

1. Add reconstruction/build_canonical_means.py.

Generate canonical SSM means for all 28 permanent teeth
excluding third molars, using the existing pinned upstream
commit:

4754279119ae871579b31877b2b24a308c73fc6d

2. Regenerate:
public/research/canonical-ssm-means.json

Requirements:
- All 28 FDI teeth.
- Exactly 1,500 points per tooth.
- Preserve original canonical indices 0–1499.
- Verify existing 11 tooth point arrays remain numerically
  identical to the previous data.
- No mirroring or synthetic tooth generation.

3. Extend src/ResearchLandmarkPicker.tsx to support:

11 12 13 14 15 16 17
21 22 23 24 25 26 27
31 32 33 34 35 36 37
41 42 43 44 45 46 47

4. Enable O, G, M and D for every tooth.

Enable BG for every molar:
16, 17, 26, 27, 36, 37, 46, 47.

Ensure BG cannot remain active on non-molars.

5. Preserve current working functionality:
- Screen-space point selection.
- Orbit and zoom.
- Click-versus-drag separation.
- Original point indices.
- Ten-point patches.
- Undo and reset.
- JSON export compatibility.

6. Add lightweight annotation persistence using localStorage,
scoped to the canonical dataset version, so refreshing or
accidentally closing the page does not destroy founder work.

Provide an explicit clear-all action with confirmation.

7. Do not automatically import or modify our existing
11-tooth landmark JSON. It remains frozen research evidence.
The founder will annotate missing teeth and selectively
recheck existing landmarks.

Do not implement landmark transfer or production integration.

Do not modify ClinicalViewer, appliance meshes, materials,
scales, wire, approved matrices, research proof calculations
or other production behavior.

Verify:
- 28 unique teeth × 1,500 points.
- Existing 11 canonical arrays unchanged.
- BG availability for all eight molars.
- TypeScript build.
- Reconstruction tests.
- npm run validate:v1. Report the known unrelated
  cephalogram failure separately if still present.

Commit locally. Do not push.

Report:
1. Branch and files changed.
2. Dataset verification.
3. Picker functionality and persistence.
4. Test results.
5. Full commit SHA.
6. Git status.

Stop for founder annotation.
```

## After Codex reports completion

Review the actual diff and checks before sending the founder into the tool. The old picker had a tooth-16-only BG guard. Expanding the FDI list alone is insufficient. Check 28 unique clouds of 1,500 points, preservation of indices 0–1499 and the original 11 arrays, molar-only BG, picking after orbit, undo/reset, refresh recovery, cancel/confirm clear-all, and partial JSON export. Use scratch test selections. Never clear founder work. The original picker passed AG QA, the expanded one has not been tested yet.

The last R1 report had a known cephalogram SVG clipping failure at `scripts/validate-v1.mjs:217`. Report the real result. Keep this issue separate from D6C work and resolve any outstanding CI failure before final sign-off.

For local founder review, run `npm run dev` in `D:\Business\BracketMotion\BracketMotion-live\BracketMotion` and use the actual Vite port with `/research-landmark-picker`. The dev gate also supports `VITE_BM_RESEARCH_PREVIEW=1`. Opening the landing page or an older deployment will not show this work. Save scarce AG usage for focused checks, especially the full 3D comparison. Its last reported 11% balance was a snapshot.

## P3-0b — annotation and data review, pending

The root `bracket-landmarks-proof-v1-complete-corrected.json` on R1 is frozen evidence. Keep the whole P2 script, tests, reports and comparison boards under `reconstruction/outputs/d6-landmark-transfer-proof/` intact. Read the exported data before accepting it. The word “corrected” in a filename does not guarantee landmark accuracy.

- Already recorded on 11 teeth — **11, 21, 13, 23, 24, 25, 26, 33, 43, 34, 16**.
- Founder can annotate the 17 missing teeth in one session — **12, 14, 15, 17, 22, 27, 31, 32, 35, 36, 37, 41, 42, 44, 45, 46, 47**. No need to divide them into small batches or repeat all existing teeth.
- O is the incisal or cusp reference, G the facial cervical reference, M and D mesial and distal facial references. BG is the buccal groove. Collect BG on 17, 27, 36, 37, 46 and 47. Recheck 16 and inspect 26 for a separate BG pick. Preserve the passing 26 baseline for comparison before enabling any changed contact behavior.
- The picker starts independently of the old JSON. Export a backup. When assembling `reconstruction/landmarks/bracket-landmarks-v2.json` later, merge explicitly by FDI and landmark, preserve provenance and ignore empty placeholders. Never let an empty export erase a previous tooth. Check the pinned source, centre index, coordinates, ten distinct patch indices including centre, and all required labels. Resolve conflicting selections with the founder.
- R1 swapped O/G after averaging for 11, 21, 24 and 25. Correct the source labels once in v2 for retained reversed entries. Check fresh annotations before applying any change. Do not carry a hardcoded FDI swap list into production.
- **25 M/D require review.** In the old JSON, M index 1297 is nearer 26, D index 223 nearer 24. This suggests reversed labels. Verify with the neighbouring canonical teeth before accepting or changing them.
- **16 BG requires review.** Index 815 is near the opposite wall from O/G (canonical x approximately −18 vs −27 to −28). Inspect from multiple views and repick if confirmed. An apparently good tube on a proof board cannot establish that the selected point lies on the buccal surface.

## P3 architecture agreed in principle — future work only

1. Define each tooth's landmarks once on its own canonical statistical shape model (SSM). Transfer the same ten original point indices per landmark to the fitted H5 and average each patch **before remeshing**. Do not assume mirroring or recover indices from GLB vertices.
2. In offline Python, generate `<case>.appliance-frames.json` alongside the GLB from the same fit. Proposed module `reconstruction/appliance_frames.py`, with an optional `export_emopt.py --landmarks` hook. Bind the GLB and landmark hashes, pinned upstream commit, coordinate convention and tooth IDs. The proposed schema is `bracketmotion-appliance-frames-v1` with unverified units and clinical approval false.
3. Match the exporter's lower-jaw pose exactly. Apply `RELA_R/T` once only if applied to the GLB. Check geometry per tooth, reject mismatches and test a deliberately wrong pairing. The old `NEW-photo-fit-case1.glb` and `demo-tag=1.h5` have no proven common origin. Obtain the actual matching fit or export a paired research GLB and manifest. Never infer identity from similar centroids.
4. Candidate frame uses O→G, M→D, an outward-facing normal and an orthogonal basis. Check direction, handedness, degeneracy and contact. The proof uses the mean of O/G/M/D as a candidate centre and blends with BG where present. Validate facial surface intersections and inspect misses. Use local buccal support when validated BG exists. The **bonding pad** seats against enamel at final scale. The tube lumen at local z = −6.8 anchors wire, while the pad is near +2.46. R1 placed the lumen on support. Do not reproduce that placement in production.
5. Add a gated manifest path to the existing `ClinicalViewer.tsx` and research preview. Bind scene coordinates to the base tooth-local pose after model centring. Preserve movement, saved offsets, absent teeth and real slot/lumen anchors. Bypass case detection, approved matrices and ±12° canine adjustments on the new path. Keep the generic BodyParts3D `/app` reference on its existing placement. If a requested manifest is invalid, surface an error. No silent fallback or mixed placement on the fitted arch.
6. Compare unchanged R1 frames numerically on cases 1 and 0. Document and separately test intentional corrections. Compare proposed `/appliance-preview?case=1` and `?case=0` against `&placement=legacy` on the **same geometry**, across Front, Right, Left, Upper and Lower. Those query controls are planned. Inspect all teeth, especially hook direction, 16/26 pad contact, 25 centring, 33/43 inclination, 34 and controls 13/23. Test tooth edits and generic reference regression. No wire-driven per-case nudges.

## Remaining work

**Seven strap-up stages including the current one.** Count review and sign-off until each has passed. A failed check can add a correction cycle.

| Stage | Gate |
| --- | --- |
| P3-0a | Expand and verify the research picker. Queued, unsent. |
| P3-0b | Founder annotations, selective reviews and validated 28-tooth v2 dataset. |
| P3-1 | Python frame export, matched GLB pairs and automated checks. |
| P3-2 | Gated viewer integration and research comparison controls. |
| P3-3 | Independent visual QA and founder review of both arches. |
| P3-4 | Only after acceptance, separately retire obsolete case-specific code and comparison toggle, update validators and docs. Preserve frozen evidence and generic behavior. |
| P3-5 | Verify CI and preview, obtain final founder sign-off and merge reviewed work. |

**Nine broader appliance gates including strap-up.** After strap-up come natural tooth material/color, archwire material/size/cross-section controls, O-ties, steel ligatures, power chains, coil springs, interarch elastics and final mechanics integration/regression. Keep these deferred until their prerequisite gates pass.

## Protected baseline

D6C-2 and D6C-2R1 were visually rejected. D6C-2R2 was accepted for the legacy case-1 lower canines only. The rejected D6C-3 waves are superseded. Preserve the production viewer, existing matrices, scales, wire, materials and meshes during the picker task.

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
