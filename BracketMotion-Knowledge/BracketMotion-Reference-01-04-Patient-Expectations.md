# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.04 · Motivation, expectations and practical barriers**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

A patient wants a visible improvement before graduation and asks whether work shifts will interfere with wearing elastics. What can the assistant put in the record?

### Approved rule

Record what the patient wants, why it matters to them and any practical difficulty they describe. Keep the clinician's estimate and any agreed action separate. A question about feasibility leaves willingness and future wear unknown. Never assign a motivation or cooperation score from an interview.

### Worked example

An adult patient says, “I’d like the gap to look smaller by graduation in six months. If I need rubber bands, can I manage them on night shifts?” The clinician has shown a temporary 3D preview of interarch elastics. No wear schedule, treatment duration or appliance choice has been agreed.

**Suggested clinical note**

> Patient hopes for a smaller front gap by graduation in six months. Works night shifts and asks how elastic wear would fit that schedule. Elastic preview shown. No appliance decision or treatment timeline recorded.

**Useful follow-up**

“What part of wearing elastics during a night shift concerns you?”

### How the record should change with new information

| New information | What the assistant may record |
| --- | --- |
| The patient says they want to start but would struggle to attend morning visits. | Patient wants to start. Morning visits are difficult. Appointment arrangements remain open. |
| The patient asks to see the elastic preview again. | Patient requested another demonstration. Leave treatment choice unchanged. |
| The clinician says that some improvement may be possible by graduation. | Attribute the qualified estimate to the clinician. Preserve the uncertainty and the distinction between improvement and completion. |
| The patient says they are willing to wear elastics but have not started. | Record willingness. Actual wear remains unknown. |
| At follow-up the patient reports missing two nights last week because supplies ran out. | Record the period, missed wear and reported reason. Avoid a permanent label about cooperation. |
| The patient later decides that the graduation date no longer matters. | Update the current goal. Keep the earlier date in the historical account if relevant. |

### Application to BracketMotion

Use the existing chief complaint and clinical notes fields. Keep follow-up questions optional and ask only about unresolved information. Do not add a questionnaire or a cooperation rating.

The [V1-04 draft request](https://github.com/omariwest/BracketMotion/blob/9422af7a5385952526f24fc16a2f17c73f8e7b27/src/App.tsx#L3020-L3034) carries the chief complaint, clinical notes and plan approval status separately. A viewer action alone must never change the documented patient decision or plan approval status.

### Acceptance checks for V1-08

1. After saving, reopening and summarizing the case, six months remains the patient's milestone. The estimated completion date stays unset unless a clinician supplies it.
2. Showing, accepting or undoing an illustration leaves the clinical plan and the patient's recorded decision unchanged.
3. Asking about wear on night shifts produces neither a refusal nor a prediction of poor cooperation.
4. If a patient changes priorities, a regenerated summary uses the latest stated goal. It does not restore the earlier deadline.
5. If the clinician gives an estimate that differs from the patient's target, the summary preserves both with their sources.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 146–147. Interviewing about motivation, expectations and participation in treatment.
- NICE. [Shared decision making, NG197](https://www.nice.org.uk/guidance/ng197/resources/shared-decision-making.pdf-66142087186885#page=12), recommendations 1.2.15–1.2.17. Clarifying agreed actions and recording the patient's priorities alongside decisions.

The example is synthetic. The documentation rules and checks are original BracketMotion material approved for the editorial collection. The preview example makes no prediction about tooth movement.

**Decision recorded on 1 January 2027**  
Ammar approved using the existing notes to record patient goals and practical concerns. Leave treatment estimates to the clinician. Do not predict cooperation or add mandatory fields.
