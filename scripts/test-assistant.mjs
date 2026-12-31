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
import { read, understand, wordsOf } from "../src/assistantLanguage.ts";
import { takenBack } from "../src/assistantUndo.ts";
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
  const open = { ...NEW, proposal: true, last: read("preview a chain from 13 to 23", NEW).last };
  for (const said of ["approve", "yes", "keep it"]) assert.equal(understood(read(said, open)), "approve", said);
  for (const said of ["do it in purple", "approve 14", "yes but shorter", "is it approved by the lab"]) assert.ok(!read(said, open).operations.some(({ op }) => op === "approve"), said);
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
