// V1-05: the in-view assistant without a browser: what it reads out of a
// request, what that comes to in a scene, what is put back and where the answer
// stands. The findings below are made up; the viewer's own are in the browser
// checks.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-assistant.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NEW, conversation, understood } from "./assistant-reader.mjs";
import { learn, moduleOf } from "./train-assistant-guess.mjs";
import { decide, declined, describeProposal, evidenceFor, foreseen, hasEvidence, previewOf, suggestions, withAppliances } from "../src/assistantActions.ts";
import { HASHED, features, guess } from "../src/assistantGuess.ts";
import { read, remember, understand, wordsOf } from "../src/assistantLanguage.ts";
import { reassigned, spent, takenBack, viewBefore } from "../src/assistantUndo.ts";
import { leader, placeBubble } from "../src/bubblePlacement.ts";
import { INTERARCH_ELASTIC_ENDS } from "../src/interarchElastics.ts";

const text = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const TEETH = ["1", "2", "3", "4"].flatMap((quadrant) => ["1", "2", "3", "4", "5", "6", "7"].map((digit) => quadrant + digit));
const none = { attachments: [], wires: [], crowns: [], sameArch: [] };
const inside = (fdi, against) => ({ fdi, against, depth: 0.5 });
const clear = { own: [], original: [], raised: [], room: true };
const scene = (more = {}) => ({
  chains: {}, springs: {}, elastics: {}, teeth: TEETH, bracketed: TEETH, selected: null, view: "Front",
  shown: { brackets: true, wire: true, isolated: null, loaded: true, hidden: [] }, gums: "shown", gumsHeld: [], tied: { upper: false, lower: false },
  bite: "original", resting: "original", report: { original: { ...none, attachments: [inside("12", "43"), inside("44", "14")] }, raised: { findings: none, rests: {} }, neighbours: [] },
  spanFit: new Proxy({}, { get: () => clear }), elasticFit: { "right-class2": { fit: "fits" }, "left-class2": { fit: "fits" }, "left-class3": { fit: "fits" }, "right-class3": { fit: "blocked", by: "44" } },
  held: [], failed: false, current: true, moving: false, ...more,
});
const elastic = (side, name) => ({ kind: "elastic", side, elastic: name });
const chain = (start, end, arch = "upper") => ({ kind: "chain", arch, start, end });
const UPPER = { upper: { start: "13", end: "23", colour: "blue" } };

// ---------------------------------------------------------------------------
// Understanding

test("the conversations are read as they were meant", () => {
  const wrong = JSON.parse(text("./assistant-conversations.json")).flatMap((talk) => conversation(talk)).filter(({ ok }) => !ok);
  assert.deepEqual(wrong.map(({ said, got }) => `${said}: ${got}`), []);
});

test("a question answers itself only where one meaning is left", () => {
  const say = (...turns) => conversation({ turns: turns.map((said) => [said, ""]) }).map(({ got }) => got);
  assert.deepEqual(say("show the canine"), ["ask tooth"]);
  assert.deepEqual(say("show the canine", "upper", "left"), ["ask tooth", "ask tooth", "focus 23"]);
  assert.deepEqual(say("that one"), ["ask tooth"]);
  assert.deepEqual(say("why?"), ["ask what"]);
  assert.deepEqual(say("hide the gums", "hide the wire", "bring them both back"), ["hide gingiva", "hide archwire", "show gingiva, show archwire"]);
  assert.deepEqual(say("hide the gums", "bring them both back"), ["hide gingiva", "ask what"]);
});

test("a tooth on the wrong side is asked about, never corrected", () => {
  for (const said of ["focus the upper left 13", "show the lower 13", "zoom in on the right 24", "preview an elastic from 13 to 46 on the left"]) {
    const reading = read(said, NEW);
    assert.equal(reading.operations.length, 0, said);
    assert.ok(reading.question, said);
  }
});

