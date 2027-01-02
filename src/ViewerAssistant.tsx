// V1-05: the assistant in the prepared viewer. A line to type in and an answer
// beside the tooth it is about; both go away and stay away. What is typed is
// read here in the browser, becomes one of a few known operations, and is kept
// no longer than the conversation.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Mesh, Sphere, Vector3, type Camera, type Group, type PerspectiveCamera } from "three";
import {
  applianceName, decide, declined, describeProposal, evidenceFor, foreseen, hasEvidence, suggestions, withAppliances,
  type Answer, type Choices, type Evidence, type Offer, type Outcome, type Scene, type Step,
} from "./assistantActions";
import { choose, read, remember, type Appliance, type Operation, type Question, type Reading, type Setting, type ViewName } from "./assistantLanguage";
import { reassigned, spent, takenBack, viewBefore, type Change, type ViewerMoment } from "./assistantUndo";
import { leader, placeBubble, type Disc, type Spot } from "./bubblePlacement";
import { fdiForToothId } from "./photoMatch";
import { freeAreas, type Area } from "./viewerFraming";
import ViewerIcon from "./ViewerIcons";
import type { ViewerTool } from "./ViewerPopover";
import { outOfView } from "./viewerStatus";

export type { ViewerMoment } from "./assistantUndo";
export type AssistantEyes = (camera: Camera, width: number, height: number) => void;
export type AssistantDesk = {
  model: Group;
  wide: boolean;
  away: boolean; // the camera has a view to go back to
  openTool: ViewerTool | null;
  eyes: RefObject<AssistantEyes | null>;
  escape: RefObject<(() => boolean) | null>; // whether Escape was for the assistant
  changed: object; // another one whenever what the checks rest on is another
  edits: object; // the tooth movements
  scene: Scene;
  moment: () => ViewerMoment;
  put: (moment: Partial<ViewerMoment>) => void;
  look: (fdis: readonly string[], select: boolean) => void;
  turnTo: (view: ViewName | null) => void;
  back: () => void; // as the viewer's own Back
  open: (tool: ViewerTool | null) => void;
  propose: (choices: Choices | null) => void;
  apply: (choices: Choices) => void;
  ask: (evidence: Evidence | null) => void;
};

type Bubble =
  | { kind: "say"; answer: Answer; basis: object | null; again: Operation[] }
  | { kind: "ask"; question: Question }
  | { kind: "wait"; at?: readonly string[] }; // `at`: the teeth it stays beside
type Proposal = { items: readonly Appliance[]; base: Choices & { edits: object }; from: number }; // `from`: its place among the changes
type Talk = Pick<Setting, "teeth" | "topic" | "hidden" | "question" | "last" | "spoken">;

const NOTHING_SAID: Talk = { teeth: [], topic: null, question: null, last: null };
const PATIENCE_MS = 25000; // for a check that never comes in
const DOCKED = 560; // a stage narrower than this has the answer along its lower edge
const RESTED_MS = 110; // since the camera last moved
const frames = (count: number) => new Promise<void>((done) => {
  const next = () => (count-- > 0 ? requestAnimationFrame(next) : done());
  next();
});

