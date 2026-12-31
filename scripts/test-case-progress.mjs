// V1-04: what the case rail and the step list say, against the gates of App.tsx.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-case-progress.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingCaseDetails, stepChecks, stepState } from "../src/caseProgress.ts";

const DETAILS = { age: "24", patientStage: "Adult", chiefComplaint: "Crowding" };
const BLANK = {
  recordsReady: false, treatmentOpen: false, planApproved: false, setupApproved: false, scopeIssue: "",
  missingDetails: ["patient label"], intraoral: 0, facial: 0, radiographs: 0,
  diagnosisWritten: false, diagnosisApproved: false, cephTraced: false, cephVerified: false,
  objectivesWritten: false, optionWritten: false, optionSelected: false, optionComplete: false, fitStarted: false,
};
const RECORDS = { ...BLANK, recordsReady: true, missingDetails: [], intraoral: 5, facial: 3, radiographs: 2 };
const DIAGNOSED = { ...RECORDS, treatmentOpen: true, diagnosisWritten: true, diagnosisApproved: true, cephTraced: true, cephVerified: true };
const PLANNED = { ...DIAGNOSED, planApproved: true, objectivesWritten: true, optionWritten: true, optionSelected: true, optionComplete: true };
const SET_UP = { ...PLANNED, setupApproved: true, fitStarted: true };
const STEPS = ["Case", "Findings", "Plan", "Setup", "Stages"];
const states = (facts) => STEPS.map((step) => stepState(step, facts).state);

test("the details the diagnosis waits for are named, with the age limits of the record", () => {
  assert.deepEqual(missingCaseDetails("A", DETAILS), []);
  assert.deepEqual(missingCaseDetails(" ", { age: "", patientStage: "Not specified", chiefComplaint: " " }),
    ["patient label", "age (12 to 110)", "patient stage", "chief complaint"]);
  for (const [age, ok] of [["11", false], ["12", true], ["110", true], ["111", false], ["12.5", false], ["-20", false], [" 30 ", true]]) {
    assert.equal(missingCaseDetails("A", { ...DETAILS, age }).length === 0, ok, age);
  }
});

test("each step waits for exactly the approval before it", () => {
  assert.deepEqual(states(BLANK), ["open", "waiting", "waiting", "waiting", "waiting"]);
  assert.deepEqual(states(RECORDS), ["done", "open", "waiting", "waiting", "waiting"]);
  assert.deepEqual(states(DIAGNOSED), ["done", "done", "open", "waiting", "waiting"]);
  assert.deepEqual(states(PLANNED), ["done", "done", "done", "open", "waiting"]);
  assert.deepEqual(states(SET_UP), ["done", "done", "done", "done", "open"]);
  // Without geometry of the patient nothing promises a fit or the step after it.
  assert.deepEqual(stepState("Setup", PLANNED), { state: "open", note: "Photo review" });
  for (const facts of [BLANK, RECORDS, DIAGNOSED, PLANNED]) {
    assert.deepEqual(stepState("Stages", facts), { state: "waiting", note: "Needs patient 3D" });
  }
  // Mechanics is never called finished: it is an illustration.
  assert.equal(stepState("Stages", SET_UP).note, "Illustration only");
  // An approval that outlived its records or its diagnosis opens nothing.
  assert.deepEqual(states({ ...SET_UP, recordsReady: false, treatmentOpen: false }),
    ["open", "waiting", "waiting", "waiting", "waiting"]);
  assert.deepEqual(states({ ...SET_UP, planApproved: false }), ["done", "done", "open", "waiting", "waiting"]);
});

test("a drafted or half-approved step is never shown as approved", () => {
  const draft = { ...RECORDS, diagnosisWritten: true };
  assert.deepEqual(stepState("Findings", draft), { state: "open", note: "Draft" });
  assert.deepEqual(stepState("Findings", { ...draft, diagnosisApproved: true }), { state: "open", note: "Measurements to approve" });
  assert.equal(stepState("Plan", { ...DIAGNOSED, optionWritten: true }).note, "Draft");
  assert.equal(stepState("Setup", { ...PLANNED, fitStarted: true }).note, "Draft");
});

test("a restricted case says so and never reads as complete", () => {
  const blocked = { ...SET_UP, recordsReady: false, treatmentOpen: false, scopeIssue: "Unsupported need" };
  assert.deepEqual(stepState("Case", blocked), { state: "blocked", note: "Planning restricted" });
  assert.deepEqual(states(blocked).slice(1), ["waiting", "waiting", "waiting", "waiting"]);
});

test("the list is finished exactly when the step is", () => {
  const finished = (step, facts) => stepChecks(step, facts).every((check) => check.done);
  assert.ok(finished("Case", RECORDS) && !finished("Case", BLANK));
  for (const less of [{ intraoral: 4 }, { facial: 2 }, { radiographs: 1 }, { missingDetails: ["patient stage"] }]) {
    assert.ok(!finished("Case", { ...RECORDS, ...less }));
  }
  assert.ok(finished("Findings", DIAGNOSED));
  for (const less of [{ diagnosisWritten: false }, { diagnosisApproved: false }, { cephVerified: false }]) {
    assert.ok(!finished("Findings", { ...DIAGNOSED, ...less }));
  }
  assert.ok(finished("Plan", PLANNED));
  for (const less of [{ objectivesWritten: false }, { optionSelected: false }, { optionComplete: false }, { planApproved: false }]) {
    assert.ok(!finished("Plan", { ...PLANNED, ...less }));
  }
});

test("the next action counts and names what is missing", () => {
  const next = (step, facts) => stepChecks(step, facts).find((check) => !check.done)?.action;
  assert.equal(next("Case", BLANK), "Complete patient details");
  assert.equal(next("Case", { ...RECORDS, intraoral: 3 }), "Add 2 intraoral photos");
  assert.equal(next("Case", { ...RECORDS, facial: 2 }), "Add 1 facial photo");
  assert.equal(next("Case", { ...RECORDS, radiographs: 1 }), "Add 1 radiograph");
  assert.equal(next("Findings", RECORDS), "Write the diagnosis");
  assert.equal(next("Findings", { ...RECORDS, diagnosisWritten: true }), "Review and approve");
  assert.equal(next("Findings", { ...DIAGNOSED, cephVerified: false }), "Review the trace");
  assert.equal(next("Plan", { ...DIAGNOSED, objectivesWritten: true, optionWritten: true }), "Select an option");
  assert.equal(next("Plan", PLANNED), undefined);
});