test("what the viewer does not do is declined and nothing is done", () => {
  for (const [said, kind] of [["which elastic should I use", "treatment"], ["show the V2 loops", "loops"], ["add a T-loop at 13", "loops"], ["tip 13 distally", "move"], ["raise the wire at 13", "settings"],
    ["save this to the record", "record"], ["put a 19x25 steel wire on the upper", "settings"], ["do the gums look healthy", "treatment"]]) {
    const reading = read(said, NEW);
    assert.equal(understood(reading), `decline ${kind}`, said);
    assert.equal(reading.operations.length, 0, said);
  }
});

test("a negated or purposeful clause is not a command", () => {
  for (const [said, got] of [["don't hide the wire", "keep"], ["hide the brackets but not the wire", "hide brackets"], ["take off the wire so I can see the teeth", "hide archwire"],
    ["left side, no wire", "view Left, hide archwire"], ["are the wires hidden", "ask what"], ["focus on 23, not 13", "focus 23"]]) assert.equal(understood(read(said, NEW)), got, said);
});

test("whatever is typed becomes typed operations or none", () => {
  const OPS = new Set(["focus", "select", "view", "visible", "bite", "compare", "explain", "findings", "preview", "open", "approve", "decline", "undo", "close"]);
  const pieces = ["13", "hide", "eval(", "<script>", "chain", "'; drop", "not", "approve", "🦷", "class", "II", "to", "46", "__proto__", "constructor", "why", ",", "both", "left", "and", "${x}", "\u0000", "undo", "0.017x.025", "blue", "off"];
  let seed = 7;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 4000; i++) {
    const said = Array.from({ length: 1 + next(9) }, () => pieces[next(pieces.length)]).join(" ");
    const { operations, question, refusal } = read(said, { ...NEW, proposal: i % 2 === 0, selected: i % 3 ? null : "13" });
    for (const operation of operations) {
      assert.ok(OPS.has(operation.op), said);
      for (const fdi of operation.teeth ?? []) assert.ok(TEETH.includes(fdi), `${said}: ${fdi}`);
      for (const item of operation.appliances ?? []) if (item.kind !== "elastic") assert.ok(TEETH.includes(item.start) && TEETH.includes(item.end), said);
    }
    assert.ok(!(operations.length && (question || refusal)), said);
  }
  assert.equal(read("x".repeat(100000), NEW).operations.length, 0);
});

test("an approval has to be the whole of what was said", () => {
  for (const said of ["approve", "yes", "keep it"]) assert.equal(understood(read(said, OPEN)), "approve", said);
  for (const said of ["do it in purple", "approve 14", "yes but shorter", "is it approved by the lab"]) assert.ok(!approves(said), said);
});

// A preview of 13-23 is open and was the last thing spoken of.
const PREVIEWED = read("preview a purple chain from 13 to 23", NEW);
const OPEN = { ...remember(NEW, PREVIEWED), proposal: true };
const approves = (said, setting = OPEN) => read(said, setting).operations.some(({ op }) => op === "approve");

test("a clear instruction approves the open preview", () => {
  for (const said of ["Approve", "approve it", "Approve this preview.", "please approve it", "I approve", "approved", "yes", "Yes!", "yes please", "yep, do it", "sure", "go ahead", "accept it", "confirm", "apply it now", "Looks good, apply it",
    "ok, approve", "keep this", "approve the chain", "apply the purple chain", "approve the upper chain"]) assert.equal(understood(read(said, OPEN)), "approve", said);
  assert.equal(understood(read("approve it and hide the gums", OPEN)), "approve, hide gingiva");
});