export default function ViewerAssistant({ desk }: { desk: AssistantDesk }): ReactNode {
  const now = useRef(desk);
  now.current = desk;
  const { scene } = desk;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [tips, setTips] = useState(false);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [spoken, setSpoken] = useState("");
  const [changes, setChanges] = useState<readonly Change[]>([]); // the latest last
  const changesNow = useRef(changes);
  const proposalNow = useRef(proposal);
  const talk = useRef<Talk>(NOTHING_SAID);
  const run = useRef(0); // the request being carried out; a later one ends it
  const doing = useRef<{ index: number | null; moved: boolean } | null>(null); // what it has changed so far
  const cancelled = useRef(0);
  const settling = useRef(false); // what changes now is the assistant's doing
  const selected = useRef(scene.selected); // as the assistant last left or saw it
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const askRef = useRef<HTMLButtonElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<SVGSVGElement | null>(null);

  const keepChanges = (next: readonly Change[]) => { changesNow.current = next; setChanges(next); };
  const keepProposal = (next: Proposal | null) => { proposalNow.current = next; setProposal(next); };
  const settingNow = (): Setting => ({
    ...talk.current, model: now.current.scene.teeth, selected: now.current.scene.selected,
    proposal: Boolean(proposalNow.current), previewed: proposalNow.current?.items, chains: now.current.scene.chains,
  });

  // -------------------------------------------------------------------------
  // Carrying out

  // Changes the viewer and waits until it has: what differs afterwards is what
  // this request did. `change` is the entry it is all put back by.
  const perform = async (act: () => void, change: { index: number | null; moved: boolean } | null) => {
    settling.current = true;
    const before = change && change.index === null ? now.current.moment() : null;
    act();
    const from = now.current;
    await frames(2);
    for (let i = 0; i < 30 && now.current === from; i++) await frames(1);
    if (change) {
      // A tooth picked by hand in the meantime is not of this request's doing.
      const after = { ...now.current.moment(), selected: selected.current };
      if (before) {
        change.index = changesNow.current.length;
        keepChanges([...changesNow.current, { before, after, moved: change.moved }]);
      } else keepChanges(changesNow.current.map((item, i) => (i === change.index ? { ...item, after, moved: item.moved || change.moved } : item)));
    }
    settling.current = false;
    noticed();
  };

  const carry = (steps: readonly Step[]) => {
    for (const step of steps) {
      const { put, look, turnTo, wide } = now.current;
      if (step.step === "look") {
        const select = !proposalNow.current && !steps.some((other) => other.step === "propose");
        if (select && step.teeth.length === 1) selected.current = step.teeth[0];
        look(step.teeth, select);
      } else if (step.step === "select") {
        selected.current = step.fdi;
        put({ selected: step.fdi, ...(wide ? {} : { tool: null }) });
      }
      else if (step.step === "view") turnTo(step.view);
      else if (step.step === "hidden") put({ hidden: step.hidden });
      else if (step.step === "layers") put({ layers: { ...now.current.moment().layers, ...step.layers } });
      else if (step.step === "bite") put({ bite: step.bite });
      else if (step.step === "open") now.current.open(step.tool);
    }
  };

  // Until the evidence is in and current; false if the request has ended or it
  // never came.
  const until = async (evidence: Evidence, live: () => boolean) => {
    now.current.ask(evidence);
    const began = performance.now();
    await frames(2);
    while (live()) {
      if (hasEvidence(evidence, now.current.scene)) return true;
      if (performance.now() - began > PATIENCE_MS) return false;
      if (performance.now() - began > 160) setBubble((shown) => (shown?.kind === "wait" ? shown : { kind: "wait" }));
      await frames(1);
    }
    return false;
  };

  const takeBack = async (list: readonly Change[]) => {
    const { put, left } = takenBack([...list].reverse(), now.current.moment());
    keepChanges(changesNow.current.slice(0, changesNow.current.length - list.length));
    await perform(() => {
      if (put.selected !== undefined) selected.current = put.selected;
      now.current.put(put);
    }, null);
    return left;
  };
  // The previous view, and nothing but the view: what is applied, hidden or
  // selected stays. Led there by hand since, it goes back as the viewer's Back does.
  const viewBack = async (): Promise<Answer> => {
    const found = viewBefore(changesNow.current, now.current.moment());
    if (now.current.away && !found?.closeUp) await perform(() => now.current.back(), null);
    else if (found) {
      // A change that only moved the camera is over; those of an open preview keep their place.
      const open = proposalNow.current, from = open?.from ?? found.changes.length;
      const kept = found.changes.filter((change, i) => i >= from || !spent(change));
      if (open) keepProposal({ ...open, from: from - (found.changes.length - kept.length) });
      keepChanges(kept);
      await perform(() => now.current.put(found.put), null);
    } else return { text: "There is no earlier view to go back to." };
    return { text: "" };
  };
  const withdraw = () => {
    keepProposal(null);
    now.current.propose(null);
    now.current.ask(null);
  };
  const decline = async () => {
    const { from } = proposalNow.current!;
    withdraw();
    return takeBack(changesNow.current.slice(from));
  };
  const approve = async (): Promise<Answer> => {
    const { items, base, from } = proposalNow.current!;
    const here = now.current.scene;
    // Only over what it was previewed on. What has changed since is the clinician's.
    if (now.current.edits !== base.edits || here.chains !== base.chains || here.springs !== base.springs || here.elastics !== base.elastics || here.selected !== selected.current) {
      withdraw();
      return { text: "Preview withdrawn: the model has changed since. Nothing was applied." };
    }
    const found = standing(items, here);
    if (!found.ready) return { text: found.text, tone: found.tone };
    const next = withAppliances(items, here);
    await perform(() => {
      now.current.apply(next);
      withdraw();
    }, { index: from, moved: false });
    // Everything since it was asked for is one change to undo. The first of them holds
    // how the viewer stands now that it is applied, whatever was asked in between.
    const since = changesNow.current.slice(from);
    keepChanges([...changesNow.current.slice(0, from), { before: since[0].before, after: since[0].after, moved: since.some(({ moved }) => moved) }]);
    return { text: `${items.map(applianceName).join(" and ")} applied.`, offers: [{ label: "Undo", operation: { op: "undo", all: false } }] };
  };
  const keptText = (left: readonly string[]) => (left.length ? `Put back, except what you changed since: ${left.join(", ")}.` : "");

  const finish = (answers: readonly Answer[], done: readonly Operation[], quiet: string) => {
    const said = answers.filter((answer) => answer.text);
    if (!proposalNow.current) now.current.ask(null);
    if (!said.length) {
      setBubble(null);
      setSpoken(quiet);
      return;
    }
    const last = said[said.length - 1];
    const answer: Answer = {
      ...last, text: said.map((item) => item.text).join(" "),
      tone: said.some(({ tone }) => tone === "blocked") ? "blocked" : said.some(({ tone }) => tone) ? "review" : undefined,
      at: [...said].reverse().find((item) => item.at?.length)?.at,
      offers: said.flatMap((item) => item.offers ?? []).filter((offer, i, all) => all.findIndex(({ label }) => label === offer.label) === i).slice(-4),
    };
    setBubble({ kind: "say", answer, basis: said.some(({ evidence }) => evidence) ? now.current.changed : null, again: done.filter(({ op }) => op === "explain" || op === "findings") });
    setSpoken(answer.text);
  };

  const carryOut = async (operations: readonly Operation[]) => {
    const id = ++run.current;
    const live = () => run.current === id;
    setTips(false);
    if (now.current.openTool && !now.current.wide && !operations.every(({ op }) => op === "open")) now.current.open(null);
    const bar = foreseen(operations, now.current.scene);
    if (bar) { finish([bar], [], ""); return; }
    const change = { index: null as number | null, moved: false };
    doing.current = change;
    const answers: Answer[] = [];
    let quiet = "";
    for (const operation of operations) {
      if (operation.op === "close") { shut(); return; }
      if (operation.op === "approve") {
        answers.push(proposalNow.current ? await approve() : { text: "There is no preview to approve." });
        continue;
      }
      if (operation.op === "back") {
        answers.push(await viewBack());
        change.index = null;
        quiet = "Previous view.";
        if (!live()) return;
        continue;
      }
      // "Go back" may mean no more than the view. What was approved is taken back by Undo.
      if (operation.op === "undo" && operation.loose && !proposalNow.current && changesNow.current.length && reassigned(changesNow.current[changesNow.current.length - 1])) {
        answers.push({ text: "That would also take back what you approved. Press Undo if you want that.", offers: [{ label: "Undo", operation: { op: "undo", all: false } }] });
        continue;
      }
      if (operation.op === "decline" || operation.op === "undo") {
        if (proposalNow.current) {
          answers.push({ text: keptText(await decline()) });
          quiet = "Preview declined. Everything is as it was.";
        } else if (operation.op === "undo" && changesNow.current.length) {
          answers.push({ text: keptText(await takeBack(operation.all ? changesNow.current : changesNow.current.slice(-1))) });
          quiet = "Put back.";
        } else if (operation.op === "decline") quiet = "Nothing was changed.";
        else answers.push({ text: "There is nothing of mine to put back." });
        if (!live()) return;
        continue;
      }
      // A new preview takes the place of one still open, from where that began.
      if (operation.op === "preview" && proposalNow.current) {
        await decline();
        if (!live()) return;
      }
      let next = () => decide(operation, now.current.scene, talk.current.topic);
      let outcome: Outcome = next();
      while (true) {
        if ("wait" in outcome) {
          if (!await until(outcome.wait, live)) {
            if (live()) finish([{ text: "The checks have not finished, so there is no answer yet." }], [], "");
            return;
          }
        } else {
          const { steps, answer, then } = outcome;
          const proposed = steps.find((step) => step.step === "propose");
          if (steps.length) {
            const moved = steps.some(({ step }) => step === "look" || step === "view");
            change.moved ||= moved;
            // The last answer was about the bite being left: this request changed it, not the clinician.
            if (then && steps.some(({ step }) => step === "bite")) setBubble((shown) => (shown?.kind === "say" ? { kind: "wait", at: shown.answer.at } : shown));
            await perform(() => {
              if (proposed) {
                const { chains, springs, elastics } = now.current.scene;
                keepProposal({ items: proposed.appliances, base: { chains, springs, elastics, edits: now.current.edits }, from: change.index ?? changesNow.current.length });
                now.current.ask(evidenceFor(proposed.appliances, now.current.scene.bracketed));
                now.current.propose(withAppliances(proposed.appliances, now.current.scene));
              }
              carry(steps);
            }, change);
            if (!live()) {
              if (cancelled.current === id) await takeBack(changesNow.current.slice(change.index!));
              return;
            }
          }
          if (!then) {
            answers.push(answer);
            if (operation.op === "focus") quiet = `Tooth ${operation.teeth.join(" and ")} in view.`;
            else if (operation.op === "select") quiet = `Tooth ${operation.fdi} selected.`;
            else if (operation.op === "view") quiet = `${now.current.scene.view} view.`;
            else if (proposed) quiet = "Preview shown. It is awaiting approval.";
            break;
          }
          next = () => then(now.current.scene);
        }
        outcome = next();
      }
    }
    if (live()) finish(answers, operations, quiet);
  };

  // Ends what is still being checked and puts back what it had changed so far.
  const cancel = () => {
    const index = doing.current?.index;
    cancelled.current = run.current++;
    if (index !== null && index !== undefined && !settling.current) void takeBack(changesNow.current.slice(index));
    setBubble(null);
    setSpoken("Cancelled.");
    if (!proposalNow.current) now.current.ask(null);
  };

  // -------------------------------------------------------------------------
  // The conversation

  const respond = (reading: Reading) => {
    const before = talk.current.topic;
    const { teeth, topic, hidden, question, last, spoken: about } = remember(settingNow(), reading);
    talk.current = { teeth, topic, hidden, question, last, spoken: about };
    if (reading.refusal) {
      setTips(false);
      finish([declined(reading.refusal, now.current.scene)], [], "");
      return false;
    }
    if (reading.question) {
      run.current++;
      setTips(false);
      setBubble({ kind: "ask", question: reading.question });
      setSpoken(reading.question.ask);
      return true;
    }
    if (!reading.operations.length) {
      finish([{ text: "Left as it is." }], [], "");
      return true;
    }
    // Comparing the bites is about the tooth named with it, or whatever was asked about before.
    if (reading.operations.some(({ op }) => op === "compare")) {
      const named = reading.operations.find((operation) => operation.op === "focus");
      talk.current.topic = named?.op === "focus" && named.teeth.length === 1 ? { kind: "tooth", fdi: named.teeth[0] } : before;
    }
    void carryOut(reading.operations);
    return true;
  };
  const submit = () => {
    const said = text.trim();
    if (!said) return;
    // What was not understood stays, to be put another way.
    if (respond(read(said, settingNow()))) setText("");
    else inputRef.current?.select();
    if (window.matchMedia("(pointer: coarse)").matches) inputRef.current?.blur();
  };
  const press = (operation: Operation) => {
    respond({ operations: [operation], kept: [], question: null, refusal: null, last: null });
    refocus();
  };
  // A pressed button may be gone with its answer: the keyboard goes back to the
  // line. By touch that would only bring up a keyboard over the model.
  const refocus = () => {
    if (!window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus({ preventScroll: true });
  };
  const shut = () => {
    if (bubble?.kind === "wait") cancel();
    run.current++;
    if (proposalNow.current) void decline();
    else now.current.ask(null);
    setBubble(null);
    setTips(false);
    setOpen(false);
    talk.current = NOTHING_SAID;
    if (!rootRef.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
    requestAnimationFrame(() => askRef.current?.focus({ preventScroll: true }));
  };
  const dismiss = () => {
    run.current++;
    talk.current = { ...talk.current, question: null };
    setBubble(null);
    if (!proposalNow.current) now.current.ask(null);
    refocus();
  };
  const start = () => {
    if (!now.current.wide && now.current.openTool) now.current.open(null);
    setOpen(true);
    setTips(true);
    setSpoken("");
  };
  useEffect(() => { if (open) inputRef.current?.focus({ preventScroll: true }); }, [open]);

  desk.escape.current = () => {
    if (!open) return false;
    if (bubble?.kind === "wait") cancel();
    else if (proposal) press({ op: "decline" });
    else if (bubble) dismiss();
    else shut();
    return true;
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest?.("input, select, textarea")) return;
      event.preventDefault();
      if (inputRef.current) inputRef.current.focus();
      else start();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // The case, or its appliances, are being loaded again: nothing said about
      // the last one may still arrive.
      run.current = -1;
      now.current.escape.current = null;
      now.current.eyes.current = null;
      now.current.propose(null);
      now.current.ask(null);
    };
  }, []);

  // What the clinician does by hand comes first: it ends what was being checked
  // or previewed for things as they were.
  const overtaken = (why: string) => {
    if (proposalNow.current) {
      withdraw();
      const answer = { text: `Preview withdrawn: ${why}.` };
      setBubble({ kind: "say", answer, basis: null, again: [] });
      setSpoken(answer.text);
    } else {
      setBubble((shown) => (shown?.kind === "wait" ? null : shown));
      now.current.ask(null);
    }
    run.current++;
  };
  // Looked at on every change, and once more when a change of the assistant's own has settled.
  const noticed = () => {
    const { scene: here, edits } = now.current;
    if (here.selected !== selected.current) {
      selected.current = here.selected;
      talk.current = { ...talk.current, question: null, ...(here.selected ? { teeth: [here.selected], topic: { kind: "tooth", fdi: here.selected } as const } : {}) };
      setBubble((shown) => (shown?.kind === "ask" ? null : shown));
      overtaken("another tooth was selected");
      return;
    }
    const base = proposalNow.current?.base;
    if (!base) return;
    if (edits !== base.edits) overtaken("a tooth was moved");
    else if (here.chains !== base.chains || here.springs !== base.springs || here.elastics !== base.elastics) overtaken("the applied appliances changed");
  };
  useEffect(() => { if (!settling.current) noticed(); }, [scene.selected, desk.edits, scene.chains, scene.springs, scene.elastics]);
  // On a narrow window the settings and the answer do not share the model.
  useEffect(() => {
    if (desk.openTool && !desk.wide && open && !settling.current && !proposalNow.current) shut();
  }, [desk.openTool, desk.wide]);

  // -------------------------------------------------------------------------
  // What is on show

  const offered = proposal && standing(proposal.items, scene);
  const stale = bubble?.kind === "say" && bubble.basis && bubble.basis !== desk.changed && !settling.current;
  const answer: Answer | null = bubble?.kind === "ask" ? { text: bubble.question.ask }
    : bubble?.kind === "wait" ? { text: "Checking…", at: bubble.at }
    : bubble?.kind === "say" ? (stale ? { text: "The model has changed since this was answered." } : bubble.answer) : null;
  const at = offered ? (answer?.at?.length ? answer.at : offered.at) : answer?.at ?? [];
  const shown = open && Boolean(answer || offered);
  const tone = answer?.tone ?? offered?.tone;

  // The answer stands still while the camera moves, with its line to the crown,
  // and finds its place once the camera has come to rest.
  const spot = useRef<Spot | null>(null);
  const seen = useRef({ pose: "", since: 0, placed: "" });
  const crowns = useRef<{ model: Group; list: Array<{ fdi: string; mesh: Mesh }> } | null>(null);
  if (!shown) spot.current = null;
  desk.eyes.current = shown ? (camera, width, height) => {
    const box = bubbleRef.current, line = lineRef.current, root = rootRef.current;
    if (!box || !line || !root) return;
    const { model } = now.current;
    if (crowns.current?.model !== model) {
      const list: Array<{ fdi: string; mesh: Mesh }> = [];
      model.traverse((object) => {
        const fdi = object instanceof Mesh ? fdiForToothId(String(object.userData.structureId || object.name || "")) : null;
        if (fdi) list.push({ fdi, mesh: object as Mesh });
      });
      crowns.current = { model, list };
    }
    const focal = height / 2 / Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360);
    const view = new Vector3();
    const disc = (mesh: Mesh): Disc | null => {
      if (!mesh.visible) return null;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const ball = new Sphere().copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      view.copy(ball.center).applyMatrix4(camera.matrixWorldInverse);
      if (view.z > -1e-3) return null;
      const point = ball.center.project(camera);
      return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, r: (ball.radius * 0.72 * focal) / -view.z };
    };
    const subject = crowns.current.list.flatMap(({ fdi, mesh }) => (at.includes(fdi) ? disc(mesh) ?? [] : []))
      .filter(({ x, y }) => x > 0 && y > 0 && x < width && y < height);
    const size = { width: box.offsetWidth, height: box.offsetHeight };
    const docked = width < DOCKED;
    const time = performance.now();
    const pose = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements].map((value) => value.toFixed(3)).join();
    if (pose !== seen.current.pose) Object.assign(seen.current, { pose, since: time });
    const asked = `${pose}|${at.join()}|${size.width}x${size.height}|${width}x${height}|${now.current.openTool}`;
    if (!spot.current || (asked !== seen.current.placed && time - seen.current.since > RESTED_MS)) {
      if (docked) spot.current = { x: 8, y: height - size.height - 8 };
      else {
        const origin = root.getBoundingClientRect();
        const within = (element: Element | null | undefined): Area | null => {
          if (!element) return null;
          const { left, top, right, bottom } = element.getBoundingClientRect();
          return { left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top };
        };
        const panel = within(root.closest(".clinical-viewer")?.querySelector('[role="dialog"]:not([data-leaving])'));
        spot.current = placeBubble({
          ...size, areas: freeAreas({ left: 0, top: 40, right: width, bottom: height }, panel),
          avoid: [inputRef.current?.form, ...(root.parentElement?.querySelectorAll(".clinical-viewer__focusbar, .clinical-viewer__tag:not([hidden]) rect") ?? [])]
            .flatMap((element) => within(element) ?? []),
          subject, crowns: crowns.current.list.flatMap(({ mesh }) => disc(mesh) ?? []),
          home: { x: (panel ? Math.min(panel.left, width) : width) - size.width / 2, y: 60 }, last: spot.current,
        });
      }
      // Until the camera rests this is only a first place.
      if (time - seen.current.since > RESTED_MS) seen.current.placed = asked;
      box.style.translate = `${Math.round(spot.current.x)}px ${Math.round(spot.current.y)}px`;
      box.dataset.placed = box.dataset.placed === undefined ? "" : "again"; // it glides only from a place it had
    }
    const { x, y } = spot.current;
    const nearest = subject.length ? subject.reduce((a, b) => (Math.hypot(a.x - x - size.width / 2, a.y - y - size.height / 2) <= Math.hypot(b.x - x - size.width / 2, b.y - y - size.height / 2) ? a : b)) : null;
    // Along the lower edge it is no longer beside the crown, and a line would only cross the model.
    const path = !docked && nearest && leader({ left: x, top: y, right: x + size.width, bottom: y + size.height }, nearest);
    line.toggleAttribute("hidden", !path);
    if (path) {
      line.querySelector("path")!.setAttribute("d", `M${path.from.x} ${path.from.y}L${path.to.x} ${path.to.y}`);
      line.querySelector("circle")!.setAttribute("transform", `translate(${path.to.x} ${path.to.y})`);
    }
  } : null;

  const chips = bubble?.kind === "ask" ? bubble.question.choices.map((choice) => ({ label: choice.label, press: () => { respond(choose(choice, settingNow())); refocus(); } }))
    : bubble?.kind === "wait" ? [{ label: "Cancel", press: () => { cancel(); refocus(); } }]
    : bubble?.kind === "say" ? (stale ? (bubble.again.length ? [{ label: "Check again", press: () => { void carryOut(bubble.again); refocus(); } }] : [])
      : (bubble.answer.offers ?? []).map((offer) => ({ label: offer.label, press: () => press(offer.operation) }))) : [];
  const tipped: Offer[] = open && tips && !shown && !text ? suggestions(scene, { undo: changes.length > 0, away: desk.away }) : [];

  return (
    <div className={`viewer-assistant${open ? " is-open" : ""}`} ref={rootRef} data-beside={desk.openTool ? "" : undefined}>
      {!open ? (
        <button type="button" className="viewer-assistant__ask" ref={askRef} onClick={start} aria-keyshortcuts="/">
          <ViewerIcon name="ask" />Ask
        </button>
      ) : (
        <form className="viewer-assistant__entry" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <ViewerIcon name="ask" />
          <input ref={inputRef} type="text" value={text} maxLength={200} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go"
            aria-label="Ask the viewer" placeholder="Focus 13, compare bites…"
            onChange={(event) => setText(event.target.value)}
            onPointerDown={() => { if (!shown) setTips(true); }} />
          <button type="button" className="viewer-assistant__close" aria-label="Close the assistant" onClick={shut}><ViewerIcon name="close" /></button>
          {tipped.length > 0 && (
            <div className="viewer-assistant__tips" role="group" aria-label="Available now">
              {tipped.map((offer) => <button type="button" key={offer.label} onClick={() => press(offer.operation)}>{offer.label}</button>)}
            </div>
          )}
        </form>
      )}
      {shown && (
        <>
          <svg className={`viewer-assistant__line${tone ? ` is-${tone}` : ""}`} ref={lineRef} aria-hidden="true"><path /><circle r={3} /></svg>
          <div className={`viewer-assistant__bubble${tone ? ` is-${tone}` : ""}`} ref={bubbleRef} role="group" aria-label={offered ? "Appliance preview" : "Answer"}>
            {answer && (
              <>
                <p>{answer.text}</p>
                {!offered && (
                  <button type="button" className="viewer-assistant__dismiss" aria-label="Dismiss" onClick={bubble?.kind === "wait" ? cancel : dismiss}><ViewerIcon name="close" /></button>
                )}
                {chips.length > 0 && <div className="viewer-assistant__chips">{chips.map((chip) => <button type="button" key={chip.label} onClick={chip.press}>{chip.label}</button>)}</div>}
              </>
            )}
            {offered && (
              <div className="viewer-assistant__preview">
                <p><span>Preview, not applied</span><strong>{offered.name}</strong></p>
                <p role="status">{offered.text}</p>
                <div className="viewer-assistant__chips">
                  <button type="button" className="is-main" disabled={!offered.ready} onClick={() => press({ op: "approve" })}>Approve</button>
                  <button type="button" onClick={() => press({ op: "decline" })}>Decline</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
      <span className="clinical-viewer__sr-only" role="status">{spoken}</span>
    </div>
  );
}

// A preview as it stands: only what is on show can be approved.
function standing(items: readonly Appliance[], scene: Scene) {
  const found = describeProposal(items, scene, scene);
  const away = items.map((item) => outOfView(scene.shown, item.kind === "elastic" ? { side: item.side, part: "elastics" }
    : { arch: item.arch, part: item.kind, wire: item.kind === "spring" })).find((reason) => reason);
  return away ? { ...found, ready: false, text: `Out of view: ${away}. ${found.text}` } : found;
}
