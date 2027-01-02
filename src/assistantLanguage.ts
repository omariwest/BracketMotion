// V1-05: what a typed request asks of the viewer. A request becomes a few typed
// operations with their parameters spelled out, or one short question, or a
// refusal; the text itself goes no further. Nothing here knows whether an
// operation is possible: assistantActions.ts asks the scene for that.
import { INTERARCH_ELASTIC_ENDS, type ElasticClass, type ElasticSide } from "./interarchElastics";
import type { OTieColour } from "./oTies";
import { POWER_CHAIN_SEQUENCE, archPosition, type PowerChainAssignments } from "./powerChains";
import { guess, type GuessKind } from "./assistantGuess";
import { corrected, isKnown, items, type Concept, type Item } from "./assistantWords";

export type Arch = "upper" | "lower";
export type Side = ElasticSide; // the patient's
export type ViewName = "Front" | "Right" | "Left" | "Upper" | "Lower";
export type Part = "gingiva" | "brackets" | "archwire" | "ligatures" | "chain" | "spring" | "elastics";
export type PartAt = { part: Part; arch?: Arch; side?: Side };
export type Appliance =
  | { kind: "chain"; arch: Arch; start: string; end: string; colour?: OTieColour }
  | { kind: "spring"; arch: Arch; start: string; end: string }
  | { kind: "elastic"; side: Side; elastic: ElasticClass };
export type Topic = Appliance | { kind: "tooth"; fdi: string } | { kind: "part"; at: PartAt } | { kind: "bite" };

export type Operation =
  | { op: "focus"; teeth: string[] }
  | { op: "select"; fdi: string }
  | { op: "view"; view: ViewName | null } // null: the preset in use, afresh
  | { op: "back" } // the camera alone, to where it was before
  | { op: "visible"; parts: PartAt[]; on: boolean; every?: true } // `every`: those that are there
  | { op: "bite"; raised: boolean }
  | { op: "compare" }
  | { op: "explain"; about: Topic }
  | { op: "findings" }
  | { op: "preview"; appliances: Appliance[] }
  | { op: "open"; tool: Part | "tooth" | "bite" }
  | { op: "approve" } | { op: "decline" } | { op: "undo"; all: boolean; loose?: true } | { op: "close" }; // `loose`: "go back", which may mean no more than the view

export type Refusal = "treatment" | "loops" | "move" | "record" | "settings" | "tooth" | "span" | "approval" | "unknown";
export type Need = "tooth" | "span" | "arch" | "side" | "class" | "what";

// A tooth named rather than numbered: any part of the name may be missing.
type Named = { digits: string[]; arch?: Arch; side?: Side; plural?: boolean };
type Intent = "focus" | "select" | "view" | "show" | "hide" | "only" | "bite" | "compare" | "explain" | "findings" | "preview"
  | "back" | "undo" | "approve" | "decline" | "close" | "open" | "fragment" | "keep";
export type Draft = {
  intent: Intent;
  teeth: string[];
  named: Named[];
  arch?: Arch; side?: Side; both?: "sides" | "arches";
  parts: Part[]; except: Part[]; every?: boolean;
  elastic?: ElasticClass;
  colour?: OTieColour;
  view?: ViewName | null;
  raised?: boolean;
  all?: boolean; // undo: all of it
  loose?: true; // undo: said as going back
  that?: boolean; // it, that one
  two?: boolean; // them both
  flip?: boolean; // the other side
  place?: number; // the first, the second one
  beside?: boolean; // together with the tooth spoken of
};
export type Choice = { label: string; draft: Draft };
export type Question = { need: Need; ask: string; draft: Draft; choices: Choice[]; among?: string[] };
export type Reading = {
  operations: Operation[];
  kept: string[]; // what the request said to leave as it is
  question: Question | null;
  refusal: { kind: Refusal; say?: string; tool?: Part | "tooth" | "bite" } | null;
  last: Draft | null; // for "same on the left"
  apart?: true; // it did nothing, and was not plainly about the open preview
};

// What the conversation and the scene lend to a reading. Nothing is kept
// between two readings but this.
export type Setting = {
  model: readonly string[]; // teeth the model has
  selected: string | null;
  teeth: readonly string[]; // last talked about
  topic: Topic | null; // what "it" or "why?" is about
  hidden?: readonly PartAt[]; // hidden by request and not shown again since, for "both"
  question: Question | null;
  last: Draft | null;
  proposal: boolean; // an appliance is being previewed
  previewed?: readonly Appliance[]; // and this is what it shows
  spoken?: readonly Appliance[] | null; // the appliances the last exchange was about, and nothing else
  chains: PowerChainAssignments;
};

// ---------------------------------------------------------------------------
// Text to words

const NUMBER = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40 };
const TEENS: Record<string, number> = { eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18 };
const QUADRANT: Record<string, string> = { ur: "1", ul: "2", ll: "3", lr: "4" };
const CLASS: Record<string, string> = { iii: "3", ii: "2", i: "1", three: "3", two: "2", one: "1", 3: "3", 2: "2", 1: "1" };
const ALONE = /^(on|at|to|tooth|and|focus|inspect|show|select|the)$/;