test("a question, a doubt, a condition or a refusal never approves", () => {
  const assent = ["approve", "approve it", "approve this", "apply it", "accept it", "yes", "do it", "keep it", "go ahead", "confirm it"];
  const around = ["is it ok to #", "is this #", "can I #", "can you # ?", "could I #", "should I #", "shall I #", "may we #", "do I #", "how do I #", "what does # do", "when do I #", "who can #", "why # ", "did you #", "have you #", "would you #",
    "#?", "maybe #", "perhaps #", "# maybe", "I think #", "I guess #", "probably #", "not sure, #", "I might #", "I would #", "I'd rather not #", "don't #", "do not #", "never #", "I can't #", "I won't #", "not #", "no, #", "# no", "#, no wait", "#. Actually no",
    "# or not", "# if it clears 44", "# when the wire is off", "if I # what happens", "# unless it hits 12", "# once the bite is raised", "# but shorter", "# but not yet", "# later", "#, wait", "before I #", "# after I check", "#, decline", "# and undo it", "tell me how to #", "I have not decided to #"];
  for (const word of assent) for (const frame of around) {
    const said = frame.replace("#", word);
    assert.ok(!approves(said), said);
  }
  for (const said of ["Is it approved?", "is it approved", "How do I approve this?", "Can I approve?", "Yes or no?", "Maybe yes", "I'm not sure", "are you sure", "has it been approved", "it's approved", "that's approved", "that's correct", "yes, preview it", "approve nothing", "approve the spring", "approve the lower chain", "apply the blue chain"]) assert.ok(!approves(said), said);
  // And what is asked about it is answered, with the preview as it was.
  for (const said of ["Is it approved?", "How do I approve this?", "Can I approve?", "Yes or no?", "Maybe yes"]) assert.match(read(said, OPEN).refusal.say, /^This preview is still awaiting approval\./, said);
});

test("yes answers what was said last, and only that", () => {
  // Another question stands: it is not about the preview.
  const asked = { ...remember(OPEN, read("show the canine", OPEN)), proposal: true };
  assert.ok(asked.question && !approves("yes", asked) && !approves("do it", asked));
  assert.ok(approves("approve", asked), "the act named is still the act");
  // Something else was talked about since.
  for (const said of ["what did you find", "hide the gums", "tell me about 44"]) assert.ok(!approves("yes", { ...remember(OPEN, read(said, OPEN)), proposal: true }), said);
  // It agrees to what comes with it.
  assert.equal(understood(read("yes, hide the gums", OPEN)), "hide gingiva");
  assert.equal(understood(read("go ahead and hide the wire", OPEN)), "hide archwire");
});

// What one thing said leaves for the next, with the preview still open.
const since = (...said) => said.reduce((setting, text) => ({ ...remember(setting, read(text, setting)), proposal: true }), OPEN);
const LEANING = ["yes", "yes please", "do it", "go ahead", "keep it", "apply it", "sure, apply that"];

test("another subject ends what yes would have meant, for every appliance", () => {
  const others = ["why is 16-43 blocked?", "would a chain from 43 to 33 clear the teeth", "would a blue chain from 13 to 23 fit", "can a spring go between 44 and 45", "explain the 13 to 46 elastic", "which elastic should I use", "add a T-loop between 13 and 14",
    "don't hide the wire", "what about a lingual button", "is the elastic approved?", "show the canine", "tell me about 44", "hide the gums", "compare bites"];
  for (const other of others) {
    const setting = since(other);
    for (const said of LEANING) assert.ok(!approves(said, setting), `${other} / ${said}`);
    // The act by its name, or the preview by its own, is as clear as before.
    for (const said of ["approve", "approve it", "approve this preview", "approve the chain", "apply the preview", "apply the purple chain"]) assert.equal(understood(read(said, setting)), "approve", `${other} / ${said}`);
    for (const said of ["approve the elastic", "approve the lower chain", "apply the spring", "approve the blue chain"]) assert.ok(!approves(said, setting), `${other} / ${said}`);
  }
  // Nor does a second yes, after being told that it still waits.
  assert.ok(!approves("yes", since("why is 16-43 blocked?", "yes")));
  // The same with each family on preview.
  for (const shown of ["preview a spring between 13 and 14", "preview the 23-36 elastic", "preview class II elastics on both sides"]) {
    const open = { ...remember(NEW, read(shown, NEW)), proposal: true };
    assert.ok(approves("yes", open), shown);
    for (const other of ["would a chain from 43 to 33 fit", "why is 16-43 blocked", "can a spring go between 44 and 45"]) assert.ok(!approves("yes", { ...remember(open, read(other, open)), proposal: true }), `${shown} / ${other}`);
  }
  // One of two is not both.
  const two = { ...remember(NEW, read("preview class II elastics on both sides", NEW)), proposal: true };
  assert.ok(!approves("yes", { ...remember(two, read("does the 13-46 elastic fit", two)), proposal: true }));
});

