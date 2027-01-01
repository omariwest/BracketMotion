# BracketMotion Reference
## 02 · Diagnosis

**Entry 02.01 · Combining dental and skeletal findings**  
Clinical editor · Ammar Omer  
2 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

The orthodontist records Class I molars on both sides and a skeletal Class II pattern. Should the assistant flag a contradiction or combine these findings in one working diagnosis?

### Approved rule

Name the structure each classification describes. Combine supported dental, skeletal and facial findings in a concise interpretation. Ask for clarification only when evidence about the same finding is inconsistent or a material question remains unresolved.

### Worked example

An adult patient is concerned that the upper front teeth stick out. Examination in maximum intercuspation shows bilateral Class I first molars, 6 mm overjet and 40% overbite. The clinician describes a convex profile and confirms a skeletal Class II pattern after reviewing the face and cephalometric analysis. The record does not specify the relative contributions of the maxilla, mandible or incisor inclinations.

**Diagnostic summary**

> The patient reports prominent upper front teeth. Examination shows bilateral Class I molars, 6 mm overjet, 40% overbite and a convex profile. The clinician confirms a skeletal Class II pattern.

**Clinical interpretation**

> Skeletal Class II pattern with bilateral Class I molar relationships and increased overjet. The increased overjet is relevant to the patient’s concern about upper incisor prominence.

The molar relationship describes the bite. The skeletal finding describes the jaw relationship. Both can appear in the same diagnosis. These findings alone do not establish mandibular retrusion, upper incisor proclination or a particular mechanism of dental compensation. Do not add a treatment choice to the diagnosis.

### When to ask the clinician

| Evidence | Appropriate response |
| --- | --- |
| The clinician confirms skeletal Class II and bilateral Class I molars. | Retain both. No clarification is needed solely because the labels differ. |
| A current right buccal view appears Class II while the clinician records right molars as Class I in the same bite. | Keep the clinician’s entry. Flag the apparent discrepancy on the right and check the side and bite position. |
| One record is pretreatment and another is from a later visit. | Identify the date of each. Do not merge different visits into one baseline. |
| A lateral cephalogram is present but no skeletal assessment or verified measurements are available. | Preserve the supported dental findings. Do not manufacture a skeletal classification from the molars or report an unmeasured angle. |

### Application to BracketMotion

Use the existing [Diagnostic summary, Clinical interpretation and Information to confirm](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L1125-L1154) fields. Keep the two [molar findings](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/src/App.tsx#L1224-L1231) independently editable. The [diagnostic instructions](https://github.com/omariwest/BracketMotion/blob/8c812dd9baa7285d2b00343e9c5c526ea3348c7a/supabase/functions/bracketmotion-clinical-reasoning/index.ts#L690-L704) already combine the record and prioritize clinician findings. If a discrepancy matters, identify the precise item once. No new questionnaire, upload or approval step is proposed.

### Acceptance checks for V1-08

1. The example produces a single interpretation with both classifications. The summary retains the patient’s concern and the recorded measurements.
2. The draft does not assign a cause, change the molar fields, raise a false conflict or propose an appliance.
3. Changing only the right molar finding to a confirmed Class II leaves the left molar and skeletal findings intact.
4. A disagreement about the same right molar relationship is identified for review. The image interpretation cannot silently overwrite the examination.
5. Removing the skeletal assessment and verified measurements leaves the dental findings available without an invented skeletal diagnosis.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 182–183, especially Fig. 6.56. Different skeletal and dental contributions can produce similar occlusal findings.
- Al-Hamlan N et al. [Correlation of dental and skeletal malocclusions in the sagittal plane](https://pubmed.ncbi.nlm.nih.gov/26162253/). *Journal of Contemporary Dental Practice*, 2015, 16(5), 353–359. In 124 orthodontic patients the investigators found no significant association between Angle molar class and ANB or Wits appraisal. That sample cannot establish the cause in an individual case.

This example is synthetic. The writing and proposed checks are original editorial material. Live retrieval remains excluded.

**Decision recorded on 2 January 2027**  
Ammar Omer approved reporting skeletal Class II and bilateral Class I molars together. The different labels alone do not establish a conflict or its cause.
