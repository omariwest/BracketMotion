# BracketMotion — Decision History

> This file preserves the reasons behind major project pivots.
>
> It is intentionally concise. Git history and `bracketmotion-archive-v135` contain the detailed evidence.

## 1. Why the project exists

BracketMotion grew out of the founder's interest in practical digital orthodontics, including earlier ImageJ/clinical-measurement work.

The objective was never only “make a small website.” The founder wanted a real product that could become useful to clinicians and also demonstrate enough clinical/product/engineering ability to create future opportunities: employment in digital orthodontics, collaboration, research, sponsorship, strategic partnerships, or eventual commercial interest.

Immediate revenue is therefore optional. A respected, useful product is the primary V1 success condition.

## 2. Initial lesson — do not build a generic technology demo

Early product exploration showed that simply reproducing complex orthodontic software or creating a feature-heavy CAD-style system would miss the opportunity.

The adopted product principle became:

**professional outcome-focused simplicity.**

The product should help an orthodontist complete a recognizable job quickly, not force the clinician to become a CAD operator.

## 3. Photo-first pivot

The major product pivot was from scan/STL-first thinking to:

**five standard intraoral photos → approximate 3D dentition → clinician correction → fixed-appliance visualization.**

Why:

- five intraoral photographs are already familiar clinical records;
- mandatory scanner/STL workflows add friction and cost;
- the founder wanted BracketMotion to be useful before requiring manufacturing-grade data;
- the system can remain honest by presenting the output as a clinician-reviewed approximation rather than a scan.

This is why STL/PLY is not the default V1 entry point.

## 4. Clinical boundary

The product is for visualization, communication and clinician-controlled exploration.

It is not:

- an indirect-bonding manufacturing system;
- a digital impression replacement;
- a force simulator;
- an autonomous treatment planner;
- a manufacturer-specific prescription engine.

Unknown roots, bone, periodontal support, hidden surfaces and biologic response must not be invented.

## 5. Five-photo reconstruction research

The project investigated the MIT-licensed SJTU five-intraoral-image reconstruction work.

The research pipeline proved that public examples could produce 28 separately named crown meshes and that a clinician could manually correct a reconstructed public case.

The founder tested one public case and corrected only FDI 31 and 41 rotations in about 65 seconds, judging it usable after correction.

That demonstrated workflow usefulness for one case, not scan-equivalent accuracy or general clinical validation.

The retained product conclusion:

**automation proposes the approximate model; the clinician must be able to correct it quickly.**

## 6. Why the first appliance implementation was rejected

The first browser appliance approach used procedural block/cylinder geometry.

It technically worked, but the founder rejected the result because:

- brackets looked toy-like and cheap;
- family differences were visually weak;
- tooth-face placement was poor;
- the wire and attachments could sit unnaturally;
- a technically passing build did not meet the quality expected from professional orthodontic software.

A roughly decade-old public 3D braces reference still looked materially better, making it clear that “good enough because it compiles” was unacceptable.

This was an important process correction: **visual quality became a real acceptance gate.**

## 7. Why the AI-agent-team approach was abandoned

Multiple-agent/team-style attempts created too much delegation overhead and did not produce reliable visual convergence.

The working method changed to:

**one assistant self-prompts → inspects evidence → makes one bounded correction → verifies technically → founder reviews visually → only then proceed.**

This method produced better continuity and accountability.

## 8. Blender-authored appliance pivot

Instead of continuing to fight low-detail procedural bracket geometry, the project moved to original, generic Blender-authored appliance families.

The guiding rule was not to copy a manufacturer's protected product or reconstruct paid competitor geometry.

The result was a deliberately small generic family:

- standard twin;
- canine twin;
- premolar twin;
- molar buccal tube.

The founder repeatedly rejected intermediate geometry until each family met the visual standard.

## 9. Frozen appliance milestones

The final accepted families are:

- **D2R2** — standard twin;
- **D2R3A-R7** — canine;
- **D2R3B-R1** — premolar;
- **D4B** — molar tube.

The long R1–R7 canine iteration is historical evidence of refinement, not a reason to reopen earlier variants.

These final meshes are now protected assets.

## 10. Real-viewer integration

D6 replaced the old procedural appliances in the real `ClinicalViewer.tsx` with the frozen GLB families.

Important integration decisions:

