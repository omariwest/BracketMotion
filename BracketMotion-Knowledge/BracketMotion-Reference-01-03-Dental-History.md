# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.03 · Dental history and previous orthodontic treatment**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A patient had braces and now has lower incisor crowding. What can the assistant record about the earlier treatment and the reason for the current crowding?

### Approved rule

Keep the patient's account, earlier records and today's examination distinct. Record what changed, when it changed and who reported it. Prior treatment and current crowding alone do not establish relapse. A history of interrupted retainer wear alone cannot establish the cause of a change.

If the patient describes relapse, preserve it as their account. If the clinician assesses relapse, include that assessment with its source. Do not require old records before recording either account.

### Worked example

A patient recalls having braces removed about five years ago and losing a lower retainer last year. The clinician observes lower incisor crowding. The patient has not said how the teeth looked at removal or when the crowding began. No earlier records are available.

**Suggested record**

> Patient reports braces removed about five years ago and loss of the lower retainer last year. Lower incisor crowding observed today. Alignment at removal and timing of the change are unknown.

**First follow-up question**

“How did your lower front teeth look when the braces came off, and when did you first notice a change?”

| New information | How the draft should change |
| --- | --- |
| Patient recalls some crowding at removal | Record the reported crowding at removal. Whether it increased remains unclear. |
| Patient noticed movement before losing the retainer | Preserve that sequence. Do not attribute the onset to losing the retainer. |
| Clinician compares dated photographs and documents increased crowding | Record the comparison, dates and finding. Keep any explanation of cause separate. |
| Clinician records partial relapse | Include the clinician's assessment. Do not add a cause or suggest retreatment unless separately documented. |

### Other dental history worth preserving

Use these prompts only when relevant to the account. Keep the existing dental history field.

| History | Useful detail to clarify | Avoid assuming |
| --- | --- | --- |
| Dental or facial injury | Approximate date, tooth or region, injury and subsequent care | An unspecified upper front tooth was FDI 11 |
| Dental pain, bleeding gums or recent dental care | Symptoms, timing, treatment received and any pending care | A reported symptom establishes a diagnosis |
| Teeth removed before braces | Which teeth, when and why, if known | Four extractions means four first premolars |
| Previous appliance | Type, timing, whether treatment ended or is continuing elsewhere | Removal of braces means all treatment goals were achieved |
| Retention | Arch, retainer type, reported use and any loss or breakage | A lost retainer proves poor adherence |
| Transfer during active treatment | Previous plan, progress and available records, with dates | A planned procedure was carried out or the new clinician adopted the plan |

### Acceptance checks for V1-08

1. A blank dental history remains unknown after saving, reopening and summarizing, even if the medical history is complete.
2. “I never had braces” does not rule out earlier aligners or a removable appliance. Preserve the patient's wording when the scope is unclear.
3. A previous plan lists extraction of 14 and 24. Without confirmation, neither tooth is marked extracted or removed from the viewer.
4. A patient recalls two extractions and the referral lists four. Preserve both accounts for review. Do not invent the identities of the other teeth.
5. A summary keeps reported retainer loss and observed crowding separate. Approval of the summary alone cannot establish a causal relationship.
6. After the clinician corrects the treatment timeline, a regenerated draft uses the correction and does not restore an earlier assumption.

### Application to BracketMotion

The [V1-04 draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3026-L3028) sends dental history, medical history and clinical notes separately. At integration, check that summarization preserves their sources and that historical plans cannot change the current tooth chart or 3D model. These are proposed tests. No software defect has been established.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 141–144, especially Fig. 6.2B. Dental interview, previous injuries and oral health history.
- British Orthodontic Society. [Orthodontic transfer case form](https://bos.org.uk/wp-content/uploads/2023/06/Records-Advice-Sheet-new-version-30-11-2022-2.pdf#page=29), Appendix 1, printed p. 26. Distinguishes treatment aims, plan, appliance, progress and available records.
- British Orthodontic Society. [Retainers](https://bos.org.uk/patients/retainers/). Background on relapse and changes in tooth position with age.

The example is synthetic. The documentation rules and software checks are original BracketMotion material approved for the editorial collection.

**Decision recorded on 1 January 2027**  
Ammar approved preserving the patient's account of change and reserving a clinical assessment of relapse for the clinician. Keep the existing dental history field and use contextual follow-up questions without adding mandatory fields.
