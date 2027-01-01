# BracketMotion Reference
## 02 · Diagnosis

**Entry 02.02 · Clinical problem list and patient priorities**  
Clinical editor · Ammar Omer  
2 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A patient wants the lower front teeth straightened and likes the space between the upper central incisors. How should BracketMotion carry both preferences from diagnosis into the treatment drafts?

### Approved rule

Record what the clinician found, what the patient wants to change and what the patient wants to keep. Preserve all three when drafting options. The clinician reviews the priorities with the patient and decides which objectives are appropriate.

### Worked example

An adult patient says, “I want my lower front teeth straightened. I like the gap at the top and want to keep it.” The orthodontist records 4 mm of mandibular anterior crowding and a 2 mm diastema between 11 and 21. The patient has expressed no preference about appliance type or which arches to treat.

| Field | Suggested wording |
| --- | --- |
| Diagnostic summary | Mandibular anterior crowding of 4 mm and a 2 mm midline diastema between 11 and 21. |
| Clinical problem list | Lower anterior crowding is the patient’s main concern. The patient wants to retain the upper midline space. |
| Draft treatment objectives | Improve lower anterior alignment while respecting the preference to retain the upper midline space. |
| Information to confirm | If an option would change the upper space, explain the trade-off and confirm whether the patient would consider that change. |

The measurement describes the starting space. It does not commit the orthodontist to preserving exactly 2 mm. The preference also does not establish that treating the lower arch alone is appropriate.

### What changes the draft?

| New evidence | Response |
| --- | --- |
| The patient mentions only lower crowding. | Keep the diastema in the findings. Leave the patient’s preference about the space unspecified. |
| The patient asks to close the space. | Update the draft objective for clinician review. Preserve the original measurement. |
| The clinician identifies a separate concern involving the space. | Record the clinical concern alongside the patient’s preference. Identify the decision they need to discuss. |
| A proposed option would close the space. | Flag the conflict beside that option. Do not present closure as agreed or silently drop the preference from other options. |

### Application to BracketMotion

Use the existing [chief complaint and clinical notes](https://github.com/omariwest/BracketMotion/blob/bbc5f6668a8043b0e35559644bf79bc95bccea21/src/App.tsx#L3020-L3029) to retain the patient’s words and the specific tooth sites. Use the [clinical problem list and treatment objectives](https://github.com/omariwest/BracketMotion/blob/bbc5f6668a8043b0e35559644bf79bc95bccea21/src/App.tsx#L1458-L1478) to show the priorities before selection. The [treatment draft](https://github.com/omariwest/BracketMotion/blob/bbc5f6668a8043b0e35559644bf79bc95bccea21/src/App.tsx#L3233-L3248) leaves the choice open. The [orthodontist approves the selected plan](https://github.com/omariwest/BracketMotion/blob/bbc5f6668a8043b0e35559644bf79bc95bccea21/src/App.tsx#L2727-L2742). No additional approval step is proposed.

### Acceptance checks for V1-08

1. The summary retains both measurements and assigns each to the correct site. Every draft option preserves the preference or identifies the conflict.
2. Removing the patient’s comment about the gap produces neither an assumed wish for closure nor an assumed wish for preservation.
3. Changing the preference does not change the baseline diagnosis or silently approve an option.
4. The assistant does not infer a lower-only appliance, a specific mechanism or a guaranteed final gap width from the stated concern.
5. A separate clinician concern remains visible even when the patient likes the feature.

### Sources and scope

- *Contemporary Orthodontics*, 7th edition, Elsevier, 2026. Chapter 6, Box 6.5, and Chapter 7, printed pp. 237–239. Building and prioritizing the problem list, taking account of the chief complaint and identifying features to maintain.
- [Attractiveness and determinants of maxillary midline diastemas in a West African smile](https://doi.org/10.1038/s41405-025-00302-2). *BDJ Open* 11, 17 (2025). Participants differed in their preferences about treatment. A population survey cannot establish an individual patient’s preference.

The case, patient statement and measurements are synthetic. These editorial checks describe proposed behavior for evaluation.

**Decision recorded on 2 January 2027**  
Ammar Omer approved carrying the patient’s wish to keep the 11–21 space into every draft option. Flag any conflict for discussion. The preference alone establishes neither a goal of space closure nor a decision to treat only the lower arch.