- use the real frozen meshes rather than duplicate procedural stand-ins;
- use actual bracket slot / molar lumen landmarks for the wire;
- keep appliance transforms relative to each live tooth so edited teeth carry their appliances;
- preserve missing-tooth behavior;
- map appliance families by tooth group;
- preserve existing React Three Fiber / Three.js viewer architecture.

The first integration passed builds but was visually rejected.

## 11. D6 visual-correction sequence

The browser review exposed several integration problems.

### D6B-1
The archwire had been ordered by global world X. In crowded/edited arches this could connect teeth in the wrong sequence.

It was replaced with anatomical FDI ordering.

### D6B-2
Provisional appliance sizing/orientation/seating still had technical errors:

- rotated world bounding boxes inflated width;
- whole-arch centroid direction was a weak facial direction;
- the rear rim of the GLB was incorrectly used as the enamel seating reference.

These were replaced with:

- real crown-vertex mesiodistal projection;
- local neighbor-derived facial direction;
- central bonding-pad seating against the crown surface.

Build/CI passed; subsequent material and wire presentation work completed D6B, which the founder accepted on 11 December 2026.

## 12. Current quality philosophy

Do not reopen frozen geometry to solve a rendering problem.

D6B is closed. D6C is deliberately separated into:

1. bracket proportion calibration;
2. crown long-axis / bracket orientation;
3. whole-arch final visual calibration;
4. only then natural tooth presentation and auxiliaries.

This separation protects accepted work from being destabilized by unrelated visual corrections.

## 13. Documentation lesson

The project accumulated `Master-Project-Plan-v7` through `v135`, plus repeated handoffs and raw chat archives.

That preserved evidence but made every new assistant spend too much context reconstructing the project before working.

The new documentation model is:

- `BRACKETMOTION-START-HERE.md` — takeover instructions;
- `BracketMotion-Product-Identity.md` — stable product truth;
- `BracketMotion-Current-State.md` — one living execution state;
- `BracketMotion-Decision-History.md` — concise reasoning/history;
- Git history + `bracketmotion-archive-v135` — deep archive.

The raw chat ZIP remains optional historical evidence. Normal takeover reads only the latest three chats when supplied, not the entire archive.


## 14. Standalone repository and domain

On 12 December 2026, the founder purchased `bracketmotion.com` and created the dedicated GitHub repository `omariwest/BracketMotion`.

Active development is moving permanently out of the DentAIstudy branch. The dedicated repository becomes the product source of truth; the old DentAIstudy BracketMotion branches remain historical fallback evidence only.

The migration deliberately excludes old clinical-record imagery that is unnecessary for the product source. Frozen appliance masters, GLBs, reconstruction code, validation code and product documentation are retained.


## 15. CephViT release hosting is temporarily retained in DentAIstudy

The browser CephViT ONNX model currently remains hosted as the `cephvit-web-v1` GitHub Release asset in `omariwest/dentaistudy-site`.

This is a temporary hosting dependency only. The BracketMotion browser downloads the verified model during build, while the dedicated Supabase `bracketmotion-clinical-reasoning` Edge Function separately handles Gemini-based modality/clinical review and does not host or execute CephViT.

The founder chose to defer moving the 90 MB release asset until the main site is otherwise complete. Reason: the current asset is stable and hash-verified, and migrating it now adds housekeeping work and unnecessary breakage risk without advancing the current clinical/visual gates. When migrated later, copy first, verify identical size/SHA and production behavior, then retire the legacy release only after success.


## 16. D6C-2R1 rejection — diagnosis before another correction

On 13 December 2026 the founder rejected D6C-2R1 after browser review. Multiple brackets remained visibly misaligned with the clinical long axis of their crowns.

The important process lesson is that the replacement must not be another blind numerical tweak. D6C-2R1 used a confidence-gated whole-crown silhouette/PCA-style estimate. That still allows non-facial crown geometry, faceting and asymmetric reconstruction artifacts to influence the estimated axis, so a technically bounded 10-degree correction can remain clinically wrong.

The next task is D6C-2R2 and begins with independent visual/code diagnosis before implementation. Frozen appliance geometry, D6B materials/wire and D6C-1 proportions remain protected.


## 17. Controlled dual-worker workflow — visual eyes plus code eyes

After D6C-2R1 was rejected, the founder deliberately changed the execution method again.

