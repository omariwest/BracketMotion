// V1-05: what a typed operation comes to in the scene as it stands. Every answer
// is read from the viewer's own checks and every change is one its own controls
// can make. Nothing here draws, stores or sends, and nothing is changed here:
// ViewerAssistant.tsx carries out the steps this returns.
import { contactsByTooth, type Bite } from "./biteRaisers";
import {
  coilSpringCheck, coilSpringFitKey, coilSpringPairLabel, chainSpringConflict, setCoilSpring, type CoilSpringAssignments,
} from "./coilSprings";
import {
  ELASTIC_CLASS_LABEL, ELASTIC_SIDES, elasticAvailability, elasticFitKey, setInterarchElastic,
  INTERARCH_ELASTIC_ENDS, type ElasticFitReport, type InterarchElasticAssignments,
} from "./interarchElastics";
import { DEFAULT_O_TIE_COLOUR, O_TIE_COLOURS } from "./oTies";
import { chainIntervalKey, chainIntervals, powerChainRange, samePowerChain, setPowerChain, type PowerChainAssignments } from "./powerChains";
import { PART_NAME, archOf, spanLabel, type Appliance, type Arch, type Operation, type Part, type PartAt, type Refusal, type Side, type Topic, type ViewName } from "./assistantLanguage";
import { overlapping, toothFindings, type ChoiceFinding, type ViewerFindings } from "./viewerFindings";
import { canApply, hiddenAt, outOfView, spanAvailability, type Availability, type HiddenPart, type SpanReport, type ViewerShown } from "./viewerStatus";
import type { ViewerTool } from "./ViewerPopover";

export type Layer = "gingiva" | "brackets" | "archwire";
export type Choices = { chains: PowerChainAssignments; springs: CoilSpringAssignments; elastics: InterarchElasticAssignments };

// The viewer as it stands: what it shows, what is applied, what was found.
export type Scene = Choices & {
  teeth: readonly string[]; // present
  bracketed: readonly string[];
  selected: string | null;
  view: ViewName;
  shown: ViewerShown;
  gums: "shown" | "hidden" | "none"; // "none": the case came without
  gumsHeld: readonly Arch[]; // hidden by the viewer, because a tooth there was moved
  tied: Record<Arch, boolean>; // arches with ligatures
  bite: Bite;
  resting: Bite | null;
  report: ViewerFindings | null;
  spanFit: SpanReport;
  elasticFit: ElasticFitReport;
  held: readonly ChoiceFinding[];
  failed: boolean; // the appliances did not load
  current: boolean; // the scene has looked at things as they are now
  moving: boolean; // a tooth movement is being previewed
};

export type Span = { key: string; kind: "chain" | "spring"; arch: Arch; start: string; end: string };
// What an answer rests on. It waits until all of it is there and current.
export type Evidence = { report?: true; neighbours?: true; spans?: readonly Span[]; elastics?: ReadonlyArray<{ side: Side; elastic: "class2" | "class3" }> };

export type Step =
  | { step: "look"; teeth: readonly string[] }
  | { step: "select"; fdi: string }
  | { step: "view"; view: ViewName | null }
  | { step: "hidden"; hidden: readonly HiddenPart[] }
  | { step: "layers"; layers: Partial<Record<Layer, boolean>> }
  | { step: "bite"; bite: Bite }
  | { step: "open"; tool: ViewerTool }
  | { step: "propose"; appliances: readonly Appliance[] };

export type Offer = { label: string; operation: Operation };
export type Answer = {
  text: string;
  tone?: "blocked" | "review"; // as the viewer marks them
  at?: readonly string[]; // the teeth it is about
  offers?: readonly Offer[];
  evidence?: true; // it holds for the model as it stands
};
export type Outcome =
  | { wait: Evidence }
  // `then` reads the answer from the scene the steps lead to.
  | { steps: readonly Step[]; answer: Answer; then?: (after: Scene) => Outcome };

