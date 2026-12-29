# The Canva Effect

**BracketMotion product research · 29 December 2026 · Manila**

**What to compete on.** Can a busy orthodontist using conventional brackets in an underserved practice anywhere use familiar records to explain a fixed-appliance choice in the time they would otherwise spend finding a suitable photograph, sketching the idea and answering the first question? Test that against what the doctor uses today. Patient-specific manufacturing is a different purchase.

Our [product identity](BracketMotion-Product-Identity.md#the-canva-principle-translated-to-orthodontics) already establishes a free-first, five-photo, clinician-reviewed product. This paper proposes experiments. [Current State](BracketMotion-Current-State.md) governs engineering.

## What Canva actually changed

Melanie Perkins [described early usability sessions](https://www.canva.com/newsroom/news/melanie-perkins-21-questions-part-1/) in which beginners hesitated to click, explored aimlessly and left disappointed with their results. [UserTesting’s account](https://www.usertesting.com/blog/canva-case-study) describes a short demonstration and small interactive challenges that helped beginners accomplish something. Both sources describe the same intervention. Neither isolates its contribution to market growth.

[Canva Free](https://www.canva.com/en_ph/pricing/) and the [template library](https://www.canva.com/templates/) let a person start from an existing composition, change something recognizable and produce a usable result. [Magic Layers](https://www.canva.com/newsroom/news/magic-layers/) extends the idea to AI by making individual elements editable again. For us the equivalent is a doctor who can change a single tooth, wire or attachment after a suggestion, with the rest of the work intact.

**Did Canva beat Photoshop?** The available figures do not establish displacement. [Reuters, 8 December 2026](https://www.reuters.com/business/finance/australias-canva-unveils-anti-slop-ai-model-eyes-return-growth-ipo-2026-12-08/) reported roughly 250 million monthly users and a large free majority at Canva, alongside cost and quality problems with its AI rollout. [Adobe’s FY2026 results](https://www.adobe.com/cc-shared/assets/investor-relations/pdfs/90216202/ay5t34tarergf.pdf) show $26.64 billion in company revenue, up 12%. Neither figure measures Photoshop users lost to Canva. [Adobe Express](https://www.adobe.com/express/pricing) also offers free templates. A simpler product can expand access while an incumbent keeps selling. A free tier alone is easy to match.

## What an orthodontist should experience

| What the doctor might think | Product decision | What would show it worked |
| --- | --- | --- |
| “I have a patient waiting.” | Open a prepared, clearly labelled sample in one step. Let people try it without a patient upload. | Time until the first useful explanation |
| “Will I ruin the case?” | Preserve the reviewed starting state. Show changes as previews with Cancel and Undo. | Recovery from a deliberately mistaken action without help |
| “Which way is the tooth moving?” | Name directions relative to the selected tooth and arch. Show the change from a second view. | Wrong tooth, side and direction errors |
| “Where did the elastic go?” | Explain a blocked path where the doctor sees the count. Distinguish hidden, blocked and removed. | Doctor can explain the current state with the panel closed |
| “Can I use this again tomorrow?” | Reuse a view or display preference. Require a fresh choice of mechanics for each patient. | Voluntary reuse on a second case |

The principles are [direct manipulation](https://www.nngroup.com/articles/direct-manipulation/) and [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). A clinician’s hesitation can reflect legitimate uncertainty. Retain the evidence, boundaries and review step. Avoid rewards for approving a case, streaks or preselected treatment choices.

## First prototype — show one difference

Use a prepared, permitted demonstration case resembling Case 1. A first-time visitor can try **Show the spring**. The viewer turns to the relevant side and lets the doctor compare the same view with and without the spring. The adjacent teeth, camera, wire and bite stay fixed. One sentence identifies what changed. Return to the original with one action. This demonstrates the product without inventing a future result.

For a real case, the intended path is five intraoral photos → review visible evidence and uncertain regions → confirm or correct the approximate arrangement → choose an appliance → compare two clinician-selected versions. If the fit is inadequate, keep the photographs available and explain what cannot be shown. D6K established integration on two prepared cases. Reliable reconstruction from new patients remains a separate proof.

## Replace the default arrows with a small experiment

The [current viewer](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/src/ClinicalViewer.tsx) uses three-axis movement handles and rotation rings. The founder’s screenshot shows them covering the crown, bracket and elastic connection precisely where the doctor needs to look. [D6K editing views](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/d6k-board5-isolation-layers-editing.jpg)

1. **Look.** Keep the five familiar views. Drag empty space to orbit. Tap a tooth to select it. Tapping alone never moves a tooth. Offer **Focus 13** and **Back to previous view**. Preserve the previous zoom and angle.
2. **Adjust.** With 13 selected, a small strip outside the crown offers **Move**, **Rotate** and **Reset**. Choose one labelled direction pair, such as mesial/distal or facial/lingual. Drag one short horizontal control or tap either end for small repeatable steps. Preview a faint starting outline, with an optional second angle for depth. Keep direction labels visible as the camera turns.
3. **Confirm.** Keep or cancel. Undo restores the prior edit. Reset tooth restores its reviewed starting position. Explain the current stationary gum behaviour at the affected arch. No millimetre claim for an uncalibrated model.
4. **Precision.** Keep existing handles available under **Advanced** during comparison. Validate local axes on left and right teeth in both arches before using anatomical words. If a direction is uncertain, withhold the label and require review. The existing appliance orientation alone does not establish every clinical movement axis.

For camera navigation, test **one action first**. Selecting an appliance offers **Show attachment** to frame the relevant hook or interval, with a return action. Let the clinician request this view. Prevent unsolicited camera jumps while editing. Compare that with the familiar presets before adding gestures, a view cube or a second toolbar.

## White surfaces and a clear model

Use a white workspace across the site. Compare white and a neutral near-white canvas with the same model and lighting. Ask doctors to trace the ivory elastic and identify the enamel edge with gingiva hidden. Preserve contrast and visible selection. Treat perceived cleanliness as a preference to test with clinicians.

## Loading and waiting

[D6K timings](https://github.com/omariwest/BracketMotion/blob/5953c1a81d72749666cd4da18c3b9e351c48472b/reconstruction/outputs/d6k-appliance-integration/verification/performance.txt) show first loads of 1.63 and 1.81 seconds at 1280 × 800, around 1.1 seconds on repeat, and 2.52 seconds on the larger Case 1 setup. These local prepared-model timings exclude uploads, photo reconstruction and live network delays.

- **During fixes**, measure opening the case, first visible model and first successful interaction independently. Check cold and repeat visits, realistic network limits and mid-range phones. Measure loaded editing separately. [Web Vitals](https://web.dev/articles/vitals) cover page experience, while the viewer needs its own ready event.
- **During the prototype**, show the workspace immediately. Keep the correct case’s photo strip visible while preparing its model. Give truthful status such as “Checking photos” or “Loading appliances” only when that work is happening. Let the doctor retry a failed step without resubmitting everything. Clear the previous patient immediately on case change.
- Skip animated placeholders for fast responses. Never show a generic arch as if it belongs to this patient, a fake percentage, or controls that accept edits before binding is complete.

## Small decision test after the Bug Fix Plan

Recruit five busy conventional-braces orthodontists by workflow and unmet need, regardless of country, for an initial usability check. Prioritize those working without aligner or custom-bracket systems. Vary 3D experience and use their normal clinic devices. Record differences between practices and countries. This small test cannot establish market size. Alternate which interface they see first and use equivalent sample tasks. Compare the existing viewer and proposed controls. Also time their normal explanation using photos or a sketch.

Ask them to find the right canine attachment, compare a spring on and off, adjust a named tooth in a specified direction, undo the change and explain why a blocked elastic is absent. Observe without teaching. Ask what the model can and cannot tell them.

**Provisional decision rule.** At least four of five should complete the comparison unaided within a minute of opening the sample. Require zero unnoticed wrong-side or wrong-direction edits and no loss of understanding of the approximation. Keep the simpler control only if task success and recovery equal or improve on the baseline. A five-person pilot can reveal failures. Wider validation requires more clinicians and cases.

If the recurring problem is camera orientation, fix focusing first. If doctors understand the handles but distrust the fit, spend the next engineering cycle on fit. If nobody returns for another case, reconsider the job before adding more tools.

See [AI Evolution](AI-Evolution.md) for competitor evidence, assistant boundaries and the clinic payment test.