export function wordsOf(text: string): string[] {
  let said = text.slice(0, 400).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201b`\u00b4]/g, "'").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/["\u201c\u201d()[\]{}]/g, " ");
  // An age, a time, a date or a room is no tooth.
  said = said
    .replace(/\b\d{1,2}\s*-?\s*(?:years?|yrs?|months?)\b(?:\s*-?\s*olds?\b)?|\b\d{1,2}\s*(?:yo|y\/o)\b|\b\d{1,2}[:.]\d\d\s*(?:am|pm)\b|\b\d{1,2}:\d\d\b|\b\d{1,2}\s*(?:am|pm|o'clock)\b|\b\d\d(?:st|nd|rd|th)\b/g, " <n> ")
    .replace(/\b(aged?(?:\s+(?:is|of|was))?|(?:room|chair|bay|page|case|patient|appointment|slide|step|visit|bed|ward)(?:\s+(?:no|number))?)\s+\d\d\b/g, "$1 <n> ")
    .replace(/\b((?:(?:patient|boy|girl|child|kid|teenager|son|daughter|man|woman|lady|he|she|who)\s+(?:(?:has|have|will|only|just)\s+)*(?:is|was|be|turns?|turned|turning)|he's|she's|who's)(?:\s+(?:now|just|only|about|around|nearly|almost|over|under|turning|aged))*)\s+\d\d\b(?!\s*(?:-|to)\s*\d)/g, "$1 <n> ")
    .replace(/\b(?:class|cl)[\s.-]*(iii|ii|i|three|two|one|[123])(?:'?s)?\b/g, (_, name: string) => ` class${CLASS[name]} `)
    .replace(/(?:\b0?|)\.?0?\d{2}\s*(?:x|by|\u00d7)\s*\.?0?\d{2}\b/g, " <n> ").replace(/(^|\s)0?\.0\d{2}\b/g, " <n> ")
    .replace(/\b(\d+(?:\.\d+)?|half|two|three|four|five|ten|fifteen|twenty)\s*(?:mm|cm|millimet\w*|degrees?|deg|\u00b0|grams?|g|oz|ounces?|newtons?|n|cn|weeks?|months?|days?|hours?|minutes?|mins?|years?|%|percent|patients|people|visits|times|cases)(?![a-z])/g, " <n> ")
    .replace(/\b([ul])\s?([lr])\s?-?\s?([1-8])\b/g, (_, a: string, b: string, digit: string) => ` #${QUADRANT[a + b]}${digit} `)
    .replace(/(^|[^\d.])([1-4])\.([1-8])(?![\d.])/g, "$1#$2$3")
    .replace(/#\s*(\d\d)\b/g, " #$1 ")
    .replace(/\b(twenty|thirty|forty|fourty)[\s-](one|two|three|four|five|six|seven|eight)\b/g, (_, ten: string, one: string) => ` #${TENS[ten] + NUMBER.indexOf(one) + 1} `)
    .replace(/\b(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)\b/g, (_, teen: string) => ` #${TEENS[teen]} `)
    .replace(/\b(\d\d)\s*[-/]\s*(\d\d)\b/g, " #$1 to #$2 ").replace(/(#\d\d)\s*[-/]\s*#?(\d\d)\b/g, " $1 to #$2 ")
    .replace(/(^|[^\d#])(\d\d)s?(?![\d.])/g, "$1 #$2 ")
    .replace(/\b(tooth|number|crown|upper|lower|left|right)\s+#?\s?([1-9])(?![\d.])/g, "$1 digit$2")
    .replace(/\b(upper|lower|left|right)\s+(two|three|four|five|six|seven)s?\b/g, (_, where: string, digit: string) => `${where} digit${NUMBER.indexOf(digit) + 1}`)
    .replace(/&/g, " and ").replace(/[^a-z0-9#<>'\-,;.?!\s]/g, " ").replace(/([,;.?!])/g, " $1 ");
  const raw = said.split(/\s+/).map((word) => word.replace(/^['-]+|['-]+$/g, "")).filter(Boolean);
  // "one three" is a way to say 13, after a word that a tooth follows.
  const words: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const [ten, one] = [NUMBER.indexOf(raw[i]) + 1, NUMBER.indexOf(raw[i + 1]) + 1];
    if (ten >= 1 && ten <= 4 && one && (!i || ALONE.test(raw[i - 1]))) {
      words.push(`#${ten}${one}`);
      i++;
    } else words.push(corrected(raw[i]));
  }
  return words;
}

// ---------------------------------------------------------------------------
// Words to drafts

const COMMANDS: readonly Concept[] = [
  "focus", "select", "show", "back", "hide", "off", "away", "remove", "keep", "preview", "apply", "change", "why", "check", "findings", "compare", "raise",
  "original", "undo", "approve", "decline", "close", "open", "zoomout", "move", "turn", "loops", "treatment", "record", "help",
];
const PARTS: readonly Part[] = ["gingiva", "brackets", "archwire", "ligatures", "chain", "spring", "elastics"];
const APPLIED: readonly Part[] = ["chain", "spring", "elastics"];
export const PART_NAME: Record<Part, string> = {
  gingiva: "gums", brackets: "brackets", archwire: "wires", ligatures: "ligatures", chain: "power chain", spring: "coil spring", elastics: "elastics",
};
const isPart = (concept: string): concept is Part => (PARTS as readonly string[]).includes(concept);
const COMMAND = new Set<string>(COMMANDS);

// Two requests are told apart where a command follows "and", "then", a comma or
// the like; "13 and 23" and "the gums and the wires" stay together.
function clauses(said: readonly Item[]): Item[][] {
  const out: Item[][] = [[]];
  const part = (item: Item) => { if (item.concept === "stop") out[out.length - 1].push(item); out.push([]); };
  // "Take the wire off so I can see the teeth": what it is for is not a second
  // request, unless it names a tooth.
  const so = said.findIndex(({ text }, i) => text === "so" && /^(i|we|that)$/.test(said[i + 1]?.text ?? "") && said.slice(0, i).some(({ concept }) => COMMAND.has(concept)));
  const aim = so < 0 ? [] : said.slice(so);
  const all = so < 0 || aim.some(({ concept }) => concept === "fdi" || concept === "digit" || DIGITS[concept]) ? said : said.slice(0, so);
  all.forEach((item, i) => {
    // "Left side, no wire"
    if (item.concept === "no" && /^(and|stop)$/.test(all[i - 1]?.concept ?? "") && isPart(all[i + 1]?.concept ?? "") && out[out.length - 1].some(({ concept }) => concept !== "stop" && concept !== "and")) {
      out.push([{ concept: "hide", text: "no" }]);
      return;
    }
    const joins = item.concept === "and" || item.concept === "stop" || item.concept === "without" || (item.concept === "word" && item.text === "but");
    const rest = all.slice(i + 1);
    // "Go to 45 with the gums hidden", "show 43 with the bite raised": how it is to
    // be seen is a request of its own.
    if (item.text === "with" && out[out.length - 1].some(({ concept }) => SEEN.has(concept) || isPart(concept)) && !out[out.length - 1].some(({ concept }) => ASKED.has(concept))) {
      const how = stateIn(rest);
      if (how) { out.push(how === "as said" ? [] : [{ concept: how, text: how }]); return; }
    }
    if (!joins) { out[out.length - 1].push(item); return; }
    const until = rest.findIndex((next) => next.concept === "and" || next.concept === "stop" || next.concept === "without" || next.text === "but");
    const next = until < 0 ? rest : rest.slice(0, until);
    // "gums and wires off": what was named so far still waits for its command.
    const before = out[out.length - 1];
    const here = before.some(({ concept }) => COMMAND.has(concept) || concept === "yes" || concept === "no")
      || (before.some(({ concept }) => concept === "from" || concept === "view" || concept === "front") && before.some(({ concept }) => /^(front|right|left|upper|lower)$/.test(concept)));
    // "Between 13 and 23" is one thing, whatever follows it.
    const pair = item.concept === "and" && /^(fdi|digit)$/.test(all[i + 1]?.concept ?? "") && out[out.length - 1].some(({ concept }) => concept === "between")
      && out[out.length - 1].filter(({ concept }) => concept === "fdi" || concept === "digit").length === 1;
    // So is "compare original and raised".
    const bites = out[out.length - 1].some(({ concept }) => concept === "compare" || concept === "differs") && !next.some(({ concept }) => COMMAND.has(concept) && concept !== "raise" && concept !== "original");
    if (pair || bites) out[out.length - 1].push(item);
    else if (item.concept === "without") out.push([{ concept: "hide", text: "without" }]);
    else if (here && next.some(({ concept }) => COMMAND.has(concept) || concept === "view" || concept === "from")) part(item);
    else if (item.text === "but" && next.some(({ concept }) => concept === "not")) out[out.length - 1].push({ concept: "except", text: "but not" });
    else if (item.text === "but" && out[out.length - 1].some(({ concept }) => concept === "all")) out[out.length - 1].push({ concept: "except", text: "but" });
    else if (item.concept === "stop" && /[.;?!]/.test(item.text) && here) part(item);
    else out[out.length - 1].push(item);
  });
  return out.flatMap(lookAndHide).filter((clause) => clause.some(({ concept }) => concept !== "stop" && concept !== "and" && concept !== "word"));
}
const SEEN = new Set<string>(["fdi", "digit", "central", "lateral", "incisor", "canine", "premolar", "molar", "frontteeth", "view", "front", "occlusal", "from", "upper", "lower", "right", "left"]);
const ASKED = new Set<string>(["why", "check", "findings", "compare", "differs", "whatif", "inway", "hide", "off"]);

// After "with": a part that is away or on show, or a bite. What the clause then
// has to begin with, or null if it says something else.
function stateIn(rest: readonly Item[]): "as said" | "hide" | "show" | null {
  const until = rest.findIndex(({ concept, text }) => concept === "off" || concept === "hide" || concept === "raise" || concept === "original" || /^(hidden|gone|removed|out|on|visible|shown|showing)$/.test(text));
  if (until < 0) return null;
  const { concept, text } = rest[until];
  const before = rest.slice(0, until);
  if (before.some((item) => item.concept === "stop" || COMMAND.has(item.concept))) return null;
  if (concept === "raise" || concept === "original") return "as said";
  if (!before.some((item) => isPart(item.concept) || item.concept === "all")) return null;
  return concept === "off" || concept === "hide" ? "as said" : /^(on|visible|shown|showing)$/.test(text) ? "show" : "hide";
}

// "Show me 43, brackets off" without the comma: a tooth to look at, then a part
// to take away.
function lookAndHide(clause: Item[]): Item[][] {
  const look = clause.findIndex(({ concept }) => concept === "focus" || concept === "show" || concept === "select");
  const tooth = clause.findIndex(({ concept }, i) => i > look && (concept === "fdi" || concept === "digit" || DIGITS[concept]));
  const thing = clause.findIndex(({ concept }, i) => i > tooth && isPart(concept));
  const away = clause.findIndex(({ concept }, i) => i > thing && (concept === "off" || concept === "hide"));
  if (look < 0 || tooth < 0 || thing < 0 || away < 0 || clause.slice(0, tooth).some(({ concept }) => isPart(concept) || concept === "not") || clause.some(({ concept }) => concept === "why" || concept === "check" || concept === "preview" || concept === "not")) return [clause];
  const from = /^(the|a)$/.test(clause[thing - 1].concept) ? thing - 1 : thing;
  return [clause.slice(0, from), clause.slice(from)];
}

const DIGITS: Partial<Record<string, string[]>> = {
  central: ["1"], lateral: ["2"], incisor: ["1", "2"], canine: ["3"], premolar: ["4", "5"], molar: ["6", "7"], frontteeth: ["1", "2", "3"],
};

// The teeth a clause speaks of: numbers, and names with whatever arch, side or
// place in the row stands beside them.
function teethIn(clause: readonly Item[]): { numbers: string[]; named: Named[]; arch?: Arch; side?: Side; both?: "sides" | "arches"; numbersAt: number[]; namedAt: number[] } {
  const numbers: string[] = [], numbersAt: number[] = [], named: Named[] = [], namedAt: number[] = [];
  let [arch, side]: [Arch | undefined, Side | undefined] = [undefined, undefined];
  let places: number[] = [];
  let both: "sides" | "arches" | undefined;
  let loose: { arch?: Arch; side?: Side; both?: "arches" } = {};
  const boundary = (concept: string) => concept === "to" || concept === "and" || concept === "stop";
  clause.forEach(({ concept, text }, i) => {
    const digits = DIGITS[concept];
    if (concept === "fdi") {
      numbers.push(text);
      numbersAt.push(i);
    } else if (digits) {
      const chosen = places.length && digits.length === 2 && (concept === "premolar" || concept === "molar")
        ? [...new Set(places)].filter((place) => place < 3).map((place) => digits[place - 1]) : digits;
      const plural = /(s|teeth|anterior|six)$/.test(text) && !places.length;
      const names = chosen.length > 1 && places.length > 1 ? chosen.map((digit) => [digit]) : [chosen];
      names.forEach((some) => { named.push({ digits: some, arch, side, ...(plural ? { plural } : {}) }); namedAt.push(i); });
      [arch, side, places] = [undefined, undefined, []];
    } else if (concept === "digit") {
      named.push({ digits: [text], arch, side });
      namedAt.push(i);
      [arch, side, places] = [undefined, undefined, []];
    } else if (concept === "upper" || concept === "lower" || concept === "right" || concept === "left") {
      const nextAt = clause.findIndex((item, k) => k > i && (DIGITS[item.concept] || item.concept === "digit" || boundary(item.concept)));
      const ahead = nextAt >= 0 && !boundary(clause[nextAt].concept);
      const tooth = named[named.length - 1];
      if (concept === "upper" || concept === "lower") {
        if (ahead) arch = concept;
        else if (tooth && !tooth.arch && !clause.slice(namedAt[named.length - 1], i).some((item) => boundary(item.concept))) tooth.arch = concept;
        else if (loose.arch && loose.arch !== concept) loose = { ...loose, both: "arches", arch: undefined };
        else loose.arch = concept;
      } else if (ahead) side = concept;
      else if (tooth && !tooth.side && !clause.slice(namedAt[named.length - 1], i).some((item) => boundary(item.concept))) tooth.side = concept;
      else loose.side = concept;
    } else if (concept === "first" || concept === "second" || concept === "third") places.push(concept === "first" ? 1 : concept === "second" ? 2 : 3);
    else if (concept === "sides") both = "sides";
    else if (concept === "both") {
      const next = clause.slice(i + 1, i + 5);
      const tooth = next.findIndex((item) => DIGITS[item.concept]);
      if (tooth >= 0) named.push({ digits: [], plural: true });
      else if (next.some((item) => item.concept === "arch")) both = "arches";
      else if (next.some((item) => item.concept === "view")) both = "sides";
    }
  });
  // "both upper canines"
  const several = named.findIndex(({ digits }) => !digits.length);
  if (several >= 0) {
    named.splice(several, 1);
    if (named[several]) named[several].plural = true;
  }
  // "upper right first and second premolars", "canine to canine on the upper".
  named.forEach((tooth, i) => {
    const before = named[i - 1] ?? named[i + 1];
    tooth.arch ??= before?.arch ?? loose.arch;
    if (named.length === 1 || !(before && before.digits.join() === tooth.digits.join())) tooth.side ??= before?.side ?? loose.side;
  });
  return { numbers, numbersAt, named, namedAt, arch: loose.arch ?? named[0]?.arch, side: loose.side, ...(loose.both ? { both: loose.both } : both ? { both } : {}) };
}

const quadrantOf = (arch: Arch, side: Side) => (arch === "upper" ? (side === "right" ? "1" : "2") : side === "right" ? "4" : "3");
export const archOf = (fdi: string): Arch => (fdi[0] === "1" || fdi[0] === "2" ? "upper" : "lower");
export const sideOf = (fdi: string): Side => (fdi[0] === "1" || fdi[0] === "4" ? "right" : "left");
const ARCHES: readonly Arch[] = ["upper", "lower"];
const SIDES: readonly Side[] = ["right", "left"];
const mirrored = (fdi: string) => quadrantOf(archOf(fdi), sideOf(fdi) === "right" ? "left" : "right") + fdi[1];
const crossed = (fdi: string) => quadrantOf(archOf(fdi) === "upper" ? "lower" : "upper", sideOf(fdi)) + fdi[1];
// Every tooth a name can mean, in arch order.
const candidates = ({ digits, arch, side }: Named): string[] => (arch ? [arch] : ARCHES).flatMap((a) =>
  (side ? [side] : SIDES).flatMap((s) => digits.map((digit) => quadrantOf(a, s) + digit))).sort(inOrder);
const inOrder = (a: string, b: string) => Number(archOf(a) === "lower") - Number(archOf(b) === "lower") || archPosition(a) - archPosition(b);

// The elastic whose two hooks these are, if there is one.
export function elasticBetween(a: string, b: string): { side: Side; elastic: ElasticClass } | null {
  for (const side of SIDES) for (const elastic of ["class2", "class3"] as const) {
    const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
    if ((a === canine && b === molar) || (a === molar && b === canine)) return { side, elastic };
  }
  return null;
}

type Clause = {
  draft: Draft; negated: boolean; unsure: number; stray: boolean; asks: boolean; refusal: Refusal | null; tool?: Part | "tooth" | "bite"; conflict: string[] | null;
  wonders: boolean; // it asks about the act, or whether something is so, and does not ask for it
  prose: boolean; // it says something of a tooth, beyond naming it
  spoken: string;
  explicit: boolean; // assent that names the act: "approve", "apply"
};

// ---------------------------------------------------------------------------
// Approving, the one thing here that applies anything. A sentence is no approval
// for having "approve" or "yes" in it: all of it has to be assent, what the
// assent is given to, and courtesy. Whatever else is said leaves the preview open.
const COURTESY = new Set("ok okay fine good great perfect nice cool excellent thanks very well just i i'll let's lets looks that's now please".split(" "));
const DOUBT = /^(\?|if|when|once|unless|until|till?|after|before|maybe|perhaps|guess|suppose|think|probably|possibly|might|could|should|would|wonder|wondering|whether|unsure|not|no|nope|nah|neither|none|never|don't|dont|can't|cannot|won't|isn't|but|or|wait|later|yet|actually)$/;
const hesitant = (words: readonly string[]) => words.some((word) => DOUBT.test(word));
const EXPLICIT = /^(approv|accept|confirm|commit|apply)/;
// The same appliance; a colour counts where both have one.
const alike = (a: Appliance, b: Appliance) => (a.kind === "elastic" || b.kind === "elastic"
  ? a.kind === "elastic" && b.kind === "elastic" && a.side === b.side && a.elastic === b.elastic : a.kind === b.kind && a.arch === b.arch && a.start === b.start && a.end === b.end && (a.kind !== "chain" || b.kind !== "chain" || !a.colour || !b.colour || a.colour === b.colour));
const sameOnes = (a: readonly Appliance[], b: readonly Appliance[]) => a.length > 0 && a.length === b.length && a.every((item) => b.some((other) => alike(item, other)));
function assents(clause: readonly Item[], { proposal, previewed = [], spoken, question }: Setting): boolean {
  const said = clause.filter(({ concept }) => concept !== "stop");
  const given = said.filter(({ concept }) => concept === "approve" || concept === "yes" || concept === "apply");
  if (!given.length || said.some(({ text }) => text === "correct")) return false;
  // "Approved", alone, is assent; "that's approved" says how things stand.
  if (given.some(({ text }) => /^(approved|confirmed)$/.test(text)) && given.length < said.length) return false;
  // "Yes" and "do it" answer what was said last, and "apply it" is about that too.
  // Only if that was this very preview, all of it, do they approve it.
  const implied = !given.some(({ text }) => EXPLICIT.test(text));
  const pointed = given.every(({ concept }) => concept === "apply") && said.some(({ concept }) => concept === "that");
  if (proposal && ((implied && question) || ((implied || pointed) && !sameOnes(spoken ?? [], previewed)))) return false;
  return said.every(({ concept, text }, i) => given.includes(said[i]) || concept === "that" || concept === "the" || COURTESY.has(text)
    || (text === "preview" && /^(the|that)$/.test(said[i - 1]?.concept ?? ""))
    || (proposal && names(said[i], previewed)));
}
// What is named has to be what is previewed.
const names = ({ concept, text }: Item, previewed: readonly Appliance[]) => previewed.length > 0 && previewed.every((item) => {
  const at = partOf(item)!;
  return concept === at.part || concept === at.arch || concept === at.side || (concept === "colour" && item.kind === "chain" && item.colour === text);
});
// Whether what was said stays with the preview: it names nothing else the viewer
// knows, and holds no word it does not know unless it speaks of approving.
const SMALL = new Set<string>(["approve", "yes", "no", "not", "apply", "decline", "undo", "keep", "preview", "the", "that", "stop", "can", "a", "same", "and", "last", "here", "to", "again", "temporary", "check", "whatif", "back"]);
function staysWith(said: readonly Item[], { previewed = [] }: Setting): boolean {
  const approving = ({ concept, text }: Item) => concept === "approve" || concept === "yes" || concept === "apply" || (concept === "word" && EXPLICIT.test(text));
  const sided = previewed.some(({ kind }) => kind === "elastic"); // "that's the last step, right?"
  return said.every((item) => SMALL.has(item.concept) || names(item, previewed) || (!sided && (item.concept === "right" || item.concept === "left")) || (item.concept === "word" && (isKnown(item.text) || said.some(approving))));
}

// ---------------------------------------------------------------------------
// Going back. Said with a place to go to, "go back", "return", "previous" and the
// like move the view there and undo nothing: what is applied stays applied.
const GOING = /^(go back|go back to before|return|return to|previous|previous view|earlier|earlier view|last view|back up|back to where|back to before|where i was|where we were)$/;
const TAKING = /^(undo|undoing|reverse|roll back|rollback)$/;
const ZOOM = /^zoom/;
function backTo(clause: readonly Item[], told: { arch?: Arch; side?: Side }): Partial<Draft> & { intent: Intent } | null {
  const has = (...concepts: Array<Item["concept"]>) => clause.some(({ concept }) => concepts.includes(concept));
  const says = (pattern: RegExp) => clause.some(({ text }) => pattern.test(text));
  if (has("all", "except", "why", "findings", "hide", "off", "not", "change")) return null;
  const going = clause.some(({ concept, text }) => concept === "undo" && GOING.test(text));
  const zooming = clause.some(({ concept, text }) => concept === "focus" && ZOOM.test(text));
  // "The view from the back" goes nowhere.
  const back = clause.findIndex(({ concept }, i) => concept === "back" && !["the", "a", "from"].includes(clause[i - 1]?.concept));
  const again = has("undo") || back >= 0;
  if (!again && !(zooming && says(/^out$/))) return null;
  const sight = clause.findIndex(({ concept, text }) => /^(view|angle|perspective|camera|position)$/.test(text) || (concept === "undo" && /view$/.test(text)));
  const turning = zooming || has("turn") || clause.some(({ concept, text }) => concept === "move" && /^(mov|rotat)/.test(text));
  const placed = viewOf(clause, told).view;
  const named = has("front", "occlusal") || (placed !== undefined && (going || sight >= 0 || turning || has("arch")));
  // "Undo the zoom" is about the camera. "Undo" with no such word is not for here.
  if (says(TAKING)) return sight >= 0 || turning || has("front", "occlusal") ? { intent: "back" } : null;
  if ((has("undo") || turning) && named) return { intent: "view", ...viewOf(clause, told) };
  if (has("zoomout") || says(/^out$/) || (zooming && !says(/^(back in|in|zoom in|zoom into)$/))) return { intent: "view", view: null, ...viewOf(clause, told) };
  if (zooming) return { intent: "focus" };
  if (going && has("original")) return { intent: "bite", raised: false };
  if (going && has("raise") && !says(/before/)) return { intent: "bite", raised: true };
  if (going && has("tooth")) return says(/^(previous|earlier)$/) ? null : { intent: "focus" };
  if (sight >= 0 && says(/^reset$/)) return { intent: "view", view: null };
  if (going && sight < 0 && has("view")) return { intent: "view", view: null };
  return (sight >= 0 && (has("undo") || sight < back)) || turning ? { intent: "back" } : null;
}

const ASKS_WHETHER = /^(?:(?:and|so|ok|okay|then|now) )*(?:is|are|was|were|isn't|aren't|does|doesn't|did|didn't|has|would|will|wouldn't|won't|should) (?!you\b|u\b|i\b|we\b|it be\b)/;
const ASKS_ABOUT = /^(?:(?:and|so|ok|okay|then|now) )*(?:is|are|was|were|has|did|do|does|how|when|what|who|where|why|which|should|shall|must|may|might|(?:can|could|would|will) (?:i|we|it|this|that|they))\b/;
// Words a tooth may be named among. With any other it is spoken about.
const NAMING = new Set(`ok okay so well just actually at on in of for with i i'd i'll me my we us let's lets go get got going come next want wants need needs like would could hi hey hello
 thanks thank you quick quickly real over up down out what's about how mean say said here's that's it's one ones over-to straight then now also first around area region mouth side patient's yours or neighbour neighbours neighbor`.trim().split(/\s+/));

function clauseOf(whole: readonly Item[], setting: Setting): Clause {
  // "13, not 23": what follows a late "not" is left out of the request.
  const refusedAt = whole.findIndex(({ concept }) => concept === "not");
  const commandAt = whole.findIndex(({ concept }) => COMMAND.has(concept));
  const late = refusedAt > 0 && commandAt >= 0 && commandAt < refusedAt && !whole.some(({ concept }) => concept === "why");
  // "Not 13, 23" is about 23.
  const instead = refusedAt >= 0 && commandAt < 0 && whole[refusedAt + 1]?.concept === "fdi";
  const clause = late ? [...whole.slice(0, refusedAt), ...whole.slice(refusedAt + 1).filter(({ concept }) => isPart(concept))
    .flatMap((item): Item[] => [{ concept: "except", text: "not" }, item])] : instead ? [...whole.slice(0, refusedAt), ...whole.slice(refusedAt + 2)] : whole;
  const has = (...concepts: Array<Item["concept"]>) => clause.some(({ concept }) => concepts.includes(concept));
  const at = (concept: Item["concept"]) => clause.findIndex((item) => item.concept === concept);
  // "Would a chain from 43 to 33 clear 44": what it might touch is not one of its ends.
  const meets = clause.findIndex(({ concept, text }) => (concept === "check" && /^clears?$/.test(text)) || (concept === "findings" && /^(touch|hit|bump|collid|clash|overlap|interfer|crash|run)/.test(text)));
  const ends = meets < 0 ? 0 : clause.slice(0, meets).filter(({ concept }) => concept === "fdi" || concept === "digit" || DIGITS[concept]).length;
  const told = teethIn(ends >= 2 || clause.slice(0, Math.max(meets, 0)).some(({ concept }) => concept === "upper" || concept === "lower") ? clause.slice(0, meets) : clause);
  const cut = at("except");
  const parts = [...new Set((cut < 0 ? clause : clause.slice(0, cut)).map(({ concept }) => concept).filter(isPart))];
  const except = cut < 0 ? [] : [...new Set(clause.slice(cut).map(({ concept }) => concept).filter(isPart))];
  const pointed = has("that", "here");
  const spec = told.numbers.length + told.named.length > 0;
  const draft: Draft = {
    intent: "fragment", teeth: told.numbers, named: told.named, parts, except,
    ...(told.arch ? { arch: told.arch } : {}), ...(told.side ? { side: told.side } : {}), ...(told.both ? { both: told.both } : {}),
    ...(pointed ? { that: true } : {}), ...(pointed && clause.some(({ concept, text }) => concept === "both" && text !== "pair") ? { two: true } : {}), ...(has("other") ? { flip: true } : {}), ...(has("all") || clause.some(({ text }) => text === "all but") ? { every: true } : {}),
  };
  const place = clause.find(({ concept }) => concept === "first" || concept === "second");
  if (place && !spec) draft.place = place.concept === "first" ? 1 : 2;
  const colour = clause.find(({ concept }) => concept === "colour");
  if (colour) draft.colour = colour.text as OTieColour;
  const elastic = clause.find(({ concept }) => concept === "class");
  if (elastic && elastic.text !== "class1") draft.elastic = elastic.text as ElasticClass;
  const unsure = clause.filter(({ concept, text }) => concept === "word" && !isKnown(text)).length;
  const negated = !late && at("not") >= 0 && !has("why") && clause.slice(at("not") + 1).some(({ concept }) => COMMAND.has(concept) || isPart(concept));
  // A name and a number that do not agree, or a number on the wrong side of the mouth.
  let conflict: string[] | null = null;
  if (told.numbers.length === 1 && told.named.length === 1 && !clause.slice(Math.min(told.numbersAt[0], told.namedAt[0]), Math.max(told.numbersAt[0], told.namedAt[0])).some(({ concept }) => concept === "to" || concept === "and" || concept === "between")) {
    const meant = candidates(told.named[0]);
    if (meant.includes(told.numbers[0])) draft.named = [];
    else conflict = [told.numbers[0], ...meant];
  }
  // "13 or 23" is for the clinician to say.
  const or = clause.findIndex(({ text }) => text === "or");
  if (or > 0 && told.numbers.length === 2 && told.numbersAt[0] < or && told.numbersAt[1] > or) conflict = told.numbers;
  // "I'm in the back room": a word of another meaning beside "back".
  const stray = has("back") && has("check");
  const spoken = clause.map(({ text }) => text).join(" ");
  const polite = /\b(can|could|would|will) (you|u)\b|\bplease\b/.test(spoken);
  const wonders = (!polite && (ASKS_ABOUT.test(spoken) || has("stop") && clause.some(({ text }) => text === "?"))) || ASKS_WHETHER.test(spoken);
  const prose = clause.some(({ concept, text }) => concept === "word" && !NAMING.has(text));
  const result = (intent: Intent, more: Partial<Draft> = {}): Clause => ({ draft: { ...draft, intent, ...more }, negated, unsure, stray, asks: has("why", "check", "findings"), refusal: null, conflict, wonders, prose, spoken, explicit: clause.some(({ text }) => EXPLICIT.test(text)) });
  const refuse = (refusal: Refusal, tool?: Clause["tool"]): Clause => ({ ...result("fragment"), refusal, tool });

  if (instead && !spec) return { ...result("keep"), negated: false };
  // "Not that one."
  if (at("not") >= 0 && pointed && !spec && !parts.length && !clause.some(({ concept }) => COMMAND.has(concept))) return { ...result("decline"), negated: false };
  const appliance = parts.some((part) => APPLIED.includes(part)) || has("class") || (told.numbers.length === 2 && Boolean(elasticBetween(told.numbers[0], told.numbers[1])));
  const says = (...words: string[]) => clause.some(({ text }) => words.includes(text));
  const biteWords = has("bite", "raise", "original");
  if (has("keep") && parts.length && !spec && !has("why", "hide", "off")) return { ...result("keep"), negated: false };
  const viewWords = has("front", "occlusal", "view") || has("from") || (has("arch") && !parts.length) || has("raise", "original");
  if (has("loops")) return refuse("loops");
  if (has("record")) return refuse("record");
  if (has("foreign")) return refuse("unknown");
  // A bite is raised; a wire, a bracket or a tooth is not.
  if (says("raise", "raising") && !has("bite") && (spec || parts.length)) return parts.includes("archwire") ? refuse("settings", "archwire") : refuse("move", "tooth");
  if (has("raise") && has("off", "remove", "hide", "away") && !parts.length && !spec) return result("bite", { raised: false });
  if ((has("differs") || (has("raise") && has("findings"))) && biteWords && !has("treatment")) return result("compare", { that: false });
  if (has("treatment") && !(has("view") && !has("force" as Concept))) return refuse("treatment");
  if (says("will") && appliance && !has("check", "preview", "why", "off", "show")) return refuse("treatment");
  if (spec && says("bring") && !has("focus", "show", "back") && !appliance) return refuse("move", "tooth");
  if (spec && says("bring", "pull", "push", "get") && says("down", "forward", "forwards", "inward", "outward", "over") && !appliance) return refuse("move", "tooth");
  if (has("move") && (spec || pointed || has("measure", "teeth", "tooth"))) return has("view") && !spec ? result("view", viewOf(clause, told)) : refuse("move", "tooth");
  if (has("measure") && !has("archwire", "ligatures")) return refuse(has("turn") ? "move" : "unknown", has("turn") ? "tooth" : undefined);
  if (has("whatif") && !(appliance && has("preview", "apply"))) return refuse(parts.length || spec ? "unknown" : "unknown");
  if (has("whatif") && clause.some(({ text }) => /happen/.test(text))) return refuse("treatment");

  if (has("settings") || (has("open") && (parts.length || has("tooth")) && !spec && !biteWords)) {
    const tool = parts[0] ?? (has("bite") ? "bite" : has("tooth") ? "tooth" : null);
    if (tool && tool !== "gingiva" && tool !== "brackets") return { ...result("open", { parts: [tool as Part] }), tool };
    if (has("settings")) return refuse("unknown");
  }
  if (has("undo") && parts.length && !spec && !has("why")) return result("show");
  const there = !parts.length && !spec ? backTo(clause, told) : null;
  if (there) return result(there.intent, there);
  if (has("undo") && !parts.length && !spec) return result("undo", { ...(clause.some(({ concept, text }) => concept === "undo" && GOING.test(text)) ? { loose: true } : {}), all: has("all") || clause.some(({ text }) => /everything|all back/.test(text)) });
  if (!spec && assents(clause, setting)) return result("approve");
  // "Do it in purple" changes what is shown; it does not accept it.
  if (has("approve") && !appliance && (spec || colour || elastic || told.side || told.arch || has("other", "sides"))) return result("fragment");
  if (has("approve") && (!appliance || (setting.proposal && !spec))) return refuse("approval");
  if (has("yes") && !appliance && !spec && !has("hide", "show", "focus", "decline")) return refuse(setting.proposal ? "approval" : "unknown");
  if (has("decline") || (has("no") && !has("why", "findings") && !COMMANDS.some((command) => has(command)) && !parts.length && !spec)) return result("decline");
  if (says("both bites", "two bites") && !clause.some(({ concept }) => COMMAND.has(concept) && concept !== "compare")) return result("compare", { that: false });
  if (has("compare")) {
    if (told.numbers.length === 2 && !biteWords) return result("focus");
    // "Compare it with 23" is about two teeth, not two bites.
    if (!biteWords && !parts.length && (spec || has("other"))) return result("focus", { beside: true, ...(told.both === "sides" ? { named: told.named.map((tooth) => ({ ...tooth, plural: true })) } : {}) });
    return result("compare", { that: !biteWords });
  }
  if (has("occlusal") && told.arch && !spec && !appliance) return result("view", viewOf(clause, told));
  // "class II 13–46 cannot go in", "is there room", "can 44 and 45 take a spring".
  const holds = /(^|(?<!let's|to|we|i) )(take|hold|accept|have) an?\b/.test(clause.map(({ text }) => text).join(" ")) && spec && appliance && !has("off", "focus");
  const mayPreview = has("can") && !clause.some(({ text }) => /^(can|could|may) (i|we)$/.test(text));
  // "A power chain" is one still to be chosen; "the power chain" is the one applied.
  const some = clause.some(({ concept, text }, i) => concept === "a" && text !== "any" && APPLIED.includes(clause.slice(i + 1).find((item) => !/^(colour|class|upper|lower|right|left|word)$/.test(item.concept))?.concept as Part));
  const clearance = meets >= 0 && clause[meets].concept === "check";
  if (has("inway") && !has("why")) {
    if (parts.length && !spec) return result("hide");
    if (!has("hide", "off", "away")) return result("explain");
  }
  // "Could I get a chain on the lower": with no ends named there is nothing to check yet.
  if (some && has("check") && !clearance && !spec && !has("class", "why", "findings")) return result("preview");
  if (has("why") || (has("findings") && spec) || holds || (has("check") && (appliance || has("bite")) && !has("show", "focus", "hide") && !(mayPreview && has("preview")))) return result("explain");
  if (clearance && (parts.length || spec || (pointed && setting.topic))) return result("explain");
  // "Any problem with the wire", "tell me about the lower chain".
  if (has("findings") && parts.some((part) => part === "archwire" || APPLIED.includes(part))) return result("explain");
  if (has("findings")) return pointed && setting.selected ? result("explain") : result("findings");

  if (has("change") && has("archwire") && !has("off")) return refuse("settings", "archwire");
  // Taken away for a moment, or from view, is hidden.
  if (has("remove") && parts.length && (has("temporary") || / (from|out of) (the )?(view|sight|picture|screen)\b/.test(spoken))) return result("hide");
  const tieOnly = parts.length === 1 && parts[0] === "ligatures";
  if (has("remove") || (has("away") && has("off", "remove") && !has("temporary") && parts.some((part) => APPLIED.includes(part)))) {
    if (parts.some((part) => !["gingiva", "brackets", "archwire"].includes(part))) return refuse("settings", parts.find((part) => !["gingiva", "brackets", "archwire"].includes(part)));
    if (parts.length) return result("hide");
    if (pointed) return refuse("settings", (setting.topic && partOf(setting.topic)?.part) || undefined);
  }
  if (tieOnly && has("preview", "apply", "change") && !has("off") && !has("show", "back")) return refuse("settings", "ligatures");
  if (has("preview", "apply", "change") && !has("off") && has("archwire") && !appliance && !has("back")) return refuse("settings", "archwire");

  if (setting.proposal && has("off", "hide", "remove") && !parts.length && !spec && !draft.every) return result("decline");
  if (has("off", "hide") || (has("away") && !has("focus") && (parts.length || has("all")))) {
    return has("back") && !has("hide", "off") ? result("show") : result(has("only") && !draft.every ? "only" : "hide");
  }
  if (has("keep")) return { ...result("keep"), negated: false };
  const just = clause.findIndex(({ text }) => text === "just");
  const alone = has("only") || (just >= 0 && !has("focus", "preview", "hide") && ["the", "teeth", "upper", "lower"].includes(clause[just + 1]?.concept));
  if (alone && !has("preview") && (has("teeth") || parts.length || has("arch") || (told.arch && !spec))) {
    return has("teeth") || parts.length ? result("only") : result("view", viewOf(clause, told));
  }
  if (some && has("show", "focus") && !has("back", "again")) return result("preview");
  if (has("raise") && !(has("original") && !has("bite"))) return result("bite", { raised: true });
  if (has("original")) return result("bite", { raised: false });
  if (has("open") && has("bite")) return result("bite", { raised: true });

  if (has("zoomout") && !parts.length && !spec) return result("view", { view: null });
  if (has("preview") && has("front") && !spec && !parts.length) return result("view", viewOf(clause, told));
  if (has("change") && has("show") && parts.length && !spec && !colour) return result("show"); // "make it visible"
  if (has("preview", "apply") || (has("change") && (appliance || colour || pointed))) {
    if (has("back") && parts.length && !spec) return result("show");
    if (has("apply") && !appliance && !spec) return refuse("approval");
    if (appliance) return result("preview");
    if (has("ligatures")) return refuse("settings", "ligatures");
    if (!spec && !parts.length && (colour || has("other", "sides") || told.side || told.arch || has("class"))) return result("fragment");
    if (has("focus") || (has("show") && spec)) return result("focus");
    // "Put" on two teeth, or on nothing in particular, says too little.
    if (spec || !parts.length) return result(pointed && !spec && !says("preview", "try", "try out", "draw", "test", "simulate", "illustrate", "demonstrate", "add") ? "keep" : "preview", {});
    return result("show");
  }
  if (has("show", "back")) {
    if (has("from") && !spec && !parts.length && (has("front") || told.side)) return result("view", viewOf(clause, told));
    if (appliance) {
      const definite = clause.some(({ concept }, i) => concept === "the" && clause.slice(i + 1).some((item) => isPart(item.concept)));
      const particular = spec || has("class");
      if (particular && !definite && !has("again", "back")) return result("preview");
      return result("show");
    }
    if (parts.length || draft.every || has("teeth")) return result("show");
    if (spec) return result("focus");
    if (viewWords || told.arch || told.side) return result("view", viewOf(clause, told));
    if (pointed && has("again", "back")) return result("show");
    return has("back") && !pointed ? result("undo", { loose: true }) : result("focus");
  }
  if (has("zoomout")) return result("view", { view: null });
  if (has("focus", "select")) {
    if (has("from") && !spec && (has("front") || told.side)) return result("view", viewOf(clause, told));
    if (!spec && !pointed && (has("arch") || has("front", "occlusal") || (has("view") && (told.arch || told.side)))) return result("view", viewOf(clause, told));
    if (!spec && parts.length) return result("show");
    return result(has("select") && !has("focus") ? "select" : "focus");
  }
  if ((has("turn") || viewWords || has("from")) && !appliance) {
    if (has("turn") && spec) return refuse("move", "tooth");
    // "And the lower arch?" goes on with what was asked before.
    if (setting.last && ["preview", "hide", "explain"].includes(setting.last.intent) &&
      !clause.some(({ concept }) => COMMAND.has(concept) || concept === "view" || concept === "from" || concept === "occlusal" || concept === "front")) return result("fragment");
    if (has("front", "occlusal") || told.arch || told.side) {
      if (has("turn", "front", "occlusal", "view", "from", "arch")) return result(spec ? "focus" : "view", spec ? {} : viewOf(clause, told));
    } else if (has("turn")) return refuse("unknown");
  }
  if (has("close")) return spec || parts.length || told.arch || told.side ? refuse("unknown") : result("close");
  // "I need a class II elastic on the left" asks to see one.
  if (appliance && (spec || has("class") || some) && says("need", "want", "like", "love") && !says("needs")) return result("preview");
  // "Can a chain go from 45 to 35"
  if (appliance && (spec || has("class")) && /^(?:(?:and|so|ok|okay|then|now) )*(?:can|could|will|would) (?!you\b|u\b|i\b|we\b)/.test(spoken)) return result("explain");
  return result("fragment");
}

function viewOf(clause: readonly Item[], { arch, side }: { arch?: Arch; side?: Side }): { view?: ViewName } {
  const has = (concept: Concept) => clause.some((item) => item.concept === concept);
  if (arch) return { view: arch === "upper" ? "Upper" : "Lower" };
  if (has("front")) return { view: "Front" };
  if (side) return { view: side === "right" ? "Right" : "Left" };
  return {};
}

// ---------------------------------------------------------------------------
// Drafts to operations

const label = (fdi: string) => fdi;
const archName = (arch: Arch) => (arch === "upper" ? "Upper" : "Lower");
const question = (need: Need, ask: string, draft: Draft, choices: Choice[] = [], among?: string[]): Question => ({ need, ask, draft, choices, ...(among ? { among } : {}) });
const pickTooth = (ask: string, draft: Draft, teeth: readonly string[]) =>
  question("tooth", ask, draft, teeth.length > 6 ? [] : teeth.map((fdi) => ({ label: label(fdi), draft: { ...draft, teeth: [fdi], named: [], that: undefined } })), [...teeth]);

type Settled = { operations: Operation[]; question?: Question; refusal?: Reading["refusal"] };

// The teeth a draft means, or the question that is left.
function teethOf(draft: Draft, setting: Setting): { teeth: string[] } | { question: Question } | { refusal: Reading["refusal"] } {
  const missing = draft.teeth.find((fdi) => !setting.model.includes(fdi));
  if (missing) {
    return { refusal: { kind: "tooth", say: /^[1-4][1-8]$/.test(missing) ? `Tooth ${missing} is not in this model.` : `${missing} is not an FDI tooth number.` } };
  }
  const teeth = [...draft.teeth];
  for (const named of draft.named) {
    if (/[89]/.test(named.digits.join())) return { question: question("tooth", "Which tooth, by its two-digit FDI number?", { ...draft, named: [] }) };
    const meant = candidates(named).filter((fdi) => setting.model.includes(fdi));
    if (!meant.length) return { refusal: { kind: "tooth", say: "That tooth is not in this model." } };
    if (meant.length === 1 || (named.plural && (named.arch || draft.named.length === 1) && !(named.side && !named.arch))) teeth.push(...meant);
    else return { question: pickTooth("Which tooth?", { ...draft, named: draft.named.filter((item) => item !== named), teeth }, meant) };
  }
  return { teeth: [...new Set(teeth)] };
}

// What one appliance still needs, from what was said and what is applied.
function appliancesOf(draft: Draft, setting: Setting, explaining: boolean): { appliances: Appliance[] } | { question: Question } | { refusal: Reading["refusal"] } {
  const ends = teethSpan(draft, setting);
  if ("refusal" in ends || "question" in ends) return ends;
  // "The upper front six" is a span from its first tooth to its last.
  const row = [...ends.teeth].sort((a, b) => archPosition(a) - archPosition(b));
  const whole = row.length > 2 && new Set(row.map(archOf)).size === 1 && new Set(row).size === archPosition(row[row.length - 1]) - archPosition(row[0]) + (row[0][0] === row[row.length - 1][0] ? 1 : 0);
  const teeth = whole ? [row[0], row[row.length - 1]] : ends.teeth;
  const pairElastic = teeth.length === 2 ? elasticBetween(teeth[0], teeth[1]) : null;
  const kinds = draft.parts.filter((part) => APPLIED.includes(part));
  const kind = kinds[0] ?? (draft.elastic || pairElastic ? "elastics" : null);
  if (kinds.length > 1) return { question: question("what", "One appliance at a time: which first?", draft, kinds.map((part) => ({ label: PART_NAME[part], draft: { ...draft, parts: [part] } }))) };
  if (!kind) {
    return { question: question("what", teeth.length === 2 ? `Which appliance between ${teeth[0]} and ${teeth[1]}?` : "Which appliance?", draft,
      (["chain", "spring"] as const).map((part) => ({ label: PART_NAME[part], draft: { ...draft, parts: [part] } }))) };
  }
  if (kind === "elastics") {
    if (teeth.length === 2 && !pairElastic) {
      return { refusal: { kind: "span", say: `Elastics run 13–46 or 16–43 on the right, 23–36 or 26–33 on the left, not ${teeth[0]}–${teeth[1]}.` } };
    }
    const elastic = pairElastic?.elastic ?? draft.elastic;
    if (pairElastic && ((draft.side && draft.side !== pairElastic.side) || (draft.elastic && draft.elastic !== pairElastic.elastic))) {
      const said = draft.side && draft.side !== pairElastic.side ? `on the patient's ${pairElastic.side}` : pairElastic.elastic === "class2" ? "Class II" : "Class III";
      const other = draft.side && draft.side !== pairElastic.side ? { side: draft.side, elastic: pairElastic.elastic } : { side: pairElastic.side, elastic: draft.elastic! };
      return { question: question("side", `${teeth.join("–")} is ${said}. Which one?`, draft, [pairElastic, other].map((item) => ({ label: elasticName(item), draft: { ...draft, teeth: [], named: [], ...item } }))) };
    }
    const sides: Side[] = draft.both === "sides" ? [...SIDES] : pairElastic ? [pairElastic.side] : draft.side ? [draft.side] : teeth.length === 1 ? [sideOf(teeth[0])] : [];
    if (!elastic) {
      return { question: question("class", "Class II or Class III?", draft, (["class2", "class3"] as const).map((item) => ({ label: item === "class2" ? "Class II" : "Class III", draft: { ...draft, elastic: item } }))) };
    }
    if (!sides.length) {
      return { question: question("side", "The patient's right or left?", draft, SIDES.map((side) => ({ label: side === "right" ? "Right" : "Left", draft: { ...draft, side } }))) };
    }
    return { appliances: sides.map((side) => ({ kind: "elastic", side, elastic })) };
  }
  // A chain or spring already there is the one meant, when no teeth are named.
  if (!teeth.length && kind === "chain") {
    const applied = ARCHES.filter((arch) => setting.chains[arch] && (!draft.arch || draft.arch === arch));
    if (applied.length === 1 && (draft.colour || explaining)) {
      const chain = setting.chains[applied[0]]!;
      return { appliances: [{ kind, arch: applied[0], start: chain.start, end: chain.end, colour: draft.colour ?? chain.colour }] };
    }
  }
  const tooth = teeth[0];
  const arch = tooth ? archOf(tooth) : draft.arch;
  if (tooth && draft.arch && teeth.length === 2 && archOf(teeth[0]) === archOf(teeth[1]) && draft.arch !== arch) {
    return { question: question("arch", `${teeth[0]}–${teeth[1]} is on the ${arch} arch. Which one?`, draft, [teeth, teeth.map(crossed)].map((pair) => ({ label: pair.join("–"), draft: { ...draft, teeth: pair, named: [], arch: archOf(pair[0]) } }))) };
  }
  if (teeth.length === 2 && archOf(teeth[0]) !== archOf(teeth[1])) {
    return { refusal: { kind: "span", say: `A ${PART_NAME[kind as Part]} stays in one arch: ${teeth[0]} and ${teeth[1]} are not in the same one.` } };
  }
  if (teeth.length < 2) {
    const which = kind === "spring" ? "Between which two neighbouring teeth?" : arch ? `${archName(arch)} chain: from which tooth to which?` : "From which tooth to which?";
    return { question: question("span", teeth.length ? `${teeth[0]} to which tooth?` : which, { ...draft, teeth, named: [] }) };
  }
  if (teeth.length > 2) return { question: question("span", "Which two teeth are its ends?", { ...draft, teeth: [], named: [] }) };
  const off = teeth.find((fdi) => !POWER_CHAIN_SEQUENCE[arch!].includes(fdi));
  const [start, end] = [...teeth].sort((a, b) => archPosition(a) - archPosition(b));
  if (kind === "spring") {
    if (!off && archPosition(end) - archPosition(start) !== 1 && !(start[1] === "1" && end[1] === "1")) {
      return { refusal: { kind: "span", say: `${start} and ${end} are not neighbours: a spring sits between two adjacent brackets.` } };
    }
    return { appliances: [{ kind, arch: arch!, start, end }] };
  }
  return { appliances: [{ kind: "chain", arch: arch!, start, end, ...(draft.colour ? { colour: draft.colour } : {}) }] };
}
const elasticName = ({ side, elastic }: { side: Side; elastic: ElasticClass }) => {
  const { canine, molar } = INTERARCH_ELASTIC_ENDS[side][elastic];
  return elastic === "class2" ? `${canine}–${molar}` : `${molar}–${canine}`;
};

// Two ends of the same name are one on either side: "canine to canine".
function teethSpan(draft: Draft, setting: Setting): { teeth: string[] } | { question: Question } | { refusal: Reading["refusal"] } {
  const [a, b] = draft.named;
  if (a && b && !draft.teeth.length && draft.named.length === 2 && a.digits.length === 1 && a.digits[0] === b.digits[0] && !a.side && !b.side) {
    const arch = a.arch ?? b.arch ?? draft.arch;
    if (!arch) return { question: question("arch", "Upper or lower?", draft, ARCHES.map((item) => ({ label: archName(item), draft: { ...draft, arch: item } }))) };
    return { teeth: SIDES.map((side) => quadrantOf(arch, side) + a.digits[0]) };
  }
  const one = draft.named.length === 1 && draft.named[0].plural && draft.named[0].digits.length === 1 && !draft.teeth.length ? draft.named[0] : null;
  if (one && !one.arch) return { question: question("arch", "Upper or lower?", draft, ARCHES.map((item) => ({ label: archName(item), draft: { ...draft, arch: item, named: [{ ...one, arch: item }] } }))) };
  return teethOf(draft, setting);
}

const topicOf = (appliance: Appliance): Topic => appliance;
export const partOf = (topic: Topic): PartAt | null => (topic.kind === "part" ? topic.at
  : topic.kind === "elastic" ? { part: "elastics", side: topic.side } : topic.kind === "chain" || topic.kind === "spring" ? { part: topic.kind, arch: topic.arch } : null);

function partsAt(draft: Draft): PartAt[] {
  const all = draft.every || draft.intent === "only" ? PARTS.filter((part) => !draft.except.includes(part) && !(draft.intent === "only" && draft.parts.includes(part))) : draft.parts.filter((part) => !draft.except.includes(part));
  return all.flatMap((part): PartAt[] => {
    if (draft.every || draft.intent === "only") return [{ part }];
    if (part === "elastics") return [{ part, ...(draft.side && draft.both !== "sides" ? { side: draft.side } : draft.teeth.length === 2 && elasticBetween(draft.teeth[0], draft.teeth[1]) ? { side: sideOf(draft.teeth[0]) } : {}) }];
    const arch = draft.arch ?? (draft.teeth.length ? archOf(draft.teeth[0]) : undefined);
    return [{ part, ...(arch && draft.both !== "arches" ? { arch } : {}) }];
  });
}

function settle(draft: Draft, setting: Setting): Settled {
  const only = (operation: Operation): Settled => ({ operations: [operation] });
  const which = (need: Need, ask: string, choices: Choice[] = []): Settled => ({ operations: [], question: question(need, ask, draft, choices) });
  switch (draft.intent) {
    case "back": return only({ op: "back" });
    case "undo": return only({ op: "undo", all: Boolean(draft.all), ...(draft.loose ? { loose: true } : {}) });
    case "approve": return only({ op: "approve" });
    case "decline": return only({ op: "decline" });
    case "close": return only({ op: "close" });
    case "findings": return only({ op: "findings" });
    case "bite": return only({ op: "bite", raised: Boolean(draft.raised) });
    case "open": return only({ op: "open", tool: draft.parts[0] });
    case "keep": return { operations: [] };
    case "compare":
      if (draft.that && (!setting.topic || draft.parts.length || draft.arch || draft.side || draft.both)) {
        return which("what", "Compare the original bite with the bite raisers?", [{ label: "Compare bites", draft: { ...draft, that: false, teeth: [], named: [], parts: [], arch: undefined, side: undefined, both: undefined } }]);
      }
      // "Compare 44 in both bites"
      if (draft.teeth.length === 1) return { operations: [{ op: "focus", teeth: draft.teeth }, { op: "compare" }] };
      return only({ op: "compare" });
    case "view":
      if (draft.view !== undefined) return only({ op: "view", view: draft.view });
      return which("what", "Which view?", (["Front", "Right", "Left", "Upper", "Lower"] as const).map((view) => ({ label: view, draft: { ...draft, view } })));
    case "hide": case "show": case "only": {
      const on = draft.intent === "show";
      if (!draft.parts.length && !draft.every && draft.intent !== "only") {
        if (draft.two && on && setting.hidden?.length === 2) return only({ op: "visible", parts: [...setting.hidden], on });
        const about = draft.that && !draft.two && setting.topic && partOf(setting.topic);
        if (about) return only({ op: "visible", parts: [about], on });
        if (on && (draft.teeth.length || draft.named.length)) return settle({ ...draft, intent: "focus" }, setting);
        return which("what", on ? "Show what?" : "Hide what?", (["gingiva", "brackets", "archwire"] as const).map((part) => ({ label: part === "gingiva" ? "Gums" : part === "brackets" ? "Brackets" : "Wires", draft: { ...draft, parts: [part], that: undefined } })));
      }
      const parts = partsAt(draft);
      const every = draft.every || draft.intent === "only" ? { every: true as const } : {};
      const shown: Operation[] = draft.intent === "only" && draft.parts.length ? [{ op: "visible", parts: draft.parts.map((part) => ({ part })), on: true, every: true }] : [];
      return { operations: [...shown, { op: "visible", parts, on, ...every }] };
    }
    case "focus": case "select": {
      if (draft.teeth.length === 1 && !draft.named.length) {
        const [fdi] = draft.teeth;
        const wrong = (draft.side && draft.side !== sideOf(fdi)) || (draft.arch && draft.arch !== archOf(fdi));
        if (wrong && setting.model.includes(fdi)) {
          const other = quadrantOf(draft.arch ?? archOf(fdi), draft.side ?? sideOf(fdi)) + fdi[1];
          return { operations: [], question: pickTooth(`${fdi} is ${archOf(fdi)} ${sideOf(fdi)}. Which tooth?`, { ...draft, teeth: [], arch: undefined, side: undefined }, [fdi, other]) };
        }
      }
      const found = teethOf(draft, setting);
      if ("question" in found) return { operations: [], question: found.question };
      if ("refusal" in found) return { operations: [], refusal: found.refusal };
      let { teeth } = found;
      if (draft.beside && teeth.length < 2) {
        const spoken = setting.topic?.kind === "tooth" ? setting.topic.fdi : setting.teeth.length === 1 ? setting.teeth[0] : setting.selected;
        const other = teeth[0] ?? (draft.flip && spoken ? mirrored(spoken) : undefined);
        if (!spoken || !other || spoken === other) return { operations: [], question: question("tooth", other ?? spoken ? `Compare ${other ?? spoken} with which tooth?` : "Compare which two teeth?", { ...draft, teeth: other ?? spoken ? [(other ?? spoken)!] : [], named: [], that: undefined, flip: undefined }) };
        teeth = [spoken, other];
      }
      if (!teeth.length) {
        if (setting.selected) teeth = [setting.selected];
        else if (setting.teeth.length === 1) teeth = [...setting.teeth];
        else return { operations: [], question: pickTooth("Which tooth?", { ...draft, that: undefined }, setting.teeth) };
      }
      return only(draft.intent === "select" && teeth.length === 1 ? { op: "select", fdi: teeth[0] } : { op: "focus", teeth });
    }
    case "explain": {
      const named = draft.elastic || (draft.teeth.length + draft.named.length) === 2;
      if (named) {
        const found = appliancesOf(draft, setting, true);
        if ("question" in found) return { operations: [], question: found.question };
        if ("refusal" in found) return { operations: [], refusal: found.refusal };
        return { operations: found.appliances.map((about) => ({ op: "explain", about: topicOf(about) })) };
      }
      if (draft.parts.length) return only({ op: "explain", about: { kind: "part", at: partsAt({ ...draft, every: undefined })[0] ?? { part: draft.parts[0] } } });
      if (draft.teeth.length || draft.named.length) {
        const found = teethOf(draft, setting);
        if ("question" in found) return { operations: [], question: found.question };
        if ("refusal" in found) return { operations: [], refusal: found.refusal };
        return only({ op: "explain", about: { kind: "tooth", fdi: found.teeth[0] } });
      }
      if (setting.topic) return only({ op: "explain", about: setting.topic });
      if (setting.selected) return only({ op: "explain", about: { kind: "tooth", fdi: setting.selected } });
      return which("what", "Explain what?");
    }
    case "preview": {
      // "Ok, preview it", of the one just explained.
      const { topic } = setting;
      if (draft.that && !draft.parts.length && !draft.teeth.length && !draft.named.length && !draft.elastic && !draft.flip && (topic?.kind === "chain" || topic?.kind === "spring" || topic?.kind === "elastic")) {
        return only({ op: "preview", appliances: [topic.kind === "chain" && draft.colour ? { ...topic, colour: draft.colour } : topic] });
      }
      const found = appliancesOf(draft, setting, false);
      if ("question" in found) return { operations: [], question: found.question };
      if ("refusal" in found) return { operations: [], refusal: found.refusal };
      return only({ op: "preview", appliances: found.appliances });
    }
    default: return { operations: [], refusal: { kind: "unknown" } };
  }
}

// ---------------------------------------------------------------------------
// Follow-ups

const empty = ({ teeth, named, arch, side, both, parts, elastic, colour, view, raised, flip, every, place }: Draft) =>
  !place && !teeth.length && !named.length && !arch && !side && !both && !parts.length && !elastic && !colour && view === undefined && raised === undefined && !flip && !every;

// An answer to the question that was asked.
function answered({ need, draft, among, choices }: Question, said: Draft): Draft | null {
  if (need === "tooth" && among) {
    if (said.teeth.length) return { ...draft, teeth: [...draft.teeth, ...said.teeth], named: [] };
    const named = said.named[0];
    const inRow = [...new Set(among.map((fdi) => fdi[1]))].sort();
    const [arch, side, digits] = [named?.arch ?? said.arch, named?.side ?? said.side, named?.digits ?? (said.place && inRow.length > 1 ? [inRow[said.place - 1]] : undefined)];
    const left = among.filter((fdi) => (!arch || archOf(fdi) === arch) && (!side || sideOf(fdi) === side) && (!digits || digits.includes(fdi[1])));
    if (!arch && !side && !digits) return null;
    const all = [...new Set([...left.map((fdi) => fdi[1])])];
    const sides = [...new Set(left.map(sideOf))], arches = [...new Set(left.map(archOf))];
    return { ...draft, named: [...draft.named, { digits: all, ...(arches.length === 1 ? { arch: arches[0] } : {}), ...(sides.length === 1 ? { side: sides[0] } : {}) }] };
  }
  const next: Draft = {
    ...draft,
    teeth: said.teeth.length ? [...(draft.teeth.length === 1 && said.teeth.length === 1 ? draft.teeth : []), ...said.teeth] : draft.teeth,
    named: said.named.length ? said.named.map((item) => ({ ...item, arch: item.arch ?? draft.arch })) : draft.named,
    arch: said.arch ?? draft.arch, side: said.side ?? draft.side, both: said.both ?? draft.both,
    elastic: said.elastic ?? draft.elastic, colour: said.colour ?? draft.colour,
    parts: said.parts.length ? [...new Set([...draft.parts, ...said.parts])] : draft.parts,
    ...(said.view !== undefined ? { view: said.view } : {}),
  };
  if (need === "arch" && said.arch) next.named = next.named.map((item) => ({ ...item, arch: said.arch }));
  if (need === "arch" || need === "side") {
    const chosen = choices.find((choice) => (said.arch && choice.draft.arch === said.arch) || (said.side && choice.draft.side === said.side));
    if (chosen) return chosen.draft;
  }
  return next;
}

// "Same on the left", "and 15?", "make it blue": the last request again, with
// what was said in place of its own.
function again(last: Draft, said: Draft): Draft | null {
  const turned = said.flip || (said.side && last.intent !== "view") ? { from: last, side: said.side } : null;
  const next: Draft = { ...last };
  if (said.teeth.length || said.named.length) {
    if (last.intent === "view" || last.intent === "bite") return { ...said, intent: "focus" };
    Object.assign(next, { teeth: said.teeth, named: said.named, side: said.side, arch: said.arch, elastic: said.elastic });
    if (last.intent === "hide" || last.intent === "show") return null;
  } else {
    if (said.parts.length) {
      if (last.intent === "hide" || last.intent === "show") Object.assign(next, { parts: said.parts, arch: said.arch, side: said.side, teeth: [], every: undefined, except: [] });
      else if (last.intent === "preview" || last.intent === "explain") Object.assign(next, { parts: said.parts, ...(said.arch ? { arch: said.arch } : {}) });
      else return null;
    }
    if (turned) {
      const side = turned.side;
      const flips = (fdi: string) => !side || sideOf(fdi) !== side;
      next.teeth = last.teeth.map((fdi) => (flips(fdi) ? mirrored(fdi) : fdi));
      next.named = last.named.map((item) => ({ ...item, side: side ?? (item.side === "right" ? "left" : item.side === "left" ? "right" : undefined) }));
      const before = last.side ?? (last.teeth[0] ? sideOf(last.teeth[0]) : undefined);
      next.side = last.side || !last.teeth.length ? side ?? (before === "right" ? "left" : before === "left" ? "right" : undefined) : undefined;
      if (!next.side && !next.teeth.length && !next.named.length) return null;
    }
    if (said.arch && !said.parts.length) {
      next.teeth = next.teeth.map((fdi) => (archOf(fdi) === said.arch ? fdi : crossed(fdi)));
      next.named = next.named.map((item) => ({ ...item, arch: said.arch }));
      if (last.arch || last.parts.length) next.arch = said.arch;
      if (last.intent === "view") next.view = said.arch === "upper" ? "Upper" : "Lower";
    }
    if (said.both) next.both = said.both;
    if (said.elastic) Object.assign(next, { elastic: said.elastic, teeth: [], named: [], side: last.side ?? (last.teeth[0] ? sideOf(last.teeth[0]) : undefined) });
    if (said.colour) next.colour = said.colour;
    if (last.intent === "view" && said.side) next.view = said.side === "right" ? "Right" : "Left";
  }
  return next;
}

const NOTHING: Reading = { operations: [], kept: [], question: null, refusal: null, last: null };
// Assent was spoken of and not given.
const pending = ({ proposal }: Setting): Reading => ({
  ...NOTHING, refusal: { kind: "approval", say: proposal ? "This preview is still awaiting approval. Press Approve or type \u201capprove\u201d." : "There is no preview to approve." },
});
const offer = (meant: Draft, operations: readonly Operation[]): Reading =>
  ({ ...NOTHING, question: question("what", "Did you mean this?", meant, [{ label: operations.map(shortly).join(", "), draft: meant }]) });

// An operation in as few words as a button has.
export function shortly(operation: Operation): string {
  switch (operation.op) {
    case "focus": return `Focus ${operation.teeth.join(" and ")}`;
    case "select": return `Select ${operation.fdi}`;
    case "view": return operation.view ? `${operation.view} view` : "Whole model";
    case "visible": return `${operation.on ? "Show" : "Hide"} ${operation.every ? "everything else" : operation.parts.map(({ part, arch, side }) => [arch ?? side, PART_NAME[part]].filter(Boolean).join(" ")).join(" and ")}`;
    case "bite": return operation.raised ? "Raise the bite" : "Original bite";
    case "compare": return "Compare bites";
    case "findings": return "List findings";
    case "explain": return operation.about.kind === "tooth" ? `Explain ${operation.about.fdi}` : operation.about.kind === "part" || operation.about.kind === "bite" ? "Explain" : `Explain ${spanLabel(operation.about)}`;
    case "preview": return `Preview ${operation.appliances.map(spanLabel).join(" and ")}`;
    case "back": return "Previous view";
    case "undo": return "Put it back";
    case "decline": return "Decline the preview";
    case "open": return "Open settings";
    default: return "";
  }
}
export const spanLabel = (item: Appliance) => (item.kind === "elastic" ? elasticName(item) : `${item.start}–${item.end}`);

const GUESSED: Partial<Record<GuessKind, Partial<Draft> & { intent: Intent }>> = {
  focus: { intent: "focus" }, view: { intent: "view" }, hide: { intent: "hide" }, show: { intent: "show" }, bite: { intent: "bite", raised: true },
  compare: { intent: "compare", that: false }, explain: { intent: "explain" }, findings: { intent: "findings" }, preview: { intent: "preview" }, undo: { intent: "undo" },
};

// Where the rules do not place a request, the learned matcher may name what was
// probably meant. It is offered as one button, never carried out.
export const unplaced = (reading: Reading, setting: Setting) => reading.refusal?.kind === "unknown" && !reading.refusal.say && !setting.question;
export function secondOpinion(reading: Reading, words: readonly string[], setting: Setting, found: { kind: GuessKind } | null): Reading {
  if (!found || !unplaced(reading, setting)) return reading;
  const clause = items(words);
  if (["treatment", "loops", "move", "record", "settings"].includes(found.kind)) return { ...reading, refusal: { kind: found.kind as Refusal } };
  const meant = GUESSED[found.kind];
  if (!meant || clause.some(({ concept }) => concept === "not" || concept === "foreign")) return reading;
  const { draft, conflict } = clauseOf(clause, setting);
  const told = { ...draft, ...meant, ...(meant.intent === "view" ? viewOf(clause, draft) : {}) };
  // Something in it has to be the viewer's own.
  if (conflict || (empty(draft) && !draft.that && !["findings", "compare"].includes(meant.intent))) return reading;
  const done = settle(told, setting);
  if (done.question || done.refusal || !done.operations.length) return reading;
  return offer(told, done.operations);
}

// Reads one request. `setting` holds what was said and shown before it.
export function read(text: string, setting: Setting): Reading {
  const words = wordsOf(text);
  const rules = understand(words, setting);
  const reading = unplaced(rules, setting) ? secondOpinion(rules, words, setting, guess(words)) : rules;
  return !setting.proposal || reading.operations.length || staysWith(items(words), setting) ? reading : { ...reading, apart: true };
}

// The rules alone.
export function understand(words: readonly string[], setting: Setting): Reading {
  const asked = setting.question;
  // "Yes" to the one thing that was offered.
  if (asked?.choices.length === 1 && words.some((word) => /^[a-z]/.test(word) && !/^(it|that|please)$/.test(word)) && words.every((word) => /^(yes|yep|yeah|yup|sure|ok|okay|please|correct|do|it|that|exactly|[,.!])$/.test(word)) && words.length) return choose(asked.choices[0], setting);
  const all = items(words);
  const said = clauses(all).map((clause) => clauseOf(clause, setting));
  if (!said.length) return { ...NOTHING, refusal: { kind: "unknown" } };
  const kept: string[] = [];
  const operations: Operation[] = [];
  let last: Draft | null = null;
  // "Two", to "Class II or Class III?"
  if (setting.question?.need === "class" && words.length === 1 && /^(two|three|ii|iii|2|3)$/.test(words[0])) {
    return choose(setting.question.choices[/^(two|ii|2)$/.test(words[0]) ? 0 : 1], setting);
  }
  let now = setting;
  const length = all.filter(({ concept }) => concept !== "stop").length;
  const unsure = said.reduce((sum, clause) => sum + clause.unsure, 0);
  // One word it knows among others it does not is not a request.
  const telling = all.filter(({ concept }) => !["word", "stop", "the", "a", "and", "to", "can", "same", "here", "from"].includes(concept)).length;
  if (unsure > 0 && telling < 2 && !setting.question) return { ...NOTHING, refusal: { kind: "unknown" } };
  // "Hide", to "The elastics: hide or show?"
  if (setting.question?.need === "what" && said.length === 1 && !unsure && empty(said[0].draft) && setting.question.draft.parts.length && ["hide", "show", "preview", "explain"].includes(said[0].draft.intent)) {
    const draft = { ...setting.question.draft, intent: said[0].draft.intent };
    const done = settle(draft, setting);
    return { ...NOTHING, operations: done.operations, question: done.question ?? null, refusal: done.refusal ?? null, last: draft };
  }
  for (const [i, clause] of said.entries()) {
    let { draft } = clause;
    if (clause.refusal && clause.negated) {
      kept.push(...(draft.parts.length ? draft.parts.map((part) => PART_NAME[part]) : [""]));
      continue;
    }
    if (clause.refusal === "approval") return pending(setting);
    if (clause.refusal) return { ...NOTHING, refusal: { kind: clause.refusal, tool: clause.tool } };
    if (unsure > 0 && unsure * 2 >= length - unsure) return { ...NOTHING, refusal: { kind: "unknown" } };
    // "Are the wires hidden?" and "does it show?" are questions, not commands.
    if (ASKS_WHETHER.test(clause.spoken) && ["show", "hide", "only", "bite", "view", "back"].includes(draft.intent)) return { ...NOTHING, refusal: { kind: "unknown" } };
    if (clause.negated) {
      // "I don't want to see the gums" asks for them to go; any other "don't"
      // leaves things as they are.
      if (draft.intent === "show" && (draft.parts.length || draft.every)) draft = { ...draft, intent: "hide" };
      else {
        kept.push(...(draft.parts.length ? draft.parts.map((part) => PART_NAME[part]) : [""]));
        continue;
      }
    }
    if (draft.intent === "keep") {
      kept.push(...(draft.parts.length ? draft.parts.map((part) => PART_NAME[part]) : [""]));
      continue;
    }
    if (clause.conflict) {
      const meant = clause.conflict.filter((fdi) => setting.model.includes(fdi));
      return { ...NOTHING, question: pickTooth(`${clause.conflict[0]} is ${archOf(clause.conflict[0])} ${sideOf(clause.conflict[0])}. Which tooth?`, { ...draft, intent: draft.intent === "fragment" ? "focus" : draft.intent, teeth: [], named: [], arch: undefined, side: undefined }, meant) };
    }
    if (draft.intent === "fragment") {
      const before = i ? last : setting.last;
      // "That one", alone: the tooth spoken of, or the question which.
      if (!asked && draft.that && all.every(({ concept }) => ["that", "the", "stop"].includes(concept))) {
        const done = settle({ ...draft, intent: "focus" }, now);
        return { ...NOTHING, operations: done.operations, question: done.question ?? null };
      }
      if (empty(draft) || clause.unsure > 1) return { ...NOTHING, refusal: { kind: "unknown" } };
      const filled: Draft | null = !i && setting.question && !clause.unsure ? answered(setting.question, draft) : null;
      const next = filled ?? (before && !clause.unsure ? again(before, draft) : null);
      // Something is said of a tooth, and nothing asked for: offered, not done.
      if (!filled && clause.prose && !clause.unsure && (draft.teeth.length || draft.named.length) && !draft.parts.length && !draft.elastic) {
        const meant: Draft = { ...draft, intent: "focus" };
        const done = settle(meant, now);
        return done.operations.length ? offer(meant, done.operations) : { ...NOTHING, question: done.question ?? null, refusal: done.refusal ?? null };
      }
      const about = appliancesOf(draft, setting, false);
      if (next) draft = next;
      // What it is about is clear and what to do is not: one question, no guess.
      else if (draft.elastic || (draft.parts.includes("elastics") && (draft.side || draft.both)) || (draft.parts.some((part) => APPLIED.includes(part)) && draft.teeth.length + draft.named.length) || (draft.teeth.length === 2 && elasticBetween(draft.teeth[0], draft.teeth[1]))) {
        if ("question" in about) return { ...NOTHING, question: { ...about.question, draft: { ...about.question.draft, intent: "preview" }, choices: about.question.choices.map((choice) => ({ ...choice, draft: { ...choice.draft, intent: "preview" } })) } };
        if ("refusal" in about) return { ...NOTHING, refusal: about.refusal };
        return { ...NOTHING, question: question("what", "Preview it, or check whether it can be drawn?", draft, (["preview", "explain"] as const).map((intent) => ({ label: intent === "preview" ? "Preview" : "Check", draft: { ...draft, intent } }))) };
      } else if (draft.parts.length) {
        return { ...NOTHING, question: question("what", `The ${PART_NAME[draft.parts[0]]}: hide or show?`, draft, (["hide", "show"] as const).map((intent) => ({ label: intent === "hide" ? "Hide" : "Show", draft: { ...draft, intent } }))) };
      } else if (draft.colour || clause.unsure) {
        return { ...NOTHING, refusal: { kind: "unknown" } };
      } else if (draft.teeth.length || draft.named.length) draft = { ...draft, intent: "focus" };
      else return { ...NOTHING, refusal: { kind: "unknown" } };
    } else if (!i && setting.question && draft.intent === setting.question.draft.intent && setting.question.draft.parts.join() === (draft.parts.join() || setting.question.draft.parts.join())) {
      // "Preview it from 13 to 23" also answers "From which tooth to which?"
      const filled = answered(setting.question, draft);
      if (filled && !empty(draft)) draft = filled;
    } else if (draft.that && draft.intent === "preview" && !draft.parts.length && setting.last?.intent === "preview") draft = again(setting.last, draft) ?? draft;
    if (draft.intent === "approve") {
      // Doubt anywhere in the request, or an end to the preview, and it is not approved.
      if (hesitant(words) || said.some((other) => ["decline", "undo"].includes(other.draft.intent))) return pending(setting);
      // "Yes, hide the gums" agrees to hiding the gums.
      if (!clause.explicit && said.some((other) => other.draft.intent !== "approve")) continue;
      // What this same request puts on show, or asks about, has not been seen yet.
      if (operations.some(({ op }) => op === "preview" || op === "bite" || op === "compare" || op === "explain" || op === "findings")) continue;
      if (!setting.proposal) return pending(setting);
    }
    // "Can I undo this?" asks about it: one button, and nothing until it is pressed.
    if (clause.wonders && (draft.intent === "undo" || draft.intent === "decline")) {
      if (draft.intent === "decline" && !setting.proposal) return { ...NOTHING, refusal: { kind: "unknown" } };
      const meant: Draft = setting.proposal ? { ...draft, intent: "decline" } : draft;
      return offer(meant, settle(meant, now).operations);
    }
    if (clause.wonders && draft.intent === "close") return { ...NOTHING, refusal: { kind: "unknown" } };
    // Nothing that acts on no more than a word may leave some of the request unread.
    if (["undo", "approve", "decline", "close"].includes(draft.intent) && (clause.unsure || clause.stray)) return { ...NOTHING, refusal: { kind: "unknown" } };
    // "Focus 13 and tell me what you found there."
    if (draft.intent === "findings" && draft.that && now.topic?.kind === "tooth" && operations.length) draft = { ...draft, intent: "explain" };
    const done = settle(draft, now);
    if (done.refusal) return { ...NOTHING, refusal: done.refusal };
    if (done.question) return { ...NOTHING, question: done.question };
    operations.push(...done.operations);
    now = { ...remember(now, { ...NOTHING, operations: done.operations }), question: setting.question, last: setting.last };
    if (draft.intent !== "back" && draft.intent !== "undo" && draft.intent !== "approve" && draft.intent !== "decline") last = draft;
  }
  const unique = operations.filter((operation, i) => operations.findIndex((other) => JSON.stringify(other) === JSON.stringify(operation)) === i);
  return { operations: unique, kept, question: null, refusal: null, last };
}

// A choice pressed instead of typed.
export function choose(choice: Choice, setting: Setting): Reading {
  const done = settle(choice.draft, setting);
  return { ...NOTHING, operations: done.operations, question: done.question ?? null, refusal: done.refusal ?? null, last: choice.draft };
}

// What the next request may refer back to.
export function remember(setting: Setting, reading: Reading): Setting {
  const next: Setting = { ...setting, question: reading.question, last: reading.last ?? setting.last };
  // Another subject, or a question about anything but ending the preview, and "yes"
  // is no longer about it. Another view of the same thing changes nothing.
  if (reading.apart || (reading.question && !["decline", "undo"].includes(reading.question.draft.intent))) next.spoken = null;
  let explained = false;
  for (const operation of reading.operations) {
    if (operation.op === "preview") next.spoken = next.previewed = operation.appliances;
    else if (operation.op === "explain" && ["chain", "spring", "elastic"].includes(operation.about.kind)) next.spoken = [...(explained ? next.spoken ?? [] : []), operation.about as Appliance];
    else if (operation.op !== "view" && operation.op !== "back") next.spoken = null;
    explained = operation.op === "explain";
    if (operation.op === "focus" || operation.op === "select") {
      next.teeth = operation.op === "focus" ? operation.teeth : [operation.fdi];
      next.topic = next.teeth.length === 1 ? { kind: "tooth", fdi: next.teeth[0] } : null;
    } else if (operation.op === "explain") next.topic = operation.about;
    else if (operation.op === "preview") next.topic = operation.appliances[0];
    else if (operation.op === "visible") next.topic = operation.parts.length === 1 ? { kind: "part", at: operation.parts[0] } : null;
    else if (operation.op === "bite" || operation.op === "compare" || operation.op === "findings") next.topic = { kind: "bite" };
    else if (operation.op === "undo" || operation.op === "decline") next.topic = null;
    if (operation.op === "undo") next.hidden = [];
    else if (operation.op === "visible") {
      const others = (next.hidden ?? []).filter((at) => !operation.every && !operation.parts.some((part) => JSON.stringify(part) === JSON.stringify(at)));
      next.hidden = operation.on ? others : [...others, ...operation.parts];
    }
  }
  return next;
}