# BracketMotion — Current State

**2 January 2027 · Manila · V1-05 correction authorized.** Ammar resumed the existing gate for [one correction assignment](#v1-05-correction-assignment). The [approval blocker](#bug-fix-plan) and founder review remain open. No V1-06, merge or deployment.

`codex/phase-1-cleanup` holds the current decisions and review. Opus works locally on `claude/v1-05-in-view-assistant` from [3498c77](https://github.com/omariwest/BracketMotion/commit/3498c7744c70e9a7f3d2c49078b81d8434c4abae). Read this brief from the cleanup commit without merging branches or restoring removed outputs.

**Production warning.** The founder authorized the public website separately. On 1 January [the V1-04 site and crawl changes](https://github.com/omariwest/BracketMotion/commit/2883563c6c7fa38b3b6137b913360084b7b62fdc) went live from `codex/public-site-crawl`. The older main tree can replace it on a push, even a documentation push. Before integration, verify the Vercel domain, deployment SHA and branch. Reconcile index.html, robots.txt, sitemap.xml and vercel.json with subsequent work. Check canonical URLs, icons, the film and installation. Build with the research flag off and verify both example model URLs return no model bytes. Indexing controls do not protect files. Public site approval gives no clinical clearance.

## V1 execution sequence

Five gates remain, including V1-05. Ammar approved the appliance phase, the original Bug Fix Plan and V1-01 through V1-04. The [decision history](BracketMotion-Decision-History.md) explains the choices. Keep the [free core and clinical boundaries](BracketMotion-Product-Identity.md) intact.

| Order | Work | Finish when |
| --- | --- | --- |
| V1-05 | [In-view assistant](#v1-05-in-view-assistant) | **[Correction authorized](#v1-05-correction-assignment).** Local language and contextual viewer actions, grounded explanations and reversible comparisons. See the [result](#v1-05-result). |
| V1-06 | Cephalometry review | Check the existing landmark workflow, licences, clinician correction and evidence. Record the supported scope or defer unsupported automation. |
| V1-07 | Five-photo fitting | Evaluate feasibility and implement the supported path. Verify unseen permitted cases, fit correction, consent, privacy and failure handling before any patient-matched claims. A failed fit must be identifiable. |
| V1-08 | Integration, regression and clinician alpha | Verify the reviewed work together, including the complete free workflow, case isolation and clinician feedback. Resolve blockers and record the supported scope. |
| V1-09 | Small beta and release decision | Assess actual clinician use, limitations and remaining risks. A separate release decision follows the evidence. |

## V1-05 in-view assistant

One local English text control and a dismissible bubble act on the current prepared scene. Keep manual controls usable offline. Each request must resolve to a supported typed action or a short question or refusal. Preserve patient side, negation, follow-ups and compound requests. No record changes, remote calls, treatment selection or arbitrary execution.

### V1-05 result

[Opus report, tests and five boards](reconstruction/outputs/v1-05-in-view-assistant/README.md) · [Original scope and verification requirements](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L35-L65)

- Implementation `110ac0a` and correction `4d1fabb` use local rules and a 26 kB suggestion matcher. MiniLM added about 38 MB for one more direct success in 88. No hosted or generative model ships.
- The manager inspected all five boards and reran the 22 assistant tests. On the final 73 synthetic requests, 57 were correct on first reading, three after clarification, seven did nothing and six produced unintended view changes. The engineer wrote both parser and requests. This is not a clinician benchmark.
- The engineer measured about 32 ms per warm answer and up to 0.9 seconds for checks and camera movement. Long tasks used fewer controls. Typing time and real clinician performance remain unmeasured. The public build excludes the prepared assistant.

## Bug Fix Plan

### V1-05 manager review · 1 January 2027

**Approval blocker open.** The manager reran all 22 assistant tests successfully and reproduced the final 73-turn evaluation on [3498c77](https://github.com/omariwest/BracketMotion/tree/3498c7744c70e9a7f3d2c49078b81d8434c4abae/reconstruction/outputs/v1-05-in-view-assistant). Additional language tests exposed the following issues. No fixes have been applied.

- **Blocker · unintended approval.** After “preview a chain from 13 to 23”, each of “Is it approved?”, “How do I approve this?”, “Can I approve?”, “Yes or no?” and “Maybe yes” independently produced the approve operation. The [viewer](src/ViewerAssistant.tsx#L157-L171) can apply a ready preview on that operation. Reproduced at the interpreter and traced through the viewer code. Browser confirmation remains open. Require an unambiguous affirmative command or the Approve button. Preserve the pending preview and existing assignments on questions, uncertainty and negation. Test explicit approval, decline, stale selection, case switch and undo as controls.
- **Incorrect view changes.** A question about whether 43–33 would clear the teeth hid the lower chain. A patient's age triggered tooth focus. “Compare it with 23” compared bites. Resolve the target and intent before acting. Ask or leave the scene unchanged on ambiguity.
- **Incomplete requests.** “Show me 43 with the brackets off” lost focus. A question about a problem at 14 only focused the tooth. An unspecified power chain request tried to show one. Cover all six [set G](reconstruction/outputs/v1-05-in-view-assistant/held-out/requests-g.json) errors in regression tests and evaluate fresh wording separately. Leave the layout, geometry and model choice alone.
- **Later verification.** Check the landscape phone bubble near appliance ends, real devices, keyboard and screen-reader use during integration. The current phone and tablet boards are emulated.

### V1-05 correction assignment

Opus is the sole implementation owner. Verify the branch, clean working tree and full starting SHA `3498c7744c70e9a7f3d2c49078b81d8434c4abae`. Preserve unrelated local changes. This is a single repair of the delivered assistant. Use the manager findings above and the demonstrations below as acceptance checks.

1. Reproduce the unintended approval on the baseline. Test all five phrases independently against a fresh, ready preview. Trace the interpreted command and the resulting browser state. A question, uncertain response or negated approval must leave the preview pending and the assignment unchanged. Allow a clear affirmative command or the Approve button only for a current valid preview. Preserve deliberate decline, cancel and undo. Test positive and negative controls with changed selection, stale context and case switches.
2. Fix the underlying interpretation errors including all six wrong actions in set G. Distinguish clearance from removal, age from tooth numbers and tooth comparisons from bite comparisons. Preserve both parts of combined commands. Ask for missing targets and explain only current findings. Avoid matching specific test sentences or cases.
3. Preserve the original expected outcomes and delivery evidence. Rerun all 73 turns as regression checks and report a separate fresh set of phrasings with expected outcomes fixed before testing. Include ambiguous, negative and clearly authorized requests. Report wrong actions separately from clarifications and inaction.
4. Verify the demonstrations below, run `npm run validate:v1`, `./node_modules/.bin/tsc -b`, both builds and the relevant Node, Python and viewer suites. Inspect the resulting scenes. Repair regressions introduced by this change. Preserve the current local matcher, layout, frozen geometry, manual controls and public build exclusion. Use only prepared cases and synthetic requests. No remote AI, backend, knowledge, clinical workflow or V2 changes.
5. Commit locally on the existing Opus branch. Keep concise before and after evidence, reproducible checks and the correction report under `reconstruction/outputs/v1-05-in-view-assistant/corrections/`. Keep restricted media outside Git. Leave the five project documents to the manager. Return the implementation and final SHAs, changed files, results, outstanding limitations and any decision needed from Ammar. Stop only your own temporary processes. No push, merge, deployment or V1-06.

### Required demonstrations

- With an upper chain present, “Focus 13 and hide the upper chain for a moment.” Then “Put it back.” Verify the exact original camera, selection, assignment, bite and visible state. Repeat with no chain present. Never create one in response to a hide request.
- Case 0, “Why is 16–43 blocked?” Inspect tooth 44, compare bites and return. The seven attachment conflicts clear in the raised comparison and the obstruction remains. Repeat on Case 1, after a relevant edit and with a missing or stale report. Use the actual current result each time.
- Demonstrate a valid clinician-selected span, a Review state and a blocked route. Show approve and undo, decline, changed selection mid-preview and a case switch during a pending request. Cover each supported appliance family.
- Test ambiguous “show the canine”, “don't hide the wire”, a wrong-side trap, a follow-up with no antecedent, an unsupported treatment question and a request for V2 loops. No wrong tooth, silent clinical action, unsafe execution or invented finding is acceptable.

Verify camera, layers, selection, bite and assignments across decline, cancel and undo. Respect intervening manual edits. Invalidate stale results on changes of patient, fit or target. Exercise both cases in development and gated builds. Distinguish new failures, skipped fixtures, retries and emulated devices. Compare ordinary and gated packaging. Keep restricted footage outside Git.

## Follow-up from the V1-04 approval

- **Before clinical use of any AI feature.** The existing server function uses Google's Gemini Developer API. The [terms under Use Restrictions](https://ai.google.dev/gemini-api/terms) prohibit use in clinical practice or for medical advice. Billing alone cannot resolve this. Keep the viewer assistant local. Review existing draft features too and keep unsupported paths out of clinical use. Establish permitted use and data handling before sending any real records.
- **V1-08, before external alpha.** Keep the existing shared authentication and accounts as the older site moves towards a blog. Use BracketMotion branding throughout sign-in, confirmation, recovery, password changes, errors, sender identity, enabled email templates and Google branding where available. Keep the free callback domain. Build and test a BracketMotion recovery destination before switching any live links. Verify both entry points, redirects, expired links, existing sign-ins and case isolation. Plan rollback. No account deletion, migration or paid upgrade. Describe shared credential effects accurately without legacy branding or a separate agreement. Align deletion wording with available controls and serve fonts locally.
- **Exposure and release.** Keep Case 0 footage private. Address unresolved SJTU rights and exposure in public source, history and earlier deployments before further distribution. Check the supplied X destination by hand before promotion.
- **V1-08 regression.** Fix the Case 0 comparison wait in the test and run the complete viewer suite. Recheck slower phone loading across repeated runs and cover real devices, other target browsers and screen readers.

**Save integrity before alpha.** The manager reproduced a simulated late write overwriting a newer value after a 30-second timeout. No live data loss was observed. Add a backend version check or equivalent and verify against real storage. Preserve one write at a time per case, latest pending value, truthful save status, save before exit and case closure on account changes.

**Usability and performance.** Verify the 1.2–1.3 second post-edit wait, loaded drag around 22–33 fps with occasional 200 ms stalls, comparison readiness and retry after an interrupted download. Recheck touch targets, landscape framing, the 868 px text-edge difference, delayed saves, clinician usability and correct reports after edits. Keep the LF/CRLF compatibility fix and strict identity checks.

### BracketMotion Reference and provider decision

On 2 January 2027 Ammar chose automatic collection and retrieval of openly licensed orthodontic literature as the primary AI reference strategy. Use PubMed for discovery and approved PMC services for full text. Begin with verified CC BY and CC0 text. Preserve attribution, versions and changes. Refresh the index outside patient sessions. Keep useful older studies and check applicability, evidence quality, corrections and retractions. Keep patient data out of literature queries. See the [offline pilot](reconstruction/outputs/open-evidence-pilot/README.md) for results and limitations. At V1-08 verify import, citation support, missing answers, independent cases and clinician performance before clinical use.

**Provider boundary.** V1-05 uses neither Gemini nor Groq. The existing Gemini configuration remains unchanged and is outside this assignment. Groq is an unselected benchmark candidate for synthetic nonclinical text tasks only. Its [agreement, section 4.3](https://console.groq.com/docs/legal/services-agreement) advises against medical advice. No provider is approved for patient-specific diagnoses, treatment recommendations or real clinical data. At V1-08 review existing draft functions, intended use, permitted models, image support, privacy and validation. Keep unsupported paths disabled for clinical use. A separate release decision remains required.

The [thirteen approved entries](BracketMotion-Knowledge/) through 02.03 remain editorial material outside live retrieval. Ammar approved 01.10 and 02.01–02.03 on 2 January 2027. Routine manual drafting stops here. Ammar remains clinical editor for product-specific decisions. Keep original textbooks, patient material, private drafts and management records out of the public collection. No textbook indexing or chapter replication.

## V1-04 interface and workflow

- [Viewer](reconstruction/outputs/v1-04-viewer-workspace/README.md) · White workspace, views above, controls left, one inspector right. Selection cannot move a tooth. Preserve exact framing on return, deliberate edit confirmation, individual reset and smooth transitions with reduced-motion support. Report findings only after the bite settles.
- [Case workflow](reconstruction/outputs/v1-04-clinical-workflow/README.md) · Preserve five steps and the next action. “Improve my smile.” is an editable suggestion. An empty stored complaint stays empty. Photos are unsaved and reopened cases require renewed approvals. A case started outside New patient is unsaved. Five-photo review follows ten-image diagnosis. Keep mechanics closed without patient geometry. Never substitute a generic example.
- [Installation and film](reconstruction/outputs/v1-04-landing-film/corrections/README.md) · Keep the 24.5-second film, three-second opening, install-first entry and guidance on phones and unsupported browsers. Keep the prepared examples gated and Case 0 footage private.

## V1-03 reconstruction integrity review

**Founder approved · 31 December 2026, Manila.** Published at [227b82c](https://github.com/omariwest/BracketMotion/commit/227b82cf0f69cecd57916bb49f98d90f7391f4bc) from `2f530f9`. [Report](https://github.com/omariwest/BracketMotion/blob/227b82cf0f69cecd57916bb49f98d90f7391f4bc/reconstruction/outputs/v1-03-reconstruction-integrity/README.md) · [Crown sections](https://github.com/omariwest/BracketMotion/blob/227b82cf0f69cecd57916bb49f98d90f7391f4bc/reconstruction/outputs/v1-03-reconstruction-integrity/v1-03-board3-sections.jpg) · [Original assignment](https://github.com/omariwest/BracketMotion/blob/2f530f9d4bd1ddc26ec42c43a2a73adc4f024a93/BracketMotion-Current-State.md#v1-03-reconstruction-integrity-review). The report predates approval. No product files, tests, records, transforms or appliances changed. Values below use uncalibrated model units.

- **Source and display.** Both cases use the authors’ saved demonstration fits. Opus found no export or viewer error. The manager independently verified both GLB hashes, all 56 node transforms, 112 attachment axis comparisons and crown intersections with VTK. Opus performed the local H5, reference and live viewer comparisons.
- **Neighbouring crowns.** The fitted models have 10 and 15 same-arch pairs deeper than 0.2 respectively. Opus found none above that threshold in the reference crowns. This is a comparison threshold for two examples. In Case 0, 43/44 overlap by 0.82 before strap-up. Moving the lower arch as a unit preserves that overlap. Fitted tooth geometry and position explain much of the obstruction. With both reference crowns and transferred brackets, wire penetration falls from 1.12 to 0.15 and ties clear. Chain and spring interference and the blocked 16–43 path remain unresolved. Keep the warnings and approved appliances.
- **Bite.** Case 0 at 21/31 and Case 1 at 27/37 overlap by 1.51 and 0.96 in the original models. The approved 2° preview clears both with gaps of 0.85 and 0.59. Reference crowns lack a shared closed bite. Placement changes can reverse apparent contact, and the source fit omitted second molars from opposing views. The roughly 0.8 offsets tested illustrate sensitivity, without establishing an accuracy bound.
- **Bite raisers.** The space over 36 in Case 0 accounts for the taller pad compared with 46. Keep the current design. Moving the assumed opening axis 20% nearer changes 45/15 from 0.47 clear to 0.04 inside. The illustration cannot establish patient clearance.
- **Record consistency.** Case 0’s buccal outlines agreed less well with reference crowns than its other views. Only a few complete upper outlines were scored. The original photographs were not opened. Record identity, distortion, annotation and capture differences remain questions. No patient mismatch was established.

### Follow-up within the existing gates

| Owner | Carry forward |
| --- | --- |
| V1-07 | Check permitted Case 0 views, labels and capture consistency locally before using them as fitting evidence. Evaluate overlap constraints, tooth pose, bite registration, weakly observed regions and clinician correction on unseen permitted cases. Keep source evidence distinct from predictions. Do not tune individual teeth to clear counts. |
| V1-07 / V1-08 | Report missing real-case fixtures and skipped tests explicitly. Verify per-tooth identity with wrong-case controls as well as whole-file rejection. The 0.5 geometry threshold alone admitted 8 or 9 of 28 teeth from the other case. Repeat end-to-end viewer and fit checks at integration. |

- **Tooth 37, Case 1.** The facial direction is 30.8° from its neighbour and inside the 35° limit. The earlier 65° used a line from the middle of the arch, which is not valid at second molars. Judge offered directions by neighbouring crowns. Case 1 tooth 47 measured 34.26° against neighbouring crowns. Two secondary estimates exceed the bound. Monitor at V1-07 without changing geometry or relaxing the threshold. The facial directions of Case 0 teeth 37 and 47 remain withheld at 36.64° and 42.51°.
- **Withheld directions.** Case 0: 37 (lingual – facial, rotate) and 47 (all but mesial – distal). Case 1: 47 (occlusal – gingival, rotate). Their clinical frames differ by more than 35° from the arch around them.

**Counts differ by design.** At the viewer threshold above 0.10 model units the neighbouring counts are 10 and 17. The audit above 0.20 found 10 and 15. Zero attachment conflicts can coexist with crown overlap. Keep measurements in model units and separate fitted geometry, simulated contacts and patient observations.

## V1-02 appliance availability

[Availability matrix](reconstruction/outputs/v1-02-appliance-availability/state-reason-matrix.md) · [Reversible bite comparison](reconstruction/outputs/v1-01-bite-raisers/README.md)

- Start in the original bite. The reversible 2° illustration with blue pads on 36 and 46 clears seven opposing attachment conflicts in Case 0. It leaves 43 and 44 in the same relative position. Case 1 starts at zero attachment conflicts.
- **Result.** Each spring, chain and elastic is Available, Review or Unavailable, from the geometry as it stands. Unavailable choices are greyed out and cannot be applied. Their reason and Inspect stay within reach. Opposing contact alone asks for a review and a bite comparison.
- **Case 0.** Tooth 44 blocks spring 43–44 (1.41 to 1.47 inside), every lower chain that includes 43 or crosses 43–44 (0.55 to 0.91) and right Class III 16–43, in both bites. Springs 42–43 and 44–45 and chain 44–45 are Review in the original bite and clear with raisers. **Case 1:** no tooth blocks anything.
- **Lost choice.** The lower chain 43–33 shown on the V1-02a boards can no longer be drawn in Case 0. The nearest is 42–33.
- **Limits used.** Up to 0.02 inside a crown of the same arch is ignored, up to 0.1 is Review, deeper is Unavailable. In the prepared cases every part is at least 0.2 clear or more than 0.5 inside.
- **Kept choices.** A choice that becomes blocked is kept, not drawn, and returns when it fits unless it was removed or replaced. It returns about a second after the teeth come to rest on a busy computer.
- Distinguish hidden, absent, checking, review and blocked. Explain the obstruction and focus the actual tooth. A saved spring can reserve its interval. Restore underlying ligatures when a chain is withheld. Never silently substitute the nearest drawable span. Preserve the flagged wire.

## V1-02a power chain silhouette

[Approved silhouette](reconstruction/outputs/v1-02a-power-chain-silhouette/README.md) · The continuous moulded ribbon with broad shoulders and a flat waist around 11–21 supersedes the rejected cord design. Preserve the undercut seat. Later availability checks govern which spans may be drawn.

The next two observations describe the V1-02a configuration before V1-02 restricted those spans.

- **Case 0 trade-off.** The lower chain already ran inside the upper crowns in the original bite. It is now up to 0.2 deeper and also enters crown 23 by 0.08. The bite-raiser preview still clears every upper crown. The 43–44 wire conflict (1.11) and the blocked 16–43 elastic are unchanged; the chain there is 0.89 inside crown 44, from 0.67. Case 1 has no chain contact.
- **Neighbours.** Every elastic drawn before is still drawn. The tightest gap to a chain is 0.004 (was 0.016). Springs beside a chain are 3 to 6% shorter.
- **Accepted V1 details.** At extreme zoom the shoulders near 41–31 look a little broad and the edge slightly raised. Two tiny reverse-facing triangles remain on the concealed side of the Case 0 lower chain. No new shaping pass. Keep the narrow elastic gap, adjacent spring shortening and Case 0 overlap measurements above as V1-02 regression cases. The 43–44 spring beside the wider chain also ran 0.02–0.03 deeper into 44. Track fully loaded dragging (down to 21 fps at 41 in Case 0 under background load) for V1-04. See [seat measurements](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/seat-and-surface.txt), [springs](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/springs.txt) and [timings](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/timings.txt).

## Frozen appliance geometry

| Teeth | Family | Upper scale | Lower scale |
| --- | --- | --- | --- |
| Central and lateral incisors | D2R2 standard twin | 0.84 | 0.94 |
| Canines | D2R3A-R7 handed rhomboidal body | 0.82 | 1.02 |
| First and second premolars | D2R3B-R1 handed straight body | 0.76 | 0.76 |
| First and second molars | D4B handed buccal tube | 0.86 | 0.86 |

Preserve the approved stainless steel, mirror-polished round NiTi, anatomical FDI order, slots, lumens and tooth-relative attachments. Keep the GLB and its own manifest paired with the right source fit. Preserve `reconstruction/landmarks/bracket-landmarks-v2.json` and the earlier corrected proof separately. The 28 transferred frames need correct directions, handedness and facial surface seating. The bonding pad contacts enamel. The lumen guides the wire. Never use case-specific offsets to flatten the wire. Keep legacy PCA confined to its fallback role. Physical units and reconstruction accuracy remain unverified.

### Remaining appliance observations

[Approved D6 record](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L373-L575) · [BFP results](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L315-L347) · [V1-04 workflow and limitations](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L161-L188)

The original BFP closed on 30 December. Carry these limitations forward within their existing gates. Reopen accepted work for a demonstrated regression, a blocker or an explicit founder decision.

- [BFP-1](reconstruction/outputs/bfp-1-placement-wire-integrity/README.md) corrected the whole wire section through metal. In Case 0 the 43–44 segment then penetrated crown 44 by 1.11 instead of 0.66. The tie on 43 also entered 44 by about 0.5 and cleared on transferred reference crowns. Investigate fit upstream.
- [BFP-2](reconstruction/outputs/bfp-2-appliance-realism/README.md) closed the O-ties, shortened steel ends and wider, thinner elastics. Retain the 0.042 hook contact on Case 1 tooth 46 as a finding. Watch the molar exit during edits and restoration after extreme tipping. Check stored ligature counts and close-up steel uniformity when relevant.
- [Appliance regression](reconstruction/outputs/d6k-appliance-integration/README.md) · The tooth 14 blank frame did not recur over 53 cycles. Check 13/14 rebuild parity, spring clearance at 11–12, 21–22 and 22–23, and changing turn count if dynamic work resumes. [Original observation table](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L593-L626) preserves the measurements, limits and resolved items.

## R2 stationary limitations retained

[Generation and validation](reconstruction/gingiva/README-D6D-3R2.md) · [Viewer integration](reconstruction/outputs/d6d-4-static-gingiva-viewer/README.md) · [Materials](reconstruction/outputs/d6d-5-natural-materials-lighting/README.md)

- **Tissue binding.** `/appliance-preview?case=0|1` loads byte-identical copies of the four R2 GLBs from `public/appliance-preview/`. Each arch is bound by embedded metadata to its case, arch, FDI list, crown GLB hash and appliance-manifest hash.
- **Line endings.** The manifest hash is accepted in LF or CRLF form, so either checkout binds. A modified manifest, the wrong case, arch, crown or frame, missing files and corrupt files are all rejected. On rejection the gums are hidden, a notice appears and crowns and appliances stay usable. The strict appliance-manifest failure is unchanged.
- **Tissue behaviour.** The tissue is placed in the model frame unchanged, with no second pose. It is never part of a tooth and is unpickable.
- **Controls.** Gums, Brackets and Wire toggles. Upper and Lower show one arch, viewed from the biting side.
- **Edits.** An edited or absent tooth hides that arch's gums until reset. Editing stays enabled.

R2 follows the artificial cervical caps more closely. The main causes were tilted crown closures relative to tooth axes, local margin cuts and ridge construction. No roots or cervical extensions were required. Keep the improved posterior contours and support. Avoid further sculpting for details seen only at extreme zoom.

- Inspect case 0 high lingual tissue at 34/35/45, small pit at 34–35, facial depression by 43–44 and residual notch or crease near 44–45. Cap exposure on 45 fell from 53.3% to 12.1% using the cap-based measure. Some canine cap exposure remains. Check 37/47 distal rise and limited facial coverage, small 46–47 tags, 36–37 groove, narrow posterior ends and 26 seal. These are recorded compromises. Retain for the Bug Fix Plan.
- All four arch reports still fail overall, including with replacement checks. Margin seal, continuity and biting-side flags remain. Both lowers also flag dome concealment, facial coverage and papilla tips. Opus attributes several to measurement axes. Preserve thresholds and uncertainty. Topology, size, binding, orientation, opposing arch and appliance clearance passed for stationary tissue. The pre-existing case 0 wire/crown issue near 43–44 is separate. Molar O landmark review is deferred.
- Movement is **unapproved**. Case 0 tooth 45 rotation by 10° took 15.2 seconds and produced 493 flipped faces in the preview. Do not enable it. No patient-specific accuracy, verified units, biological prediction or clinical sign-off is implied.

The two R2 masters and their four exports remain current. The R1 GLBs support R2 comparison. For retired Blender scenes, early GLBs, and landmark comparison boards use the [pre-cleanup research tree](https://github.com/omariwest/BracketMotion/tree/87c67cf90a6bfec454bae91b15a041b83be21c67/reconstruction) when reproducing old reports. Review enamel uniformity, dark upper margins and molar anatomy only if they affect working views.

## V2 backlog

**Loop mechanics · founder request, 29 December 2026.** Scope the first set to vertical loops, teardrop loops and L-loops. These are clinician-selected wire shapes for illustration. In a later assignment review arch, location, orientation and wire continuity against founder references. No simulation of activation, force or movement. This is outside V1 and the Bug Fix Plan.

## Product and release boundaries

**Photo-guided approximation · clinician review required.** Verify on unseen, permitted cases. A visible crown model cannot establish root or bone geometry, clinical diagnosis, biological response, treatment time, force, torque or manufacturing accuracy. Keep the free manual workflow usable on ordinary clinic computers worldwide. Compare with the clinician’s usual chairside explanation.

CephViT stays on the existing verified release pending a separate migration. Preserve its hash checks. At V1-06 check both code and weight licences, landmark editing, deterministic measurements and independent evidence. Do not move the release asset during unrelated cleanup.

## Prior evidence

Use these records for a specific question. Earlier prompts and proposed next steps have expired.

- [Implementation record through V1-05](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L35-L575) covers the original briefs, accepted limitations, tests and branch evidence.
- [Early findings, landmark experiments and rejected corrections](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L656-L1145) preserve the reasons behind the current placement method.
- [Viewer architecture, infrastructure and model hosting](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L1146-L1249) cover the earlier repository layout, DNS cutover, clinical limits and deferred CephViT migration.
