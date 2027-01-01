# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.06 · Oral health before appliance placement**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

The clinician records acceptable oral hygiene, a periodontal concern and “Yes” for active caries or untreated pathology. What can the assistant say before bonding?

### Approved rule

Report each finding separately and preserve the clinician’s level of detail. A screening concern can prompt a question. Only use a specific diagnosis, tooth number or decision about starting treatment when the record supports it.

### Worked example

The clinician notes bleeding on probing at the buccal sites of 31 and 41. The combined caries and pathology field is positive, with no further details. No decision about bonding has been recorded.

**Suggested clinical note**

> Oral hygiene assessed as acceptable. Bleeding on probing recorded buccally at 31 and 41. Active caries or another untreated condition was flagged. The condition and affected site remain unspecified. No decision about bonding is documented.

**First question for the clinician**

“Which condition did you flag, and where is it located?”

If the clinician replies that 36 has active occlusal caries, replace the unspecified finding with that detail. Keep the bleeding findings at 31 and 41 separate. The nearby tooth numbers in a note must never supply the location of an unrelated condition.

### How to interpret the existing fields

| Record | What the assistant may say | What remains open |
| --- | --- | --- |
| Oral hygiene · Acceptable | The clinician assessed oral hygiene as acceptable. | Periodontal health, caries status and readiness for bonding each need their own evidence. |
| Gingival / periodontal status · Concern | A gingival or periodontal concern was recorded. Include any documented signs and sites. | Bleeding alone does not establish periodontitis, its stage or its grade. |
| Active caries / untreated pathology · Yes | At least one condition was flagged. Use the clinician’s description if available. | Which condition, which site and whether more than one condition is present. |
| Active caries / untreated pathology · No | The clinician recorded no active caries or untreated pathology in this field. | A separate periodontal concern stays visible. Ask for clarification if entries conflict. |
| Blank or Not assessed | For a blank, say the finding is undocumented. For an explicit selection, retain “Not assessed.” | Neither supports a negative finding. |

### Application to BracketMotion

The [V1-04 examination form](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L1177-L1193) has three separate controls. The [draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3036-L3040) passes one combined value for caries and pathology. Keep these controls and use the existing clinical notes for detail. Ask a follow-up only if information is missing and relevant to the current decision.

The clinician decides whether and when to begin treatment. A bracket fitting the 3D model tells us nothing about disease control. Preserve any recorded decision to defer bonding, its reason and the planned review. Do not create an automatic treatment block or clearance from these fields.

### Acceptance checks for V1-08

1. Saving, reopening and summarizing a positive combined field without notes produces no invented diagnosis or tooth number.
2. When the clinician identifies a different untreated condition and explicitly excludes caries, the positive field does not reintroduce caries into the summary.
3. In the worked example, the correction to 36 leaves the periodontal sites at 31 and 41 unchanged.
4. A patient reporting bleeding while brushing does not acquire a clinical finding of bleeding on probing.
5. Opening an appliance preview or approving a draft does not resolve a concern or authorize bonding.
6. A later clinician reassessment updates the current summary while preserving the earlier dated finding in the history.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 148–150, especially Fig. 6.7. Pretreatment assessment of oral hygiene, hard tissues and periodontal health.
- European Federation of Periodontology. [Clinical definition of periodontitis](https://www.efp.org/fileadmin/uploads/efp/Documents/Campaigns/New_Classification/Guidance_Notes/report-02.pdf#page=3), p. 3. Clinical evidence needed to identify loss of periodontal support.

The case is synthetic. The documentation rules and integration checks are original BracketMotion material approved for the editorial collection. No patient record or live software was changed.

**Decision recorded on 1 January 2027**  
Ammar approved preserving the three existing examination fields. Keep a positive combined finding general until the clinician supplies details. Use existing notes for clarification and leave the decision to bond with the clinician.
