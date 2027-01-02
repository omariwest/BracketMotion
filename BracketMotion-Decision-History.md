# BracketMotion — Decision History

Use [Current State](BracketMotion-Current-State.md) for active work and [Product Identity](BracketMotion-Product-Identity.md) for scope. The decision numbers below refer to the [original numbered record](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Decision-History.md). Follow those links when an earlier result needs a closer look.

## 1–5 · Why five photographs

Ammar’s experience with clinical image analysis led to a question about conventional braces. Could an orthodontist explain options with ordinary diagnostic records and quickly correct an approximate arrangement? A scan-first workflow would require extra equipment and segmentation. Five familiar intraoral views offered a lower barrier. Judge success by practical use in a second consultation. Early revenue, market size and adoption remain open questions.

SJTU research fits yielded 28 named crowns. In one example Ammar corrected the rotations of 31 and 41 in about 65 seconds. That supported testing correction speed. It established no accuracy for unseen patients. Keep the clinician able to reject a fit. Never infer hidden surfaces, roots, bone or biologic response from the illustration. Manufacturing, prescriptions, forces, torque and treatment timing exceed the evidence.

## 6–12 · Why the appliance families are frozen

The first block and cylinder brackets built successfully and failed visual review. Original Blender families made incisors, canines, premolars and tubes distinguishable. Use the [accepted families and scales](BracketMotion-Current-State.md#frozen-appliance-geometry) in the existing Three.js viewer. Preserve handed variants and missing teeth. Judge actual working views before isolated close-ups. Correct materials, camera and placement independently of mesh shape.

| Observed failure | Retained decision |
| --- | --- |
| Sorting by world X joined the wrong teeth in crowding. | Follow anatomical FDI order and the actual slot or lumen. |
| Rotated bounding boxes inflated width. | Project crown vertices along the mesiodistal direction. |
| The arch centre gave a poor facial direction. | Compare local neighbours and check the clinical frame. |
| Rear rim seating left a poor enamel fit. | Seat the central bonding pad on the facial surface. Parent appliances to the live tooth. |

## 13–15 · One plan and one repository

Versioned plans from v7 to v135 made handoffs expensive. Keep one execution record, update it in place and retain old instructions in Git history. [Start Here](BRACKETMOTION-START-HERE.md) governs takeover. The old DentAIstudy branches, including `bracketmotion-archive-v135`, are historical.

The dedicated repository and domain were established on 12 December 2026. The [13 December cutover](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L1231-L1249) preserved mail DNS and redirected www to the apex. Preserve Zoho and verify live settings before changes. The verified CephViT browser asset remains on the older repository’s `cephvit-web-v1` release. Keep the size and SHA checks in `scripts/fetch-ceph-model.mjs`. When migration is justified, copy first, verify identical bytes and a working build, then change the URL. Clinical draft inference is separate.

## 16–21 · Why tooth-by-tooth offsets stopped

The December D6C-2R1 correction bounded rotation yet still failed visual review. Whole-crown PCA used irrelevant surfaces. Facial centre lines remained unstable, the depth ridge followed cusps and closed crowns lacked a reliable cervical boundary. Independent visual and engineering reviews caught these problems before more changes were made.

The legacy Case 1 correction of 33 by −12° and 43 by +12° was accepted for those teeth only. Tooth 22 and molars were outside that decision. [Moving 25 gingivally by 2.04 model units](https://github.com/omariwest/BracketMotion/commit/ea6763438ad60a9d95b8732cce44ec27cb6f9d0c) left the bracket apparently outside the crown and off axis. Ammar rejected it and stopped the remaining waves. A flatter wire could conceal a worse seat.

The [rejected axis studies](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L921-L1023) and [stopped calibration waves](https://github.com/omariwest/BracketMotion/blob/87c67cf90a6bfec454bae91b15a041b83be21c67/BracketMotion-Current-State.md#L1034-L1145) retain the site-by-site observations and sign conventions. None of those offsets is a new assignment.

Ammar proposed carrying a hidden axis with each crown. Mark indexed patches before remeshing loses correspondence. A transferred patch still needs clinical review.

| Evidence | Result |
| --- | --- |
| `b1922c0` canonical frame proof | Generic +Y and radial facial support were inadequate. This investigation was completed. |
| `2a685ce` correspondence proof | 20 fixed indices per tooth on 11, 13, 25, 33 and 16 stayed in similar regions on two public fits. AG inspected 15 views. Evidence supports testing indexed patches. |
| `e18d03e` picker and `2530e52` QA fixes | Initial point offset, drag conflict and stale BG state were fixed. AG passed targeted picking, orbit, BG and export checks for the original 11-tooth tool. |
| `776480a` P2 | Ten-point patch centres transferred for 11 teeth. AG found promising 33/43 and 34 inclination and improved 25 attachment. Verdict B due to inverted O/G on 11, 21, 24, 25 and an inward tube on 16. |
| `bd694ec` P2 R1 | Research-only O/G swaps and revised 16 support. AG's targeted board recheck gave A on cases 1 and 0 with no observed regression. Codex reported 11/11 reconstruction tests and TypeScript passing. |

The early proof confused the tube lumen with the pad. Review also exposed lower-jaw transform differences, weak GLB–H5 identity checks and a case detector that could match another fit. [P3 integration](https://github.com/omariwest/BracketMotion/pull/2) carried 28 O/G/M/D frames with the corresponding GLB, checked outward direction and handedness, and projected internal centres onto the facial surface. The generic fallback does not replace that path. Case 0 informed development after initial holdout. Both cases now serve regression testing. Use fresh permitted fits to evaluate generalization.

## 22–25 · Tissue, audience and quality

- **Gingiva.** A reusable anterior proof gave way to case-specific tissue and full arches. R1 improved support and isolation. R2 improved inclined posterior closures without inventing roots. Ammar accepted stationary visual limitations on 27 December. Preserve the [failed measures and movement restriction](BracketMotion-Current-State.md#r2-stationary-limitations-retained). Large edits folded tissue.
- **Audience.** On 29 December Ammar confirmed a worldwide, free core for busy conventional-bracket clinics on ordinary hardware. Compare with photos, sketches and physical models in normal consultations. No scanner or custom appliance order is required. [Canva research](https://github.com/omariwest/BracketMotion/blob/main/The-Canva-Effect.md) informed progressive disclosure. [AI research](https://github.com/omariwest/BracketMotion/blob/main/AI-Evolution.md) informed clinician control.
- **Engineering.** Repeated delegation obscured ownership. Separate technical inspection from visual review, name one writer and agree on handoffs. Opus took implementation responsibility during gingiva work. Codex and Antigravity can investigate bounded questions. Only Ammar grants founder approval.
- **Bug Fix Plan.** BFP-1 seated the wire through metal. BFP-2 closed tie and elastic work while the chain remained open. BFP-3 established white framing, retry and clearer status. Browser emulation left real-device performance unresolved. The original sequence closed on 30 December.

## 26–29 · Bite, chain and availability

Ammar approved the original bite as the baseline and a reversible 2° comparison with pads on 36 and 46. A contiguous moulded ribbon resolved the earlier power-chain rejection in V1-02a. Subsequent availability checks supersede earlier drawings. A visually approved appliance can still be blocked in a particular configuration.

V1-02 closed the prepared-case appliance work. V1-03 traced much of the 43–44 obstruction to the original fit. Opening the bite cleared seven opposing attachment conflicts without changing adjacent lower crowns. The tall pad on 36 follows the gap above it. Preserve [uncertainty, thresholds and case checks](BracketMotion-Current-State.md#v1-03-reconstruction-integrity-review). A drawable route says nothing about clinical indication.

## 30–35 · Workflow and public identity

- The [prepared viewer](reconstruction/outputs/v1-04-viewer-workspace/README.md) kept the model central. Ammar accepted four deliberate edit actions to reduce accidental changes. Keep single-tooth recovery and smooth camera and inspector transitions.
- The [clinical workflow](reconstruction/outputs/v1-04-clinical-workflow/README.md) retired the concept model from patient paths. Without a verified match, review the five photos. Keep the editable chief concern distinct from patient speech. Preserve saves across navigation and the separate [late-write investigation](BracketMotion-Current-State.md#follow-up-from-the-v1-04-approval).
- The [film and install-first interface](reconstruction/outputs/v1-04-landing-film/corrections/README.md) closed V1-04 on 1 January. Public film, legal pages and installation can precede clinical release. The founder subsequently authorized the [crawl-enabled site](https://github.com/omariwest/BracketMotion/commit/2883563c6c7fa38b3b6137b913360084b7b62fdc) separately.
- BracketMotion becomes the account identity as the older site moves toward a blog. Preserve shared sign-ins, isolate product data and test recovery before a switch. The former dual-brand plan and automatic reuse of the clinical API are superseded.

## 36 · Local assistant and clinical references

The viewer uses local typed actions on prepared geometry. A larger semantic model offered little additional benefit in the tested pipeline. On 2 January 2027 Ammar advanced to [V1-06](BracketMotion-Current-State.md#v1-06-cephalometry-review) and carried the [remaining assistant issues](BracketMotion-Current-State.md#bug-fix-plan) to V1-08. Keep the manual path available. No provider has been selected for clinical use.

Ammar authorized [public original reference entries](BracketMotion-Knowledge/) and retained the thirteen through 02.03. On 2 January 2027 he chose automatic collection and retrieval of licensed open orthodontic literature as the primary reference strategy. The [offline pilot](reconstruction/outputs/open-evidence-pilot/README.md) located relevant studies on three topics. It did not evaluate patient-specific drafting. The [integration and provider decision](BracketMotion-Current-State.md#bracketmotion-reference-and-provider-decision) remains separate. [V2 loops](BracketMotion-Current-State.md#v2-backlog) remain deferred.