test("yes still answers the preview when nothing else came between", () => {
  for (const between of ["is it clear", "would a chain from 13 to 23 fit", "is it approved?", "I'll approve it tomorrow", "front view", "zoom back out", "previous view", "thanks", "hmm"]) for (const said of LEANING) assert.ok(approves(said, since(between)), `${between} / ${said}`);
  // And once it is previewed afresh.
  assert.ok(approves("yes", since("why is 16-43 blocked?", "preview a chain from 12 to 22")));
});

test("approving in the same breath as asking about something waits", () => {
  for (const said of ["check 16-43 and approve it", "why is 16-43 blocked, and apply it"]) assert.ok(!approves(said), said);
});

test("going back to a view is no undo", () => {
  const at = { ...remember(NEW, read("focus 13", NEW)), selected: "13" };
  for (const [said, got] of [["zoom back out", "view again"], ["previous view", "view back"], ["return to front view", "view Front"], ["go back to front", "view Front"], ["zoom back", "view again"], ["go back out", "view again"], ["return to the whole model", "view again"],
    ["go back to the right side", "view Right"], ["return to the upper arch", "view Upper"], ["zoom back out to the front view", "view Front"], ["pan back to the left side", "view Left"], ["back to the previous angle", "view back"], ["restore the view", "view back"], ["undo the zoom", "view back"],
    ["undo the front view", "view back"], ["rotate back", "view back"], ["bring the camera back", "view back"], ["reset the angle", "view again"], ["too close, go back out", "view again"], ["go back to the original bite", "bite original"], ["go back to the tooth", "focus 13"],
    ["go back to the front and hide the gums", "view Front, hide gingiva"], ["can we go back to the front view?", "view Front"]]) assert.equal(understood(read(said, at)), got, said);
});

test("undo is still undo, and going back is marked as the looser of the two", () => {
  const undo = (said) => read(said, NEW).operations;
  for (const said of ["undo", "undo that", "undo it please", "put it back", "take that back", "revert", "restore it", "roll back", "reset", "undo the last change", "back to how it was", "can you put it back?"]) assert.deepEqual(undo(said), [{ op: "undo", all: false }], said);
  for (const said of ["undo everything", "put everything back", "reset everything"]) assert.deepEqual(undo(said), [{ op: "undo", all: true }], said);
  for (const said of ["go back", "back", "take me back", "return", "go back one step", "turn back the last change", "take me back to where I was"]) assert.deepEqual(undo(said), [{ op: "undo", all: false, loose: true }], said);
});

test("the previous view moves the camera and nothing else", () => {
  const moment = (more) => ({ camera: { saved: null }, view: "Front", viewNonce: 0, bothArches: false, selected: null, tool: null, hidden: [], layers: { gingiva: true, brackets: true, archwire: true }, bite: "original", chains: {}, springs: {}, elastics: {}, ...more });
  const start = moment({}), chains = { upper: { start: "13", end: "23", colour: "purple" } };
  const left = moment({ view: "Left", viewNonce: 1 }), approved = moment({ view: "Left", viewNonce: 1, camera: { saved: {} }, chains });
  const list = [{ before: start, after: left, moved: true }, { before: left, after: approved, moved: true }];
  const first = viewBefore(list, approved);
  assert.deepEqual(Object.keys(first.put).sort(), ["bothArches", "camera", "view", "viewNonce"]);
  assert.equal(first.put.view, "Left"); assert.ok(first.closeUp);
  // Undo afterwards still takes the chain away.
  assert.ok(!spent(first.changes[1]) && reassigned(first.changes[1]));
  const now = { ...approved, ...first.put };
  assert.deepEqual(takenBack([first.changes[1]], now).put.chains, {});
  const second = viewBefore(first.changes, now);
  assert.equal(second.put.view, "Front"); assert.ok(!("chains" in second.put) && spent(second.changes[0]));
  assert.equal(viewBefore(second.changes, { ...now, ...second.put }), null);
  // A view chosen by hand since is not one of the assistant's to leave.
  assert.equal(viewBefore(list, { ...approved, viewNonce: 7 }), null);
});