This is **not** a return to the earlier autonomous AI-agent team that created delegation noise. The new method is centrally directed:

- the lead assistant owns scope, architecture and task assignment;
- Codex acts as the primary engineering/code worker;
- Antigravity acts as an independent browser/visual inspector and second bounded worker, with Blender MCP available;
- only one worker owns an implementation area at a time;
- founder clinical/visual approval remains the gate.

The first use of this method exposed a concrete advantage. Antigravity independently saw symmetric lower-canine long-axis errors and molar placement/orientation problems in the live browser. Codex independently traced the failure to the whole-crown PCA-style `crownFacialLongAxis()` heuristic. The lead assistant then rejected Codex's first proposed fallback to global vertical because it contradicted the visual evidence on 33 and 43 **before any code was changed**.

The retained lesson is:

**visual evidence and engineering reasoning must agree before implementation.**

The subsequent facial-surface investigation is recorded below.

## 18. D6C-2R2 case-1 lower-canine correction accepted

The generic crown-axis investigations were stopped after whole-crown PCA, facial-surface centerline, frontmost-depth ridge and geometric landmark approaches failed to produce a clinically reliable signal without unnecessary movement on acceptable teeth.

The founder therefore approved the smallest bounded public-case calibration: an explicit symmetric correction for only the automatic lower canines in case 1. On branch `codex/d6c-2r2-case1-canine-correction`, commit `43cd696c8a9f6932f12be3e7f685572afa5435aa`, the implementation applies approximately:

- 33 → `-12°`;
- 43 → `+12°`.

Read-only visual verification passed for both 33 and 43. All other non-molar teeth remained visually unchanged, including explicitly deferred 22. Molars were excluded from this acceptance because their remaining issues mix orientation, placement and height.

The case-1 lower-canine correction is now frozen. This decision is a public-case visual calibration, not a new universal clinical long-axis algorithm or a reason to reopen frozen appliance geometry, D6C-1 proportions, anchors, materials, wire or viewer architecture.

## 19. D6C-P3 landmark architecture supersedes case calibration

D6C-P3-0 through P3-3 established and visually accepted the landmark-driven research-preview path for both committed public cases: 28 canonical teeth, transferred O/G/M/D frames, facial surface seating, right-handed appliance bases and preserved tooth-relative movement. The earlier case-1 matrices, lower-canine corrections and temporary legacy comparison were calibration scaffolding and are not part of the retained production placement path. Generic models without manifests retain the conservative PCA fallback.

The remaining evidence boundary is explicit: reconstruction accuracy and units are independently unverified, clinical approval remains false, molar O-landmark review is deferred and the case-0 lower 43-44 wire intersection remains a documented wire limitation rather than a reason to redesign the wire.
The case-1 lower-canine correction was frozen on the legacy path. This decision is a public-case visual calibration, not a new universal clinical long-axis algorithm or a reason to reopen frozen appliance geometry, D6C-1 proportions, anchors, materials, wire or viewer architecture.

## 19. December 2026 — why case-by-case calibration stopped

D6C-3 Wave 1 was actually tried. Commit `ea6763438ad60a9d95b8732cce44ec27cb6f9d0c` moved case-1 tooth 25 by +2.04 model units gingivally. The founder rejected the preview because the bracket appeared outside the crown and off its facial axis. The remaining waves were superseded. Do not merge that experiment or move brackets solely to flatten the wire. The existing D6C-2R2 legacy correction on 33/43 is historical reference material. Its earlier acceptance did not establish general placement.

The founder proposed that reconstruction should carry an invisible crown axis for each tooth. A fitted rotation of a generic canonical vertical could not explain the lower canines or establish a facial centre on 25. The fitted statistical pose describes registration, and the source does not label clinical landmarks or reliable gingival margins. The remeshed GLB loses the statistical point order. Work upstream, before remeshing.

## 20. Clinician-defined canonical landmarks and the limits of the proof

The team selected a one-time clinician annotation of each canonical statistical tooth. Reuse small indexed patches on each fitted point cloud. This preserves a patient-specific geometric estimate without asking each doctor to label the whole template on each upload. The ability to transfer an index alone says nothing about whether the correct point was chosen.

