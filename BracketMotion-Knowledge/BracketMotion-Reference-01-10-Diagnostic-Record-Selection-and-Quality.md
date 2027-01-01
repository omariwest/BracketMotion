# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.10 · Diagnostic record selection and quality**  
Clinical editor · Ammar Omer  
2 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

The case includes all ten images, the patient history and clinical findings. The right buccal photograph ends at the second premolars. How should this affect the working diagnosis?

### Approved rule

Use the full case record to draft the diagnosis. Keep every supported finding. If one question remains open after reviewing the available evidence, identify it for the clinician and continue with the rest of the assessment.

### Worked example

The right buccal photograph shows the canines clearly but cuts off 16 and 46. The two occlusal views show these molars in separate arches. The remaining records do not establish how those molars meet, and the right molar relationship has not been recorded clinically. The clinician recorded a Class I canine relationship on the right and a Class I molar relationship on the left.

**Relevant excerpt from the diagnostic summary**

> Right canine Class I. Left molar Class I. Right molar relationship unassessed. The right buccal photograph excludes 16 and 46.

**When other evidence is available**

If the examination already documents a Class II molar relationship on the right, retain it. The note can read “Right molar Class II on clinical examination. The right buccal photograph excludes 16 and 46.” The clinician can review the full diagnosis without a new photograph solely to repeat that finding.

If a photograph is needed, look for an existing view showing 16 and 46 together in the intended bite. Suggest replacing only the right buccal view if none is available. Never fill the gap by copying the left side or the canine classification.

### Choosing the right record

| Situation | What the assistant should preserve |
| --- | --- |
| No right buccal image was supplied | Identify the missing view. Do not describe the teeth as missing. |
| An image is present but the molars are blurred, cropped or out of occlusion | State the specific limitation. Keep independently supported findings. |
| A left image appears in both buccal slots | Flag the possible duplicate for confirmation. Do not silently mirror or relabel it. |
| The current photograph and an older examination disagree | Keep the date, source and side of each finding. Ask the clinician to reconcile them before relying on either for the current bite. |
| A radiograph slot is empty | Describe what the software currently requires. Leave the clinical indication to the clinician after review of the history, examination and available imaging. Never recommend exposure solely to complete an upload. |

### Application to BracketMotion

The [diagnosis request](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L3113-L3134) combines five intraoral photographs, three facial photographs, the panoramic radiograph and the lateral cephalogram with the [case record and verified measurements when available](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L3020-L3075). The [diagnostic instructions](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/supabase/functions/bracketmotion-clinical-reasoning/index.ts#L690-L704) already ask the assistant to combine these sources, respect clinician findings and assess right and left separately.

Use the existing [molar fields](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L1224-L1231) and [Information to confirm](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L1145-L1154) for material uncertainty. The [upload check](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L2338-L2348) and the later [five-photo fit](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L2966-L2989) serve different purposes. An examination can establish the molar relationship while the crop still limits the fit. Keep all existing workflow and approval requirements.

### Acceptance checks for V1-08

1. With all ten images and the described crop, the draft preserves both Class I findings and leaves the right molar relationship unassessed. It never reports that 16 or 46 is absent.
2. With the same files and a documented right Class II molar examination, the summary attributes Class II to the examination and retains the photographic limitation.
3. A clear replacement removes the crop warning only after review. The previous fit and approvals cannot silently carry over. The other four photographs remain available.
4. A duplicated buccal view cannot establish the opposite side. A blank radiograph slot produces no automatic clinical recommendation for imaging.
5. After saving and reopening, preserve the clinician’s recorded findings and their sources. If images are no longer available, do not imply they were reviewed again.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 174 and 179. Selection of diagnostic records, intraoral views and the role of clinical examination.
- [Techniques for Capturing Clinical Photographs in Orthodontics](https://pmc.ncbi.nlm.nih.gov/articles/PMC11645108/), section “Buccal Photos”. First molar coverage and camera orientation.
- American Dental Association, [2026 dental imaging recommendations](https://www.ada.org/about/press-releases/new-recommendations-confirm-dental-x-rays-most-effectively-used-in-moderation). Clinical findings, previous images and history inform imaging decisions.

This example is synthetic. These original checks describe expected behavior for future evaluation. They do not certify automatic image quality detection or diagnostic accuracy.

**Decision recorded on 2 January 2027**  
Ammar Omer approved drafting the diagnosis from the full case record. Flag only the unsupported finding for confirmation. The orthodontist reviews and approves the entire diagnosis.
