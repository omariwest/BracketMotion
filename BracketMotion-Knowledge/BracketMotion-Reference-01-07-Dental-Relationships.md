# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.07 · Dental relationships within and between the arches**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

Can the upper and lower dental midlines coincide while both are displaced from the facial midline? What should the assistant record?

### Approved rule

Keep the reference point, patient side, unit and bite position with each observation whenever supplied. Describe each arch separately before summarizing the relationship between them. A measurement of zero is a finding. A blank leaves the measurement unknown.

### Worked example

The clinician records the following in maximum intercuspation. All directions refer to the patient.

| Clinical finding | Recorded value |
| --- | --- |
| Upper dental midline relative to the face | 2 mm right |
| Lower dental midline relative to the face | 2 mm right |
| Upper to lower dental midline discrepancy | 0 mm |
| Molar relationship | Right Class II, left Class I |
| Canine relationship | Right Class I, left unassessed |
| Overjet | 4 mm |
| Overbite | 40% |

**Suggested clinical note**

> In maximum intercuspation, the dental midlines coincide 2 mm to the patient’s right of the facial midline. Molar relationship is Class II on the right and Class I on the left. Right canine relationship is Class I. Left canine relationship was not assessed. Overjet is 4 mm and overbite is 40%.

The three midline values agree. Reporting only “midlines centered” would lose the facial discrepancy. If the clinician entered only the 0 mm interarch value, the relationship to the face would remain unknown.

### When a detail is missing

| Record | What the assistant should preserve |
| --- | --- |
| “Midline 2 mm right” | Keep the amount and direction. Ask “Which dental midline, and relative to what?” when the distinction matters. |
| Upper crowding / spacing field contains 3 mm without a defined sign convention or explanatory note | Retain the arch and magnitude. Clarify crowding versus spacing before assigning a problem label. |
| Left first molar absent, left canine Class I | Keep the canine finding. Do not copy that class into the molar field. |
| Posterior crossbite recorded on the right | Retain the side and any documented teeth and direction. Do not infer a functional shift or skeletal cause. |
| A chairside finding differs from the 3D preview | Preserve the clinical finding. Flag the discrepancy for review and check which bite position each represents before comparing them. |

### Application to BracketMotion

The [V1-04 form](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L1224-L1275) already separates right and left molars and canines, upper and lower arch measurements, and all three midline comparisons. Keep those fields. Use the existing notes for bite position or a qualification that the controls cannot express.

The [draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3052-L3064) reports clinical overbite as a percentage. A separate [3D setup value](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3082-L3086) uses millimetres and is unset in this request. Keep 40% as entered. Do not assume 4 mm or transfer the clinical value into the setup. This is a proposed integration check. No conversion defect has been established.

### Acceptance checks for V1-08

1. Saving, reopening and summarizing the example preserves the measured 0 mm and both 2 mm right offsets. Clearing the interarch field leaves it unmeasured.
2. Switching camera views never reverses the patient’s right and left. The summary preserves all four molar and canine entries, including the unassessed side.
3. The draft retains 4 mm overjet and 40% overbite. No millimetre overbite appears without a separate measurement or supported calculation.
4. An isolated 2 mm discrepancy between the dental midlines cannot identify which arch is displaced relative to the face.
5. A temporary bite raiser preview leaves the clinical bite record unchanged. A later clinician correction updates the affected finding without silently changing other measurements.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 150–151. Clinical examination of dental relationships, including the reference used for each midline comparison.
- [Treatment of the mandibular shift in an adult woman and the diagnostic value of joint space index](https://pmc.ncbi.nlm.nih.gov/articles/PMC7579934/), case presentation. A published example of recording the upper and lower dental midlines separately against the face.

The worked example is synthetic. The software rules and tests are original BracketMotion material approved for the editorial collection.

**Decision recorded on 1 January 2027**  
Ammar approved retaining all three midline comparisons, side-specific findings and original measurement units in the existing fields. Ask for clarification only when ambiguity affects interpretation.