| Evidence | Result |
| --- | --- |
| `b1922c0` canonical frame proof | Generic +Y and radial facial support were inadequate. This investigation was completed. |
| `2a685ce` correspondence proof | 20 fixed indices per tooth on 11, 13, 25, 33 and 16 stayed in similar regions on two public fits. AG inspected 15 views. Evidence supports testing indexed patches. |
| `e18d03e` picker and `2530e52` QA fixes | Initial point offset, drag conflict and stale BG state were fixed. AG passed targeted picking, orbit, BG and export checks for the original 11-tooth tool. |
| `776480a` P2 | Ten-point patch centres transferred for 11 teeth. AG found promising 33/43 and 34 inclination and improved 25 attachment. Verdict B due to inverted O/G on 11, 21, 24, 25 and an inward tube on 16. |
| `bd694ec` P2 R1 | Research-only O/G swaps and revised 16 support. AG's targeted board recheck gave A on cases 1 and 0 with no observed regression. Codex reported 11/11 reconstruction tests and TypeScript passing. |

Case 0 was initially held out and subsequently informed review. Both public demos are now regression cases. A fresh fit is needed for an independent generalisation check. These results do not establish clinical accuracy or founder approval of a production viewer. A later review found that the tube's wire lumen had been treated as the contact point in the proof. Verify the actual pad after placement and scaling. See Current State for the outstanding landmark checks.

## 21. Controlled team and the P3 architecture decision

The founder added Claude Pro for independent architectural review and difficult debugging. ChatGPT remains manager, Codex owns ordinary engineering, Claude Code reviews assumptions and AG inspects the resulting visuals. This extends the controlled workflow in section 17. One named owner writes a given change, with explicit handoffs when quota or expertise warrants switching. See START HERE for operating modes.

Claude's read-only review exposed mismatched lower-jaw transforms, an unproven pairing between the old preview GLB and the demo H5, the risk of the legacy case detector matching another fit, and the tube pad/lumen distinction. The selected direction is full template coverage before integration, a separate frame manifest generated with its own GLB, bonding-pad contact and continued generic reference support. The lead accepted that direction with landmark checks and broader BG picker support. The founder paused before authorising any Claude edits or sending the picker assignment. No production changes are implied by this decision.


## 22. December 2026 — from landmark placement to stationary gingiva