test("nothing is approved that was not on show before, or with no preview", () => {
  assert.equal(understood(read("preview a chain from 12 to 22 and approve it", OPEN)), "preview chain upper 12-22");
  assert.equal(understood(read("raise the bite and approve it", OPEN)), "bite raised");
  assert.equal(understood(read("preview a chain from 12 to 22 and approve it", NEW)), "preview chain upper 12-22");
  for (const said of ["approve", "yes", "do it", "preview a chain from 12 to 22 and apply it"]) assert.ok(!approves(said, NEW), said);
});

test("asking about undo, cancel or decline offers it and does nothing", () => {
  for (const said of ["can I undo this?", "how do I cancel", "undo?", "how do I undo", "is it possible to undo"]) {
    const reading = read(said, OPEN);
    assert.equal(reading.operations.length, 0, said);
    if (reading.question) {
      assert.deepEqual(reading.question.choices.map(({ label }) => label), ["Decline the preview"], said);
      assert.equal(understood(read("yes", { ...remember(OPEN, reading), proposal: true })), "decline", said);
    }
  }
  for (const [said, got] of [["undo", "undo"], ["undo that", "undo"], ["can you put it back?", "undo"], ["please undo it", "undo"], ["no", "decline"], ["no thanks", "decline"], ["cancel", "decline"], ["decline", "decline"]]) assert.equal(understood(read(said, OPEN)), got, said);
});

test("clearing something is told from being clear of it", () => {
  for (const [said, got] of [["would a chain from 43 to 33 clear the teeth", "explain chain lower 43-33"], ["does the 16-43 elastic clear 44", "explain elastic right class3"], ["is the lower chain clear of the upper teeth", "explain chain lower"], ["will the upper chain clear the lower teeth", "explain chain upper"],
    ["clear the gums", "hide gingiva"], ["clear the chain away", "hide chain"], ["go to 13 and clear the gums", "focus 13, hide gingiva"], ["does opening the bite clear the teeth", "compare"], ["preview a clear chain from 13 to 23", "preview chain upper 13-23 pearl"]]) assert.equal(understood(read(said, NEW)), got, said);
  assert.equal(understood(read("is it clear", OPEN)), "explain chain upper 13-23 purple");
});

test("an age, a time or a room is not a tooth", () => {
  for (const said of ["the patient is 13", "she is 14", "he just turned 13", "he's 16", "a 13-year-old girl", "13 yo female", "aged 12", "the appointment is at 14:30", "chair 12 is free", "on the 13th", "patient was 14 when we started", "see them at 11 am"]) {
    const reading = read(said, NEW);
    assert.equal(reading.operations.length, 0, `${said}: ${understood(reading)}`);
  }
  for (const [said, got] of [["show me the patient's 13", "focus 13"], ["the patient is 13, show me 23", "decline unknown"], ["13", "focus 13"], ["what about 14", "focus 14"]]) assert.equal(understood(read(said, NEW)), got, said);
});

test("comparing teeth is told from comparing bites", () => {
  const on13 = { ...remember(NEW, read("focus 13", NEW)), selected: "13" };
  for (const [said, got] of [["compare it with 23", "focus 13 23"], ["compare with the other side", "focus 13 23"], ["compare it with the upper left canine", "focus 13 23"], ["compare it with the lower arch", "ask what"], ["compare bites", "compare"], ["compare 44 in both bites", "focus 44, compare"]]) assert.equal(understood(read(said, on13)), got, said);
  assert.equal(understood(read("compare it with 23", NEW)), "ask tooth");
  assert.equal(understood(conversation({ turns: [["compare it with 23", ""], ["24", ""]] })[1].reading), "focus 23 24");
});

test("both parts of a request are kept", () => {
  for (const [said, got] of [["show me 43 with the brackets off", "focus 43, hide brackets"], ["zoom into 24 with the gums hidden", "focus 24, hide gingiva"], ["look at 36 with the wire gone", "focus 36, hide archwire"], ["show 13 with the bite raised", "focus 13, bite raised"],
    ["front view with the wires off", "view Front, hide archwire"], ["show me 43 brackets off", "focus 43, hide brackets"], ["close up of 22 with everything hidden", "focus 22, hide gingiva, hide brackets, hide archwire, hide ligatures, hide chain, hide spring, hide elastics"], ["what's different with the bite raised", "compare"]]) assert.equal(understood(read(said, NEW)), got, said);
});

