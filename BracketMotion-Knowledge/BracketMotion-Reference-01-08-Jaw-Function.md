# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.08 · Jaw and occlusal function**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A right posterior crossbite appears in the bite photographs. Can the assistant tell whether the mandible shifts to the right during closure?

### Approved rule

A photograph shows one position. A shift describes movement between two positions. Record the bite seen in the photograph, the patient’s account and the clinician’s examination separately. Describe a shift only when the source documents it. Preserve the start and end positions, direction, amount and repeatability when available.

### Worked example

The clinician records a right posterior crossbite in maximum intercuspation. The patient reports an occasional painless right jaw click. No closure examination has been recorded.

**Suggested clinical note**

> Right posterior crossbite in maximum intercuspation. Patient reports occasional painless clicking on the right. Mandibular movement during closure has not been documented.

**Question for the clinician**

“From first tooth contact to maximum intercuspation, did the mandible shift? If so, in which direction and by how much?”

On repeat examination, the clinician observes a reproducible 2 mm shift to the patient’s right between those positions. Add that observation to the note. Do not label the first contact as centric relation unless the clinician established it. Neither the crossbite nor the shift alone establishes the cause of the click.

### What to preserve

| Finding | Documentation rule |
| --- | --- |
| Patient avoids chewing on one side | Record the side, reported reason and effect on eating when available. Leave the cause open if unknown. |
| Patient reports speech or swallowing difficulty | Record the specific difficulty. Do not promise orthodontic correction will resolve it. |
| Jaw pain, clicking or locking | Distinguish each symptom, side, timing and source. A painless click alone does not establish a disorder. |
| Clinician measures maximum opening | Keep the measurement in mm and whether it was assisted, unassisted or pain free when documented. Do not substitute a distance seen in the viewer. |
| Deviation on opening | Describe the observed path separately from a slide into the bite on closing. |
| Clinician records no shift on repeated closure | Preserve the explicit negative finding. An unexamined closure remains unknown. |

### Application to BracketMotion

Use the [existing crossbite field](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L1273-L1274) for the occlusal relationship and [clinical notes](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3026-L3028) for symptoms and examination findings. Keep follow-up questions optional. A simulated bite opening changes the illustration. It cannot measure how the patient closes, establish a joint diagnosis or confirm that an interference has resolved clinically.

### Acceptance checks for V1-08

1. A unilateral crossbite with no closure examination leaves the presence, direction and magnitude of any shift unknown.
2. After a clinician documents the 2 mm shift, the summary preserves both positions and the patient’s right side even when the camera turns.
3. A report of painless clicking does not generate a joint diagnosis, a treatment recommendation or a claim linking it to the crossbite.
4. A clinician recording no shift replaces the current unknown status. Opening and cancelling the bite raiser preview leaves that negative finding intact.
5. An observed deviation during opening never populates the description of movement during closure.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 151–152. Jaw function, joint examination and clinical assessment of mandibular shifts.
- National Institute of Dental and Craniofacial Research. [Temporomandibular disorders](https://www.nidcr.nih.gov/health-info/tmd), symptoms and diagnosis. Context for painless joint sounds and the distinction between history and examination.

The case is synthetic. The documentation rules and checks are original BracketMotion material approved for the editorial collection.

**Decision recorded on 1 January 2027**  
Ammar approved keeping bite findings, patient symptoms and observed movements separate in the existing fields. Leave functional shifts unconfirmed until clinically examined.
