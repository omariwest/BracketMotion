# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.05 · Growth status and skeletal maturity**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A 13-year-old has grown 4 cm in six months. Can BracketMotion record that the patient is at peak mandibular growth?

### Approved rule

Keep chronological age, patient stage, growth observations and the clinician’s assessment distinct. Preserve dates and sources. A change in standing height gives useful context, but by itself cannot establish the timing of an individual’s mandibular growth peak or how much jaw growth remains.

Keep **Growth status** at **Uncertain** until the clinician records an assessment. If the clinician documents a conclusion in the notes while the field remains uncertain, include the attributed conclusion in the draft and leave the field unchanged for review.

### Worked example

The record lists age 13 and patient stage Adolescent. Clinic measurements show 152 cm on 1 June and 156 cm on 1 December 2026. Growth status is Uncertain. No skeletal maturity assessment is recorded.

**Suggested clinical note**

> Standing height increased from 152 to 156 cm between June and December 2026. Growth status remains uncertain. Timing of peak mandibular growth has not been established.

**If growth timing matters to the current discussion**

“Do we have earlier dated height measurements or a previous growth assessment to compare?”

Two readings show a change over one interval. They cannot show whether growth is accelerating or slowing. If the clinician later selects Pubertal, report that assessment without adding a prediction of peak timing or treatment response.

### How the assistant should handle different records

| Information available | Suggested handling |
| --- | --- |
| Parent recalls a recent growth spurt | Attribute the report to the parent. Do not invent a measurement or date. |
| Patient stage is Adult and growth status is Uncertain | Preserve both values. Do not automatically select Adult in the growth field. |
| A previous referral says Prepubertal and today's clinician records Pubertal | Keep the earlier assessment dated and use the current assessment in the summary. A change over time can be meaningful. |
| Today's growth field and signed note give different assessments | Present both to the clinician for clarification. Do not silently choose one. |
| Only intraoral photographs and a 3D preview are available | Leave the growth assessment open. Do not derive skeletal maturity, remaining jaw growth or a treatment window from the preview. |

### Application to BracketMotion

The [existing form](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L956-L972) has separate Patient stage and Growth status controls. Both offer Adult. The [initial record](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L671-L675) starts growth status at Uncertain, and the [draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3016-L3020) sends the fields separately.

Keep the existing controls. Use clinical notes for supporting observations when relevant. No new mandatory measurements, imaging requests or maturity questionnaire are proposed.

### Acceptance checks for V1-08

1. Changing age or patient stage alone preserves the selected growth status through save, reopen and summary generation.
2. The worked example produces a 4 cm change over six months, with no forecast of future growth or automatic treatment recommendation.
3. A clinician’s Pubertal assessment stays Pubertal in a regenerated summary. The assistant does not expand it to “at peak mandibular growth.”
4. Opening a 3D comparison or approving an unrelated finding leaves the growth assessment unchanged.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 147–148. Clinical assessment of growth and the value of serial height records.
- Patcas R, Herzog G, Peltomäki T and Markic G. [New perspectives on the relationship between mandibular and statural growth](https://pubmed.ncbi.nlm.nih.gov/25724575/). *European Journal of Orthodontics*, 2016. The study found variation in the timing and relationship of mandibular and statural growth.

The example is synthetic. The approved documentation rules and software checks are original BracketMotion material for the editorial collection. This entry covers recording growth status and does not prescribe treatment timing.

**Decision recorded on 1 January 2027**  
Ammar approved summarizing reported and measured growth observations in the existing record. The clinician selects growth status. Keep uncertainty visible when no assessment is available.