test("a problem at a tooth is explained, and an appliance not yet chosen is asked for", () => {
  for (const [said, got] of [["tell me about the problem at 14", "explain tooth 14"], ["is there an issue at 44", "explain tooth 44"], ["tell me about the lower chain", "explain chain lower"], ["what's the best way to treat the problem at 14", "decline treatment"],
    ["I'd like to see a power chain", "ask span"], ["show me some elastics", "ask class"], ["could I get a chain on the lower", "ask span"], ["can a chain go from 45 to 35", "explain chain lower 45-35"], ["does 16-43 run into anything", "explain elastic right class3"], ["can I see a coil spring", "ask span"], ["show the power chain", "show chain"]]) assert.equal(understood(read(said, NEW)), got, said);
});

// ---------------------------------------------------------------------------
// The matcher

test("the matcher's weights are what its examples teach", () => {
  const file = learn(JSON.parse(text("./assistant-examples.json")), features, HASHED);
  assert.equal(moduleOf(file), text("../src/assistantGuessWeights.ts").replace(/\r\n/g, "\n"));
});

test("the matcher only ever offers, and only where the rules found nothing", () => {
  for (const examples of Object.values(JSON.parse(text("./assistant-examples.json")))) for (const said of examples) {
    const rules = understand(wordsOf(said), NEW), both = read(said, NEW);
    if (rules.operations.length) assert.deepEqual(both.operations, rules.operations, said);
    else assert.equal(both.operations.length, 0, said);
    if (both.question?.ask === "Did you mean this?") assert.equal(both.question.choices.length, 1);
  }
  assert.equal(guess(wordsOf("")), null);
});

// ---------------------------------------------------------------------------
// What a request comes to

test("hiding changes what is seen, never what is applied, and makes nothing", () => {
  const hide = { op: "visible", parts: [{ part: "chain", arch: "upper" }], on: false };
  const without = decide(hide, scene(), null);
  assert.equal(without.steps.length, 0);
  assert.match(without.answer.text, /no upper power chain to hide/);
  assert.deepEqual(decide(hide, scene({ chains: UPPER }), null).steps, [{ step: "hidden", hidden: ["chain:upper"] }]);
  const both = scene({ chains: { ...UPPER, lower: { start: "32", end: "33", colour: "blue" } }, shown: { ...scene().shown, hidden: ["chain:lower"] } });
  assert.deepEqual(decide(hide, both, null).steps, [{ step: "hidden", hidden: ["chain"] }]);
  assert.deepEqual(decide({ ...hide, on: true, parts: [{ part: "chain", arch: "lower" }] }, both, null).steps, [{ step: "hidden", hidden: [] }]);
});

test("no request but a preview leads to an appliance, and that only proposes", () => {
  const steps = [{ op: "focus", teeth: ["13"] }, { op: "view", view: "Left" }, { op: "visible", parts: [{ part: "gingiva" }], on: false }, { op: "bite", raised: true }, { op: "compare" }, { op: "findings" },
    { op: "explain", about: elastic("right", "class3") }, { op: "explain", about: { kind: "tooth", fdi: "44" } }].flatMap((operation) => decide(operation, scene(), null).steps);
  assert.ok(steps.every(({ step }) => step !== "propose"));
  assert.deepEqual(previewOf([chain("23", "13")], scene()).steps[0], { step: "propose", appliances: [{ ...chain("13", "23"), colour: "pearl" }] });
});

test("why is answered from the check, at the tooth it names", () => {
  const why = { op: "explain", about: elastic("right", "class3") };
  const { answer, steps } = decide(why, scene(), null);
  assert.match(answer.text, /blocked in the original bite.*tooth 44 stands/);
  assert.deepEqual(steps, [{ step: "look", teeth: ["44"] }]);
  assert.equal(answer.tone, "blocked");
  // Another finding, another answer.
  const other = decide(why, scene({ elasticFit: { "right-class3": { fit: "blocked", by: "15" } } }), null);
  assert.deepEqual(other.steps, [{ step: "look", teeth: ["15"] }]);
  assert.match(decide(why, scene({ elasticFit: { "right-class3": { fit: "fits" } } }), null).answer.text, /Nothing stands in the way/);
});

