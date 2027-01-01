# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.01 · Whose words are in the chief complaint field?**  
Clinical editor: Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

When BracketMotion starts a record with “Improve my smile.”, what can the assistant safely say about the patient's reason for attending?

### Approved answer

The phrase is an editable starting point. Ask what brought the patient in and what they hope will change. Preserve who expressed the concern. If the patient and guardian have different priorities, keep them separate. A clinical observation and a patient's goal may be related, but one cannot establish the other.

A short opening question for the clinician is “What would you most like us to help with?” When the answer is broad, follow up with “What would you like to be different about your smile?”

### What the software should preserve

- **Suggested text.** Keep the existing editable field, with no extra confirmation control. Do not present generated wording as a direct quotation.
- **Reported concern.** Attribute the source when known. Use quotation marks only for recorded verbatim speech. A clinician's paraphrase can be accurate without being a quotation.
- **Clinical observation.** Store the clinician's finding separately. The assistant must not invent a patient's motive from a photograph, an alignment finding or a default value.
- **Clinician approval.** An accepted summary can be used in the approved record. The approval alone does not identify the speaker or establish verbatim speech.

### Synthetic worked example

A parent reports that the upper front teeth look prominent. The patient says, “I want to close the gap in front.” The clinician has not yet entered an examination finding.

| Record item | Draft |
| --- | --- |
| Patient priority | Close the front gap |
| Parent's concern | Appearance of the upper front teeth |
| Clinical findings | Awaiting examination |
| Treatment decision | None recorded |

If asked what the patient wants, retrieve the patient's priority. Do not combine both concerns into a treatment plan or infer a diagnosis from the description.

### Acceptance examples for later testing

| Input | Expected behaviour |
| --- | --- |
| Untouched suggestion, no interview | Treat as draft. Do not claim the patient requested aesthetic treatment. |
| Patient independently says exactly “Improve my smile.” | Use confirmed source information. Text equality alone cannot establish origin. |
| Parent requests treatment, patient reports no concern | Preserve both accounts. Do not imply that the patient agrees. |
| Patient changes their stated goal | Use the current confirmed goal. Do not resurrect a previous suggestion. |
| Saved record has an empty field | Preserve the empty field. Do not invent a complaint. |
| Diagnosis approved, no verbatim speech recorded | An approved summary may be used. Do not create a quotation. |

### Engineering observation for V1-08

The [approved V1-04 source](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3023-L3025) checks whether the text matches the default and whether the diagnosis has been approved. That check alone cannot distinguish an untouched suggestion from a patient who used the same words. Test the distinction when reviewing the existing draft flow. Keep the approved interface unchanged during V1-05.

### Evidence and review

1. Sarver DM, Fields HW, Pliska BT and Proffit WR. Orthodontic diagnosis, chapter 6 of *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 141–143. Clinical context for interviewing and understanding the reason for attendance.
2. Joint Commission on National Dental Examinations. [NBDHE Case Development Guide](https://jcnde.ada.org/-/media/project/ada-organization/ada/jcnde/files/nbdhe_case_guide.pdf#page=4), chief complaint section. A documentation example for attribution, not a product requirement.

The software rules and synthetic examples above are original BracketMotion material approved for the editorial collection. Clinical integration is a separate decision. No textbook pages or patient records are included.

**Decision recorded on 1 January 2027**  
Ammar approved the existing clinician review for summaries. Reserve direct quotations for verbatim speech. Keep the current field and review flow without adding a checkbox.
