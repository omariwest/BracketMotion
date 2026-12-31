// V1-04: a case in words. What each step has, what it still needs and what can
// be done next. It opens nothing itself: the gates are decided in App.tsx and
// arrive here as they were decided.
export type CaseStep = "Case" | "Findings" | "Plan" | "Setup" | "Stages";

export type CaseFacts = {
  // The gates.
  recordsReady: boolean;
  treatmentOpen: boolean;
  planApproved: boolean;
  setupApproved: boolean;
  scopeIssue: string;
  // The records.
  missingDetails: readonly string[];
  intraoral: number;
  facial: number;
  radiographs: number;
  // The clinician's work.
  diagnosisWritten: boolean;
  diagnosisApproved: boolean;
  cephTraced: boolean;
  cephVerified: boolean;
  objectivesWritten: boolean;
  optionWritten: boolean;
  optionSelected: boolean;
  optionComplete: boolean;
  fitStarted: boolean;
};

const MIN_AGE = 12;
const MAX_AGE = 110;

// The details the diagnosis cannot start without.
export function missingCaseDetails(
  label: string,
  details: { age: string; patientStage: string; chiefComplaint: string },
): string[] {
  const age = details.age.trim();
  const missing: string[] = [];
  if (!label.trim()) missing.push("patient label");
  if (!/^\d{1,3}$/.test(age) || Number(age) < MIN_AGE || Number(age) > MAX_AGE) {
    missing.push(`age (${MIN_AGE} to ${MAX_AGE})`);
  }
  if (details.patientStage === "Not specified") missing.push("patient stage");
  if (!details.chiefComplaint.trim()) missing.push("chief complaint");
  return missing;
}

export type StepState = {
  state: "done" | "open" | "waiting" | "blocked";
  note: string;
};

export function stepState(step: CaseStep, facts: CaseFacts): StepState {
  const waiting = (note: string): StepState => ({ state: "waiting", note });
  const open = (note: string): StepState => ({ state: "open", note });
  const approved: StepState = { state: "done", note: "Approved" };

  if (step === "Case") {
    if (facts.scopeIssue) return { state: "blocked", note: "Planning restricted" };
    if (facts.recordsReady) return { state: "done", note: "Complete" };
    const images = facts.intraoral + facts.facial + facts.radiographs;
    return open(images < 10 ? `${images} of 10 images` : "Details missing");
  }
  if (step === "Findings") {
    if (!facts.recordsReady) return waiting("After records");
    if (facts.treatmentOpen) return approved;
    if (facts.diagnosisApproved) return open("Measurements to approve");
    return open(facts.diagnosisWritten ? "Draft" : "Not started");
  }
  if (step === "Plan") {
    if (!facts.treatmentOpen) return waiting("After diagnosis");
    if (facts.planApproved) return approved;
    return open(facts.objectivesWritten || facts.optionWritten ? "Draft" : "Not started");
  }
  if (step === "Setup") {
    if (!facts.treatmentOpen || !facts.planApproved) return waiting("After treatment plan");
    if (facts.setupApproved) return approved;
    return open(facts.fitStarted ? "Draft" : "Photo review");
  }
  // Nothing the clinician does here supplies a model of the patient.
  return facts.treatmentOpen && facts.planApproved && facts.setupApproved
    ? open("Illustration only")
    : waiting("Needs patient 3D");
}

export type StepCheck = {
  label: string;
  note?: string;
  done: boolean;
  // What the one button of the inspector says while this is the next thing, and
  // the part of the page it goes to.
  action: string;
  part: string;
};

const images = (have: number, of: number, one: string, many: string, part: string, label: string): StepCheck => ({
  label,
  note: `${have} of ${of}`,
  done: have >= of,
  action: `Add ${of - have} ${of - have === 1 ? one : many}`,
  part,
});

// What the three form steps ask for, in the order the page shows it. The 3D
// steps carry their own controls beside the model.
export function stepChecks(step: CaseStep, facts: CaseFacts): StepCheck[] {
  if (step === "Case") {
    const missing = facts.missingDetails;
    return [
      {
        label: "Patient details",
        note: missing.length ? `Needs ${missing.join(", ")}` : undefined,
        done: missing.length === 0,
        action: "Complete patient details",
        part: "case-details-title",
      },
      images(facts.intraoral, 5, "intraoral photo", "intraoral photos", "intraoral-photos-title", "Intraoral photographs"),
      images(facts.facial, 3, "facial photo", "facial photos", "facial-photos-title", "Facial photographs"),
      images(facts.radiographs, 2, "radiograph", "radiographs", "radiographs-title", "Radiographs"),
    ];
  }
  if (step === "Findings") {
    return [
      {
        label: "Diagnosis written",
        note: facts.diagnosisWritten ? undefined : "Summary and interpretation",
        done: facts.diagnosisWritten,
        action: "Write the diagnosis",
        part: "diagnosis-draft-title",
      },
      {
        label: "Diagnosis approved",
        done: facts.diagnosisApproved,
        action: "Review and approve",
        part: "diagnosis-approval",
      },
      {
        label: "Measurements approved",
        note: facts.cephVerified ? undefined : facts.cephTraced ? "Trace needs review" : "Cephalogram not traced",
        done: facts.cephVerified,
        action: facts.cephTraced ? "Review the trace" : "Trace the cephalogram",
        part: "ceph-title",
      },
    ];
  }
  if (step === "Plan") {
    return [
      {
        label: "Problems and objectives",
        done: facts.objectivesWritten,
        action: "Write problems and objectives",
        part: "problem-list-title",
      },
      {
        label: "Option selected",
        note: facts.optionSelected && !facts.optionComplete ? "All four fields are needed" : undefined,
        done: facts.optionSelected && facts.optionComplete,
        action: facts.optionSelected ? "Complete the option"
          : facts.optionWritten ? "Select an option" : "Add a treatment option",
        part: "treatment-options",
      },
      {
        label: "Plan approved",
        done: facts.planApproved,
        action: "Review and approve",
        part: "plan-approval",
      },
    ];
  }
  return [];
}