const say = (text: string, more: Omit<Answer, "text"> = {}, steps: readonly Step[] = []): Outcome => ({ steps, answer: { text, ...more } });
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const listed = (items: readonly string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
const BITE_NAME: Record<Bite, string> = { original: "the original bite", raised: "the raised bite" };
const otherBite = (bite: Bite): Bite => (bite === "raised" ? "original" : "raised");

// ---------------------------------------------------------------------------
// Evidence

export const spansOf = (item: Appliance, bracketed: readonly string[]): Span[] => {
  if (item.kind === "spring") return [{ key: coilSpringFitKey(item.arch, item), kind: "spring", arch: item.arch, start: item.start, end: item.end }];
  if (item.kind !== "chain") return [];
  const range = powerChainRange(item.arch, item.start, item.end, bracketed);
  return range.ok ? chainIntervals(range.teeth).map(({ start, end }) => ({ key: chainIntervalKey(item.arch, start, end), kind: "chain", arch: item.arch, start, end })) : [];
};
export const evidenceFor = (items: readonly Appliance[], bracketed: readonly string[]): Evidence => ({
  spans: items.flatMap((item) => spansOf(item, bracketed)),
  elastics: items.flatMap((item) => (item.kind === "elastic" ? [{ side: item.side, elastic: item.elastic }] : [])),
});

export function hasEvidence({ report, neighbours, spans = [], elastics = [] }: Evidence, scene: Scene): boolean {
  if (!scene.current || scene.resting !== scene.bite) return false;
  if ((report || neighbours) && !scene.report) return false;
  if (neighbours && !scene.report?.neighbours) return false;
  if (spans.some(({ key }) => !scene.spanFit[key] || scene.spanFit[key].checking)) return false;
  return elastics.every(({ side, elastic }) => {
    const found = scene.elasticFit[elasticFitKey(side, elastic)];
    const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
    return !scene.teeth.includes(canine) || !scene.teeth.includes(molar) || Boolean(found && !found.checking && !found.naming);
  });
}
const needs = (evidence: Evidence, scene: Scene): Outcome | null => (hasEvidence(evidence, scene) ? null : { wait: evidence });

// Whether one appliance can be drawn, or null until its checks are in.
export function availabilityOf(item: Appliance, scene: Scene): Availability | null {
  if (item.kind === "elastic") return elasticAvailability(item.side, item.elastic, scene.teeth, scene.elasticFit[elasticFitKey(item.side, item.elastic)]);
  const spans = spansOf(item, scene.bracketed);
  return spans.length ? spanAvailability(item.kind, spans.map(({ key }) => scene.spanFit[key]), scene.bite) : null;
}

// What rules it out before any geometry is looked at, in its own control's words.
function ruledOut(item: Appliance, bracketed: readonly string[], { chains, springs }: Choices): string | null {
  if (item.kind === "chain") {
    const range = powerChainRange(item.arch, item.start, item.end, bracketed);
    if (!range.ok) return range.message;
    return chainSpringConflict(item.arch, { start: range.start, end: range.end, colour: DEFAULT_O_TIE_COLOUR }, springs);
  }
  if (item.kind === "spring") {
    const check = coilSpringCheck(item.arch, item.start, item.end, bracketed, chains);
    return check.ok ? null : check.message;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Names

export const applianceName = (item: Appliance) => (item.kind === "elastic" ? `${ELASTIC_CLASS_LABEL[item.elastic]} elastic ${spanLabel(item)}`
  : item.kind === "spring" ? `Coil spring ${coilSpringPairLabel(item)}` : `Power chain ${spanLabel(item)}`);
const partName = ({ part, arch, side }: PartAt) => [arch ?? side, PART_NAME[part]].filter(Boolean).join(" ");
const plural = (part: Part) => part !== "chain" && part !== "spring";
const endsOf = (item: Appliance): string[] => (item.kind === "elastic" ? Object.values(INTERARCH_ELASTIC_ENDS[item.side][item.elastic]) : [item.start, item.end]);

export function appliedAt(at: PartAt, { chains, springs, elastics }: Choices): Appliance[] {
  const arches = at.arch ? [at.arch] : (["upper", "lower"] as const);
  if (at.part === "chain") return arches.flatMap((arch) => (chains[arch] ? [{ kind: "chain", arch, ...chains[arch] } as const] : []));
  if (at.part === "spring") return arches.flatMap((arch) => (springs[arch] ? [{ kind: "spring", arch, ...springs[arch] } as const] : []));
  if (at.part === "elastics") {
    return (at.side ? [at.side] : ELASTIC_SIDES).flatMap((side) => (elastics[side] ? [{ kind: "elastic", side, elastic: elastics[side]! } as const] : []));
  }
  return [];
}
const isApplied = (item: Appliance, { chains, springs, elastics }: Choices) => (item.kind === "elastic" ? elastics[item.side] === item.elastic
  : item.kind === "spring" ? springs[item.arch]?.start === item.start && springs[item.arch]?.end === item.end
  : chains[item.arch]?.start === item.start && chains[item.arch]?.end === item.end);

// The applied choices with some put in place; what was there is given back by
// the same functions the settings use.
export function withAppliances(items: readonly Appliance[], now: Choices): Choices {
  return items.reduce<Choices>((all, item) => (item.kind === "elastic" ? { ...all, elastics: setInterarchElastic(all.elastics, item.side, item.elastic) }
    : item.kind === "spring" ? { ...all, springs: setCoilSpring(all.springs, item.arch, item) }
    : { ...all, chains: setPowerChain(all.chains, item.arch, { start: item.start, end: item.end, colour: item.colour ?? all.chains[item.arch]?.colour ?? DEFAULT_O_TIE_COLOUR }) }),
  { chains: now.chains, springs: now.springs, elastics: now.elastics });
}

// ---------------------------------------------------------------------------
// Answers

const COMPARE: Offer = { label: "Compare bites", operation: { op: "compare" } };
const BACK: Offer = { label: "Put it back", operation: { op: "undo", all: false } };
const findingsNow = (scene: Scene) => (scene.bite === "raised" && scene.report && "findings" in scene.report.raised ? scene.report.raised.findings : scene.report!.original);
const NOT_LOADED = (scene: Scene) => `The brackets and wires ${scene.failed ? "did not load" : "have not loaded yet"}, so this has not been checked.`;

// Whether something can be drawn and why, at the site of what was found.
function explainAppliance(item: Appliance, scene: Scene): Outcome {
  const name = item.kind === "elastic" ? `Elastic ${spanLabel(item)}` : applianceName(item);
  const applied = isApplied(item, scene);
  const out = applied ? null : ruledOut(item, scene.bracketed, scene);
  if (out) return say(out, { tone: "blocked", at: endsOf(item) });
  if (!scene.shown.loaded) return say(NOT_LOADED(scene));
  const waiting = needs(evidenceFor([item], scene.bracketed), scene);
  if (waiting) return waiting;
  const found = availabilityOf(item, scene);
  if (!found) return say(`${name} has not been checked, so there is nothing to say about it yet.`);
  const kept = applied ? " It is kept, not shown." : "";
  const look = (teeth: readonly string[]): Step[] => (teeth.length ? [{ step: "look", teeth }] : []);
  if (found.state === "unavailable") {
    return say(`${name} is blocked in ${BITE_NAME[scene.bite]}. ${found.reason}${kept}`,
      { tone: "blocked", at: found.teeth, offers: item.kind === "elastic" || found.compare ? [COMPARE] : [], evidence: true }, look(found.teeth));
  }
  const preview: Offer[] = applied ? [] : [{ label: `Preview ${spanLabel(item)}`, operation: { op: "preview", appliances: [item] } }];
  if (found.state === "review") {
    return say(`${name} can be drawn, with something to look at first. ${found.reason}`,
      { tone: "review", at: found.teeth, offers: [...preview, ...(found.compare ? [COMPARE] : [])], evidence: true }, look(found.teeth));
  }
  const away = applied && outOfView(scene.shown, item.kind === "elastic" ? { side: item.side, part: "elastics" } : { arch: item.arch, part: item.kind, wire: item.kind === "spring" });
  if (away) return say(`${name} is applied. It is out of view: ${away}.`, { at: endsOf(item), evidence: true });
  return say(`Nothing stands in the way of ${name[0].toLowerCase()}${name.slice(1)} in ${BITE_NAME[scene.bite]}.${found.reason ? ` ${found.reason}` : ""}${applied ? " It is shown." : ""}`,
    { at: endsOf(item), offers: preview, evidence: true });
}

function explainTooth(fdi: string, scene: Scene): Outcome {
  if (!scene.teeth.includes(fdi)) return say(`Tooth ${fdi} is absent here.`);
  if (!scene.shown.loaded) return say(NOT_LOADED(scene));
  const waiting = needs({ neighbours: true }, scene);
  if (waiting) return waiting;
  const found = toothFindings(fdi, scene.report!, scene.bite);
  const blocking = scene.held.filter(({ found: { teeth } }) => teeth.includes(fdi)).map(({ name, found: { state } }) => `${name} is ${state === "unavailable" ? "blocked" : "to be looked at"} here`);
  const all = [...found, ...blocking];
  const steps: Step[] = scene.selected === fdi ? [] : [{ step: "look", teeth: [fdi] }];
  if (!all.length) return say(`Nothing was found at ${fdi} in ${BITE_NAME[scene.bite]}.`, { at: [fdi], evidence: true }, steps);
  const across = found.some((item) => /opposing/i.test(item));
  return say(`${fdi}, ${BITE_NAME[scene.bite]}: ${all.slice(0, 3).map((item) => item[0].toLowerCase() + item.slice(1)).join("; ")}${all.length > 3 ? `; and ${all.length - 3} more` : ""}.`,
    { tone: "review", at: [fdi], offers: [...(across ? [COMPARE] : []), ...(all.length > 3 ? [{ label: "Open findings", operation: { op: "open", tool: "bite" } } as const] : [])], evidence: true }, steps);
}

function explainPart(at: PartAt, scene: Scene): Outcome {
  if (at.part === "gingiva") {
    if (scene.gums === "none") return say("The gums of this case are not available.");
    if (scene.gums === "hidden") return say("The gums are hidden.", { offers: [{ label: "Show gums", operation: { op: "visible", parts: [{ part: "gingiva" }], on: true } }] });
    return say(scene.gumsHeld.length ? `The ${listed(scene.gumsHeld)} gums are hidden because a tooth there was moved: they fit the original positions only.` : "The gums are shown, at the original tooth positions.");
  }
  if (at.part === "brackets" || at.part === "archwire") {
    if (!scene.shown.loaded) return say(NOT_LOADED(scene));
    const waiting = needs({ report: true }, scene);
    if (waiting) return waiting;
    const found = findingsNow(scene);
    if (at.part === "archwire") {
      const through = found.sameArch.filter(({ against }) => !at.arch || archOf(against) === at.arch);
      if (!through.length) return say("The wires run clear of the crowns of their own arch.", { evidence: true });
      return say(`Wire ${through[0].span} runs through the crown of ${through[0].against}, in its own arch. Opening the bite does not change this.`,
        { tone: "blocked", at: [through[0].against], evidence: true }, [{ step: "look", teeth: [through[0].against] }]);
    }
    return listFindings(scene);
  }
  if (at.part === "ligatures") return say(scene.tied.upper || scene.tied.lower ? "The ligatures follow each bracket. A power chain covers those along its span." : "No ligatures are applied.");
  const applied = appliedAt(at, scene);
  if (!applied.length) return say(`No ${partName(at)} ${plural(at.part) ? "are" : "is"} applied.`);
  return explainAppliance(applied.find((item) => availabilityOf(item, scene)?.state === "unavailable") ?? applied[0], scene);
}

function listFindings(scene: Scene): Outcome {
  if (!scene.shown.loaded) return say(NOT_LOADED(scene));
  const waiting = needs({ neighbours: true }, scene);
  if (waiting) return waiting;
  const found = findingsNow(scene);
  const attachments = contactsByTooth(found.attachments);
  const crowns = overlapping(found.crowns).length + overlapping(scene.report!.neighbours ?? []).length;
  const stopped = scene.held.filter(({ found: { state } }) => state === "unavailable");
  const parts = [
    counted(attachments.length, "attachment conflict"), counted(crowns, "crown overlap"),
    ...(found.sameArch.length ? [`${counted(found.sameArch.length, "wire span")} through a crown`] : []),
  ];
  const teeth = [...new Set([...stopped.flatMap(({ found: { teeth: at } }) => at), ...attachments.map(({ fdi }) => fdi)])].slice(0, 2);
  return say(`In ${BITE_NAME[scene.bite]}: ${listed(parts)}.${stopped.length ? ` Kept, not shown: ${listed(stopped.map(({ name }) => name[0].toLowerCase() + name.slice(1)))}.` : ""}`, {
    ...(attachments.length || stopped.length || crowns ? { tone: "review" as const } : {}), evidence: true,
    offers: [...teeth.map((fdi) => ({ label: `Explain ${fdi}`, operation: { op: "explain", about: { kind: "tooth", fdi } } } as const)),
      ...(attachments.length ? [COMPARE] : []), { label: "Open findings", operation: { op: "open", tool: "bite" } }],
  });
}

const raisedReason = (scene: Scene) => (scene.report && "reason" in scene.report.raised ? scene.report.raised.reason : null);

// The other bite and what changes in it, each kind of finding apart.
function compareBites(scene: Scene, topic: Topic | null): Outcome {
  if (!scene.shown.loaded) return say(NOT_LOADED(scene));
  const about = topic && topic.kind !== "tooth" && topic.kind !== "part" && topic.kind !== "bite" ? topic
    : topic?.kind === "part" ? appliedAt(topic.at, scene)[0] ?? null : null;
  const evidence: Evidence = { report: true, ...(about ? evidenceFor([about], scene.bracketed) : {}) };
  const waiting = needs(evidence, scene);
  if (waiting) return waiting;
  const reason = raisedReason(scene);
  if (reason) return say(`The raised bite cannot be shown: ${reason}.`, { tone: "blocked" });
  const before = about && availabilityOf(about, scene);
  const next = otherBite(scene.bite);
  return {
    steps: [{ step: "bite", bite: next }], answer: { text: "" },
    then: (after) => {
      const still = needs(evidence, after);
      if (still) return still;
      const count = (bite: Bite) => contactsByTooth((bite === "raised" && "findings" in after.report!.raised ? after.report!.raised.findings : after.report!.original).attachments).length;
      const texts = [`Attachment conflicts: ${count("original")} in the original bite, ${count("raised")} raised.`];
      const found = about && availabilityOf(about, after);
      let at = found?.teeth ?? [];
      if (about && found) {
        const name = spanLabel(about);
        if (found.state === "unavailable") texts.push(`${name} ${before?.state === "unavailable" ? "stays blocked in both" : `is blocked in ${BITE_NAME[next]}`}. ${found.reason}`);
        else texts.push(before?.state === "unavailable" ? `${name} has a clear path in ${BITE_NAME[next]}.` : `${name} can be drawn in both.`);
      }
      if (topic?.kind === "tooth") {
        const [here, there] = [next, scene.bite].map((bite) => toothFindings(topic.fdi, after.report!, bite).length);
        texts.push(`At ${topic.fdi}: ${counted(there, "finding")} in ${BITE_NAME[scene.bite]}, ${here} in ${BITE_NAME[next]}.`);
        at = [topic.fdi];
      }
      return say(texts.join(" "), {
        at, evidence: true, ...(found?.state === "unavailable" ? { tone: "blocked" as const } : {}),
        offers: [{ label: next === "raised" ? "Back to original bite" : "Back to raised bite", operation: { op: "undo", all: false } }],
      });
    },
  };
}

function changeBite(raised: boolean, scene: Scene): Outcome {
  const next: Bite = raised ? "raised" : "original";
  if (scene.bite === next) return say(raised ? "The bite is already raised." : "This is the original bite.");
  if (raised && !scene.shown.loaded) return say(NOT_LOADED(scene));
  if (raised && scene.report && raisedReason(scene)) return say(`The raised bite cannot be shown: ${raisedReason(scene)}.`, { tone: "blocked" });
  return {
    steps: [{ step: "bite", bite: next }], answer: { text: "" },
    then: (after) => {
      const waiting = needs({ report: true }, after);
      if (waiting) return waiting;
      if (after.bite !== next) return say(`The raised bite cannot be shown: ${raisedReason(after) ?? "it was not found"}.`, { tone: "blocked" });
      return say(`${raised ? "Bite raised" : "Original bite"}: ${counted(contactsByTooth(findingsNow(after).attachments).length, "attachment conflict")}.`, { offers: [BACK], evidence: true });
    },
  };
}

// ---------------------------------------------------------------------------
// Showing and hiding. It never applies or removes anything.

const HIDEABLE = ["ligatures", "chain", "spring", "elastics"] as const;
type Hideable = (typeof HIDEABLE)[number];
const isLayer = (part: Part): part is Layer => part === "gingiva" || part === "brackets" || part === "archwire";
const placesOf = (at: PartAt, scene: Scene): Array<"upper" | "lower" | "right" | "left"> => {
  if (at.part === "ligatures") return (["upper", "lower"] as const).filter((arch) => scene.tied[arch] && (!at.arch || at.arch === arch));
  return appliedAt(at, scene).map((item) => (item.kind === "elastic" ? item.side : item.arch));
};

function setVisible(parts: readonly PartAt[], on: boolean, every: boolean, scene: Scene): Outcome {
  const layers: Partial<Record<Layer, boolean>> = {};
  const [changed, same, missing, notes]: [string[], string[], string[], string[]] = [[], [], [], []];
  const layerOn = (layer: Layer) => (layer === "gingiva" ? scene.gums === "shown" : layer === "brackets" ? scene.shown.brackets : scene.shown.wire);
  let hidden: HiddenPart[] = [...(scene.shown.hidden ?? [])];
  const offers: Offer[] = [];
  for (const at of parts) {
    const { part } = at;
    if (isLayer(part)) {
      if (part === "gingiva" && scene.gums === "none") { if (!every) missing.push("The gums of this case are not available."); continue; }
      if (at.arch && !every && layerOn(part) !== on) {
        return say(`The ${PART_NAME[part]} of both arches ${on ? "show" : "hide"} together.`,
          { offers: [{ label: `${on ? "Show" : "Hide"} both`, operation: { op: "visible", parts: [{ part }], on } }] });
      }
      (layerOn(part) === on ? same : changed).push(PART_NAME[part]);
      if (layerOn(part) !== on) layers[part] = on;
      continue;
    }
    const places = placesOf(at, scene);
    if (!places.length) {
      if (!every) missing.push(`There ${plural(part) ? "are" : "is"} no ${partName(at)} to ${on ? "show" : "hide"}.`);
      continue;
    }
    const outside = places.filter((place) => hiddenAt(hidden, place).includes(part as Hideable) === on);
    (outside.length ? changed : same).push(partName(at));
    if (outside.length) {
      // Written out by place, so that what is left out stays as it is.
      const all = (part === "elastics" ? ["right", "left"] : ["upper", "lower"]) as Array<"upper" | "lower" | "right" | "left">;
      const off = all.filter((place) => (places.includes(place) ? !on : hiddenAt(hidden, place).includes(part as Hideable)));
      hidden = [...hidden.filter((item) => item.split(":")[0] !== part), ...(off.length === all.length ? [part as HiddenPart] : off.map((place) => `${part}:${place}` as HiddenPart))];
    }
    if (on) {
      const blocked = appliedAt(at, scene).find((item) => availabilityOf(item, scene)?.state === "unavailable");
      if (blocked) {
        notes.push(`${applianceName(blocked)} is kept but cannot be drawn here.`);
        offers.push({ label: `Why not ${spanLabel(blocked)}?`, operation: { op: "explain", about: blocked } });
      } else if (!scene.shown.brackets && !parts.some((item) => item.part === "brackets")) {
        notes.push("The brackets are hidden, so it stays out of view.");
        offers.push({ label: "Show brackets", operation: { op: "visible", parts: [{ part: "brackets" }], on: true } });
      }
    }
  }
  if (!changed.length) {
    const text = [...missing, ...(same.length && !every ? [`${capital(listed(same))} already ${on ? "shown" : "hidden"}.`] : []), ...notes].join(" ");
    return say(text || (on ? "Everything is shown." : "There is nothing else to hide."), { offers });
  }
  const steps: Step[] = [
    ...(Object.keys(layers).length ? [{ step: "layers", layers } as const] : []),
    ...(JSON.stringify(hidden) !== JSON.stringify(scene.shown.hidden ?? []) ? [{ step: "hidden", hidden } as const] : []),
  ];
  return say([`${every && changed.length > 2 ? (on ? "Everything" : `${capital(changed[0])} and ${changed.length - 1} more`) : capital(listed(changed))} ${on ? "shown" : "hidden"}.`, ...missing, ...notes].join(" "),
    { offers: [...offers, ...(on ? [] : [BACK])] }, steps);
}

// ---------------------------------------------------------------------------
// Previews

// An appliance as it would be applied: its ends in arch order, its colour the
// one asked for, else the one in place, else the settings' own first colour.
function asApplied(item: Appliance, { bracketed, chains }: { bracketed: readonly string[]; chains: PowerChainAssignments }): Appliance {
  if (item.kind !== "chain") return item;
  const range = powerChainRange(item.arch, item.start, item.end, bracketed);
  return { ...item, ...(range.ok ? { start: range.start, end: range.end } : {}), colour: item.colour ?? chains[item.arch]?.colour ?? DEFAULT_O_TIE_COLOUR };
}

export function previewOf(items: readonly Appliance[], scene: Scene): Outcome {
  const wanted = items.map((item) => asApplied(item, scene));
  let choices: Choices = scene;
  for (const item of wanted) {
    const out = ruledOut(item, scene.bracketed, choices);
    if (out) return say(out, { tone: "blocked", at: endsOf(item).filter((fdi) => scene.teeth.includes(fdi)) });
    choices = withAppliances([item], choices);
  }
  if (wanted.every((item) => isApplied(item, scene) && (item.kind !== "chain" || samePowerChain(scene.chains[item.arch], { start: item.start, end: item.end, colour: item.colour! })))) {
    return explainAppliance(wanted[0], scene);
  }
  if (!scene.shown.loaded) return say(NOT_LOADED(scene));
  const waiting = needs(evidenceFor(wanted, scene.bracketed), scene);
  if (waiting) return waiting;
  const blocked = wanted.find((item) => !canApply(availabilityOf(item, scene)));
  // A blocked one is explained. Nothing else is put in its place.
  if (blocked) return explainAppliance(blocked, scene);
  // What it is drawn with has to be in view to see it.
  const layers: Partial<Record<Layer, boolean>> = {
    ...(scene.shown.brackets ? {} : { brackets: true }), ...(wanted.some(({ kind }) => kind === "spring") && !scene.shown.wire ? { archwire: true } : {}),
  };
  const kinds = wanted.map(({ kind }) => (kind === "elastic" ? "elastics" : kind));
  const hidden = (scene.shown.hidden ?? []).filter((item) => !kinds.includes(item.split(":")[0] as "chain"));
  return {
    steps: [
      ...(Object.keys(layers).length ? [{ step: "layers", layers } as const] : []),
      ...(hidden.length < (scene.shown.hidden ?? []).length ? [{ step: "hidden", hidden } as const] : []),
      { step: "propose", appliances: wanted }, { step: "look", teeth: [...new Set(wanted.flatMap(endsOf))] },
    ],
    answer: { text: "", at: wanted.flatMap(endsOf) },
  };
}

// What stands beside Approve while an appliance is only previewed. `before` is
// what is applied, `scene` what was found with the preview in place.
export function describeProposal(items: readonly Appliance[], before: Choices, scene: Scene): { name: string; text: string; tone?: Answer["tone"]; ready: boolean; at: readonly string[] } {
  const all = items.map((item) => ({ item, found: hasEvidence(evidenceFor([item], scene.bracketed), scene) ? availabilityOf(item, scene) : null }));
  const replaced = items.flatMap((item): string[] => {
    const now = appliedAt(item.kind === "elastic" ? { part: "elastics", side: item.side } : { part: item.kind, arch: item.arch }, before)[0];
    if (!now) return [];
    return spanLabel(now) === spanLabel(item) ? ["Changes only the colour."] : [`Replaces ${spanLabel(now)}.`];
  });
  const blocked = all.find(({ found }) => found?.state === "unavailable");
  const review = all.find(({ found }) => found?.state === "review");
  const checking = all.some(({ found }) => !found || found.checking);
  const reason = checking ? "Checking…" : blocked ? `Cannot be drawn in ${BITE_NAME[scene.bite]}. ${blocked.found!.reason}`
    : review ? `To look at first: ${review.found!.reason}` : "Nothing stands in its way here.";
  return {
    name: items.map((item) => `${applianceName(item)}${item.kind === "chain" && item.colour ? `, ${O_TIE_COLOURS[item.colour].label.toLowerCase()}` : ""}`).join(" and "),
    text: [...replaced, reason].join(" "),
    ...(checking ? {} : blocked ? { tone: "blocked" as const } : review ? { tone: "review" as const } : {}),
    ready: !checking && all.every(({ found }) => canApply(found)),
    at: (blocked ?? review)?.found?.teeth ?? items.flatMap(endsOf),
  };
}

// ---------------------------------------------------------------------------
// One operation. Approve, decline, undo and close belong to the conversation.

export function decide(operation: Operation, scene: Scene, topic: Topic | null): Outcome {
  if (scene.moving && !["visible", "findings"].includes(operation.op)) return say("A tooth movement is being previewed. Keep or cancel it first.");
  switch (operation.op) {
    case "focus": {
      const absent = operation.teeth.find((fdi) => !scene.teeth.includes(fdi));
      if (absent) return say(`Tooth ${absent} is absent here.`);
      return { steps: [{ step: "look", teeth: operation.teeth }], answer: { text: "" } };
    }
    case "select":
      if (!scene.teeth.includes(operation.fdi)) return say(`Tooth ${operation.fdi} is absent here.`);
      return { steps: [{ step: "select", fdi: operation.fdi }], answer: { text: "" } };
    case "view": return { steps: [{ step: "view", view: operation.view }], answer: { text: "" } };
    case "visible": return setVisible(operation.parts, operation.on, Boolean(operation.every), scene);
    case "bite": return changeBite(operation.raised, scene);
    case "compare": return compareBites(scene, topic);
    case "findings": return listFindings(scene);
    case "explain": {
      const { about } = operation;
      return about.kind === "tooth" ? explainTooth(about.fdi, scene) : about.kind === "part" ? explainPart(about.at, scene)
        : about.kind === "bite" ? listFindings(scene) : explainAppliance(asApplied(about, scene), scene);
    }
    case "preview": return previewOf(operation.appliances, scene);
    case "open": {
      const { tool } = operation;
      return { steps: [{ step: "open", tool: tool === "archwire" ? "wire" : tool === "gingiva" || tool === "brackets" ? "bite" : tool }], answer: { text: "" } };
    }
    default: return { steps: [], answer: { text: "" } };
  }
}

// Whether the operations of one request are possible at all, before the first
// is carried out: a request is not left half done for a reason known beforehand.
export function foreseen(operations: readonly Operation[], scene: Scene): Answer | null {
  for (const operation of operations) {
    if (operation.op !== "preview" && operation.op !== "focus" && operation.op !== "select") continue;
    if (operation.op === "preview") {
      const wanted = operation.appliances.map((item) => asApplied(item, scene));
      const out = wanted.flatMap((item) => (isApplied(item, scene) ? [] : ruledOut(item, scene.bracketed, scene) ?? []))[0];
      if (out) return { text: out, tone: "blocked" };
      continue;
    }
    const outcome = decide(operation, scene, null);
    if ("answer" in outcome && !outcome.steps.length) return outcome.answer;
  }
  return null;
}

const TOOL_NAME: Record<Part | "tooth" | "bite", string> = { ...PART_NAME, archwire: "wire", tooth: "tooth", bite: "bite" };
export function declined(refusal: { kind: Refusal; say?: string; tool?: Part | "tooth" | "bite" }, scene: Scene): Answer {
  if (refusal.say) return { text: refusal.say };
  const open = (tool: Part | "tooth" | "bite"): Offer[] => [{ label: `Open ${TOOL_NAME[tool]} settings`, operation: { op: "open", tool } }];
  switch (refusal.kind) {
    case "treatment": return { text: "That is a treatment decision, and it is yours. I can show what the checks found.", offers: [{ label: "List findings", operation: { op: "findings" } }] };
    case "loops": return { text: "Loops, bends and other appliances are not part of this viewer." };
    case "move": return { text: "Teeth are moved with the tooth controls, one named step at a time.", offers: scene.selected ? open("tooth") : [] };
    case "record": return { text: "Nothing is saved, sent or written to a record from here." };
    case "settings": return refusal.tool ? { text: "That choice is made in its own settings.", offers: open(refusal.tool) } : { text: "That choice is made in its own settings." };
    default: return { text: "I did not understand that, and changed nothing." };
  }
}

// A few things that can be done now, from what is selected, hidden and found.
export function suggestions(scene: Scene, more: { undo: boolean; away: boolean }): Offer[] {
  const out: Offer[] = [];
  if (scene.moving) return out;
  if (more.undo) out.push(BACK);
  if (scene.selected) {
    if (!more.away) out.push({ label: `Focus ${scene.selected}`, operation: { op: "focus", teeth: [scene.selected] } });
    if (scene.shown.loaded) out.push({ label: `Explain ${scene.selected}`, operation: { op: "explain", about: { kind: "tooth", fdi: scene.selected } } });
  }
  const stopped = scene.held.find(({ found: { state } }) => state === "unavailable");
  if (stopped) {
    const item = HIDEABLE.flatMap((part) => appliedAt({ part }, scene)).find((applied) => availabilityOf(applied, scene)?.state === "unavailable");
    if (item) out.push({ label: `Why not ${spanLabel(item)}?`, operation: { op: "explain", about: item } });
  }
  if (scene.shown.hidden?.length || !scene.shown.brackets || !scene.shown.wire || scene.gums === "hidden") {
    out.push({ label: "Show all", operation: { op: "visible", parts: [...(["gingiva", "brackets", "archwire"] as const), ...HIDEABLE].map((part) => ({ part })), on: true, every: true } });
  }
  if (scene.shown.loaded && scene.report && !raisedReason(scene)) out.push(COMPARE);
  if (!scene.selected && scene.shown.loaded) out.push({ label: "List findings", operation: { op: "findings" } });
  return out.slice(0, 4);
}
