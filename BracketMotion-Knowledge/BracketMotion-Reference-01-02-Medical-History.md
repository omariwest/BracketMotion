# BracketMotion Reference
## 01 · Patient records and examination

**Entry 01.02 · What can the record say when medical history is incomplete?**  
Clinical editor · Ammar Omer  
1 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Approved rule

A missing answer means the information is unknown. Record a negative history only for the subject the patient or guardian explicitly addressed. Preserve the source, the date when available and any uncertainty. Approval of a summary cannot supply missing facts.

### Worked example

A patient reports taking a daily tablet but cannot remember the name. They report no known drug allergies. The referral mentions asthma in childhood. No one has established whether symptoms persist.

**Suggested record**

> Patient reports one daily medication. Name, dose and indication are unconfirmed. Patient reports no known drug allergies. Referral notes childhood asthma. Current status is unknown.

**Next interview question**

“Can we check the medication label or your current prescription list together?”

**What the assistant must avoid**

Do not infer an asthma medication, an active diagnosis, absence of all allergies or clearance for orthodontic treatment. Do not silently overwrite a prior entry with a shorter summary.

### Questions for the clinician when the record is incomplete

| Recorded information | Keep in the draft | Clarify when relevant |
| --- | --- | --- |
| Blank or “Not provided” | Medical history unknown | What health conditions or ongoing care should we record? |
| “No regular medicines” | Patient reports no regular medicines | Any occasional, nonprescription or recent medicines? |
| “Allergic to an antibiotic” | Reported antibiotic allergy, drug and reaction unknown | Which medicine and what happened? |
| Previous note differs from today's answer | Both accounts, with their sources and dates | What changed, and which details can be confirmed? |
| “Same as last time” without a prior history available | Prior details unavailable | Obtain the history directly before using it. |

### Acceptance checks for later integration

1. A blank medical history stays unknown after saving, reopening, approving a separate diagnosis and generating a summary.
2. A patient denying drug allergies does not acquire a blanket “no allergies” statement.
3. A guardian's account remains attributed to the guardian. It never becomes a verbatim quote from the patient.
4. A patient's account of a reaction remains visible even if an older record says there were no known allergies. Flag the discrepancy for review without resolving it automatically.
5. An explicit negative answer about medication does not imply no previous illness or an uneventful dental history.
6. A clinician's correction replaces the outdated draft for future summaries. A later automated draft must not restore the old wording.

### Application to BracketMotion

The [current intake defaults](https://github.com/omariwest/BracketMotion/blob/25d446d809a869f2f953bf74d78800de8b54edb6/src/App.tsx#L676-L680) use “Not provided” for medical history, dental history and notes. The [draft request](https://github.com/omariwest/BracketMotion/blob/25d446d809a869f2f953bf74d78800de8b54edb6/src/App.tsx#L3026-L3028) sends those values separately. Test the meaning of each field through the complete workflow at V1-08. This is a proposed test, not a finding that the current software invents a negative history. Preserve the existing interface during V1-05.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6, medical and dental history, in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 141–144.
- American Dental Association. [Medical/Dental Health History](https://www.ada.org/resources/practice/practice-management/medical-dental-health-history). Background on current histories, medications and clinician review.

The example and acceptance checks are original material approved for the editorial collection for record accuracy. The example is synthetic. This entry does not select treatment or assess fitness to proceed.

**Decision recorded on 1 January 2027**  
Ammar approved summarizing explicit negative answers within their stated scope. Leave everything else unknown and retain the existing clinician review without new mandatory fields.
