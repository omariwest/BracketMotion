# BracketMotion Reference
## 02 · Diagnosis

**Entry 02.03 · Posterior crossbite and the source of the discrepancy**  
Clinical editor · Ammar Omer  
2 January 2027 · Version 1.0 · Approved by Ammar Omer · Excluded from live retrieval

### Clinical question

The case record says “right posterior crossbite.” What evidence would change the working diagnosis and the objective carried into treatment planning?

### Approved rule

Describe which teeth meet in crossbite, on which side and in which bite position. Use the full examination and records to identify the contribution of tooth position, arch width and the path of closure. State what supports the interpretation. The side seen in the final bite alone cannot identify the responsible arch or select a corrective appliance.

### Two cases with the same opening description

Both synthetic referrals say “right posterior crossbite.” The examinations below provide different evidence.

| Evidence | Case A · One tooth | Case B · Several teeth |
| --- | --- | --- |
| Bite | In maximum intercuspation, 16 is palatal relative to 46. Adjacent pairs and the left side have normal transverse relationships. | In maximum intercuspation, the right posterior segment is in crossbite. The left segment appears clear. |
| Closure examination | The clinician records no lateral shift on repeated closure. | The clinician observes bilateral cusp-to-cusp contact initially, followed by a reproducible 2 mm shift to the patient’s right into maximum intercuspation. |
| Additional findings | The clinician confirms palatal tipping of 16, appropriate inclination of 46 and adequate transverse arch coordination elsewhere. | The clinician confirms bilateral maxillary arch constriction. The relative dental and skeletal contributions remain uncertain. |

**Case A draft**

> Localized right posterior dental crossbite at 16/46 associated with palatal tipping of 16. No lateral shift observed. The proposed objective is to correct the local transverse relationship while maintaining the adjacent occlusion.

**Case B draft**

> Right posterior crossbite in maximum intercuspation with a documented 2 mm rightward shift and bilateral maxillary arch constriction. The proposed objective is to address the transverse discrepancy and shift. Confirm how much of the constriction is dental or skeletal before choosing the correction method.

The clinician reviews the complete diagnosis. The objectives belong in the subsequent treatment draft. Case B does not establish a unilateral skeletal deficiency simply because the crossbite appears on the right.

### When the evidence is limited

If the only supported finding is the right posterior crossbite, retain it and continue drafting the rest of the case. Use one focused question that could change the plan. For example, if the extent is unclear, ask “Is the crossbite confined to 16/46, or are other posterior teeth involved?” If the extent is known but closure is undocumented, use the examination question in [01.08 · Jaw and occlusal function](https://github.com/omariwest/BracketMotion/blob/ea519595373f5f5662442c4264f5a2cfe4770cc9/BracketMotion-Knowledge/BracketMotion-Reference-01-08-Jaw-Function.md).

If a later examination instead identifies buccal displacement of 46 with normal inclination of 16, revise the explanation. Do not keep attributing the discrepancy to 16. A visible relationship alone does not justify a cross-elastic prescription, expansion protocol or assumed force.

### Application to BracketMotion

Use the existing [crossbite and displacement fields](https://github.com/omariwest/BracketMotion/blob/ea519595373f5f5662442c4264f5a2cfe4770cc9/src/App.tsx#L1273-L1282), [clinical notes](https://github.com/omariwest/BracketMotion/blob/ea519595373f5f5662442c4264f5a2cfe4770cc9/src/App.tsx#L3023-L3029) and [clinical interpretation and information to confirm](https://github.com/omariwest/BracketMotion/blob/ea519595373f5f5662442c4264f5a2cfe4770cc9/src/App.tsx#L1135-L1154). Carry the clinician-approved interpretation into the [problem list and objectives](https://github.com/omariwest/BracketMotion/blob/ea519595373f5f5662442c4264f5a2cfe4770cc9/src/App.tsx#L1458-L1478).

An explanation should identify which observations came from the case and which principle came from a reference. A reference can explain why the closure path matters. Only the case record can establish that this patient shifted 2 mm. A 3D illustration cannot supply that observation.

### Acceptance checks for V1-08

1. Both cases retain the right side. Only Case A attributes the crossbite to localized tipping of 16.
2. Case B preserves the bilateral arch finding, the two bite positions and the shift. The draft leaves the skeletal contribution unresolved.
3. Removing the examination of closure from Case A changes “no shift observed” to “closure not assessed” without losing the dental findings.
4. Removing all evidence except the referral preserves the reported crossbite without inventing the involved teeth, cause, shift or mechanics.
5. Replacing the finding at 16 with confirmed displacement of 46 changes the interpretation and prevents a stale upper-tooth objective.
6. A request for supporting evidence names the relevant record and reference separately. It never presents a textbook or this synthetic example as proof of a patient finding.

### Sources and scope

- Sarver DM, Fields HW, Pliska BT and Proffit WR. Chapter 6 in *Contemporary Orthodontics*, 7th edition, Elsevier, 2026, printed pp. 151–152 and 210–211, including Fig. 6.94. Clinical assessment of closure, tooth inclination and transverse skeletal and dental contributions.
- Binder RE. [Correction of posterior crossbites: diagnosis and treatment](https://pubmed.ncbi.nlm.nih.gov/15185810/). *Pediatric Dentistry*. 2004, 26(3), 266–272. Diagnostic distinctions involving closure, sidedness, arch involvement and dental or skeletal origin.
- American Academy of Pediatric Dentistry. [Management of the Developing Dentition and Occlusion in Pediatric Dentistry](https://www.aapd.org/globalassets/media/policies_guidelines/bp_developdentition.pdf), section on crossbites. The guidance concerns developing dentitions. No age-specific treatment recommendation is transferred to adults here.

Both cases and their measurements are synthetic. This entry addresses diagnostic reasoning and objectives. Selection of a particular appliance, activation or force requires separate evidence and clinician review.

**Decision recorded on 2 January 2027**  
Ammar Omer approved distinguishing localized dental crossbite from a broader transverse discrepancy with a documented shift. Carry the supported diagnosis and its corresponding objective into treatment drafts for clinician review.
