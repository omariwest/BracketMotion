// Reads whole conversations with the assistant's own language code and says what
// it understood in one short line per turn. Shared by the suite and by the
// held-out evaluation.
import { choose, read, remember } from "../src/assistantLanguage.ts";

export const MODEL = ["1", "2", "3", "4"].flatMap((quadrant) => ["1", "2", "3", "4", "5", "6", "7"].map((digit) => quadrant + digit));

const appliance = (item) => (item.kind === "elastic" ? `elastic ${item.side} ${item.elastic}`
  : `${item.kind} ${item.arch} ${item.start}-${item.end}${item.colour ? ` ${item.colour}` : ""}`);
const part = ({ part: name, arch, side }) => [name, arch, side].filter(Boolean).join(" ");
export function described(operation) {
  switch (operation.op) {
    case "focus": return `focus ${operation.teeth.join(" ")}`;
    case "select": return `select ${operation.fdi}`;
    case "view": return `view ${operation.view ?? "again"}`;
    case "visible": return operation.parts.map((at) => `${operation.on ? "show" : "hide"} ${part(at)}`).join(", ");
    case "bite": return `bite ${operation.raised ? "raised" : "original"}`;
    case "explain": return `explain ${operation.about.kind === "tooth" ? `tooth ${operation.about.fdi}` : operation.about.kind === "part" ? part(operation.about.at)
      : operation.about.kind === "bite" ? "bite" : appliance(operation.about)}`;
    case "preview": return `preview ${operation.appliances.map(appliance).join(", ")}`;
    case "back": return "view back";
    case "undo": return operation.all ? "undo all" : "undo";
    case "open": return `open ${operation.tool}`;
    default: return operation.op;
  }
}
export function understood(reading) {
  if (reading.refusal) return `decline ${reading.refusal.kind}`;
  if (reading.question) return `ask ${reading.question.need}`;
  return reading.operations.map(described).join(", ") || "keep";
}

export const NEW = { model: MODEL, selected: null, teeth: [], topic: null, question: null, last: null, proposal: false, chains: {} };

// Each turn as [said, understood], the selection following a focus as it does
// in the viewer.
export function conversation({ selected = null, chains = {}, turns }, understand = read) {
  let setting = { ...NEW, selected, chains };
  return turns.map(([said, expected]) => {
    const reading = understand(said, setting);
    setting = remember(setting, reading);
    for (const operation of reading.operations) {
      if (operation.op === "focus" && operation.teeth.length === 1) setting = { ...setting, selected: operation.teeth[0] };
      if (operation.op === "select") setting = { ...setting, selected: operation.fdi };
      if (operation.op === "preview") setting = { ...setting, proposal: true };
      // Each of these ends a preview that is open.
      if (["approve", "decline", "undo"].includes(operation.op)) setting = { ...setting, proposal: false };
    }
    const got = understood(reading);
    // What its one button would do, where it asked "Did you mean this?"
    const offered = reading.question?.ask === "Did you mean this?" ? understood(choose(reading.question.choices[0], setting)) : null;
    return { said, expected, got, offered, ok: [expected].flat().includes(got), reading };
  });
}
