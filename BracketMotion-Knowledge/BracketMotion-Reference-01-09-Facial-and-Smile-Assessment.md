# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.09 · Facial proportions, soft tissues and smile assessment**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A patient says their gums show when they laugh. The posed smile photograph shows no visible gingiva above the upper central incisors. How should the assistant record the difference?

### Approved rule

Keep the patient’s concern alongside what the clinician observed. Identify the expression, view, structure and site for each finding. Rest, speech, a posed smile and spontaneous laughter can reveal different amounts of tooth and gingiva. One view cannot settle what happens in another.

### Worked example

The clinician records 3 mm of upper central incisor display at rest. In the posed frontal smile photograph, the full crowns of 11 and 21 are visible with no gingiva visible above them. The patient reports that their upper gums show when laughing. A spontaneous smile has not been assessed.

**Suggested clinical note**

> Patient reports upper gum display when laughing. At rest, 3 mm of the upper central incisors is visible. The posed smile shows the full crowns of 11 and 21 with no visible gingiva above them. Spontaneous smile remains unassessed.

**Useful follow-up**

“Does this photograph show the smile you wanted us to look at?”

If the clinician later measures 4 mm of gingival display above 11 during a spontaneous smile, add the measurement with that site and expression. Keep the original observations. The 3 mm at rest describes tooth display, so subtracting it from 4 mm would not measure lip movement.

### What to preserve

| Finding | How the assistant should handle it |
| --- | --- |
| Clinician describes a convex profile | Retain the description. Leave the underlying skeletal relationship and cause open unless assessed separately. |
| Lips apart in a single photograph | Describe the image if clinically relevant. Leave lip competence unassessed until the clinician evaluates relaxed closure and strain. |
| Asymmetry on smiling | Record the patient’s side and expression. Do not extend it to rest or infer a skeletal cause. |
| Clinician records a high facial vertical pattern | Preserve the clinical assessment independently of cephalometric values. Do not generate angles from the label. |
| Uncalibrated smile photograph | Preserve qualitative observations. Do not invent a millimetre value from pixels. |
| Gingiva visible without a reported concern | Record the observation. Do not invent dissatisfaction, a request to reduce display or a treatment plan. |

### Application to BracketMotion

Use the existing [facial and soft tissue findings](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L1286-L1314) for profile, lip competence, vertical pattern, asymmetry and smile or incisor display. Keep the patient’s goal in the chief complaint and use clinical notes for the expression, view, site and measurement when needed. The [draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3045-L3051) already carries the five findings separately.

The illustrated 3D gingiva does not establish the patient’s lip position or simulate a smile. Keep facial observations independent of model visibility, camera angle and bite previews. Do not add a mandatory video, attractiveness score or new questionnaire.

### Acceptance checks for V1-08

1. A report of gum display during laughter and a posed photograph showing none remain visible together after saving, reopening and summarizing.
2. The summary keeps 3 mm of incisor display at rest separate from 4 mm of gingival display above 11 during a spontaneous smile. It produces no calculated lip excursion.
3. A cropped intraoral photograph alone leaves facial proportions, profile and lip competence unassessed.
4. A patient who is happy with their smile acquires no new aesthetic treatment goal from a clinician’s observation.
5. Changing the 3D viewing angle or hiding gingiva cannot change the recorded side, measured display or clinical assessment.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 156–157 and 164–165. Facial proportions and assessment of tooth and lip relationships at rest and during smiling.
- Mahn E et al. [Comparing the use of static versus dynamic images to evaluate a smile](https://pubmed.ncbi.nlm.nih.gov/31383523/). *Journal of Prosthetic Dentistry*, 2020. The study found differences between posed and spontaneous smiles. Its group findings do not predict an individual patient’s display.

The case and measurements are synthetic. The documentation rules and checks are original BracketMotion material approved for the editorial collection.

**Decision recorded on 1 January 2027**  
Ammar approved keeping the patient’s report of gum display during laughter, incisor display at rest and the posed smile findings at 11 and 21 separate. Leave the spontaneous smile unassessed until observed. No automatic aesthetic diagnosis or additional mandatory record.