The founder merged D6C-P3 (PR #2). The team retained transferred 28-tooth clinical frames and corrected surface seating and handedness. Claude Code Opus took primary engineering ownership during gingiva work. Codex and Antigravity remain available for focused independent tasks.

The first generalized gum proof was superseded by D6D-1R crown-conforming anterior tissue. D6D-2 supported generating each case from its own crowns. Large movements stretched and folded tissue. D6D-3 expanded to full arches, R1 improved support and arch isolation, and R2 addressed inclined cervical closures and posterior contour without roots. See the active record in Current State for evidence and unresolved measurements.

On 27 December Ammar accepted the R2 visual trade-offs for stationary preview use. Further refinements risked complicating the generator without improving ordinary use. Evaluate the models inside the real viewer before considering more geometry work. Preserve failed checks. Dynamic movement and clinical accuracy remain separate questions.

## 23. 29 December 2026 — Conventional braces first

Ammar clarified the launch audience after approving D6K. Recruit busy orthodontists using conventional fixed brackets worldwide, especially those underserved by digital planning platforms. The earlier Africa and Asia examples illustrate the need. Access is worldwide, including markets where commercial systems are common. The comparison is their normal chairside explanation with photos, a sketch or a sample model. The core experience should remain free and independent of a scanner or custom appliance order. Manufacturer software supplies design references. Estimates of market size and low competition remain hypotheses.

Keep the existing BFP sequence. Compare neutral viewer backgrounds in BFP-3, then simplify the wider site. Explore a clinician-controlled assistant in the viewer separately from treatment drafts. Vertical, teardrop and L-loops belong in the [V2 backlog](BracketMotion-Current-State.md#v2-backlog).

**Beta infrastructure.** Keep the shared Supabase project and authentication. Reuse the existing Gemini integration for a future in-view assistant. Preserve DentAIstudy as a working product during any later BracketMotion branding changes. A clinician can preview, accept or decline a proposed illustration. No autonomous treatment actions.

## 24. 29 December 2026 — Keep one execution sequence

Ammar approved BFP-1 and the direction for bite raisers, appliance availability and a clinician-controlled assistant. Finish BFP-2 and BFP-3 first. The [numbered sequence in Current State](BracketMotion-Current-State.md#v1-execution-sequence) places the new illustrative mechanics and prepared-case review before the wider interface work and preserves the existing route to validation, alpha and beta. Defer unrelated ideas so they do not extend the active assignment. The sequence records priorities. It does not grant release approval.

## 25. 30 December 2026 — Viewer approved and Bug Fix Plan closed

Ammar accepted BFP-3 and chose white for the appliance preview. Responsive framing was demonstrated in emulation. Real-device checks and fully loaded drag performance remain follow-ups. V1-01 starts with the original bite and a clinician-controlled comparison. The power-chain correction stays in V1-02a. Branch approval leaves integration and release separate.

## 26. 30 December 2026 — Bite raisers approved

Ammar approved [V1-01](https://github.com/omariwest/BracketMotion/blob/b60dd713d37a7b2cab7b1f27f5d4d161a7144e0c/reconstruction/outputs/v1-01-bite-raisers/README.md) for the two prepared cases. Keep the original bite as the starting view and the 2° preview reversible. Clarify the attachment count in V1-02 and review the prominence of the Case 0 pad on 36 with reconstruction in V1-03. V1-02a is the next assignment. Review the power-chain silhouette on its own before checking appliance availability against the new shape.

## 27. 30 December 2026 — Power-chain silhouette approved

Ammar accepted [V1-02a](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/README.md) for V1. Keep the continuous ribbon and the existing undercut seat. [Current State](BracketMotion-Current-State.md#v1-02a-power-chain-silhouette) records the minor close-up details and the Case 0 trade-offs. V1-02 will distinguish drawable choices, review findings and genuinely blocked configurations using the current model. Preserve the original bite comparison and keep clinical judgement with the orthodontist.

## 28. 30 December 2026 — Appliance availability approved

Ammar approved [V1-02](https://github.com/omariwest/BracketMotion/blob/af46d842402dd4fcca0738bd8e8663be0ce1d13c/reconstruction/outputs/v1-02-appliance-availability/README.md) and closed the prepared-case appliance phase. The viewer can explain its own drawing limits. The clinician retains treatment judgement. Keep the Case 0 refusal of 43–33 even though the earlier chain board could draw it. The loop around 43 enters 44, and raising the bite cannot change their relationship. The shape remains approved. The next question concerns the underlying model. [V1-03](BracketMotion-Current-State.md#v1-03-reconstruction-integrity-review) examines both cases before any correction. The existing V1 sequence stands.

## 29. 31 December 2026 — Reconstruction integrity review approved

Ammar approved the [V1-03 audit](https://github.com/omariwest/BracketMotion/blob/227b82cf0f69cecd57916bb49f98d90f7391f4bc/reconstruction/outputs/v1-03-reconstruction-integrity/README.md) of the two prepared cases. The 43–44 obstruction begins before strap-up and persists when the arch moves as a unit. Changing the crowns in a controlled comparison greatly reduced wire penetration, while some obstruction remained. Keep the approved appliances, availability warnings and reversible bite comparison. The true closed bite remains unknown.

A zero attachment count can coexist with overlapping crowns. Make the distinction clear in V1-04. Revisit the weaker Case 0 side-view agreement with permitted records in V1-07. The outline evidence alone cannot establish a records mix-up. [Current State](BracketMotion-Current-State.md#follow-up-within-the-existing-gates) assigns the fitting and test follow-ups. V1-04 is in design discussion. Six gates remain.

## 30. 31 December 2026 — Install before interactive use

Ammar confirmed the website should offer a film and direct PWA installation. The first interactive example belongs inside the installed app, where a clinician can explore it without uploading a patient record. This supersedes optional browser use and public interactive trial proposals. An app icon may help clinicians return. Judge the tradeoff by repeat use and how many people reach the first useful interaction.

At this decision the landing page already prioritizes installation, but direct browser access to `/app` remains possible. Address entry and account link handling later within V1-04. Start with the gated prepared-case viewer. No release or integration is authorized by this decision.

## 31. 31 December 2026 — Prepared-case workspace approved

Ammar approved [the first V1-04 assignment](https://github.com/omariwest/BracketMotion/blob/795eb6c4264c6e207070e59243ade76a5266fa96/reconstruction/outputs/v1-04-viewer-workspace/README.md). Keep deliberate edit confirmation and per-tooth recovery. He requested smooth inspector and reversible bite transitions, a check of wide-screen centring, and fewer tooth numbers on first view. The screenshot confirms the rightward offset. Use expandable lists inside the inspector to preserve the view of the model. Carry these refinements into [the clinical workflow assignment](BracketMotion-Current-State.md#original-assignment-within-v1-04) with one review. Keep the performance and device limitations visible. V1-04 remains open.

## 32. 31 December 2026 — Retire the concept model and keep draft entry fast

Ammar retired the external concept model from active product paths. Use the approved BracketMotion viewer for all future illustrations and demonstrations. Keep prepared examples separate from clinical records. Until patient geometry exists, show the patient's own photographs without a substitute mesh or fit approval. Preserve historical evidence and existing records.

Keep “Improve my smile.” as an editable suggestion for new cases under the existing clinician review. Remove repetitive fine print from the interface. Keep extended explanations on the appropriate information or legal pages and show actionable states at the point of use. [Correction brief](BracketMotion-Current-State.md#clinical-workflow-corrections).

## 33. 31 December 2026 — Clinical workflow approved, landing page next

Ammar approved [2769b6d](https://github.com/omariwest/BracketMotion/commit/2769b6dc7f1af4990697928ee6a10b9f1a8d0200) after independent review. Retain the editable chief complaint, quieter interface, protected saves, five-photo review when geometry is unavailable and counts only after the bite settles. The Case 1 tooth 37 concern came from measuring relative to the centre of the arch. Its local comparison passes at 30.80°. [Review findings and carry-forward work](BracketMotion-Current-State.md#clinical-workflow-result) include the near-limit tooth 47 and simulated late server write.

The next assignment is [landing page, film and installation](BracketMotion-Current-State.md#landing-page-film-and-installation) under Decision 30. Show real approved appliances, make installation primary, keep interactive work in the installed app and correct the premature patient-specific claims in the page and install metadata. Review of a prepared example does not clear its assets for public promotion. V1-04 remains open. No release, application merge or backend change is approved here.

## 34. 31 December 2026 — Landing direction accepted and final refinements combined

Ammar approved the white visual direction, eight-second appliance loops, public film treatment and install-first experience. He authorized the manager’s corrections, a branded footer with his four social accounts and a consistent reading experience on Privacy, Terms and Clinical Disclaimer. Complete [one correction pass](BracketMotion-Current-State.md#final-public-interface-corrections) on the existing branch before closing V1-04. Keep Case 0 footage local, exclude prepared cases from ordinary public builds and avoid suggesting that the public app already contains a usable 3D example. Marketing activity comes after launch.

## 35. 1 January 2027 — V1-04 approved and account direction clarified

Ammar approved [V1-04](https://github.com/omariwest/BracketMotion/blob/45039fde27495161511284581b45d6a1a626544a/reconstruction/outputs/v1-04-landing-film/corrections/README.md) through the final interface corrections. Keep the white identity, install-first flow, 24.5-second public film and private Case 0 review film. Approval closes the interface gate. Integration and public release remain separate.

The founder is winding the older product down toward a blog while retaining existing accounts. This supersedes the earlier dual-brand direction. Use BracketMotion for user-facing authentication and email, preserve access and keep data separate. Schedule this within V1-08. The existing API's [use restrictions](https://ai.google.dev/gemini-api/terms) change the earlier Gemini assumption. Discuss [V1-05](BracketMotion-Current-State.md#v1-05-in-view-assistant) using prepared scenes and local viewer actions first. Five gates remain.

## 36. 1 January 2027 — Local viewer assistant and BracketMotion Reference authorized

Ammar approved a finished, clinician-controlled assistant for the [V1-05 prepared viewer](BracketMotion-Current-State.md#v1-05-in-view-assistant). Opus owns the implementation. The manager and Ammar will work on original, reviewable reference entries in parallel. Start with local retrieval and evaluate more infrastructure only when needed. No hosted model is selected for this gate. The existing Gemini setup stays unchanged. Groq remains a possible nonclinical benchmark. Provider terms, data protection, image handling and clinical validation remain open for V1-08. This supersedes the initial prototype proposal. It does not approve a completed implementation, medical advice or release.