test("without current evidence it waits, or says that there is none", () => {
  const why = { op: "explain", about: elastic("right", "class3") };
  for (const more of [{ current: false }, { resting: null }, { elasticFit: {} }, { elasticFit: { "right-class3": { fit: "blocked", checking: true } } }, { elasticFit: { "right-class3": { fit: "blocked", naming: true } } }]) {
    assert.ok("wait" in decide(why, scene(more), null), JSON.stringify(more));
  }
  for (const operation of [{ op: "findings" }, { op: "compare" }, { op: "bite", raised: true }]) assert.ok("wait" in decide(operation, scene({ report: null }), null) || operation.op === "bite", operation.op);
  const off = scene({ failed: true, shown: { ...scene().shown, loaded: false } });
  for (const operation of [why, { op: "findings" }, { op: "compare" }, { op: "bite", raised: true }, { op: "preview", appliances: [chain("13", "23")] }]) {
    const outcome = decide(operation, off, null);
    assert.match(outcome.answer.text, /did not load, so this has not been checked/);
    assert.equal(outcome.steps.length, 0);
  }
  assert.ok(!hasEvidence(evidenceFor([chain("13", "23")], TEETH), scene({ spanFit: {} })));
});

test("a comparison counts each bite and keeps the obstruction apart", () => {
  const first = decide({ op: "compare" }, scene(), elastic("right", "class3"));
  assert.deepEqual(first.steps, [{ step: "bite", bite: "raised" }]);
  assert.ok("wait" in first.then(scene({ bite: "raised", resting: null })));
  const { answer } = first.then(scene({ bite: "raised", resting: "raised" }));
  assert.match(answer.text, /2 in the original bite, 0 raised\. 16–43 stays blocked in both/);
  assert.match(decide({ op: "compare" }, scene({ report: { ...scene().report, raised: { reason: "no room for the raisers" } } }), null).answer.text, /cannot be shown: no room/);
});

test("a blocked preview is explained and nothing takes its place", () => {
  const { steps, answer } = previewOf([elastic("right", "class3")], scene());
  assert.ok(steps.every(({ step }) => step === "look"));
  assert.match(answer.text, /blocked/);
  assert.ok((answer.offers ?? []).every(({ operation }) => operation.op !== "preview"));
  // Ruled out before any geometry: a chain where a spring is, a missing tooth.
  assert.ok(foreseen([{ op: "preview", appliances: [chain("13", "23")] }], scene({ springs: { upper: { start: "13", end: "14" } }, bracketed: TEETH.filter((fdi) => fdi !== "23") })));
  assert.match(foreseen([{ op: "focus", teeth: ["15"] }], scene({ teeth: TEETH.filter((fdi) => fdi !== "15") })).text, /15 is absent/);
});

test("a preview is ready only on a current, passable answer", () => {
  const items = [elastic("right", "class2")];
  const now = scene();
  assert.equal(describeProposal(items, now, now).ready, true);
  assert.equal(describeProposal(items, now, scene({ current: false })).ready, false);
  assert.equal(describeProposal([elastic("right", "class3")], now, now).ready, false);
  const review = describeProposal([chain("13", "14")], now, scene({ spanFit: new Proxy({}, { get: () => ({ ...clear, original: ["43"] }) }) }));
  assert.deepEqual([review.ready, review.tone], [true, "review"]);
  assert.match(describeProposal([chain("12", "22")], scene({ chains: UPPER }), now).text, /Replaces 13–23/);
});

test("applying one appliance leaves every other as it is", () => {
  const now = { chains: UPPER, springs: { lower: { start: "44", end: "45" } }, elastics: { left: "class3" } };
  const after = withAppliances([elastic("right", "class2")], now);
  assert.deepEqual(after, { ...now, elastics: { left: "class3", right: "class2" } });
  assert.deepEqual(now.elastics, { left: "class3" });
});

