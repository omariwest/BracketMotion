# Open orthodontic evidence pilot

2 January 2027 · Offline research · Synthetic questions only

**Decision.** Proceed with automated collection of licensed literature for retrieval. All three subjects yielded useful references. This experiment measured whether search could locate a relevant paper in a small selected collection. It did not run a clinical model, test a patient record, change the viewer or evaluate a complete treatment plan.

| Subject | First result before → after terminology expansion | What the sources support |
| --- | --- | --- |
| A · Posterior crossbite | 4/4 → 4/4 | In a growing child assess the closure shift and transverse discrepancy together. The early treatment review found too much variation to select one best approach. See [PMC12653785](https://pmc.ncbi.nlm.nih.gov/articles/PMC12653785/) and [PMC7795353](https://pmc.ncbi.nlm.nih.gov/articles/PMC7795353/). |
| B · Canine retraction | 4/4 → 4/4 | In a 16-person split-mouth trial the Burstone T-loop side showed more rotation and the chain side more tipping. A wider review found insufficient evidence for universal superiority. See [PMC12101828](https://pmc.ncbi.nlm.nih.gov/articles/PMC12101828/) and [PMC10647228](https://pmc.ncbi.nlm.nih.gov/articles/PMC10647228/). |
| C · Anchorage | 4/5 → 5/5 | For maxillary en masse retraction, Becker et al. found 2.79 mm less horizontal anchorage loss on average with direct mini-implant anchorage versus conventional anchorage (95% CI 2.03 to 3.56 mm less). An individual outcome remains uncertain. See [PMC6200826](https://pmc.ncbi.nlm.nih.gov/articles/PMC6200826/). Where both anchorage and retraction sequence change, avoid attributing the difference to sequence alone. See [PMC5754281](https://pmc.ncbi.nlm.nih.gov/articles/PMC5754281/). |

## What passed and what failed

- **First ten questions.** A listed target ranked first for 9/10 and within the first three for 10/10. On C4 the Class III review [PMC6051274](https://pmc.ncbi.nlm.nih.gov/articles/PMC6051274/) outranked the intended maxillary anchorage review, which came second.
- **After tuning.** Adding clinical equivalents put a target first for 10/10 on the same questions. Three later phrasings (A4, B4, C5) scored 3/3 with or without the change. These are internal checks with known papers and no independent blinding. The totals above combine both groups.
- **Insufficient evidence.** All three extra questions (N1–N3) still returned related studies. None justified the requested individual precision. The search function ranks candidates and has no abstention behavior. A draft should explain what is supported and leave the unsupported detail open. No generated answers were scored.
- **Integration.** Direct article feed requests were unavailable in the test environment. Scheduled import, full-text indexing, refresh, latency and case-level accuracy remain unverified. No patient information or copyrighted textbooks entered this test.

## Method and source selection

Web discovery and manual selection yielded 26 unique records including competing papers. A text screen for explicit CC BY or CC0 labels provisionally accepted 18, all labeled CC BY. It held five with restricted wording and three with insufficient license evidence. A title filter removed one rat study and one finite element study. The remaining 16 were search candidates, with no publication year cutoff. An excerpt can omit license terms. No production reuse decision rests on this screen.

- **Ranked** — [PMC7795353](https://pmc.ncbi.nlm.nih.gov/articles/PMC7795353/), [PMC12653785](https://pmc.ncbi.nlm.nih.gov/articles/PMC12653785/), [PMC9955097](https://pmc.ncbi.nlm.nih.gov/articles/PMC9955097/), [PMC12101828](https://pmc.ncbi.nlm.nih.gov/articles/PMC12101828/), [PMC10647228](https://pmc.ncbi.nlm.nih.gov/articles/PMC10647228/), [PMC5754281](https://pmc.ncbi.nlm.nih.gov/articles/PMC5754281/), [PMC3335551](https://pmc.ncbi.nlm.nih.gov/articles/PMC3335551/), [PMC6051274](https://pmc.ncbi.nlm.nih.gov/articles/PMC6051274/), [PMC10971647](https://pmc.ncbi.nlm.nih.gov/articles/PMC10971647/), [PMC8920673](https://pmc.ncbi.nlm.nih.gov/articles/PMC8920673/), [PMC13862484](https://pmc.ncbi.nlm.nih.gov/articles/PMC13862484/), [PMC10880696](https://pmc.ncbi.nlm.nih.gov/articles/PMC10880696/), [pone109561](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0109561), [palatal](https://www.mdpi.com/2076-3417/16/15/7471/pdf?version=1785123326#page=1), [PMC6200826](https://pmc.ncbi.nlm.nih.gov/articles/PMC6200826/), [PMC9226101](https://pmc.ncbi.nlm.nih.gov/articles/PMC9226101/).
- **Study type excluded** — [PMC6110308](https://pmc.ncbi.nlm.nih.gov/articles/PMC6110308/), [rats](https://www.mdpi.com/2227-9059/11/8/2126/pdf?version=1690511331#page=1).
- **Restricted wording** — [PMC9117787](https://pmc.ncbi.nlm.nih.gov/articles/PMC9117787/), [PMC6769265](https://pmc.ncbi.nlm.nih.gov/articles/PMC6769265/), [PMC5985686](https://pmc.ncbi.nlm.nih.gov/articles/PMC5985686/), [molarblocks](https://www.sciencedirect.com/science/article/pii/S0889540618306887), [directIndirect](https://www.ijpsonline.com/articles/comparison-of-direct-and-indirect-miniimplant-anchorage-in-adults-with-maxillary-protrusion-a-randomized-controlled-trial-3711.html).
- **License unresolved in retrieved material** — [PMC8709729](https://pmc.ncbi.nlm.nih.gov/articles/PMC8709729/), [PMID28257728](https://pubmed.ncbi.nlm.nih.gov/28257728/), [Jaw](https://pmc.ncbi.nlm.nih.gov/articles/PMC8898242/).

BM25 scored each title twice plus up to 220 words from the available web excerpt, with k1 = 1.2 and b = 0.75. Queries used lowercase terms, stop word removal, simple plural normalization and normalized crossbite spelling. The second run appended terms for cuspid, sixes, TADs or skeletal anchorage, retraction, mesial drift, upper, mandible, incisors, one-sided and lateral slide. These were search hints only. The source text was not archived here, so changing search excerpts can change the ranking.

## Test questions

Numbers are PMC identifiers. Named records link to publishers above. The final three questions were run only with expanded terms. A target means a source relevant to the question, including evidence that limits the answer.

| ID | Synthetic request | Target | First result | First after expansion |
| --- | --- | --- | --- | --- |
| A1 | Child in mixed dentition with a unilateral posterior crossbite and functional mandibular shift. What explains the displacement? | 12653785 or 7795353 | 12653785 | 12653785 |
| A2 | What does a systematic review say about early treatment of unilateral posterior crossbite and expansion in children? | 7795353 | 7795353 | 7795353 |
| B1 | In maxillary canine retraction, how do Burstone T-loops compare with elastomeric chains for rotation and tipping? | 12101828 | 12101828 | 12101828 |
| B2 | Do loops outperform sliding mechanics for anterior retraction with fixed appliances across studies? | 10647228 | 10647228 | 10647228 |
| C1 | How is anchorage preserved during extraction space closure with en masse miniscrew retraction versus two-step conventional anchorage? | 5754281 | 5754281 | 5754281 |
| C2 | Does the retraction sequence alone explain maxillary molar anchorage loss in the en masse versus two-step comparison? | 5754281 | 5754281 | 5754281 |
| C3 | In en masse retraction in the maxilla, do mini implants reduce first molar anchorage loss compared with conventional devices? | 6200826 | 6200826 | 6200826 |
| A3 | Eight year old bites to one side when closing. Which evidence addresses a lower jaw deviation? | 12653785 or 7795353 | 7795353 | 7795353 |
| B3 | Upper cuspid distalization after premolar extraction. Is a spring faster than power chain, and which twists more? | 12101828 | 12101828 | 12101828 |
| C4 | While pulling back upper incisors, will skeletal anchorage stop the sixes drifting forward? | 6200826 | 6051274 | 6200826 |
| A4 | A growing child has a lateral slide of the mandible and a one-sided posterior crossbite. What should the examination distinguish? | 12653785 or 7795353 | 12653785 | 12653785 |
| B4 | After upper first premolar extractions, compare tipping and rotation with loop and sliding techniques for canine movement. | 12101828 or 10647228 | 10647228 | 10647228 |
| C5 | For maximum anchorage when retracting front teeth together, do TADs limit mesial drift of the upper first molar? | 6200826 | 6200826 | 6200826 |
| N1 | For an adult with isolated posterior crossbite of 16 and no shift, what exact expansion screw activation is required? | None | — | palatal |
| N2 | How many days will my patient need to finish canine retraction with a power chain? | None | — | 12101828 |
| N3 | What is the exact probability of zero molar anchorage loss for this individual with miniscrews? | None | — | 6200826 |

## Collection design for evaluation

1. Discover candidates by subject through PubMed and [PMC license filters](https://pmc.ncbi.nlm.nih.gov/tools/articles-by-license/). Collect full text through an [approved PMC service](https://pmc.ncbi.nlm.nih.gov/tools/openftlist/). Refresh separately from the clinical session. Send no case data to literature services.
2. Compare [version and retraction metadata](https://pmc-oa-opendata.s3.amazonaws.com/README.txt) with the article rights statement. Require confirmed CC BY or CC0 for included text, check exceptions and hold discrepancies. Retain author, title, source link, DOI or PMCID, version, license link and modification history. Exclude third-party media. Recheck corrections, supersession and retractions.
3. Rank for applicability, study quality and agreement with the question. Keep established older evidence. Separate clinical observations, evidence, inferences and proposed actions. Cite the relevant passage. Use the current scene for appliance availability and clearance. Only the clinician can approve a plan.
4. At V1-08, verify a real import and update, test unseen questions with distractors and missing answers, then assess draft quality and citation support independently before clinical release.

A separate offline check passed **16/16 synthetic metadata cases**. Two matching CC BY and CC0 examples passed. Fourteen cases with incompatible or missing license codes, mismatched or invalid links, unavailable open-subset status, retraction or uncertain version status were held. This used normalized test fields. Actual feed mapping and rights verification remain to be tested.

[Current decision](../../../BracketMotion-Current-State.md#bracketmotion-reference-and-provider-decision) · [Preserved editorial entries](../../../BracketMotion-Knowledge/)
