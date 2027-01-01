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

## V1 execution sequence

**1 January 2027, Manila.** The appliance phase, Bug Fix Plan and V1-01 through V1-04 are closed. Five gates remain. [V1-05](#v1-05-in-view-assistant) is implemented on `claude/v1-05-in-view-assistant` and [paused with an approval blocker](#bug-fix-plan). The manager and Ammar own the separate reference work. Integration and release are separate decisions.

Keep one sequence in this file. Finish the current step, verify it and get founder review before advancing. A small repair needed to pass the current step stays inside it. Record unrelated findings in the [Bug Fix Plan](#bug-fix-plan) or [V2 backlog](#v2-backlog) and continue. Reopen an approved decision only for a demonstrated regression, a blocker or a new founder decision. Record any change to the order and its reason here. No automatic merge, deployment or release.

The V1 numbers below start **after BFP-3**. They organize the remaining work under the [existing product plan](BracketMotion-Product-Identity.md#build-to-opportunity-approach). These are work packages, not a new set of screens. Use existing work wherever it already meets the checks. Keep the first five packages on prepared examples until new-case validation.

| Order | Work | Finish when |
| --- | --- | --- |
| BFP-2 | Appliance appearance and seating | Review complete. Elastics, steel and O-ties approved. The rejected chain was replaced and approved in [V1-02a](#v1-02a-power-chain-silhouette). |
| BFP-3 | Viewer reliability and clarity | Engineering complete on `claude/bfp-3-viewer-reliability`. Ammar approved white and the viewer changes. |
| V1-01 | Bite raisers and bite opening | Approved on `claude/v1-01-bite-raisers` at `b60dd71`. Retain original and raised views, camera and exact restoration. |
| V1-02 | [Appliance availability](#v1-02-appliance-availability) | **Founder approved** on `af46d84` after V1-02a. Preserve the three states, Inspect, saved choices and recovery. |
| V1-03 | [Reconstruction integrity review](#v1-03-reconstruction-integrity-review) | **Founder approved** on [227b82c](https://github.com/omariwest/BracketMotion/blob/227b82cf0f69cecd57916bb49f98d90f7391f4bc/reconstruction/outputs/v1-03-reconstruction-integrity/README.md). The audit covers two prepared cases. Their true bite remains unverified. |
| V1-04 | [Site-wide interface and workflow](#v1-04-interface-and-workflow) | **Founder approved** on [45039fd](https://github.com/omariwest/BracketMotion/blob/45039fde27495161511284581b45d6a1a626544a/reconstruction/outputs/v1-04-landing-film/corrections/README.md). |
| V1-05 | [In-view assistant](#v1-05-in-view-assistant) | **Paused with an [approval blocker](#bug-fix-plan).** Local language and contextual viewer actions, grounded explanations and reversible comparisons. See the [result](#v1-05-result). |
| V1-06 | Cephalometry review | Check the existing landmark workflow, licences, clinician correction and evidence. Record the supported scope or defer unsupported automation. |
| V1-07 | Five-photo fitting | Evaluate feasibility and implement the supported path. Verify unseen permitted cases, fit correction, consent, privacy and failure handling before any patient-matched claims. A failed fit must be identifiable. |
| V1-08 | Integration, regression and clinician alpha | Verify the reviewed work together, including the complete free workflow, case isolation and clinician feedback. Resolve blockers and record the supported scope. |
| V1-09 | Small beta and release decision | Assess actual clinician use, limitations and remaining risks. A separate release decision follows the evidence. |

## V1-05 in-view assistant

**Approved assignment · 1 January 2027, Manila.** Ammar approved the direction and authorized implementation. The finished workspace feature still needs engineering and founder review. Claude Code Opus owns this implementation. Work in one pass with internal checks, correct issues yourself and return one review package. Preserve the V1-04 visual identity, clinical boundaries, free manual workflow and performance on ordinary clinic computers.

### Starting point

Use the existing `claude/v1-05-in-view-assistant` branch. It starts with a manager documentation commit on [9422af7](https://github.com/omariwest/BracketMotion/commit/9422af7a5385952526f24fc16a2f17c73f8e7b27) from `claude/v1-04-landing-film`. Verify a clean working tree and that only handoff documentation differs at the start. Preserve local work. Read the five handoff documents in order, then inspect `ApplianceQuickPreview`, `ClinicalViewer`, the inspector, fit and availability reports, focus and camera handling, state ownership and regression harnesses. Reuse existing controls and data. No second renderer, parallel case store or clinical engine.

### What to deliver

1. **One unobtrusive interaction.** In the prepared viewer, support a small dismissible contextual bubble and an accessible, compact text entry. Keep the teeth visible. Offer a few useful actions based on the current selection and actual available operations. Support keyboard, touch, Escape, focus return, reduced motion and smooth interruptible camera moves. No permanent chat sidebar, helper paragraphs, automatic reopening, fabricated features or demo responses. Preserve existing manual controls and warnings.
2. **Local language understanding.** Handle natural English variations, FDI notation, patient side, negation, combined actions and short follow-ups such as “that one”, “why?”, “compare both” and “put it back”. Resolve references only when unambiguous. Ask one short question on missing side or target. Decline unsupported requests without changing anything. Use a small set of typed viewer operations with explicit parameters. The current scene and manual availability checks validate each operation before execution. Never allow a text request to execute arbitrary code.
3. **Test the smallest useful model.** Compare a simple local baseline with a compact semantic matcher. The first candidate is [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) using the existing ONNX Runtime Web if feasible. This is a candidate for matching intent, not a generative or diagnostic model. Verify asset provenance, redistribution terms, tokenizer parity and size. Keep inference off the render path, avoid startup penalties and test offline and failure behaviour. Benchmark withheld paraphrases and near misses. Choose the simplest approach that performs well. A keyword demo alone is insufficient. If a model is unavailable or hurts accuracy, disclose it and the measured alternative. Do not claim model-backed understanding without evidence. No cloud calls, keys, usage charges or remote execution of user requests.
4. **Act on the actual viewer.** Support tooth focus and inspection, relevant layer visibility, temporary bite comparison, explaining current findings and undoing assistant changes. Support clinician-requested previews of existing power chain, coil spring and interarch elastic controls where the current selection, span and fit permit. Use existing defaults only when unambiguous. Offer available actions without choosing mechanics for a patient. Preserve separate states for hidden, absent, review and blocked. Never reinterpret a blocked action as a request for another appliance.
5. **Preview safely.** Keep camera, selection, bite, visibility and underlying assignments restorable. A temporary hide never removes an appliance. Approve commits only the displayed illustration through existing controls and supports Undo. Decline or cancel restores the prior state. Invalidate stale proposals and replies on case, target or relevant scene changes. Do not undo unrelated manual work or restore an old case over the new one. No silent overwrites, record writes or automatic treatment.
6. **Explain from current evidence.** Resolve “why” using the active geometry, fit and availability results, not a model guess, static case answer or textbook. Briefly explain the obstruction and focus the actual site. Keep attachment conflicts distinct from crown overlaps and cross-arch contacts distinct from same-arch obstructions. Wait for current results. Say when evidence is missing or uncertain. An appliance that can be drawn is not thereby clinically indicated.

### Required demonstrations

- With an upper chain present, “Focus 13 and hide the upper chain for a moment.” Then “Put it back.” Verify the exact original camera, selection, assignment, bite and visible state. Repeat with no chain present. Never create one in response to a hide request.
- Case 0, “Why is 16–43 blocked?” Inspect tooth 44, compare bites and return. The seven attachment conflicts clear in the raised comparison and the obstruction remains. Repeat on Case 1, after a relevant edit and with a missing or stale report. Use the actual current result each time.
- Demonstrate a valid clinician-selected span, a Review state and a blocked route. Show approve and undo, decline, changed selection mid-preview and a case switch during a pending request. Cover each supported appliance family.
- Test ambiguous “show the canine”, “don't hide the wire”, a wrong-side trap, a follow-up with no antecedent, an unsupported treatment question and a request for V2 loops. No wrong tooth, silent clinical action, unsafe execution or invented finding is acceptable.

### Scope and evidence

Use both prepared examples in development and the explicitly gated build. Synthetic inputs only. Preserve public build exclusion, install-first entry, the existing app and account flows, geometry, reconstruction, clinical logic and backend. No private media, patient records, textbook ingestion, Gemini or Groq calls, reference authoring, new service, loops, autonomous diagnosis, patient-specific prescriptions or treatment forecasts. Keep inputs local and ephemeral. A missing model must leave all manual operations working.

Run validation, TypeScript, public and gated production builds, relevant Node and Python suites and viewer regressions. Reuse the existing harnesses. Distinguish actual failures, pre-existing results, retries, skipped tests and emulation. Wait on observable comparison readiness. Preserve assertions. Check ordinary laptop and wide desktop, tablet and phone widths, keyboard, reduced motion and overlapping panels. Measure added bytes, cold and warm latency, offline behaviour and loaded dragging versus the same baseline. Compare assisted and manual completion, steps, errors and timings on equivalent tasks. Separate measured automation from clinician feedback. Verify that the public build ships no prepared data or unnecessary model download.

Commit implementation locally, then the evidence and result in a second commit. In `reconstruction/outputs/v1-05-in-view-assistant/` include a concise README, reproducible tests, held-out requests with expected and actual outcomes, clean visual boards and a short local recording if static evidence cannot show transitions. Keep restricted footage outside Git. Update the V1-05 result on this branch only. Report the exact implementation and final SHAs, files, model decision, regressions, remaining limitations and founder review questions. Shut down only your temporary processes. No push, merge, deployment, live configuration or V1-06. Stop for founder review.

### BracketMotion Reference and provider decision

Ammar is clinical editor. The manager drafts original, source-traceable entries with him in parallel, separately from Opus. Publish approved original entries in [BracketMotion Knowledge](BracketMotion-Knowledge/). Keep drafts private. Organize by clinical question across records, diagnosis, cephalometry, planning, anchorage, wires, appliances, space closure, finishing and complications. Use original writing, independently checked references and synthetic examples. No textbook indexing or chapter replication. Only reviewed material with appropriate rights can enter retrieval. Start with local exact and semantic search where useful. Consider Supabase hybrid search when evidence justifies it. At V1-08 evaluate retrieval, citations, missing evidence, independent cases and clinician performance before any clinical use.

**Provider boundary.** V1-05 uses neither Gemini nor Groq. The existing Gemini configuration remains unchanged and is outside this assignment. Groq is an unselected benchmark candidate for synthetic nonclinical text tasks only. Its [agreement, section 4.3](https://console.groq.com/docs/legal/services-agreement) advises against medical advice. No provider is approved for patient-specific diagnoses, treatment recommendations or real clinical data. At V1-08 review existing draft functions, intended use, permitted models, image support, privacy and validation. Keep unsupported paths disabled for clinical use. A separate release decision remains required.

### Follow-up from the V1-04 approval

- **Before clinical use of any AI feature.** The existing server function uses Google's Gemini Developer API. The [terms under Use Restrictions](https://ai.google.dev/gemini-api/terms) prohibit use in clinical practice or for medical advice. Billing alone cannot resolve this. Keep the viewer assistant local. Review existing draft features too and keep unsupported paths out of clinical use. Establish permitted use and data handling before sending any real records.
- **V1-08, before external alpha.** Keep the existing shared authentication and accounts as the older site moves towards a blog. Use BracketMotion branding throughout sign-in, confirmation, recovery, password changes, errors, sender identity, enabled email templates and Google branding where available. Keep the free callback domain. Build and test a BracketMotion recovery destination before switching any live links. Verify both entry points, redirects, expired links, existing sign-ins and case isolation. Plan rollback. No account deletion, migration or paid upgrade. Describe shared credential effects accurately without legacy branding or a separate agreement. Align deletion wording with available controls and serve fonts locally.
- **Exposure and release.** Keep Case 0 footage private. Address unresolved SJTU rights and exposure in public source, history and earlier deployments before further distribution. Check the supplied X destination by hand before promotion.
- **V1-08 regression.** Fix the Case 0 comparison wait in the test and run the complete viewer suite. Recheck slower phone loading across repeated runs and cover real devices, other target browsers and screen readers.

### V1-05 result

**Implementation delivered, corrections pending · 1 January 2027, Manila.** Code `110ac0a` and the correction `4d1fabb` on `claude/v1-05-in-view-assistant`, published to the task branch. [Report, five boards, held-out requests and tests](reconstruction/outputs/v1-05-in-view-assistant/README.md). V1-05 stays open pending the [manager findings](#bug-fix-plan) and founder review.

- **What it does.** A small Ask button in the prepared viewer takes typed requests. It focuses teeth, hides and shows parts, compares bites, explains current findings, and previews chains, springs and elastics. “Put it back” restores the prior view. The [manager review](#bug-fix-plan) found ambiguous text can trigger approval.
- **Understanding.** On 73 new requests the delivered version got 57 right and 3 more after one tap. It did nothing for 7 and acted wrongly on 6. All six changed only what was in view and can be put back. The same engineer wrote the rules and the requests, so real use may score lower.
- **Model decision.** No AI model ships. MiniLM got one more request in 88 right than the 26 kB matcher, for about 38 MB more to download, and suggested the wrong thing twice.
- **Speed.** Answers take about 0.03 s, or up to 0.9 s with checks and camera movement. Page opening is unchanged. Loaded dragging runs at 27 to 32 fps, against 26 to 33 before.
- **Asking against pressing.** The same end state in four tasks on both cases. Fewer presses for longer tasks, but typing time is not counted, so asking is not shown to be faster.
- **Public build.** It contains no assistant, prepared case or language model.
- **Remains.** English only. No clinician has used it. Real devices, screen readers and other browsers are untested. The true bite of both cases is still unverified.

## V1-04 interface and workflow

### Final public interface corrections

**Historical assignment.** Completed and [approved](#final-public-interface-corrections-result).

1. **Give the footer a recognizable finish.** Replace the thin text strip in the shared Footer. Keep the closing purple chain arch as the visual lead-in and let it appear once. Follow with a spacious white footer, prominent existing black bracketmotion wordmark, a compact row of four recognizable monochrome social icons, a short support and legal navigation group and a quiet baseline with copyright and the existing clinician-review boundary. Use the site’s alignment, typography, subtle separators, restrained purple interaction states and clear keyboard focus. Balance the two sides on wide screens and stack naturally on narrow screens. Avoid a second promotional section, duplicate install CTA, invented navigation, extra helper paragraphs, generic card grids or recreating LightForce artwork. Keep browser entry and account result actions prominent where the footer is shared.
2. **Use Ammar’s social destinations.** LinkedIn [company page](https://www.linkedin.com/company/bracketmotion/home/?viewAsMember=true), [X](https://x.com/BracketMotion), [Facebook](https://www.facebook.com/share/1Foc7HDJ7d/) and [Instagram](https://www.instagram.com/bracket_motion/). The Instagram tracking query is unnecessary. Prefer the clean public LinkedIn company URL and a stable Facebook page URL only when verified to resolve to the same BracketMotion identity. If unconfirmed, retain the supplied destinations and report any redirect, login wall or unresolved identity honestly. No guessing handles. Use small local vector marks, accessible names, comfortable touch targets, safe external links and no tracking embeds. Verify public navigation without logging in, posting or starting advertising. Retain support@bracketmotion.com and working Privacy, Terms and Clinical Disclaimer links.
3. **Bring the legal pages into the same identity.** Review all three routes, not only the footer. Use the shared header and footer, a clear return home, consistent headings and dates, comfortable body type and readable line lengths, logical heading hierarchy and responsive spacing. Use the same white and restrained purple palette. No marketing video on reading pages. Check long links, mobile wrapping, keyboard and zoom. Audit Terms, Privacy and Clinical Disclaimer against the actual public build, including uploaded dental models, staged movement, viewer availability and what images are transmitted versus stored. Correct obsolete feature descriptions only. Preserve obligations, consent, clinical limits, privacy commitments, support links and actual account flows. Flag substantive policy questions for review. Date changed text accurately, leaving unchanged policy dates alone.
4. **Use the founder-approved wording.** Keep “See how the wire sits.” Replace the supporting line with “A clinical workspace for conventional fixed-appliance orthodontics.” Use “From records to treatment planning.” and keep “Install it once.” Preserve the real workflow, the distinction between a film and an interactive example, and the five-photo fitting status without adding more microcopy. Correct equivalent claims in page title, description, social preview metadata and manifest. No promise of a usable 3D example, patient-specific fitting or predicted treatment in the public app.
5. **Shorten the repeated film opening.** The first 192 frames duplicate the entire hero. Keep both excellent eight-second hero loops and posters intact. Trim the public film’s opening to about three seconds with a deliberate cut into the empty slot, retaining all later shots, captions, timing relative to the shots, end card and smooth playback. Aim for about 24.5 seconds. Reuse available frames or the existing master, no Blender rerender. Update the reproducible edit, check playback and update sizes, evidence and any affected text. Preserve the separate Case 0 review film unchanged and outside Git.
6. **Installation corrections.** Align the white HTML theme with manifest theme_color and check installed window chrome. A simulated Android device with an available install prompt reached the native prompt despite being classified as unsupported. Enforce eligibility before invoking either prompt API or offering a second install action, including in the guide. Unsupported phones should get clear desktop guidance, even if the browser supplies an install event. Test with/without the prompt and modern API on supported and unsupported platforms, cancel, slow prompt, already installed, reopening, ordinary tab versus standalone, offline update, account callbacks and recovery. Preserve supported desktop installation and mobile viewing of the page and film. Keep the public site free of interactive trials.
7. **Public distribution.** Exclude the prepared research cases and associated research data from the ordinary public build at packaging time. Hiding a route is insufficient. Inspect build output and verify direct case URLs cannot return model bytes on that build, including through a catch-all returning HTML. Keep approved source files intact and both prepared cases working in development and the explicitly gated research build. Do not delete research history, publish Case 0 footage or claim that this withdraws files already in the public repository or earlier deployments. Record remaining exposure and unresolved rights separately for the manager. Preserve all other assets, clinical code, geometry, saving and backend settings.
8. **Delivery.** Run validation, TypeScript, public and gated builds and affected tests against the final source. Preserve the purpose of existing assertions when copy or film timing changes. Show desktop, tablet and phone footer and legal page views, film cut, social destinations, install checks and build exclusion evidence. Test 360 and 390 widths, short landscape, tablet, 1366, 1920, keyboard and 200% zoom. Recheck final copy against the loop. Use synthetic records only. Document actual failure, retry, skipped and emulated checks. Keep earlier evidence historical and put the concise new report and boards under `reconstruction/outputs/v1-04-landing-film/corrections/`. Commit locally, return code SHA, final tip and evidence paths. Stop only your temporary processes. No push, merge, production deployment, changes to external accounts or advertising.

### Final public interface corrections result

**Approved and closed · 1 January 2027, Manila.** Ammar approved the viewer, workflow, landing page, installation, films and final corrections. [Code 9ea4080](https://github.com/omariwest/BracketMotion/commit/9ea4080dc01befe96fb414794c661f7d6a0c5f78) and [report and boards at 45039fd](https://github.com/omariwest/BracketMotion/blob/45039fde27495161511284581b45d6a1a626544a/reconstruction/outputs/v1-04-landing-film/corrections/README.md) are published on `claude/v1-04-landing-film`. The engineering report predates approval. No application merge or release.

**Verification.** The manager reran 18 entry tests, checked simulated prompt handling and the packaging rule in isolation, and compared all 516 frames after the cut with the approved footage. Engineering reported 214 Node and 25 Python passes and sampled 8 of 56 viewer checks. One Case 0 comparison needed a wait. Single slow-connection timings rose from 1.6 to 1.7 seconds on desktop and 3.4 to 3.7 at phone width. [Follow-ups](#follow-up-from-the-v1-04-approval) stay in existing gates.

- **Footer and legal pages.** The four social accounts sit on a steel wire under a large black wordmark. The three legal pages share the site's header, footer and palette, with a readable column and a way home. Obsolete feature statements were corrected.
- **Film.** 24.5 seconds with a 3-second opening. Everything after the cut matches the approved film. Loops, their still pictures and the Case 0 review film are unchanged.
- **Installation.** Phones and unsupported browsers get guidance and never a prompt, even when the browser offers one. The installed window's title bar measures white.
- **Public build.** The nine prepared-case and research files are left out when it is packaged. Both cases still work in development and the gated build.
- **Check by hand.** X refused the automated browser, so `x.com/BracketMotion` is not confirmed as ours. LinkedIn, Facebook and Instagram are.
- **Account and privacy follow-up.** See the [assigned follow-ups](#follow-up-from-the-v1-04-approval).
- **Remaining exposure.** The prepared cases are still in the public repository, its history and earlier deployments. Rights to the SJTU-derived cases are unresolved.
- **Untested.** Edge, Safari, Firefox, macOS, real phones and tablets, and a screen reader.

### Landing page, film and installation

**Historical assignment.** See the [first result](#landing-page-film-and-installation-result) and see the [approved corrections](#final-public-interface-corrections-result).

**Base.** Read the five handoff files on updated `main` for decisions. Use the clean, updated `claude/v1-04-clinical-workflow` for code. Confirm its tip is the manager handoff specified in the prompt and only documentation has changed since [2769b6d](https://github.com/omariwest/BracketMotion/commit/2769b6dc7f1af4990697928ee6a10b9f1a8d0200). Create and switch to `claude/v1-04-landing-film` there. Preserve local work. No branch from main, merge, push, deployment or changes to shared services.

**What the first screen must answer.** A conventional fixed-appliance orthodontist should immediately recognise the appliance, understand what they can inspect and know how to install BracketMotion. Use the existing black wordmark, white space, dark type and one restrained purple action. Make the real product the largest element. Try “See how the wire sits.” with a short supporting line about exploring fixed appliances in 3D. Primary action “Install BracketMotion”, secondary “Watch the film”. Judge the words against the actual first frame. No fake app window, card grid, repeated helper copy or public interactive trial. Use LightForce only as a reference for pacing, lighting and restraint. Use our own composition, assets and typography.

1. **Make the media first.** Replace the empty demo frame with an original, silent 6–8 second seamless loop and a matching poster. Follow a reflection along our polished wire into a bracket slot and pull back to show the assembly. Start on a composed frame, finish with a clean match, and keep the wire readable on narrow screens. Reuse this opening for a 25–35 second film. Aim for one continuous visual story with deliberate cuts, no fabricated tooth movement. Use the approved viewer and real controls, deterministic frame capture and local encoding such as FFmpeg. Use Blender only if the macro genuinely needs better light or depth, from copies of approved assets. No second product renderer, frozen geometry edits, generated dental imagery, copied material, music or paid tools.
2. **Show one useful decision.** In the prepared Case 0 cut, pull back to the actual model, inspect an opposing attachment conflict, switch to the existing bite-raiser preview, let it settle, then return to the original bite. Match the camera and appliance state. Check seven attachment conflicts to zero in the recorded setup. Show that the separate 43–44 wire obstruction remains. The finding is about the example, never a patient outcome or a claim that every conflict has cleared. Keep “Prepared example” legible and the clinician-review boundary visible in the viewer. End on BracketMotion. Use close, readable UI crops and short visual cues. Provide an accessible text alternative for the silent demonstration.
3. **Separate review from publication.** The GitHub repository is public and branch pushes can deploy. Check provenance for every item used in public media, including derived models, textures and fonts. Source-code permission alone does not establish rights to research geometry or photos. Use our own approved appliance assembly for the public hero. If public promotional use of a prepared case is unconfirmed, still finish its review film locally outside the tracked tree and public build. Give Ammar its exact local path. Use the same edit with an original, appliance-only sequence in the public version, for example slot, seated archwire, ligature and continuous chain. Keep “Watch the film” working with real footage. No generic teeth, identifiable patient material, unverified media in public evidence, or additional public research routes. Document sources, versions, credits and any release limitations.
4. **Keep the page short.** Replace the existing hero and inaccurate workflow claims in place. Follow the film with one concise explanation of the real workflow, installation and a compact footer with working support, Privacy, Terms and Clinical Disclaimer links. Cover the homepage, title, description, install manifest and related metadata. Remove promises of patient-matched 3D or simulated treatment before V1-07. Keep routine explanations on the relevant information pages. Preserve actionable errors and consent. Test a readable first frame on a slow connection. Use a real video with a poster, muted inline playback, pause, reduced-motion and data-saving fallbacks. Load the full film on request only. Check keyboard controls, Escape, focus return and failure recovery. No clinical 3D downloads on the homepage. Measure media bytes and first visible content. Avoid precaching large films.
5. **Install before interaction.** Reuse the existing PWA, manifest identity and application shell. Target Chrome and Edge on Windows and macOS. One primary action chooses the supported install path or useful platform steps. Handle cancellation, unavailable prompts, already installed, reopening and unsupported devices honestly. No fake download or guaranteed shortcut. Browser visits to `/app` must offer install or reopen guidance without mounting the clinical workspace. Standalone launch opens the approved workspace. An install event in an ordinary tab must not unlock the workspace. Treat display mode as a user experience choice, never an access control. Preserve verification, sign-in callbacks, recovery, shared DentAIstudy redirects, session handling and offline relaunch. Handle account links before the ordinary entry guard without leaking tokens or exposing a trial. No backend, auth configuration or provider changes. Preserve gated development and research paths, keeping examples separate from patient records. Verify the approved example can be explored from the installed research build without patient uploads. Record any pending public example rights or distribution issue separately.
6. **Prove it on the final code.** Run project validation, TypeScript, production build and relevant regressions. Exercise ordinary browser, direct links, installation accepted and dismissed, unavailable install, standalone, offline/update, mocked account callback success and failure, public build without research flags and a gated build. Use synthetic accounts. Preserve the clinical suite in standalone mode and add negative tests for ordinary tabs. Distinguish real installs from emulation. Inspect desktop at 1366 and 1920, tablet, and phone at 360 and 390 pixels, including short landscape, keyboard, touch, reduced motion, slow network, autoplay refusal and missing video. Check poster-to-film framing, first/last frames, compression, controls, text contrast and cropping at working size. Fix within scope and retest. Report failures, retries and untested hardware honestly.

**Delivery.** Commit locally on the new branch. Put a short report, reproducible checks, rights notes, media sizes and concise evidence under `reconstruction/outputs/v1-04-landing-film/`. Include desktop and phone boards, a film contact sheet, the playable public-safe media paths, review-only paths if needed, installation state evidence and the final code SHA in the handoff. Keep large masters, raw frames, local accounts and credentials out of Git. Keep routine validation meaningful when wording changes. Stop your own temporary servers and return one review package. No redesign of approved clinical screens or changes to patient fitting, geometry, clinical rules, account storage or the future assistant.

### Landing page, film and installation result

**Direction approved 31 December 2026.** [Code dda4d7e](https://github.com/omariwest/BracketMotion/commit/dda4d7e8fc7aac2eff8fc664b9dbf06e06e9d6d8) and [evidence 8a89911](https://github.com/omariwest/BracketMotion/tree/8a8991189a28da409277de4344efdb9becd9d2ff/reconstruction/outputs/v1-04-landing-film) on `claude/v1-04-landing-film`. The manager inspected all boards, decoded both loops and the public film, passed 15 entry tests and separately reproduced an unsupported Android prompt path in a mock. The live browser preview was blocked and the private film was unavailable. The new footer replaced the branded section with a text strip. The 19 legal-page CSS rules were unchanged. Complete the correction brief above for founder review.

- **Page.** An 8-second loop of our own appliances leads the page, then one explanation of the real workflow, the install step and a compact footer. Promises of patient-matched 3D and simulated treatment are gone.
- **Film.** 29.5 seconds, silent, fetched only on request: slot, archwire, ligature, continuous chain, the whole arch. It holds our own appliances only, on a drawn curve. No case, tooth or patient.
- **Case 0 review film.** Local only, outside the repository, because public rights are unconfirmed: `D:\Business\BracketMotion\BracketMotion-Review-Media\v1-04-landing-film\bracketmotion-case0-review-film.mp4`.
- **Installation.** `/app` in an ordinary tab offers installation or reopening and never mounts the workspace. The installed window opens it, also offline. Account links are handled first and cleared from the address. Display mode is a user experience choice, not access control.
- **At first review.** The public build has no 3D example, so "Explore fixed appliances in 3D" is not met there until an example with settled rights ships or the line changes. The prepared models in `public/appliance-preview` can still be downloaded by address from every build. The Terms still mention staging planned tooth movement.
- **Untested.** Edge, Safari, Firefox, macOS, real phones and tablets, and a screen reader.

### Clinical workflow corrections

**Historical brief · completed and approved.** See the [clinical workflow result](#clinical-workflow-result).

1. **Save integrity first.** The manager reproduced a race in the save effect. Start with A saved, edit B, let its write start, then restore A before B finishes. The screen can say Saved while storage holds B. Also test A → B → C with B delayed. Serialize or coalesce writes per case, preserving the latest intended value even on a revert. Compare with the last confirmed write, represent pending and failed states truthfully and keep Retry. Ignoring an old response alone cannot prevent an old write. Cover navigation, case changes, sign-out, offline failure and retry with deterministic delayed writes and a persisted-value assertion. No cross-case or cross-account writes.
2. **Draft record.** Keep the editable chief complaint “Improve my smile.” on new cases. Preserve saved values and intentional edits. No helper, extra checkbox or extra click. An untouched suggestion is a draft through the existing clinician review. Check AI inputs, summaries and exports for accidental presentation as the patient's own verified words. Do not change the backend or silently rewrite records.
3. **One visual identity.** The concept model has been retired. Use the approved prepared viewer for demonstrations. Keep examples isolated from patient data and behind existing access controls. Verify photo review when geometry is absent, including returning to records. Remove stale instructions that promise a fit, approval or progression without geometry. Never use an example as a patient's mesh. Test failed loads and both prepared cases. Preserve free manual clinical work and all real approval gates. Five-photo fitting stays at V1-07.
4. **Clean interface.** Move routine explanatory and disclaimer text to the appropriate existing information or legal pages. Remove redundant helper text across the current workflow without redesigning it. Retain concise live states, missing requirements, error recovery, meaningful consent, essential warnings, required credits and accessible labels. Keep the ten-image diagnosis gate. During bite animation suppress stale counts or clearly distinguish the target from the current pose. Verify both endpoints, reversal, reduced motion and rapid input. Preserve centring, inspector transitions and expandable findings.
5. **Movement and missing coverage.** Investigate Case 1 FDI 37. The global radial check gave about 65°, while local estimates were near 31°. Independently estimate the local facial direction from neighbouring crowns, examine both sides and endpoints, verify all offered directions in both cases, and prove a reversed axis fails. Keep the existing 35° local bound and approved assets. Do not dismiss the failure, relax a limit or disable a direction to pass. Report a genuine frame defect separately if found. Run the three previously unreached Case 0 blocked spring checks deterministically.
6. **Evidence.** Use synthetic records only. Run validation, production build, relevant Node and Python suites, plus browser regression on the final code. Test desktop, tablet and phone widths, keyboard and touch emulation. Update superseded checks to assert the replacement behavior and preserve all unrelated protections. Give exact failures, skipped checks and untested devices. Put a short report and fresh boards under `reconstruction/outputs/v1-04-clinical-workflow/`. Keep old evidence historical. No new gate, landing page, AI feature, backend changes, deployment, merge or push. Commit locally on this same branch and report the SHA for founder review.

### Prepared viewer result

**First assignment · founder approved 31 December 2026.** Viewer implementation `d886e61` and [review evidence](https://github.com/omariwest/BracketMotion/blob/795eb6c4264c6e207070e59243ade76a5266fa96/reconstruction/outputs/v1-04-viewer-workspace/README.md) published at [795eb6c](https://github.com/omariwest/BracketMotion/commit/795eb6c4264c6e207070e59243ade76a5266fa96). The report predates approval. The manager independently reran all 169 Node tests and inspected all six boards.

- **Result.** The model has the canvas, with views above, appliances at the left and one inspector at the right. Narrow windows use a bar and a sheet. The view buttons stay in one row at 1280 pixels with everything applied. The crowns are 728 pixels wide at 1366 × 768, from 619.
- **Teeth.** A click selects and cannot move a tooth. Focus returns to the exact previous framing. Movement is one named direction at a time, with Keep, Cancel, Undo and Reset. The 3D handles remain under Advanced.
- **Withheld directions.** Case 0: 37 (lingual – facial, rotate) and 47 (all but mesial – distal). Case 1: 47 (occlusal – gingival, rotate). Their clinical frames differ by more than 35° from the arch around them.
- **Findings.** Attachment conflicts, obstructions, neighbouring overlaps (10 pairs in Case 0, 17 in Case 1), opposing overlaps, uncertain findings and hidden parts are listed apart. Case 0 still goes from seven attachment conflicts to none, and 16–43 stays blocked with its reason.
- **Checks.** Node 169 of 169, Python 25 of 25, inherited browser checks 1,554 of 1,554, new 535 of 535. No crown, appliance, clinical frame, bite calculation or availability limit changed.
- **Carry forward.** No formal clinician usability study yet. Real devices, Safari and Firefox are untested. Answers after an edit still take 1.2 to 1.3 seconds and fully loaded dragging still runs at 22 to 33 fps, on a computer already partly busy. The first visit is 0.05 to 0.15 seconds slower. Ammar accepted four actions to keep an edit, up from two. Retain explicit confirmation. The edited arch hides its original gingiva until reset. Preserve the explanation and restoration. Dynamic tissue remains out of scope.

The viewer counts neighbouring overlaps above 0.10 model units. The V1-03 audit compared depths above 0.20. The same Case 1 crowns give 17 and 15 respectively, with 12/13 and 33/34 between the cutoffs. Preserve both definitions.

### Clinical workflow result

**Founder approved · 31 December 2026, Manila.** [Published code](https://github.com/omariwest/BracketMotion/commit/2769b6dc7f1af4990697928ee6a10b9f1a8d0200) on `claude/v1-04-clinical-workflow` after `fefa04f`. [Report and five boards](https://github.com/omariwest/BracketMotion/tree/2769b6dc7f1af4990697928ee6a10b9f1a8d0200/reconstruction/outputs/v1-04-clinical-workflow) predate approval. No application merge into main.

- **Independent review.** Manager checked the preview build, inspected all five boards and passed 22 saving and workflow tests. Independent geometry calculations on the two matching GLBs agreed with all 56 facial decisions. All 54 offered directions were inside 35°. The old external concept model is absent from the active viewer bundles.

- **Workflow.** The five steps stay in view with their state. "This step" lists what is done and missing, with one next action. A closed step says what it waits for. Patients, Settings and account use the same workspace. All input checks, the ten-image diagnosis, draft and approval boundaries and the manual route are preserved.
- **Saving.** One write at a time per case, always followed by the latest value. "Saved" means the last confirmed write is what the clinician sees. Leaving a case or signing out saves first and asks if that fails. A change of account closes the open case. A write that times out after 30 seconds could still reach storage late. The manager reproduced a stale overwrite with a simulated late server completion. V1-08 must address stale writes with a backend version check or equivalent and verify against real storage before clinician alpha. No live data loss was observed in this review.
- **Chief complaint.** New cases start with the editable "Improve my smile." Until the diagnosis is approved, an untouched suggestion is sent to the AI as a suggested draft. A stored case without a chief complaint shows an empty field.
- **3D Setup.** Without patient geometry it is a review of the five photographs, and Mechanics stays closed. Prepared examples open only in development and research preview builds and are never used for a case.
- **Interface.** Routine notes moved to the Clinical disclaimer and Privacy pages, linked from Settings. No count is shown while the bite moves.
- **Viewer.** The model stands within 11 pixels of the middle of the free canvas in every view and size measured. The inspector and the 2° bite preview ease in and out with exact endpoints. Each overlap count opens in place to FDI pairs.
- **Tooth 37, Case 1.** The facial direction is 30.8° from its neighbour and inside the 35° limit. The earlier 65° used a line from the middle of the arch, which is not valid at second molars. Judge offered directions by neighbouring crowns. Case 1 tooth 47 measured 34.26° against neighbouring crowns. Two secondary estimates exceed the bound. Monitor at V1-07 without changing geometry or relaxing the threshold. The facial directions of Case 0 teeth 37 and 47 remain withheld at 36.64° and 42.51°.
- **Checks.** Node 196 of 196, Python 25 of 25, delayed writes 52 of 52 (10 failures on `fefa04f`), `/app` 603 of 603, public build 14 of 14, all offered tooth directions 2,043 of 2,043, bite animation 88 of 88, transitions 256 of 256, inherited viewer checks 1,552 of 1,552, all on the final source. The three Case 0 spring checks missed before now pass.
- **Carry forward.** Real devices, Safari, Firefox, the real Supabase service and clinician usability are untested. Photographs are never saved, and a reopened case needs its approvals again. A case started without "New patient" is never saved, and the page says so. 3D Setup needs five photographs but opens only after the ten-image diagnosis. The gate was kept.

### Original assignment within V1-04

**Historical brief.** Implemented and approved. See the result above.

Create `claude/v1-04-clinical-workflow` from the clean updated `claude/v1-04-viewer-workspace` after verifying only manager documentation changed since `795eb6c`. Use the stable branch for decisions only. One implementation owner, internal milestones, one founder review. Keep the approved viewer. Apply the following changes within this assignment.

**Clinical workflow.** Extend the white workspace, compact navigation and contextual inspector through the existing `/app` surfaces. Help a busy clinician see the current case, completed work, missing requirements and next available action at a glance. Show details on demand. Keep actionable errors, clinical uncertainty, consent and approval state visible. Preserve text wordmarks, keyboard access, responsive layouts and the free manual route.

- Keep the five phases in Product Identity. Cover case presentation and records, editable diagnosis, editable treatment suggestions, five-photo match or current setup and mechanics. Use the existing capabilities. Show mechanics substeps only in context. Keep unfinished capabilities honest. Never substitute a prepared model for a patient.
- Reuse the same five intraoral photos across steps. Preserve all existing input checks including the ten-image diagnosis requirement, draft and approval boundaries, corrections, back navigation, case isolation and unsaved-work safeguards. Report any conflict with the future workflow. Do not weaken a gate to finish a demo.
- Include existing Patients, Settings and account screens, verified and unverified states, errors and recovery. Preserve authentication, storage and permissions. Use safe local fixtures and mocked services for account tests. No live patient records, real email, backend changes or paid calls.

**Viewer refinements from founder review.**

1. In Ammar’s 1918 × 829 Case 1 Front capture the free canvas spans approximately x = 294–1469 and the visible model x = 619–1420. Their centres differ by about 138 image pixels. The existing `placeView` minimizes displacement once the silhouette fits. Reproduce at wide, shallow sizes and browser scaling. Centre the projected model horizontally in the actual usable area for the initial and preset views, including inspector open, closed and resized. Keep margin, scale and all five views. Preserve deliberate camera movement, Focus and exact Back. No fixed pixel correction, reframing on edits or camera fight during drag.
2. Ease the inspector in and out, including its narrow-screen sheet. Coordinate the preset framing with the final panel bounds. Avoid a jump on completion, repeated expensive fits during motion, or lost focus. Respect reduced motion.
3. Smoothly open and reverse the existing 2° bite-raiser preview using the approved lower-arch hinge. Keep the upper arch fixed and all attached geometry coherent. Change presentation only. Keep exact endpoint geometry, availability, warnings and restoration. Avoid interim clinical conclusions, stale counts and drift on rapid reversal. Preserve refusal behaviour. Support reduced motion.
4. Shorten Bite & findings. Keep separate visible counts for attachment conflicts, neighbouring overlaps and opposing overlaps. Keep obstructions, uncertainty and the model limitation easy to see. Each overlap group expands in place to show its current FDI pairs. Let the clinician inspect any listed pair and return without losing their place. Preserve direct access to tooth 44 and the blocked 16–43 explanation. Do not imply a newly edited overlap existed in the supplied reconstruction. Avoid another dialog over the model.

**Evidence and boundaries.** Compare before and after with synthetic records. Exercise the real controls on laptop, wide desktop, tablet and phone sizes, both cases, keyboard, touch emulation and reduced motion. Include repeat toggles, original and raised contact counts, pair selection, camera and edit restoration, measured centring, a short motion capture and performance comparison. Use a still sequence with timing measurements if capture is unavailable. Run the mandated checks, build and relevant regressions. Preserve historical test coverage. Report skips and remaining real-device coverage honestly. Save concise boards, measurements and results under `reconstruction/outputs/v1-04-clinical-workflow/`. Keep `/appliance-preview` gated. Preserve assets, reconstruction, clinical rules, bite calculations, availability and manual controls. Leave AI, cephalometry, patient fitting and loops in their existing places.

**Completed.** See the [approved corrections](#final-public-interface-corrections-result).

See [the interaction study](https://github.com/omariwest/BracketMotion/blob/main/The-Canva-Effect.md) and [scope notes](#scope-notes-for-the-execution-sequence).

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
| V1-04 | Make neighbouring crown overlaps discoverable as model findings. Separate them from attachment conflicts and opposing intersections. Keep uncertainty visible, particularly unsupported second-molar contact and borderline simulated clearances. Zero attachment conflicts can coexist with crown overlaps. |
| V1-07 | Check permitted Case 0 views, labels and capture consistency locally before using them as fitting evidence. Evaluate overlap constraints, tooth pose, bite registration, weakly observed regions and clinician correction on unseen permitted cases. Keep source evidence distinct from predictions. Do not tune individual teeth to clear counts. |
| V1-07 / V1-08 | Report missing real-case fixtures and skipped tests explicitly. Verify per-tooth identity with wrong-case controls as well as whole-file rejection. The 0.5 geometry threshold alone admitted 8 or 9 of 28 teeth from the other case. Repeat end-to-end viewer and fit checks at integration. |

## V1-02 appliance availability

**Founder approved · 30 December 2026, Manila.** Published on `claude/v1-02-appliance-availability` at [af46d84](https://github.com/omariwest/BracketMotion/tree/af46d842402dd4fcca0738bd8e8663be0ce1d13c), implementation `7e30704`. [Report and boards](https://github.com/omariwest/BracketMotion/blob/af46d842402dd4fcca0738bd8e8663be0ce1d13c/reconstruction/outputs/v1-02-appliance-availability/README.md) · [states and reasons](https://github.com/omariwest/BracketMotion/blob/af46d842402dd4fcca0738bd8e8663be0ce1d13c/reconstruction/outputs/v1-02-appliance-availability/state-reason-matrix.md) · [original brief](https://github.com/omariwest/BracketMotion/blob/af46d842402dd4fcca0738bd8e8663be0ce1d13c/BracketMotion-Current-State.md#v1-02-appliance-availability). The evidence snapshot predates approval. All meshes compared with V1-02a matched.

- **Result.** Each spring, chain and elastic is Available, Review or Unavailable, from the geometry as it stands. Unavailable choices are greyed out and cannot be applied. Their reason and Inspect stay within reach. Opposing contact alone asks for a review and a bite comparison.
- **Case 0.** Tooth 44 blocks spring 43–44 (1.41 to 1.47 inside), every lower chain that includes 43 or crosses 43–44 (0.55 to 0.91) and right Class III 16–43, in both bites. Springs 42–43 and 44–45 and chain 44–45 are Review in the original bite and clear with raisers. **Case 1:** no tooth blocks anything.
- **Lost choice.** The lower chain 43–33 shown on the V1-02a boards can no longer be drawn in Case 0. The nearest is 42–33.
- **Limits used.** Up to 0.02 inside a crown of the same arch is ignored, up to 0.1 is Review, deeper is Unavailable. In the prepared cases every part is at least 0.2 clear or more than 0.5 inside.
- **Kept choices.** A choice that becomes blocked is kept, not drawn, and returns when it fits unless it was removed or replaced. It returns about a second after the teeth come to rest on a busy computer.
- **Checks.** Node 154 of 154, Python 25 of 25, inherited browser checks 841 of 841, V1-01 554 of 554, BFP-3 151 of 151, V1-02a 75 of 75, new 170 of 170, after the repeats explained in the report. Loading and fully loaded dragging match V1-02a.
- **Reviewed in [V1-03](#v1-03-reconstruction-integrity-review).** The tie on 43 enters crown 44 by about 0.5 in Case 0 and clears on transferred reference crowns. Preserve the existing rule.
- **For V1-04.** The required "attachment conflicts" wording gives a fully loaded toolbar a second row at 1280 pixels. Real touch devices, Safari and Firefox remain untested.

**What the review established.** The manager reviewed all five boards and independently passed 154 Node tests. Chromium control checks with GPU drawing disabled confirmed Inspect, bite comparison, blocked application and Case 1 visibility changes. Visual judgement came from the published boards. Opus reported one transient Case 1 camera failure that passed three repeats. Most inherited checks preceded the last layout edits.

**Preserve the distinction.** The attachment counter covers brackets and tubes only. Case 0 goes from seven to zero with raisers. Case 1 starts at zero despite crown overlap. Keep the flagged wire visible. A wire label alone cannot decide suitability. A hidden layer, an isolated arch and a check in progress are distinct from a blocked option. A withheld chain restores its underlying ties. A saved spring can reserve its interval until explicitly removed.

**Deferred to V1-04.** Alongside the toolbar wrap, check the 1.0–1.3 second recovery delay on a busy computer and fully loaded dragging around 21–32 fps. Verify touch on real devices, Safari and Firefox. Retain the explanation and Inspect action on small screens. No separate polish gate.

## V1-01 assignment

**Historical brief · approved and closed.** See the [result](#v1-01--bite-raisers-and-reversible-bite-opening). Original brief: begin from the reviewed `claude/bfp-3-viewer-reliability` with this brief, in a fresh Claude Code chat (Opus 5.5 High, Auto). Create `claude/v1-01-bite-raisers` locally. Work only in the existing `/appliance-preview` workflow for prepared Cases 0 and 1. Read [bite raisers and appliance availability](#bite-raisers-and-appliance-availability) and the [BFP-1 measurements](https://github.com/omariwest/BracketMotion/blob/78171ebe31df50d1f4ddecacd5c08ce097c3c01d/reconstruction/outputs/bfp-1-placement-wire-integrity/README.md).

1. Start in **Original bite**. Check opposing crown-to-attachment interference automatically at strap-up, independent of camera and hidden layers. Give a compact, inspectable explanation with affected tooth IDs, separate from underlying crown overlap and same-arch conflicts. Keep bite uncertainty visible. Offer **Bite-raiser preview** by clinician choice. No automatic bite change, diagnosis, prescribed height or AI call.
2. Compare anterior palatal and posterior composite seating on the prepared geometry. Implement one convincing paired design for this gate. Prefer bilateral posterior composite pads if the surfaces support them. Record the choice. Show smooth, restrained blue composite bonded to actual tooth surfaces with believable opposing contact. No floating blocks, deep penetration or invented contact. If reliable seating is impossible, explain what needs review. Use geometry, never a case-ID switch, to decide feasibility.
3. Toggle the pads and illustrated opening together at the same camera and zoom. Apply one reversible rigid transform to the whole lower arch, including tissue and its appliances. Document the illustrative motion assumption. Preserve the original bite, within-arch relationships, current edits, controls and selections. Recompute interarch elastics against displayed endpoints and obstacles. Keep blocked choices explained. Recheck after relevant edits. If editing in preview would be ambiguous, return to Original explicitly before editing. No drift or lost edits after repeated cycles.
4. Compare Case 0 and Case 1 with actual before/after distances in model units. Check opposing crowns, lower brackets and wire against upper crowns, the seat of both pads, remaining contacts and the 16–43 route. The 43–44 same-arch conflict must remain unchanged. No guarantee of visibility or complete clearance. Verify the baseline and exact restoration including selections, tooth poses, appliance meshes and camera. Test all five presets, manual zoom, layers, panels, resets, edits, fully loaded scenes, phone, tablet and desktop. Retain the white background and measure performance.
5. Keep BFP-3 geometry, assets, landmarks and routing rules intact. No power-chain redesign, availability overhaul, reconstruction changes, backend, AI, deployment or site redesign. Run validator, types, build, all Node suites (125 baseline), Python contracts (25 baseline), relevant existing browser regressions and new focused tests. State totals, failures, repeats and omissions. Review actual renders and correct in-scope defects before handoff.
6. Save reproducible checks, measurements and a brief report in `reconstruction/outputs/v1-01-bite-raisers/`. Lead with same-camera Case 0 original versus preview at normal distance, front and both sides. Include both pad seats close up, Case 1, restored original, the 43–44 conflict, interarch status and responsive controls. Update this tracker on the task branch. Commit locally, clean only your generated files, stop your temporary servers, send the usual completion notification and report commits, files, tests, evidence paths, remaining issues and Manila start/finish. Leave publication and approval to Ammar. Stop before V1-02a.

## BFP-3 assignment

**Historical brief, completed. Its stop point applied to BFP-3 only.** See the [review](#bfp-3--viewer-reliability-and-clarity) before assigning further work.

**Viewer reliability and clarity.** Fresh Claude Code chat, Opus 5.5 High, Auto. Verify the updated BFP-2 branch, clean tree and exact tip provided by the manager. Create `claude/bfp-3-viewer-reliability` locally from that tip. Use the existing `/appliance-preview` implementation. Read the [Bug Fix Plan](#bug-fix-plan), BFP-2 evidence and D6K browser checks. Complete one assignment with one founder review.

1. **Background.** Compare current #EDF1F7, white #FFFFFF and neutral #F5F5F5 at the same camera and lighting. Prefer white if enamel borders, ivory elastics, steel, NiTi, selection and gums-off contours stay legible. Otherwise use the lightest clear neutral. Keep surrounding panels white. Show the alternatives for review without adding a theme picker.
2. **Framing and controls.** Test both cases and all five presets at 1280 × 800, 768 × 1024 portrait and 390 × 844. Keep posterior teeth and attachments in frame after toolbar layout, resize and panel use. Verify the coil pair buttons, menus, keyboard focus, touch, scroll, overflow and return to the selected view. Preserve the desktop workspace and user zoom.
3. **Status clarity.** Explain selected, drawn, blocked, hidden and stored choices accurately, including Case 0 Class III 16–43, isolated arches, hidden brackets and ligatures underneath a chain. Verify recovery, removal, reset and undo. Keep existing selection semantics. New availability rules belong to V1-02.
4. **Reliability.** Record cold and repeat time to a usable viewer, retry on interrupted loading and matched drag timings with and without appliances. Compare both cases against BFP-2 including median, p95 and visible stalls. Investigate reproducible regressions before optimizing. Recheck the single 868-pixel /app difference and watch for blank frames. Keep unresolved results visible. No broad rewrite.
5. **Verification gaps.** Reproduce the Windows CRLF landmark hash failure. Address line endings at the narrowest responsible layer while preserving provenance, exact source checks and rejection of altered data. Verify clean LF and Windows checkouts where available. Recheck Case 1 edits of 13 and 14 against a fresh rebuild. Include O-ties and chains with measured, justified geometry tolerances and exact identity, visibility and material checks. No blanket exclusions, test suppression or asset changes. Report any unresolved issue.
6. **Scope and delivery.** Preserve all appliance geometry including the pending chain, frozen assets, bite, landmarks, wire routing, clinical label and existing cases. No bite opening, AI, backend, patient-data work, site redesign or V1 tasks. Run `npm run validate:v1`, `./node_modules/.bin/tsc -b`, `npm run build`, all seven Node suites (119 baseline), Python contracts and relevant browser regressions. Compare the final build with the published baseline, report exact totals, repeats and omissions, and add focused tests for changes. Store reproducible measurements, comparison boards and a short report under `reconstruction/outputs/bfp-3-viewer-reliability/`. Update this tracker on the task branch, retaining the split decision and V1 sequence. Stop your own temporary servers, clean your generated files and commit locally. Report commit IDs, tests, evidence links, remaining issues, working tree and Manila times. Send the usual completion notification. Leave publication and approval to Ammar. Stop before V1-01.

## V1-02a power chain silhouette

**Founder approved · 30 December 2026, Manila.** Published branch `claude/v1-02a-power-chain-silhouette` from `10c71ac`, implementation `1fc2d6a` and `11448dd`. [Report, boards and measurements](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/README.md). Only the power chain's own geometry changed.

- **Shape.** Each run is now one moulded ribbon: a rim visible round every bracket, broad shoulders and a flat waist, including 11–21. The seat behind the wings, bracket face, slot and hooks are kept. One set of rules covers both cases and arches.
- **Case 0 trade-off.** The lower chain already ran inside the upper crowns in the original bite. It is now up to 0.2 deeper and also enters crown 23 by 0.08. The bite-raiser preview still clears every upper crown. The 43–44 wire conflict (1.11) and the blocked 16–43 elastic are unchanged; the chain there is 0.89 inside crown 44, from 0.67. Case 1 has no chain contact.
- **Neighbours.** Every elastic drawn before is still drawn. The tightest gap to a chain is 0.004 (was 0.016). Springs beside a chain are 3 to 6% shorter.
- **Checks.** Node 141 of 141, Python 25 of 25, inherited browser checks 836 of 836 after three repeats, V1-01 checks 488 of 488, new browser checks 64 of 64. Dragging ran between 10% slower and 5% faster than V1-01.
- **Manager review and founder decision.** Approved at `953bf35` after reviewing the five boards and target. The 141 Node tests passed on rerun. Additional checks across 360 span, arch, case and wire combinations found one closed connected geometry per run. This does not establish clearance.
- **Accepted V1 details.** At extreme zoom the shoulders near 41–31 look a little broad and the edge slightly raised. Two tiny reverse-facing triangles remain on the concealed side of the Case 0 lower chain. No new shaping pass. Keep the narrow elastic gap, adjacent spring shortening and Case 0 overlap measurements above as V1-02 regression cases. The 43–44 spring beside the wider chain also ran 0.02–0.03 deeper into 44. Track fully loaded dragging (down to 21 fps at 41 in Case 0 under background load) for V1-04. See [seat measurements](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/seat-and-surface.txt), [springs](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/springs.txt) and [timings](https://github.com/omariwest/BracketMotion/blob/953bf353e9bd350dbb8522d28324eb8bf2f1934e/reconstruction/outputs/v1-02a-power-chain-silhouette/measurements/timings.txt).

**Historical brief · complete.** This was the first subtask of V1-02. The chain shape affects the clearance tests in V1-02. Review the shape first without changing the numbering, adding a post-release task or reopening approved appliances.

- **Visual target.** Compare [the founder-selected Gemini concept](docs/references/power-chain-front-founder.webp) with the [front views](https://github.com/omariwest/BracketMotion/blob/53f8ae9571b9359e12731ea1f647e65b4c4ceead/reconstruction/outputs/bfp-2-appliance-realism/bfp2-board1-chains-normal-view.jpg), [close-ups](https://github.com/omariwest/BracketMotion/blob/53f8ae9571b9359e12731ea1f647e65b4c4ceead/reconstruction/outputs/bfp-2-appliance-realism/bfp2-board2-chains-close.jpg) and [combined view, bottom row](https://github.com/omariwest/BracketMotion/blob/53f8ae9571b9359e12731ea1f647e65b4c4ceead/reconstruction/outputs/bfp-2-appliance-realism/bfp2-board4-steel-ties-combined.jpg). Use the labelled BFP-2 columns as baseline. Use the upper pink chain in the right panel and centre inset for the silhouette on both arches. The left panel shows the thin cord to avoid. Ignore the lower teal chain and incidental changes to other anatomy and hardware. Keep the existing controls.
- **What was missed.** BFP-2 improved the bridge taper but retained the old loop paths. From the front at normal distance, the upper and lower rims largely disappear behind the wings. Aim for a continuous outline around all four corners, shoulders that start near the corners and narrow gradually, and a distinct flat waist even at 11–21. Keep the central bracket face readable.
- **Acceptance.** Inspect projected contours and depth before changing anything. Work only on power-chain geometry. Preserve undercut seating, wire and hook clearance, independent O-ties, steel, elastics, original anatomy and existing controls. Avoid moving the entire loop forward or drawing over metal. Show matched before/after front views first, same camera and lighting, then oblique 12 and side views. Verify both cases, both arches, wide 11–21, tight 41–31 and combined appliances. Report any trade-off and request founder visual approval of the chain alone.

### Historical V1-02a implementation and evidence

1. Start from the updated `claude/v1-01-bite-raisers` branch carrying this assignment. Its reviewed code and boards are at [b60dd71](https://github.com/omariwest/BracketMotion/tree/b60dd713d37a7b2cab7b1f27f5d4d161a7144e0c). Create `claude/v1-02a-power-chain-silhouette` locally. Work in the existing appliance preview. Open the reference image itself before editing.
2. Start with a matched normal-distance frontal render of the upper pink chain, including 11–21. Check which parts of the loop are hidden by the wings and where the bridge leaves the loop. In `src/powerChains.ts`, inspect the shared O-tie path logic in `buildPowerChainModule`, then the bridge ends and taper. Revise the chain's own contour as needed. Keep the seating behind the wings while allowing the outer rim to show. Preserve the independent O-tie geometry. Widening a connector alone failed the last visual review.
3. Judge the continuous outline in the live viewer first. Refine within this assignment if it still reads as rings connected by a cord. Keep the centre of the bracket exposed. Check side depth for floating, intersections, abrupt seams or a sheet covering the bracket. Use the same geometry rules across both cases and arches. No camera, material or lighting tricks, tooth-specific patches, new chain types or UI changes.
4. Compare against the V1-01 baseline with the same scene settings. Check both bite states, 11–21, 41–31, oblique 12, longer spans, both ends, visibility, colours, tooth edits and reset. Verify removal restores saved ties and the original bite restores exactly. Test rectangular and round wires, springs and elastics together. Compare clearances and route availability, especially Case 0 at 43–44 and 16–43. Keep existing limitations visible. Investigate new collisions or lost routes. Leave unrelated geometry and the availability rules alone.
5. Add focused regression checks for the visible contour and seating. Preserve meaningful safety checks, explain changed expectations and compare edit performance. Run validator, types, build, all Node suites (138 baseline), Python contracts (25 baseline) and relevant browser regressions including V1-01. Record totals, repeats, omissions and trade-offs.
6. Save reproducible checks, a short report and actual viewer boards in `reconstruction/outputs/v1-02a-power-chain-silhouette/`. Board 1 must show matched normal front views before and after, with both arches visible and the same zoom. Follow with close and oblique views, then combined appliances and both bite states. Keep the concept separate from rendered evidence. Update Current State on the task branch. Clean only your generated files, stop your temporary servers, commit locally, send the usual completion notification and report commits, files, evidence, tests, remaining issues and Manila start and finish times. Stop for one founder review before V1-02 availability work.

## V1-01 — Bite raisers and reversible bite opening

**Founder approved · 30 December 2026, Manila.** Branch `claude/v1-01-bite-raisers` from `61cbd2e`, implementation `2ff7ed7` and `f504748`. [Report, boards and measurements](https://github.com/omariwest/BracketMotion/blob/b60dd713d37a7b2cab7b1f27f5d4d161a7144e0c/reconstruction/outputs/v1-01-bite-raisers/README.md). No appliance shape, asset, landmark, wire route or case changed.

- **Preview.** A Bite control switches between Original bite, always the starting state, and Bite-raiser preview. The whole lower arch turns 2° as one body about an average jaw axis, together with a blue composite pad on 36 and 46. The amount is the same in every case and is not a prescribed height. An anterior palatal pad was compared and rejected on the geometry.
- **Case 0.** Seven lower brackets and tubes and five stretches of lower wire are inside upper teeth in the original, none in the preview. 45 against 15 has the least room (0.47) and depends on the assumed axis. The 43–44 wire conflict (1.11) and the blocked 16–43 elastic are unchanged. Case 1 has no such contact in either bite.
- **Restoration.** The original bite matches BFP-3 byte for byte after repeated openings, with every appliance applied and after edits. Teeth are edited in the original bite only.
- **Checks.** Node 138 of 138, Python 25 of 25, inherited browser checks 836 of 836 after four repeats, new browser checks 436 of 436. Dragging and loading are as in BFP-3. Switching pauses for about 0.1 s with every appliance applied.
- **Founder decision.** Keep the blue pads on 36 and 46 and the reversible 2° illustration. The manager reviewed all six boards and verified the 138 Node tests, including a rerun with the missing historical tissue fixtures restored in the review workspace.
- **V1-02 availability.** The Bite toolbar counts affected brackets and tubes only, grouped by tooth. Replace “0 contacts” with “0 attachment conflicts” and use the correct singular. Keep separate explanations for wires, overlapping crowns and same-arch problems. Verify Case 1 original and Case 0 raised. Ligatures and chains are outside this count.
- **[V1-03 review complete](#v1-03-reconstruction-integrity-review).** Keep both pads and the reversible opening. Treat 45/15 as sensitive to the assumed axis.
- **V1-04 interface.** Address the extra toolbar row on phone and tablet with the broader layout work.

## BFP-3 — Viewer reliability and clarity
**Founder approved · Bug Fix Plan closed · 30 December 2026, Manila.** Branch `claude/bfp-3-viewer-reliability` from `8d42cfb`, implementation `05f8d02`, `2915a0b` and `8bb4ba4`. [Report, boards and measurements](https://github.com/omariwest/BracketMotion/blob/d27fb1a01068266630a8edaa35c0aa2f97d1838c/reconstruction/outputs/bfp-3-viewer-reliability/README.md). No appliance shape, asset, bite, landmark, wire route or case changed.

- **Manager review.** Reviewed the published code and all four boards at `d27fb1a`. Independently reran all 125 Node tests successfully. The browser and Python counts below come from the engineering report. Keep white. Crown contours remain clear with gums off and the phone presets now show the posterior teeth. The four-row phone toolbar belongs in V1-04. Recheck fully loaded dragging during interactive work and test real touch devices before release. The blocked-choice explanation is useful now. The broader availability rules remain V1-02.
- **Background.** White #FFFFFF chosen for the appliance preview. Enamel, gums, brackets and wires stand out more than on #EDF1F7. Ivory elastics are about level. Ammar selected the white option on Board 1. `/app` keeps its background.
- **Framing and controls.** All five presets keep the whole model in view at 1280 × 800, 768 × 1024 and 390 × 844 in both cases, also with a panel open. The desktop view and the user's own zoom are unchanged. On a phone, panels open along the bottom with larger touch targets.
- **Status.** The toolbar names a blocked choice (Case 0 Class III 16–43), ligatures under a chain and choices hidden by a layer or an isolated arch. Nothing chosen is lost. The viewer has no Undo control. Remove and Reset tooth restore the earlier scene exactly.
- **Loading.** Interrupted or stalled downloads can be tried again. A first visit is ready in 1.1 to 1.2 s (1.8 in BFP-2), a repeat in 0.9 s (1.1 to 1.2). A slow link is unchanged at about 56 s.
- **Remains.** Dragging a tooth with every appliance applied still stutters: 25 to 32 fps with stalls up to 167 ms, against 25 to 32 fps and 183 ms in BFP-2. With brackets and wires only, both builds hold 60 fps. Real phones, Safari and Firefox were not tested.
- **Verification gaps.** The Windows line-ending failure is fixed in `.gitattributes` with the strict hash kept. An existing Windows folder needs the one step given in the report. Edits of Case 1 13 and 14 match a fresh rebuild within measured limits. The 868-pixel `/app` difference also occurs between two loads of unchanged BFP-2 and is confined to soft text edges. Its trigger was not found.
- **Checks.** 125 of 125 Node tests (119 earlier, 6 new), Python 25 of 25, 836 of 836 inherited browser checks after two address repeats, 304 of 304 new browser checks, validator, types and build pass. The meshes compared in three states per case were byte-identical to BFP-2.

## BFP-2 — Appliance realism and seating

**Founder review complete · split decision · 29 December 2026, Manila.** Published on `claude/bfp-2-appliance-realism` from `080f25d`, implementation `48bbce2` and `369f78a`. [Evidence at 53f8ae9](https://github.com/omariwest/BracketMotion/blob/53f8ae9571b9359e12731ea1f647e65b4c4ceead/reconstruction/outputs/bfp-2-appliance-realism/README.md) predates this decision. The manager independently reran all 119 Node tests.

- **Power chains · rejected visually.** The connectors taper more gradually. The normal front view still lacks the loop outline and continuous shoulders Ammar expects. Reshaped and approved in [V1-02a](#v1-02a-power-chain-silhouette).
- **Interarch elastics · approved and closed.** A third wider and a quarter thinner along the runs, soft-edged, gathered at the hooks. The runs open from the canine toward the molar. Same routes available as BFP-1. Case 0 16–43 stays withheld with its explanation.
- **Steel ends and O-ties · approved and closed.** Steel ends are slightly shorter and clear the enamel of 21 in both cases. O-ties at Case 1 43 and 45 were rechecked, show no reproducible fault and are unchanged.
- **Remains.** At Case 1 tooth 46 the elastic presses 0.042 into its own hook (0.031 before). The Case 0 chain at 43–44 is 0.01 deeper in crown 44, following the known wire conflict. Steel ends still look alike from tooth to tooth.
- **Checks.** 119 of 119 Node tests (BFP-1: 115), 836 of 836 live browser checks with one page comparison repeated, validator, types and build pass. Python 22 of 23, the documented Windows line-ending issue. Dragging a tooth with every appliance applied runs at 26–32 fps, against 26–35 in BFP-1.

## BFP-1 — Placement and archwire integrity

**Approved and closed · 29 December 2026, Manila.** Ammar approved BFP-1 after manager review. The BFP-1 baseline is on `claude/bfp-1-placement-wire-integrity` from `035b039`, with implementation `f6603a3` and [report, measurements and five boards at ab9515f](https://github.com/omariwest/BracketMotion/blob/ab9515f37b5e844f57f875e6a5521bae76cd7862/reconstruction/outputs/bfp-1-placement-wire-integrity/README.md) plus handoff documentation. The manager independently reran all 115 Node tests and sampled the original crown and wire meshes. No further wire revision requested. Zero D6 gates remain. The archived report predates founder approval.

- **Answer.** Case 0 had two separate causes. The archwire was drawn wrongly in both cases, now corrected. The reconstructed Case 0 teeth already overlap in a deep bite, which is unchanged and shown as it is.
- **Corrected.** One general rule in `src/archwire.ts`: the wire's whole section lies in the frozen slot or tube, runs straight through it and bends only between brackets. Wire inside bracket and tube metal goes from up to 3.32 bracket units (26–27 of 28 attachments per case) to 0, in both cases and all six sizes. No tooth, bite, landmark, bracket or tube changed.
- **Followed through.** Power chain bridges are offset square to the wire. Elastics route around the real rectangular section and the whole surface of a tie. Case 1 springs 21–22, 22–23 and 11–12 no longer touch crowns.
- **Placement checks.** The viewer reproduces the source meshes and bite transform. All 56 attachments follow the approved landmark rules. No bracket touches another bracket. The nearest opposing pair, Case 0 17/47, is 0.14 apart.
- **Remains in Case 0.** Lower brackets in upper crowns (up to 1.31) and the blocked 16–43 elastic are unchanged. **The 43–44 wire is deeper in crown 44 (0.66 to 1.11)**, because it now passes through both slots instead of cutting their metal. A seated wire cannot clear that crown with these teeth.
- **Checks.** 115 of 115 Node tests (D6K: 105), 836 of 836 live browser checks, validator, types and build pass. Python 22 of 23, the documented Windows line-ending issue. Dragging a tooth with every appliance applied runs at 27–34 fps, against 29–37 in D6K.
- **Separate reconstruction finding.** Keep Case 0 as a test case. Both prepared models contain intersecting crown surfaces before strap-up, including 21/31 in Case 0 (1.51) and 27/37 in Case 1 (0.96), in uncalibrated units. Verify the reconstruction and registration against source records before inferring patient contacts. [Bite measurements](https://github.com/omariwest/BracketMotion/blob/ab9515f37b5e844f57f875e6a5521bae76cd7862/reconstruction/outputs/bfp-1-placement-wire-integrity/measurements/reconstruction-and-bite.txt) · [Wire measurements](https://github.com/omariwest/BracketMotion/blob/ab9515f37b5e844f57f875e6a5521bae76cd7862/reconstruction/outputs/bfp-1-placement-wire-integrity/measurements/wire-and-attachments.txt).

## Bite raisers and appliance availability

Ammar approved the direction on 29 December. Use the following details when the corresponding numbered step is assigned.

- **V1-01 comparison.** At strap-up, check for opposing contact with the attachments after the clinician reviews the original bite. Consider the anterior palatal and posterior composite examples. Offer a clinician-controlled, reversible Original bite / Bite-raiser preview at the same camera. Changing the preview changes the illustrated jaw relation and raisers together. Restore the original exactly. Keep an unverified bite visible as a reason to review records. Never use a mesh overlap as proof of clinical need or calculate patient-specific raising height from these examples.
- **V1-02 controls.** Explain a disabled choice with the reason and a way to inspect the site. Recheck after relevant edits. Distinguish blocked geometry, temporary visibility, unverified fit and clinician judgement. Preserve saved selections transparently. The 16–43 elastic already has a blocked state. The 43–44 coil needs a crown clearance check beyond available length. Moving the lower arch as one unit preserves the 43–44 conflict. Recompute interarch routes in each view.
- **V1-05 assistant.** Explain measured findings and offer reversible comparisons through the manual controls. A wire can fit a displayed slot without being appropriate for the current treatment stage. Do not infer that distinction from a wire label or photo alone. Keep the checks available without a model call.

## Scope notes for the execution sequence

**Strategy research completed.** Read [The Canva Effect](https://github.com/omariwest/BracketMotion/blob/main/The-Canva-Effect.md) and [AI Evolution](https://github.com/omariwest/BracketMotion/blob/main/AI-Evolution.md). Retain the free-first, photo-first, clinician-reviewed product identity. Test whether busy conventional-braces orthodontists worldwide who lack a suitable digital planning workflow can explain clinician-selected options faster with five photos and a free core workflow. Compare with their normal consultations. See [Who we serve](BracketMotion-Product-Identity.md#who-we-serve). A simpler control, a no-upload sample and an optional AI command are proposals. The two prepared cases do not validate a new patient's reconstruction.

**BFP-3 · Viewer reliability and clarity.** [Founder approved](#bfp-3--viewer-reliability-and-clarity). The scope was: compare white and neutral near-white behind the model as specified below. Give blocked or stored selections honest labels. Fix clipping in existing views, verify touch targets, record cold and repeat ready times and investigate perceptible stalls before optimizing. Close the Windows line-ending test and missing tolerance evidence where reproducible. Run a bounded final comparison of both cases.

**V1-04 · Interface and workflow.** Opus is the preferred engineer for a simpler site-wide interface, including intake, records, diagnosis and treatment drafts, the viewer and shared navigation. Use white surfaces across the site. Keep this redesign separate from BFP-3. Prototype simpler tooth edits and camera focus first with a prepared case. Compare success and wrong-direction errors against the existing handles. Keep advanced controls available. Next test photo review, a useful free workflow and manual versus assisted actions with clinicians. Continue to require evidence for fit on unseen cases before making patient-matching claims. No automatic treatment choice or outcome prediction. Run these experiments separately from repairs.

**V1-05 · In-view assistant.** See the [active assignment](#v1-05-in-view-assistant) and [assistant boundaries](BracketMotion-Product-Identity.md#assistant-inside-the-model).

**Account continuity.** See the [V1-08 account work](#follow-up-from-the-v1-04-approval). Preserve authentication and product data separation.

## V2 backlog

**Loop mechanics · founder request, 29 December 2026.** Scope the first set to vertical loops, teardrop loops and L-loops. These are clinician-selected wire shapes for illustration. In a later assignment review arch, location, orientation and wire continuity against founder references. No simulation of activation, force or movement. This is outside V1 and the Bug Fix Plan.

## D6K — Final appliance integration and regression

**Passed with documented limitations · 29 December 2026, Manila.** Manager review and Ammar’s visual approval complete for the illustrative viewer. Published on `claude/d6k-appliance-integration` from `5caf436`, correction [40b9fe2](https://github.com/omariwest/BracketMotion/commit/40b9fe2b15c2bdfc450ca0f0076d65886ecce08b), [evidence and six boards](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/README.md) at `5953c1a`. Evidence predates approval. The manager independently reran 105 Node tests and checked 448 translations in a separate routing fixture. In 224 opposite-side reuse cases the recalculated elastic path or unavailable status matched. Browser counts and hardware measurements below are from Opus.

- **Answer.** Yes. In both cases a clinician can build, inspect, edit and undo a combined configuration without losing selections, corrupting another layer or breaking the view. No unresolved blocker.
- **Corrected.** With a chain or spring applied, editing a tooth on one side also re-planned the opposite elastic at every step, although its shape never changed. The elastic's reuse key in `src/ClinicalViewer.tsx` now names the chain by span and modules and the spring by pair and fit. `validate:v1` guards it. Nothing drawn changed: 0 differing pixels against D6J in 20 matched views, both cases.
- **Checks.** `validate:v1`, `tsc -b`, the build, 98 appliance tests and 7 gingiva tests pass. Python contracts 22/23, the known CRLF test. 836 browser checks pass with no failures, including both conflict orders, restoration, isolation, resets, case switches and three random 60-step sessions compared with fresh builds.
- **Blank frame (D6I).** Not reproduced in 53 translate and reset cycles of tooth 14 (14,012 frames read back, none blank).
- **Performance (Intel UHD, 1280×800).** 60 fps at rest and orbiting with everything applied. Dragging a tooth in the demanding configuration improves from 23–30 to 28–36 fps, with stalls down from 100–133 ms to 67–100 ms. GL buffers and heap stay flat.
- **Limitations.** Case 0 overlaps and its blocked right Class III are unchanged and shown on Board 2. New observations are in the [Bug Fix Plan](#bug-fix-plan).

## D6J — Interarch elastics

**Passed with documented limitations · 29 December 2026, Manila.** Manager engineering review and Ammar’s visual approval complete for the illustrative viewer. Published on `claude/d6j-interarch-elastics` from `4581a31`, implementation `21ba521`, [evidence and six boards](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/reconstruction/outputs/d6j-interarch-elastics/README.md) at `224eb49`. The evidence predates approval. The manager independently reran 98 appliance tests and checked 108 side-selection transitions. All nine combinations render as selected in Case 1. In Case 0 the three combinations containing right Class III retain that selection without drawing it. The left side remains independent. No merge or release.

- **Delivered.** One optional two-hook elastic per patient side in `/appliance-preview`: Class II 13–46 and 23–36, Class III 16–43 and 26–33. A compact Elastics control beside Coil spring has independent Patient right and Patient left rows. Both off by default, session-local, cleared on a case switch.
- **Not shown.** Case 0 16–43 has no credible path: crown 44 and the gum beside it stand in front of 43's hook. The choice is kept, nothing is drawn and the panel explains why. The other seven side and class choices across the two cases are shown.
- **Geometry and material.** One closed loop per side around the canine's capped post and the molar tube's curved hook, from seats measured on the frozen GLBs and the live appliance matrices. The two runs take the shortest facial path over the crowns, attachments, wires, ligatures, chains and springs in between. Opaque ivory `BM_Interarch_Elastic`, `#e6c88f`, roughness 0.42.
- **Behaviour.** Follows tooth edits and Reset; hides with the brackets or an isolated arch; stays when only the wire is hidden; never picked; other appliances are never changed.
- **Checks.**
  - `validate:v1`, `tsc -b` and the build pass. All earlier appliance tests pass, plus the new `test:interarch-elastics` 18/18. Python contracts 22/23, the one failure being the known CRLF test (reconfirmed).
  - Browser: 139 functional passes, no failures. With elastics off, D6J matches D6I with 0 differing pixels in 24 matched views.
  - World space, both cases and six appliance arrangements: no penetration of crowns, gums, wires, other appliances or intervening attachments. The loop overlaps only its own molar hook where it seats, by 0.008–0.014 model units, and 0.031 on Case 1 tooth 46.
- **Performance (Intel UHD, 1280×800).** 60 fps at rest and orbiting with both elastics. Dragging an end tooth runs at about 48–51 fps against 60 without one. Choosing an elastic costs one 33–67 ms frame. GL buffers stay flat.
- **Limitations.** Illustrative shape with no stretch or force. The lingual run bends visibly where it leaves the molar hook, seen very close up on Case 1 tooth 46, and that part may jump slightly during a drag. At a 20° tip of an end tooth, some Case 1 elastics are hidden and explained.

## D6I — Open-coil springs

**Passed with documented limitations · 28 December 2026, Manila.** Manager engineering review and Ammar’s visual approval complete for the illustrative viewer. Published on `claude/d6i-open-coil-springs` from `62f8a6c`, implementation `ac982cb`, first-use outline sampling `6db9c8b`, [evidence and six boards](https://github.com/omariwest/BracketMotion/blob/7aedf2e03c88b741a2af5141f7314319a41cf8c7/reconstruction/outputs/d6i-open-coil-springs/README.md) at `7aedf2e`. The evidence predates approval. The manager independently reran 80 appliance tests and checked 810 chain and spring combinations in both application orders. All 330 overlapping combinations were refused and all 480 disjoint intervals, including 144 sharing one endpoint, were allowed by the conflict rules.

- **Delivered.**
  - One optional open-coil spring per arch, independent and session-local, between neighbouring twin brackets 15…25 / 45…35, midline included. The default is none, and a case switch clears it.
  - Molar tubes, absent brackets, non-neighbours and cross-arch picks are refused with a reason, and the applied spring is kept.
  - A Coil spring control sits beside Power chain, with Apply/Update and Remove; teeth can also be picked in the model.
- **Geometry and material.**
  - A continuous right-handed helix around the live wire: nominal .010 strand on a .036 lumen, using the per-arch wire reference. It clears every offered section, including the .019 × .025 corners.
  - A rotation-minimising frame keeps the turns from twisting along the curve. The ends seat against sampled facing attachment surfaces (brackets, hooks, and any shown O-tie, steel ligature or chain module); there are no tooth offsets.
  - Each end has 0.6 closed turn, and the open body adapts at 1.9–4.4 strand diameters. Below 2.5 turns nothing is drawn and the panel explains why.
  - The cut ends are tucked lingually and capped.
  - The dedicated satin `BM_Open_Coil_Spring` finish is `#cfd4da`, metalness 0.66, roughness 0.3. Wire materials, lighting and enamel are unchanged.
- **Coexistence.** Chains and springs never share an interval: refusals work in both directions, and an end bracket may be shared. Ligature assignments and geometry are never changed. D6H ligature restoration is preserved.
- **Checks.**
  - `validate:v1`, `tsc -b` and the build pass.
  - Node tests: gingiva 7/7, archwire 12/12, o-ties 14/14, steel 18/18, power-chains 20/20, and the new `test:coil-springs` 16/16.
  - Python contracts: 22/23, the one failure being the known CRLF test (reconfirmed).
  - Browser: 101/101 functional checks. Springs off, D6I matches D6H with 0 differing pixels at 24 matched captures.
  - All 72 interval/case/wire plans fit (3–13 turns).
  - World space: 0 spring vertices inside own brackets, the wire, ligatures or chain modules. Case 0 includes known wire penetration. Some Case 1 coils reach crowns that the underlying wire clears.
- **Performance (Intel UHD, 1280×800).**
  - 57–60 fps with both springs (+1 draw each). Dragging an end tooth runs at 56–59.5 fps.
  - The first spring costs a one-time 33–50 ms frame, and later applies 17 ms.
  - GL buffers stay flat over repeated cycles, and ready time is within D6H's range.
- **Limitations.**
  - Illustrative only: no compression, activation or force. The lumen is fixed, so the wire size does not change the spring.
  - Case 1 21–22 and 22–23 touch the neighbouring crowns by up to 0.02 units, where the inherited wire already runs close.
  - Case 0's deep bite and the 43–44 wire inside crown 44 leave the lower right springs partly inside the crowns (fragmented in view). No workaround was made.
  - At 390 px the smallest pair button is 49 × 28 px.
  - In one of five capture runs, the harness saw a blank viewer frame after a translate drag. It was not reproduced since, and the cause is unknown.

## D6H — Elastomeric power chains

**Passed with visual limitations · 28 December 2026, Manila.** Manager engineering review complete. Ammar accepted V1 for continued integration while explicitly requesting a later improvement to the connecting shape, especially 11–21. Published on `claude/d6h-power-chains` from `f5e8b28`, implementation `d71524a`, performance and status fixes `52bf49a`, [evidence and six boards](https://github.com/omariwest/BracketMotion/blob/024b0ae824597d262332f011f2bf39697d26abca/reconstruction/outputs/d6h-power-chains/README.md) at `024b0ae`. The evidence predates approval. The manager independently reran 64 appliance tests, 36 frozen bracket configurations and 648 O-tie geometry comparisons and checked 180 ordered endpoint choices and 840 missing-site combinations.

- **Delivered.** One optional continuous short-link chain per arch, upper and lower independent: inclusive ends in archwire order, either direction, at most 10 modules and 9 bridges, the eight elastic colours, Apply/Update and Remove. Empty by default and session-local. Molar tubes and absent brackets are never engaged, and invalid spans say why without changing the applied chain.
- **Geometry.** Each module is a closed ring through the O-tie seats at a thinner strand, facial to the live wire crossing and clear of the hooks (canine gap 0.98, premolar 2.88 local). Each solid bridge is rooted inside the facing leg, fillets to a narrow waist and rides facial to the archwire. One merged, never-picked mesh per arch, rebuilt only when the range, the wire or a chained pose changes; a colour change is a material swap.
- **Ligatures.** Covered brackets show the chain and leave ligature editing; their stored O-tie or steel choices are untouched and return when the chain shrinks or is removed. With no chain, D6H is pixel-identical to D6G (0 differing pixels at 18 matched captures) and O-tie geometry is byte-identical (648 cases).
- **Checks.**
  - `validate:v1` and `tsc -b` pass.
  - Node tests: gingiva 7/7, archwire 12/12, o-ties 14/14, steel 18/18, and the new `test:power-chains` 20/20.
  - The build passes. Python contracts: 22/23, the one failure being the known CRLF test.
  - Browser: 92/92 functional checks.
  - Offline: 0 module vertices inside the frozen bracket GLBs (36 runs).
  - World space: No sampled Case 1 chain vertex was inside the tested surfaces with either wire. Case 0 contacts occur only where the brackets or wire already sit inside crowns.
  - Performance (Intel UHD, 1280×800): 60 fps idle and orbit with both full arches (+1 draw per arch). Dragging a tooth inside a full chain runs at about 44 fps, against 60 without one. GL buffers stay flat over repeated cycles.
- **Limitations.** The shape is uniform and illustrative, with no stretch, force or activation. Very close cameras show a soft line where a bridge leaves a module leg. The modules use the O-tie seats. Applying a chain costs a one-time 50–117 ms frame. Tooth buttons are 24 × 28 px on narrow screens. The chain follows the inherited wire and Case 0 overlaps (Bug Fix Plan). Closed and long chain styles and free intervening loops remain deferred.

## D6G — Individual stainless steel ligatures

**Passed · 28 December 2026, Manila.** Manager engineering review and founder visual approval complete with limitations. Published on `claude/d6g-steel-ligatures` from `2fa7e89`, implementation `3c64f31`, [evidence and six boards](https://github.com/omariwest/BracketMotion/blob/d42b295700d490cb5ff4d4c9201a44c73546e4e2/reconstruction/outputs/d6g-steel-ligatures/README.md) at `d42b295`. The evidence README predates approval. The manager independently reran 44 steel, O-tie and archwire tests, 36 frozen bracket configurations and 648 O-tie geometry comparisons against D6F.

- **Controls.** The unified Ligatures popover offers stainless steel, the eight O-tie colours and removal for both arches, either arch or one tooth.
  - Each FDI carries at most one ligature (`{ type: "o-tie", colour } | { type: "steel" }`). Applying replaces, never stacks, and keeps teeth outside the scope.
  - The status line states mixed arrangements and the molar-tube message.
- **Geometry.**
  - Fine round .010 wire (10/16 of the per-arch .016 reference, independent of the wire selected), seated in the wing undercuts, facial to the live wire crossing on both sides.
  - Both ends meet at the mesio-gingival corner, away from the hooks, in a short two-strand twist (about 1.3 turns), tucked lingually and trimmed.
  - Left brackets mirror the loop and keep the twist handedness.
  - Material: own satin steel, `BM_Steel_Ligature`.
- **Unchanged.** O-tie geometry is byte-identical to D6F (648 cases). With steel absent and with O-ties, D6G is pixel-identical to D6F at 18 matched cameras. No GLB, anchor, wire, tooth, tissue, light or approved material changed.
- **Checks.**
  - `validate:v1` and `tsc -b` pass.
  - Node tests: gingiva 7/7, archwire 12/12, o-ties 14/14, and the new `test:steel-ligatures` 18/18.
  - The build passes. Python contracts: 22/23, the one failure being the known CRLF test.
  - The [browser log](https://github.com/omariwest/BracketMotion/blob/d42b295700d490cb5ff4d4c9201a44c73546e4e2/reconstruction/outputs/d6g-steel-ligatures/verification/verify-d6g-output.txt) contains 80 explicit passes and no failures. It supersedes the README count of 85.
  - Offline real-GLB check: 0 bracket penetrations.
  - Case 1 world-space checks found no steel vertices inside the sampled surfaces for the two wire configurations.
  - Performance: 60 fps at 1280×800 with 20 steel ligatures (+20 draws, about +39k triangles). At 1920×1080 ×1.5, equal to D6F.
- **Limitations.** Case 0 shows only the inherited deep-bite and 43–44 overlaps (Bug Fix Plan), plus one marginal contact: the 21 pigtail tip rests 0.004 world units into an enamel surface that its bracket already sits 0.286 inside. The shape is illustrative and uniform, with no activation or force.

## D6F — Elastomeric O-ties

**Passed · 28 December 2026, Manila.** Manager engineering review and founder visual approval complete for the illustrative viewer with the limitations below. Implementation `a3b1095` and [review evidence](https://github.com/omariwest/BracketMotion/blob/0d98ea106fd4495a133cc46b70c98f2b70e323ef/reconstruction/outputs/d6f-elastomeric-o-ties/README.md) at `0d98ea1` on `claude/d6f-elastomeric-o-ties`, from D6E approval commit `f7ec3e5`. The evidence README predates approval. The manager independently reran the 14 O-tie tests and the offline five-bracket check with .016 and .019 × .025 wire sections.

- **Controls.** `/appliance-preview` adds a compact "O-ties" popover beside the archwire control, with the tied count on the button.
  - Scopes: Both arches, Upper, Lower or Selected tooth (the existing tooth selection).
  - Eight named colours with check marks, Pearl first: Pearl, Silver grey, Blue, Teal, Purple, Pink, Red and Black.
  - Remove for the current scope, and a status line.
  - Off by default: D6F with ties off is pixel-identical to D6E at six matched cameras.
  - A molar selection says it has a molar tube. Keyboard, Escape, outside-click and 390/768 px behaviour are covered.
  - Choices are session-local per FDI (`{ type: "o-tie", colour }`, ready for later ligature types) and reset on a case switch.
- **Geometry.** One closed elastic tube per family (standard, canine, premolar), in bracket coordinates, mirrored exactly for left brackets.
  - The gingival and occlusal runs sit in the wing undercuts. The mesial and distal legs pass facial to wherever the live wire crosses their planes, accounting for the wire section, slope and leg thickness.
  - Corners and fillets tighten where the wire needs room. Hooks stay outside the loop. No torus, hook engagement or cover.
  - Each tie copies its bracket's live matrix (scale once) and is rebuilt only when that bracket's wire crossing changes: edits, reset and wire size.
  - Hiding brackets hides the ties, and hiding the wire keeps them. Ties never intercept picking.
  - No wire, anchor, bracket, tooth, tissue, GLB, material or light changed.
- **Inherited wire.** At the tie planes the D6E wire is already up to 6.6 local units from the slot line in case 1 (45, 43), and further in the crowded case 0 43–44 segment. The legs bulge around it rather than move it, and should be reassessed after any wire changes. The crossing table is in the README.
- **Checks.**
  - `test:o-ties` (new) passes 14/14, `test:archwire` 12/12 and `test:gingiva` 7/7.
  - `validate:v1` passes with D6F contracts. The D6E radiogroup contract moved with the shared popover and was not weakened.
  - `tsc -b` and `vite build` pass. Python contracts: 22/23, with only the known CRLF landmark failure.
  - Offline real-GLB check: 0 bracket penetrations, minimum clearance 0.13–0.43, wire gap 0.03–0.04.
  - World-space check, case 1: no tie inside a crown, gingiva, bracket or wire.
  - Browser verification passes:
    - the six editing flows;
    - 0 uploads for colour changes and orbits;
    - GL buffers stable over six apply/remove cycles;
    - layers, isolation, edits and reset work;
    - no carry-over between cases;
    - the console is clean.
- **Performance** on Intel UHD:
  - 60 fps at 1280×800 with 20 ties: +20 draw calls and about 90k triangles.
  - 41–46 fps at 1920×1080 ×1.5, against 41.6–45.3 for D6E.
  - Applying costs 30 uploads once; there are no per-frame rebuilds.
- **Evidence.** `reconstruction/outputs/d6f-elastomeric-o-ties/` holds six boards, the README, verification outputs and the browser-check scripts.
- **Limitations.**
  - Illustrative only, with no fit, tension, force or friction implied. Ties have uniform relaxed shapes.
  - Case 0 overbite and crowding overlaps are inherited from the brackets and wire, and remain in the Bug Fix Plan: lower ties reach upper crowns by up to 1.02 world units, and the 43 tie meets the 44 crown.

## D6E — Archwire controls

**Passed · 28 December 2026, Manila.** Manager engineering review and founder visual approval complete. Published on `claude/d6e-archwire-controls` at `24e9468`, from D6D-5 `64f7f8a`. The [review evidence](https://github.com/omariwest/BracketMotion/tree/24e9468d75dbf730ee407b8b3a2b90b24d8b68aa/reconstruction/outputs/d6e-archwire-controls) predates approval. The manager independently reran the 12 wire tests and inspected the slot profiles.

- **Controls.** `/appliance-preview` adds a compact archwire popover beside the Gums, Brackets and Wire toggles. The Wire toggle is unchanged.
  - Upper and lower are chosen independently: NiTi or SS, in .014, .016, .018, .016 × .022, .017 × .025 and .019 × .025. The size sets the section.
  - The default is .016 NiTi on both arches. The selection is session-local and survives views, layers, selection and edits.
  - Keyboard, Escape, outside-click and narrow-screen behaviour are covered. `/app` and `/research-correction` are unchanged.
- **Geometry.** Same centripetal centreline, anchors and FDI order.
  - Each arch's .016 reference is the approved D6B-4 gauge rule, evaluated once on its rest anchors and then fixed. In D6D-5 the gauge drifted during edits; it is now constant through edits and reset.
  - All sizes scale through one factor per arch.
  - The default round wire is the identical approved `TubeGeometry`: 30/30 preset captures are pixel-identical to D6D-5.
  - Rectangular wires are a swept 16-point rounded rectangle, oriented by each appliance's live slot-height axis. The roll is interpolated, sign-aligned and re-projected between slots, so it has no flips. They have flat end caps.
  - The geometry key includes slot orientation.
  - The nominal sections were compared with local opening dimensions without shrinking. Full 3D clearance along the seated path remains unverified.
- **Materials.** NiTi is unchanged. SS is a distinct, brighter satin steel. Rectangular faces use the same colours slightly less mirror-like, so they do not read black under camera-relative light. Material-only changes update uniforms only. Enamel, tissue, bracket and lighting materials are untouched.
- **Checks.**
  - `test:archwire` (new) passes 12/12, `test:gingiva` 7/7.
  - Python contracts: 22/23. The single failure is the pre-existing CRLF landmark hash. No protected asset changed.
  - `validate:v1` passes with a D6E contract. `tsc -b` and `vite build` pass; the main bundle is unchanged.
  - Browser verification has 0 failures:
    - no stationary or orbit rebuilds;
    - one rebuild per size change, no shader links;
    - no cross-arch leakage and no GL buffer growth over 36 changes;
    - edits, reset, toggles and isolation work, and the 390 and 768 px layouts fit;
    - the console is clean apart from the known `THREE.Clock` warning.
- **Performance** on Intel UHD, against D6D-5:
  - 60 fps at 1280×800 in every layer state, including both arches at .019 × .025 SS.
  - At 1920×1080 ×1.5 with gums and appliances, 39–45 fps against 39–43 for D6D-5 in the same session (41–46 in its own review; vsync-quantised noise). At the same pose, rectangular and default wires measure the same.
  - Draw calls are unchanged. Rectangular wires on both arches add about 2k triangles.
  - Ready time, retained heap (+0.1–0.2 MB) and the main bundle are unchanged. There is no growth in GL buffers or retained heap over repeated wire changes.
- **Evidence.** `reconstruction/outputs/d6e-archwire-controls/` holds six boards, the README and the browser-check scripts.
- **Limitations.**
  - Sizes are nominal at an illustrative scale, with no fit, force or torque implied.
  - The inherited slot-floor anchoring embeds part of the wire at brackets. See the separate Bug Fix Plan entry below.
  - Round wires keep the approved arc-length tessellation and open ends.
  - Case 0 43–44 and the strap-up observations are unchanged and remain in the Bug Fix Plan.

## D6D-5

**Passed · 28 December 2026, Manila.** Manager engineering review and founder visual approval complete. Published on `claude/d6d-5-natural-materials-lighting` from D6D-4 `8129d82`. The original evidence README predates approval. The [before and after boards](https://github.com/omariwest/BracketMotion/tree/c74011713f2895868b2644648fb1e995d92f9790/reconstruction/outputs/d6d-5-natural-materials-lighting) remain the visual reference.

- **Causes.** The crown GLBs carry no material and no normals. GLTFLoader therefore gave them its fully metallic glTF default with flat shading, and the selection effect forced roughness 0.55. Metal with nothing to reflect gave chrome, speckled crowns and black surfaces wherever no direct light struck. The uniform COLOR_0 placeholder (235,230,219) sits in the linear slot and would read as chalk white.
- **Change.** `/appliance-preview` now passes `naturalAppearance`.
  - **Viewer copy.** Each crown becomes dielectric enamel (ivory, roughness 0.30) with smooth vertex normals and a generic cervical-to-incisal shade. Fewer than 0.06% of crown edges exceed 45° and there are no hard creases. No vertex or triangle changes.
  - **Tissue.** It uses one restrained illustrative material.
  - **Lights.** They travel with the camera: the approved key and back light, with less flat fill. This replaces the view-gated upper lights.
  - **Selection.** It only tints.
  - **Unchanged.** The steel and NiTi materials, appliance seating, wire, cameras, tone mapping and background. `/app` and `/research-correction` keep the old path and are pixel-identical to D6D-4.
  - **Rejected alternatives.** Neutral tone mapping and an enamel environment map. The environment map cost about 10% of frame time on Intel UHD for a marginal visual gain.
- **Checks.** Run on a Windows CRLF checkout.
  - `validate:v1` passes and gains a D6D-5 contract. It requires dielectric enamel and smooth normals, a selection effect that does not rewrite the finish, and no environment on the appliances.
  - `tsc -b`, the Vite build and `test:gingiva` (7) pass.
  - Python contracts: 22/23. The single failure is the pre-existing CRLF landmark hash in `test_real_case_pairs_pass_geometric_binding`.
  - Protected assets are byte-identical.
  - In the browser, both cases, all views, orbit, isolation, toggles, edits, reset, Gums-off persistence, case switching, the 390 and 768 px layouts and the console match D6D-4 step for step.
- **Performance** on Intel UHD:
  - 60 fps at 1280×800.
  - At 1920×1080 ×1.5 with gums and appliances, 41–46 fps against 39–41 before.
  - Gums off 46–55 fps; crowns only 60 fps.
  - Draw calls and triangles are unchanged. Retained heap rises by 1.5 MB.
- **Evidence.** `reconstruction/outputs/d6d-5-natural-materials-lighting/` holds the README, four before/after boards, a full-viewer screenshot and the browser-check scripts.
- **Visible limitations.** The R2 tissue compromises and the Case 0 strap-up and wire observations are unchanged and not concealed. At extreme zoom, fine molar mesh structure is visible. A palatal vault tilted away from the viewer renders a deeper coral.

## Bug Fix Plan

### V1-05 manager review · 1 January 2027

**Opus paused. Approval blocker open.** The manager reran all 22 assistant tests successfully and reproduced the final 73-turn evaluation on [3498c77](https://github.com/omariwest/BracketMotion/tree/3498c7744c70e9a7f3d2c49078b81d8434c4abae/reconstruction/outputs/v1-05-in-view-assistant). Additional language tests exposed the following issues. No fixes have been applied.

- **Blocker · unintended approval.** After “preview a chain from 13 to 23”, each of “Is it approved?”, “How do I approve this?”, “Can I approve?”, “Yes or no?” and “Maybe yes” independently produced the approve operation. The [viewer](src/ViewerAssistant.tsx#L157-L171) can apply a ready preview on that operation. Reproduced at the interpreter and traced through the viewer code. Browser confirmation remains open. Require an unambiguous affirmative command or the Approve button. Preserve the pending preview and existing assignments on questions, uncertainty and negation. Test explicit approval, decline, stale selection, case switch and undo as controls.
- **Incorrect view changes.** A question about whether 43–33 would clear the teeth hid the lower chain. A patient's age triggered tooth focus. “Compare it with 23” compared bites. Resolve the target and intent before acting. Ask or leave the scene unchanged on ambiguity.
- **Incomplete requests.** “Show me 43 with the brackets off” lost focus. A question about a problem at 14 only focused the tooth. An unspecified power chain request tried to show one. Cover all six [set G](reconstruction/outputs/v1-05-in-view-assistant/held-out/requests-g.json) errors in regression tests and evaluate fresh wording separately. Leave the layout, geometry and model choice alone.
- **Later verification.** Check the landscape phone bubble near appliance ends, real devices, keyboard and screen-reader use during integration. The current phone and tablet boards are emulated.

### Earlier findings

**Founder decision · 27 December 2026.** Record issues as found and keep moving. After the planned model work, reproduce the remaining issues and make a short prioritized fix plan. Keep this list in Current State. Fix regressions in the active task. Escalate a genuine blocker before reopening a closed stage.

**Case 0 review · 28 December 2026.** Ammar wants one coordinated investigation after the planned model work. Compare the same bite and isolated arches against Case 1. Check crown and bracket relationships first, then the archwire path, slot depth and dependent appliances. Recheck each reported overlap after any upstream correction. Shared inputs can explain several symptoms, but an individual tie tip or chain bridge may need separate attention. Keep the existing observations together and append only new findings during subsequent stages.

| Area | Evidence and deferred review |
| --- | --- |
| Case 0 strap-up | In the founder’s Front and right buccal views, upper teeth obscure portions of the lower brackets and wire, with apparent overlap of opposing appliances, especially anteriorly and on the patient’s right. Case 1 is the comparison. In later review distinguish visual overlap from physical interference using the same bite, isolated arches and a 3D clearance check. The original screenshots alone could not establish contact. D6F's [model checks](https://github.com/omariwest/BracketMotion/blob/0d98ea106fd4495a133cc46b70c98f2b70e323ef/reconstruction/outputs/d6f-elastomeric-o-ties/README.md#limitations) report lower bracket and wire overlap with upper crowns. Lower ties on 31, 32, 41, 42, 44 and 45 also enter upper crowns, by up to 1.02 model units. Distinguish this from bracket-to-bracket contact, which remains unconfirmed. **BFP-1:** diagnosed. The reconstructed crowns overlap before any appliance is added (21/31 by 1.51). Bracket poses are correct, and there is no bracket-to-bracket contact. Lower brackets do enter upper crowns, by up to 1.31. Unchanged. |
| Case 0 wire | Lower wire appears interrupted or obscured near the incisors and right canine/premolar region, with pronounced changes of direction on the right. The earlier independent placement report separately confirmed a lower wire/crown intersection at 43–44. D6F also reports that the tie on 43 enters the crown of 44 by 0.50 model units in the same crowded segment. [D6E and D6F comparison](https://github.com/omariwest/BracketMotion/blob/0d98ea106fd4495a133cc46b70c98f2b70e323ef/reconstruction/outputs/d6f-elastomeric-o-ties/d6f-board1-d6e-vs-d6f-pearl.jpg). Recheck continuity, slot engagement, ligature and crown clearance later. Preserve the bite and landmark placement. No offsets to flatten the wire. **BFP-1:** slot engagement and continuity corrected. At 43–44 the slot of 43 opens into the crown of 44, so a seated wire is infeasible with these teeth. Now 1.11 inside, from 0.66. |
| Case 0 steel · D6G | The [world-space log](https://github.com/omariwest/BracketMotion/blob/d42b295700d490cb5ff4d4c9201a44c73546e4e2/reconstruction/outputs/d6g-steel-ligatures/verification/world-intersections-steel.txt) shows overlap with upper crowns at lower 31, 41, 42, 44 and 45, plus the 43 tie entering the 44 crown near the known wire problem. One new finding on upper 21 is a single twist-tip vertex about 0.004 model units inside its own enamel with either tested wire. Check placement and tuck separately. Units are uncalibrated. **BFP-1:** unchanged, including the 21 tip. Leave the tip to BFP-2. **BFP-2, approved:** the 21 tip now clears by 0.070. |
| Case 0 power chain · D6H | The [world-space log](https://github.com/omariwest/BracketMotion/blob/024b0ae824597d262332f011f2bf39697d26abca/reconstruction/outputs/d6h-power-chains/verification/world-intersections-chain.txt) shows the lower chain's modules and bridges reaching the upper crowns at 45, 44, 42, 41, 31 and 32 (deepest module 45 vs 15, 0.99 model units), where those lower brackets already sit inside the upper crowns by up to 1.04. Module 43 and bridge 44–43 meet the 44 crown where the archwire itself runs 0.71–0.85 inside it. Recheck alongside the O-tie and steel findings after upstream corrections. No sampled Case 1 chain vertex was inside the tested surfaces with either wire. Units are uncalibrated. **BFP-1:** module contacts are unchanged. The 43–44 bridge follows the wire deeper into crown 44 (0.44 to 0.66). **BFP-2:** the same contacts. The 43–44 bridge is 0.67 inside. **V1-02a:** the wider chain is up to 0.2 deeper, 0.89 at crown 44, and also enters crown 23 by 0.08. |
| Wire depth at bracket slots · D6E review, 28 December | The inherited wire centreline meets the slot floor on the standard twin and sampled canine. Roughly half the section extends into the bracket body there. The sampled premolar centreline sits only 0.19 local model units facial to the floor, leaving partial embedding. The sampled molar anchor is centred in the lumen. Separate from the Case 0 crown intersection. Later compare wire envelopes against actual seated slots and lumens across sizes, families and both cases, then review any correction against placement and ligation. Preserve D6E anchors during ligature work. Use the exposed wire surface for tie clearance. [Evidence and measurements](https://github.com/omariwest/BracketMotion/blob/24e9468d75dbf730ee407b8b3a2b90b24d8b68aa/reconstruction/outputs/d6e-archwire-controls/README.md#scaling). **BFP-1: corrected and approved.** Depth alone was not enough. The path also crossed turned slots at an angle and pierced molar tubes. |
| O-tie profile · D6F | Some side views look angular or rigid around the wire. Inspect the turns and transitions later. Very tight corners can fold in synthetic extreme crossings. Verify on actual cases before deciding on smoothing. [Ligation close-ups](https://github.com/omariwest/BracketMotion/blob/0d98ea106fd4495a133cc46b70c98f2b70e323ef/reconstruction/outputs/d6f-elastomeric-o-ties/d6f-board2-ligation-anatomy.jpg). |
| O-tie asymmetry · D6F | Case 1, especially 43 and 45, shows facial bulging as ties follow the oblique wire. Recheck after reviewing both slot depth and the path between brackets. Avoid tooth-specific offsets or assuming depth alone resolves it. [Crossing measurements](https://github.com/omariwest/BracketMotion/blob/0d98ea106fd4495a133cc46b70c98f2b70e323ef/reconstruction/outputs/d6f-elastomeric-o-ties/README.md#tiewire-relationship-and-the-inherited-wire). **BFP-1:** the wire is now straight inside every slot. Recheck the ties' bulge in BFP-2. **BFP-2, approved:** rechecked. Snug and even at 43 and 45, no change needed. |
| Steel pigtails · D6G | Founder and manager found the diagonal ends a little prominent and repetitive. Review a closer tuck against the bracket and less uniform lengths and bends where the anatomy warrants it. Check enamel and hook clearance, especially 21 in Case 0. Avoid arbitrary variation. [Close-ups](https://github.com/omariwest/BracketMotion/blob/d42b295700d490cb5ff4d4c9201a44c73546e4e2/reconstruction/outputs/d6g-steel-ligatures/d6g-board2-steel-anatomy.jpg). **BFP-2, approved:** ends shortened by about 10% under one general rule. No added variation. |
| Power chain silhouette · D6H | **Medium priority, visible at normal zoom.** Ammar sees individual O-ties joined by tubes, particularly on 11–21. The [current bridge](https://github.com/omariwest/BracketMotion/blob/024b0ae824597d262332f011f2bf39697d26abca/src/powerChains.ts#L427-L441) flares over a fixed local distance at each end. Wider spans leave a long uniform waist and close views show a junction line. Compare [11–21 and 13–23](https://github.com/omariwest/BracketMotion/blob/024b0ae824597d262332f011f2bf39697d26abca/reconstruction/outputs/d6h-power-chains/d6h-board3-colours-spans.jpg) and [oblique 12](https://github.com/omariwest/BracketMotion/blob/024b0ae824597d262332f011f2bf39697d26abca/reconstruction/outputs/d6h-power-chains/d6h-board2-chain-anatomy.jpg) against the seated pink reference. Aim for one continuous moulded band with a gradual, span-sensitive widening into each loop and a narrower middle. Preserve the loop seats, wire clearance and readability in tight spans. Check both arches at normal zoom and close up. No new chain types needed for this fix. **BFP-2, rejected.** **V1-02a:** full outline rebuilt, [founder approved](#v1-02a-power-chain-silhouette). |
| NiTi appearance · D6E follow-up | **Low priority visual check.** The round NiTi sometimes reads charcoal, especially in the oblique view of 12. The highly polished finish gives narrow highlights with no reflection environment. Compare [matched alloy views](https://github.com/omariwest/BracketMotion/blob/24e9468d75dbf730ee407b8b3a2b90b24d8b68aa/reconstruction/outputs/d6e-archwire-controls/d6e-board4-niti-vs-ss.jpg) across angles and sizes before deciding if the NiTi highlight needs softening. Preserve approved SS and avoid global light changes. No change authorized in D6I. |
| Case 0 coils · D6I | [Lower right views](https://github.com/omariwest/BracketMotion/blob/7aedf2e03c88b741a2af5141f7314319a41cf8c7/reconstruction/outputs/d6i-open-coil-springs/d6i-board3-locations.jpg) show fragmentation at 43–44 and 44–45. The 43–44 spring enters 44 by up to 1.09 model units along the existing embedded wire. Parts of the lower springs intersect opposing upper crowns in the deep bite. Include both spans and smaller contacts at 13–12, 43–42 and 31–32 in the combined Case 0 check. Compare isolated arches and the same bite after upstream corrections. Avoid coil offsets. **BFP-1:** 13–12 is clear. 44–45 improved (0.99 to 0.73). 43–44 is deeper (0.98 to 1.46) with the wire. 43–42 is deeper in upper 12 (0.06 to 0.42), and 31–32 is about the same. |
| Case 1 coil clearance · D6I | The [sampled intersections](https://github.com/omariwest/BracketMotion/blob/7aedf2e03c88b741a2af5141f7314319a41cf8c7/reconstruction/outputs/d6i-open-coil-springs/verification/world-intersections-coil.txt) show small contacts at 21–22 against 21 and 22–23 against 23 (up to 0.021 model units), also 11–12 against 11 with Pearl ties (0.008). The wire clears these crowns. The extra radius of the coil introduces contact. Recheck the full spring envelope separately after the wire review. All model units are uncalibrated. **BFP-1: resolved and approved.** All three are clear by at least 0.1. |
| Coil turns during edits · D6I | The viewer redraws a spring with fewer turns as room shrinks ([editing sequence](https://github.com/omariwest/BracketMotion/blob/7aedf2e03c88b741a2af5141f7314319a41cf8c7/reconstruction/outputs/d6i-open-coil-springs/d6i-board6-controls-editing.jpg)). Accepted for static illustration. In later dynamic work consider preserving the turn count of an already applied spring and changing spacing within feasible limits. Keep the insufficient-room behaviour. |
| Case 0 hook of 43 · D6J | [Combined views](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/reconstruction/outputs/d6j-interarch-elastics/d6j-board5-combined-appliances.jpg), last row. Class III 16–43 is blocked. The choice is retained with an explanation. Crown 44 obscures the hook of 43 with adjacent gingiva visible. In an isolated diagnostic, excluding crown 44 alone from the routing obstacles restored the path at unchanged poses. Opus also found that a test translation of 43 about 2 model units facially exposed the hook. Neither is an approved change. Recheck with the coordinated Case 0 placement and wire investigation. **BFP-1:** rechecked and still blocked for the same reason. |
| Elastic appearance and hook seating · D6J | The warm ivory loop can look opaque and tubular close up despite its slightly flattened section. Compare a softer rubber finish and profile later. Inspect the [sharp turn at Case 1 tooth 46](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/reconstruction/outputs/d6j-interarch-elastics/d6j-board2-class2-anatomy.jpg). The [measured overlap](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/reconstruction/outputs/d6j-interarch-elastics/verification/world-clearances.txt) at its own molar hook reaches 0.031 model units versus 0.008–0.014 typically. Verify seating from several angles before adjusting. Units are uncalibrated. **BFP-2, approved:** softer, broader section. The overlap at 46 is now 0.042, others up to 0.017. |
| Elastic reference · founder, 29 December | **Include in BFP-2.** The photographed band appears broader and softer, close together at the canine with more separation towards the molar. The [current section](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/src/interarchElastics.ts) is already elliptical (half-width 1.05, half-thickness 0.78). Compare a wider, flatter soft-edged section and gentler highlights with the same colour and lighting first. Check orientation, gradual separation and the return at 46 from both sides. Do not prescribe one triangular shape or a twist from one photograph. Recheck hook, self and appliance clearance against [Board 3](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/d6k-board3-close-ups.jpg). Retain the existing depth and material safeguards. No Blender edit, heavy shader or simulated forces required. **BFP-2, approved:** implemented without a twist, same colour and lighting. |
| Elastic editing · D6J | The molar exit can jump slightly during a drag. [Pose checks](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/reconstruction/outputs/d6j-interarch-elastics/verification/pose-tolerance.txt) retained 584 of 588 loops. Four extreme 20° tips in Case 1 temporarily hid a loop. Preserve the explanation and recovery on reset. Review transitions later. Constant section is accepted for the stationary illustration. Consider thinning with extension only if dynamic visuals are authorized. |
| Elastic status · D6J | The [closed control](https://github.com/omariwest/BracketMotion/blob/224eb496d73d224784287a0959b34bcfe5a9a09c/src/ElasticSettings.tsx) counts selected sides as applied. It can read “Elastics 2” with just one drawable loop in Case 0. The open panel explains the blockage. Later distinguish selected and blocked sides visibly and accessibly while keeping deliberate arch isolation or hidden brackets separate. Test recovery, both sides and small screens. **BFP-3, approved:** the closed control now reads “Elastics 2 · 1 not shown”. Counts hidden only by the view or a layer are dimmed and explained in the panel. |
| Viewer stability and small screens · D6I | Tooth 14 translation with a 13–14 spring. One blank viewer frame occurred in a capture run, then four full and two focused reruns were clean. Cause unknown. Capture console and WebGL diagnostics if it recurs. **D6K:** not reproduced in 53 cycles (14,012 frames read back, none blank). Keep watching. Check the 49 × 28 px pair buttons for usability at 390 px. [Report](https://github.com/omariwest/BracketMotion/blob/7aedf2e03c88b741a2af5141f7314319a41cf8c7/reconstruction/outputs/d6i-open-coil-springs/README.md#limitations). **BFP-3, approved:** no blank frame in any check. Pair buttons are at least 40 px high on phones and touch screens. |
| Dragging with everything applied · D6K | After the D6K correction a drag still runs at about 28–36 fps with brief 70–130 ms stalls, against 60 fps with nothing applied. The chain, spring, ligatures and near elastic are each rebuilt at every step. A spring is also checked again on any edit in its arch, even one away from its interval. [Timing and profile](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/README.md#a-defect-found-and-corrected). Review with any later dynamic work. No change needed for stationary viewing. **BFP-3:** slightly smoother, stalls remain. [Timings](https://github.com/omariwest/BracketMotion/blob/d27fb1a01068266630a8edaa35c0aa2f97d1838c/reconstruction/outputs/bfp-3-viewer-reliability/README.md#speed). |
| Viewer background · BFP-3 | The [D6K canvas](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/src/ClinicalViewer.tsx#L2209) uses cool #EDF1F7. Prefer white #FFFFFF. Compare matched views against neutral #F5F5F5 with fixed lighting, materials and camera. Include gums off, enamel edges, ivory elastics, steel, wire and selected tooth. Pick the lightest clear option after founder review. Keep surrounding panels white. No theme picker or full site redesign here. **BFP-3, approved:** white chosen on Board 1. |
| Small-screen framing · D6K | At 390 px the camera presets crop the posterior teeth, and the complete toolbar takes four rows (136 px). [Board 6](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/d6k-board6-responsive-controls.jpg). Review with the pair-button size above. **BFP-3, approved:** the whole model fits at 390 px in every preset. The toolbar still takes four rows. |
| Tablet and loading · manager follow-up | Check posterior clipping in 768 × 1024 portrait as well as 390 × 844. The [preset distance](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/src/ClinicalViewer.tsx#L1791) scales with model radius. Test visible bounds against available width and panel coverage. The [ready timings](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/verification/performance.txt) cover local prepared models only. Check slow-network and retry behaviour separately. New loading experiences belong in the prototype. **BFP-3, approved:** nothing is clipped at 768 × 1024. Slow links and retry were checked separately. |
| Rebuild comparisons · manager review | [Edit check](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/browser-checks/verify-d6k.mjs#L96) excludes all O-tie and chain differences from one rebuild assertion. The [log](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/verification/functional-checks.txt) reports upper-chain differences after edits of 13 and 14 in Case 1. The cited lag.mjs was absent from the published D6K scripts. Require a reproducible bounded geometry tolerance, with identity, visibility and material still checked. This is a verification gap, not a confirmed visible regression. **BFP-3, approved:** O-ties and chains are now included, with measured limits and exact identity, visibility and material checks. |
| Ligatures under a chain · D6K | Remove on both arches keeps the ligatures stored beneath a chain. They reappear when the chain is removed, as the restoration rule intends, but the control's count leaves them out. Consider a short note in the panel. **BFP-3, approved:** counted apart in the toolbar and explained in the panel. |
| Stationary gingiva | Retain all R2 observations and failed measures below. Small cuts, pits, cap exposure and posterior contours are accepted for stationary viewing. No further geometry pass now. |
| D6D-5 enamel | The enamel reads slightly too uniformly in the frontal views. Review subtle shade variation later. |
| D6D-5 upper gingiva | Some upper gingival margins read dark, especially around the anterior teeth. Check different light angles before considering a change. |
| D6D-5 posterior anatomy | Molar cusps and fossae could use slightly more contrast in occlusal views. Preserve the approved crown shapes. |
| Other deferred checks | Molar O landmarks remain deferred. The Windows CRLF landmark test issue is fixed in BFP-3. |

Founder screenshots from 27 December at 19:49 show the Case 0 concern. Reproduce on the published viewer at the reviewed commit. [Case 0 comparison](https://github.com/omariwest/BracketMotion/blob/4974b5b79dbe2df9ee5c7219864ba8409696347c/reconstruction/outputs/d6d-4-static-gingiva-viewer/d6d-4-board1-case0.jpg) · [Close-ups with and without tissue](https://github.com/omariwest/BracketMotion/blob/4974b5b79dbe2df9ee5c7219864ba8409696347c/reconstruction/outputs/d6d-4-static-gingiva-viewer/d6d-4-board4-closeups.jpg)

## D6D-4

**Passed · 27 December 2026.** Manager engineering review and founder visual approval complete for stationary illustrative tissue. Published on the task branch from R2 `ee878f4`. Integration `f74d5af`, notice row `0802eb8`, upright orbit `ff8d9d0`, evidence `4974b5b`. The original evidence README predates approval.

- **Tissue binding.** `/appliance-preview?case=0|1` loads byte-identical copies of the four R2 GLBs from `public/appliance-preview/`. Each arch is bound by embedded metadata to its case, arch, FDI list, crown GLB hash and appliance-manifest hash.
- **Line endings.** The manifest hash is accepted in LF or CRLF form, so either checkout binds. A modified manifest, the wrong case, arch, crown or frame, missing files and corrupt files are all rejected. On rejection the gums are hidden, a notice appears and crowns and appliances stay usable. The strict appliance-manifest failure is unchanged.
- **Tissue behaviour.** The tissue is placed in the model frame unchanged, with no second pose. It is never part of a tooth and is unpickable.
- **Controls.** Gums, Brackets and Wire toggles. Upper and Lower show one arch, viewed from the biting side.
- **Edits.** An edited or absent tooth hides that arch's gums until reset. Editing stays enabled.
- **Engineering checks.** `validate:v1`, `tsc -b`, the Vite build and `npm run test:gingiva` (7) pass. Python contract tests pass on an LF checkout. On a CRLF Windows checkout, `test_real_case_pairs_pass_geometric_binding` fails before this work too, because the landmark JSON is hashed as LF.
- **Browser checks.** Real browser runs, hardware WebGL, both cases, every view.
- **Performance.**
  - Load time is unchanged, about 1.1–1.6 s on a warm load.
  - Gums add 2 draw calls and about 141k triangles.
  - 60 fps at 1280×800.
  - At 1920×1080 ×1.5, gums cost about 15% of frame time (~40 fps with appliances).
- **Evidence.** In `reconstruction/outputs/d6d-4-static-gingiva-viewer/`: README, four boards and the browser-check scripts.
- **Unchanged.** The recorded R2 compromises below are still visible at their sites, and movement remains unapproved. Crowns still use the default glTF material, which looks metallic; that belongs to D6D-5. The `/app` Upper/Lower camera directions are unchanged.

### R2 stationary limitations retained

R2 follows the artificial cervical caps more closely. The main causes were tilted crown closures relative to tooth axes, local margin cuts and ridge construction. No roots or cervical extensions were required. Keep the improved posterior contours and support. Avoid further sculpting for details seen only at extreme zoom.

- Inspect case 0 high lingual tissue at 34/35/45, small pit at 34–35, facial depression by 43–44 and residual notch or crease near 44–45. Cap exposure on 45 fell from 53.3% to 12.1% using the cap-based measure. Some canine cap exposure remains. Check 37/47 distal rise and limited facial coverage, small 46–47 tags, 36–37 groove, narrow posterior ends and 26 seal. These are recorded compromises. Retain for the Bug Fix Plan.
- All four arch reports still fail overall, including with replacement checks. Margin seal, continuity and biting-side flags remain. Both lowers also flag dome concealment, facial coverage and papilla tips. Opus attributes several to measurement axes. Preserve thresholds and uncertainty. Topology, size, binding, orientation, opposing arch and appliance clearance passed for stationary tissue. The pre-existing case 0 wire/crown issue near 43–44 is separate. Molar O landmark review is deferred.
- Movement is **unapproved**. Case 0 tooth 45 rotation by 10° took 15.2 seconds and produced 493 flipped faces in the preview. Do not enable it. No patient-specific accuracy, verified units, biological prediction or clinical sign-off is implied.
- Evidence on R2 under `reconstruction/gingiva/README-D6D-3R2.md` and `reconstruction/outputs/d6d-3r2-posterior-fit/`. Archived evidence includes both cases’ validation JSONs, movement preview JSON and boards `d6d-3r2-board1-case0.jpg`, `d6d-3r2-board2-case1.jpg` and `d6d-3r2-board3-posterior-review.jpg`. First two boards run R1, R2, R2 with appliances from left to right.

## Archive — superseded assignments and earlier technical evidence

The following records preserve historical decisions and frozen asset details. Ignore old prompts, worker roles, pending approvals and next-task instructions here.

### Resume here — 24 December 2026, Manila

**D6C-P3 implementation is complete on this feature branch. Final merge approval is pending.** P3-0 through P3-4 passed engineering review, and both research cases passed placement review. The remaining work in this handoff is final integration preparation, validation and documentation reconciliation; do not start subsequent appliance stages.

| Item | Verified handoff state |
| --- | --- |
| Stable docs and production | `omariwest/BracketMotion` on `main`. Use these handoff files even if the worker's branch has an older copy. |
| Active branch | `codex/d6c-p3-4-placement-cleanup`; expected starting commit `7154f244c615655d3dfbfebb72d3fac386a33ebc`. |
| P3 status | P3-0 through P3-4 complete and reviewed. Research preview cases 0 and 1 passed placement review. |
| GitHub Desktop | **Do nothing.** This task ends after a local commit; do not push, merge into `main`, deploy or open a pull request. |

### Historical queued P3-0a handoff — superseded; do not execute

After the requested takeover reading, give a short findings summary and the immediate action together. If nothing has changed, tell the founder to select **No, keep planning** in Claude Code and leave it idle. Open the **same Codex thread that completed R1, Medium**, and send the prompt below once. If the founder has since sent it, review the new result first. No setup rerun, new architecture review, AG task or annotation yet.

The old P3-0a prompt below is retained only as historical evidence. It must not be sent or replayed. The canonical frame investigation, landmark picker, two-case proof, viewer integration and placement cleanup are complete. [Decision History](BracketMotion-Decision-History.md) records the architecture and review boundaries. [START HERE](BRACKETMOTION-START-HERE.md) covers team routing, modes and quota fallback.

### Ready-to-send Codex prompt — P3-0a only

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

### After Codex reports completion

Review the actual diff and checks before sending the founder into the tool. The old picker had a tooth-16-only BG guard. Expanding the FDI list alone is insufficient. Check 28 unique clouds of 1,500 points, preservation of indices 0–1499 and the original 11 arrays, molar-only BG, picking after orbit, undo/reset, refresh recovery, cancel/confirm clear-all, and partial JSON export. Use scratch test selections. Never clear founder work. The original picker passed AG QA, the expanded one has not been tested yet.

The last R1 report had a known cephalogram SVG clipping failure at `scripts/validate-v1.mjs:217`. Report the real result. Keep this issue separate from D6C work and resolve any outstanding CI failure before final sign-off.

For local founder review, run `npm run dev` in `D:\Business\BracketMotion\BracketMotion-live\BracketMotion` and use the actual Vite port with `/research-landmark-picker`. The dev gate also supports `VITE_BM_RESEARCH_PREVIEW=1`. Opening the landing page or an older deployment will not show this work. Save scarce AG usage for focused checks, especially the full 3D comparison. Its last reported 11% balance was a snapshot.

### P3-0b — annotation and data review, pending

The root `bracket-landmarks-proof-v1-complete-corrected.json` on R1 is frozen evidence. Keep the whole P2 script, tests, reports and comparison boards under `reconstruction/outputs/d6-landmark-transfer-proof/` intact. Read the exported data before accepting it. The word “corrected” in a filename does not guarantee landmark accuracy.

- Already recorded on 11 teeth — **11, 21, 13, 23, 24, 25, 26, 33, 43, 34, 16**.
- Founder can annotate the 17 missing teeth in one session — **12, 14, 15, 17, 22, 27, 31, 32, 35, 36, 37, 41, 42, 44, 45, 46, 47**. No need to divide them into small batches or repeat all existing teeth.
- O is the incisal or cusp reference, G the facial cervical reference, M and D mesial and distal facial references. BG is the buccal groove. Collect BG on 17, 27, 36, 37, 46 and 47. Recheck 16 and inspect 26 for a separate BG pick. Preserve the passing 26 baseline for comparison before enabling any changed contact behavior.
- The picker starts independently of the old JSON. Export a backup. When assembling `reconstruction/landmarks/bracket-landmarks-v2.json` later, merge explicitly by FDI and landmark, preserve provenance and ignore empty placeholders. Never let an empty export erase a previous tooth. Check the pinned source, centre index, coordinates, ten distinct patch indices including centre, and all required labels. Resolve conflicting selections with the founder.
- R1 swapped O/G after averaging for 11, 21, 24 and 25. Correct the source labels once in v2 for retained reversed entries. Check fresh annotations before applying any change. Do not carry a hardcoded FDI swap list into production.
- **25 M/D require review.** In the old JSON, M index 1297 is nearer 26, D index 223 nearer 24. This suggests reversed labels. Verify with the neighbouring canonical teeth before accepting or changing them.
- **16 BG requires review.** Index 815 is near the opposite wall from O/G (canonical x approximately −18 vs −27 to −28). Inspect from multiple views and repick if confirmed. An apparently good tube on a proof board cannot establish that the selected point lies on the buccal surface.

### P3 architecture agreed in principle — future work only

1. Define each tooth's landmarks once on its own canonical statistical shape model (SSM). Transfer the same ten original point indices per landmark to the fitted H5 and average each patch **before remeshing**. Do not assume mirroring or recover indices from GLB vertices.
2. In offline Python, generate `<case>.appliance-frames.json` alongside the GLB from the same fit. Proposed module `reconstruction/appliance_frames.py`, with an optional `export_emopt.py --landmarks` hook. Bind the GLB and landmark hashes, pinned upstream commit, coordinate convention and tooth IDs. The proposed schema is `bracketmotion-appliance-frames-v1` with unverified units and clinical approval false.
3. Match the exporter's lower-jaw pose exactly. Apply `RELA_R/T` once only if applied to the GLB. Check geometry per tooth, reject mismatches and test a deliberately wrong pairing. The old `NEW-photo-fit-case1.glb` and `demo-tag=1.h5` have no proven common origin. Obtain the actual matching fit or export a paired research GLB and manifest. Never infer identity from similar centroids.
4. Candidate frame uses O→G, M→D, an outward-facing normal and an orthogonal basis. Check direction, handedness, degeneracy and contact. The proof uses the mean of O/G/M/D as a candidate centre and blends with BG where present. Validate facial surface intersections and inspect misses. Use local buccal support when validated BG exists. The **bonding pad** seats against enamel at final scale. The tube lumen at local z = −6.8 anchors wire, while the pad is near +2.46. R1 placed the lumen on support. Do not reproduce that placement in production.
5. Add a gated manifest path to the existing `ClinicalViewer.tsx` and research preview. Bind scene coordinates to the base tooth-local pose after model centring. Preserve movement, saved offsets, absent teeth and real slot/lumen anchors. Bypass case detection, approved matrices and ±12° canine adjustments on the new path. Keep the generic BodyParts3D `/app` reference on its existing placement. If a requested manifest is invalid, surface an error. No silent fallback or mixed placement on the fitted arch.
6. Compare unchanged R1 frames numerically on cases 1 and 0. Document and separately test intentional corrections. Compare proposed `/appliance-preview?case=1` and `?case=0` against `&placement=legacy` on the **same geometry**, across Front, Right, Left, Upper and Lower. Those query controls are planned. Inspect all teeth, especially hook direction, 16/26 pad contact, 25 centring, 33/43 inclination, 34 and controls 13/23. Test tooth edits and generic reference regression. No wire-driven per-case nudges.

### Remaining work

**Strap-up is complete for P3-0 through P3-4; final merge approval is the current gate.** Do not start subsequent appliance stages.

| Stage | Gate |
| --- | --- |
| P3-0 through P3-4 | **Complete and reviewed.** 28-tooth picker, frame export, viewer integration, research placement review and legacy placement cleanup are in the feature branch. |
| P3-5 | **Current:** reconcile `origin/main`, validate, document results and obtain final merge approval. |

**Nine broader appliance gates including strap-up.** Preserve these deferred gates: strap-up, natural tooth material/color, archwire material/size/cross-section controls, O-ties, steel ligatures, power chains, coil springs, interarch elastics and final mechanics integration/regression. Do not start them during P3-5.

### Protected baseline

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

### Frozen appliance geometry — do not casually reopen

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

### Canonical family mapping

- incisors → D2R2 standard twin
- canines → D2R3A-R7
- first + second premolars → D2R3B-R1
- first + second molars → D4B

The current viewer uses the frozen local GLB assets and actual slot/lumen landmarks.

### Current visible problems

Known remaining issues / review boundaries:

- D6C-2R2 is accepted and frozen for 33/43; no further canine orientation changes are authorized in this pass;
- D6C-1 appliance proportions are frozen and should not be reopened during this orientation review;
- molar tubes intentionally retain their accepted D6C-1b orientation in this repeat;
- the public research crown reconstruction remains visibly faceted and must not drive unnecessary appliance redesign;
- natural tooth color/material presentation remains a later task.

### Current worker environment — ready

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

### D6C-2R2 diagnosis completed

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

### D6C-2R2 facial-surface investigation result — rejected before implementation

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

### D6C-2R2 automatic-axis investigations — stopped before implementation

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

### D6C-2R2 visual target confirmed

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

### D6C-P2 landmark-transfer proof — research-only

On branch `codex/d6-landmark-transfer-proof`, the corrected canonical landmark patches were transferred through the pinned SSM point correspondence into public case 1 and held-out public case 0. The proof averages each stored patch, applies the existing fitted lower-arch `RELA_R`/`RELA_T` transform, derives an O→G / M→D / landmark-plane facial frame, and renders frozen bracket silhouettes beside a research reconstruction of the current production frame.

Outputs are under `reconstruction/outputs/d6-landmark-transfer-proof/`. This proof does not modify `ClinicalViewer.tsx`, appliance meshes, materials, wire, D6C-1 scales or approved production matrices. It is evidence for the landmark architecture only; it does not advance a founder visual/clinical gate or integrate the method into production.

### D6C-P3-0a complete — 28-tooth canonical picker, research-only

On branch `codex/d6c-p3-28-tooth-annotation`, the canonical SSM payload now contains all 28 supported permanent teeth with 1,500 original points per tooth. The picker supports O/G/M/D on every tooth, BG on all eight molars, version-scoped localStorage persistence, undo/reset and confirmed clear-all. The existing 11 canonical arrays were verified unchanged, and the frozen 11-tooth landmark JSON was not imported or modified. No landmark transfer or production integration was added.

### D6C-3 visual review result — bounded correction required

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

### Next allowed task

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

### D6C-3 engineering mapping result — code paths confirmed, signs still to resolve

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

### D6C-3 signed calibration mapping — Wave 1 authorized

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

### Remaining planned gates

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

### Blocked until D6C calibration approval

Do not advance to auxiliaries or final mechanics integration until D6C-1 through D6C-3 are accepted.

### Active repository layout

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

### Existing viewer architecture that should be preserved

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

### D6C-P3 outcome - landmark-driven placement accepted

D6C-P3-0 through P3-3 completed the 28-tooth canonical annotation, offline frame export, viewer integration, surface seating and handedness correction. The landmark-driven architecture is accepted for the research preview. It uses transferred clinical frames, preserves frozen appliance families/scales/materials, keeps tooth-relative parenting and retains the generic PCA fallback only for models without a frame manifest.

The earlier case-specific calibration waves and temporary legacy preview comparison are superseded and removed from production viewer code. The committed case-0 and case-1 preview pairs remain research assets; reconstruction accuracy is independently unverified, units remain unverified and `clinical_approval` remains false.

Known limitation: the case-0 lower 43-44 wire segment still intersects a crown in the independent placement report. This is documented for review and does not authorize wire redesign. Molar O-landmark review remains deferred.

### D6C-P3-5 final integration preparation — validation complete, merge approval pending

The feature branch was reconciled with `origin/main` on 24 December 2026. P3-0 through P3-4 remain complete and reviewed; this record covers final local validation only. No subsequent appliance stage was started.

- `python -m unittest discover -s reconstruction -p "test_*.py" -v` — **PASS**, 22 tests;
- placement contract coverage is included in that suite — **PASS**;
- `npx tsc -b` — **PASS**;
- `npx vite build` — **PASS**; Vite emitted only its existing large-chunk advisory;
- `npm run validate:v1` — **PASS** after normalizing CRLF/LF in the validator read helper.

The validator failure was compatibility-only: `src/styles.css` used Windows CRLF line endings while the validator searched for exact LF-delimited CSS declarations. The declarations and clinical UI were already correct. The validator now normalizes line endings before matching and retains the same required strings and rejection checks.

Both committed research preview pairs remain available for case 0 and case 1. Generic `/app` behavior remains covered by the viewer placement contract and the generic PCA fallback. No obsolete case-specific placement overrides remain. This task changed no approved landmark data, appliance assets, placement mathematics or wire mathematics.

Final merge approval is still pending. Keep the case-0 43–44 wire intersection documented, and keep physical units and reconstruction accuracy explicitly unverified. Do not begin the nine broader appliance gates: strap-up, natural tooth material/color, archwire controls, O-ties, steel ligatures, power chains, coil springs, interarch elastics and final mechanics integration/regression.

### Clinical/product truth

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

### Last completed infrastructure task — standalone production cutover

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