test("while a tooth movement is open it only looks", () => {
  for (const operation of [{ op: "preview", appliances: [chain("13", "23")] }, { op: "compare" }, { op: "bite", raised: true }]) assert.match(decide(operation, scene({ moving: true }), null).answer.text, /Keep or cancel it first/);
  assert.deepEqual(suggestions(scene({ moving: true }), { undo: true, away: true }), []);
});

test("suggestions are things that can be done now, and none is an appliance", () => {
  for (const now of [scene(), scene({ selected: "13" }), scene({ failed: true, shown: { ...scene().shown, loaded: false } }), scene({ report: null })]) {
    for (const { operation } of suggestions(now, { undo: false, away: false })) {
      assert.notEqual(operation.op, "preview");
      const outcome = decide(operation, now, null);
      assert.ok("wait" in outcome || !/has not been checked|absent/.test(outcome.answer.text), operation.op);
    }
  }
  assert.ok((declined({ kind: "treatment" }, scene()).offers ?? []).every(({ operation }) => operation.op !== "preview"));
});

// ---------------------------------------------------------------------------
// Putting back

const moment = (more = {}) => ({ chains: {}, springs: {}, elastics: {}, camera: null, view: "Front", viewNonce: 1, bothArches: true, selected: null, tool: null, hidden: [], layers: { gingiva: true, brackets: true, archwire: true }, bite: "original", ...more });

test("what the assistant changed is put back, what was changed since stays", () => {
  const before = moment(), after = moment({ selected: "13", hidden: ["chain:upper"], bite: "raised" });
  assert.deepEqual(takenBack([{ before, after, moved: false }], after), { put: { selected: null, hidden: [], bite: "original" }, left: [] });
  const since = { ...after, bite: "original", selected: "24", chains: UPPER };
  const { put } = takenBack([{ before, after, moved: false }], since);
  assert.deepEqual(put, { hidden: [] });
  // A preset chosen since is left, and said.
  assert.deepEqual(takenBack([{ before, after: moment({ view: "Left", viewNonce: 2 }), moved: true }], moment({ view: "Upper", viewNonce: 3 })), { put: {}, left: ["the view"] });
  // Several requests, the latest first.
  const third = { ...after, hidden: ["chain:upper", "ligatures"] };
  assert.deepEqual(takenBack([{ before: after, after: third, moved: false }, { before, after, moved: false }], third).put, { hidden: [], selected: null, bite: "original" });
});

// ---------------------------------------------------------------------------
// Where the answer stands

test("the answer stands inside the free area, off its subject", () => {
  for (const [width, height] of [[870, 720], [1424, 1032], [600, 700], [660, 330]]) for (const x of [0.2, 0.5, 0.8]) for (const y of [0.3, 0.6]) {
    const subject = { x: width * x, y: height * y, r: 60 };
    const area = { left: 0, top: 40, right: width, bottom: height };
    const form = { left: width - 312, top: 6, right: width - 12, bottom: 38 };
    const spot = placeBubble({ width: 268, height: 108, areas: [area], avoid: [form], subject: [subject], crowns: [subject], home: { x: width / 2, y: 60 }, last: null });
    assert.ok(spot.x >= 0 && spot.y >= 40 && spot.x + 268 <= width && spot.y + 108 <= height, `${width}x${height}`);
    const box = { left: spot.x, top: spot.y, right: spot.x + 268, bottom: spot.y + 108 };
    const gap = Math.hypot(Math.max(box.left - subject.x, 0, subject.x - box.right), Math.max(box.top - subject.y, 0, subject.y - box.bottom));
    if (height > 400) assert.ok(gap >= subject.r * 0.9, `${width}x${height} ${x},${y}: ${gap}`);
    const line = leader(box, subject);
    if (line) assert.ok(Math.abs(Math.hypot(line.to.x - subject.x, line.to.y - subject.y) - subject.r) < 1e-6);
  }
});

test("the elastics it knows are the settings' own", () => {
  for (const side of ["right", "left"]) for (const name of ["class2", "class3"]) {
    const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][name];
    assert.deepEqual(read(`preview an elastic from ${canine} to ${molar}`, NEW).operations, [{ op: "preview", appliances: [elastic(side, name)] }]);
  }
});
