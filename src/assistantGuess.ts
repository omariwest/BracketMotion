// V1-05: a second opinion on requests the rules cannot place: one linear layer
// over hashed words and letter triples, learned offline from example requests
// (scripts/train-assistant-guess.mjs). It only ever suggests; the clinician's
// answer decides, so a wrong guess changes nothing.
import { learned } from "./assistantGuessWeights";

export const HASHED = 1024;
export type GuessKind = "focus" | "view" | "hide" | "show" | "bite" | "compare" | "explain" | "findings" | "preview" | "undo"
  | "treatment" | "loops" | "move" | "record" | "settings" | "unknown" | "approve" | "decline" | "keep";

// Where each feature of a request falls and how much it weighs. Teeth, classes
// and sizes are parameters, not meaning, so every one of them reads the same.
export function features(words: readonly string[]): Array<[number, number]> {
  const plain = words.filter((word) => !/^[,;.?!]$/.test(word)).map((word) => (word[0] === "#" || /^digit/.test(word) ? "#" : /^class\d/.test(word) ? "class#" : word));
  const counts = new Map<number, number>();
  const count = (feature: string) => {
    let hash = 2166136261;
    for (let i = 0; i < feature.length; i++) hash = Math.imul(hash ^ feature.charCodeAt(i), 16777619);
    const at = (hash >>> 0) % HASHED;
    counts.set(at, (counts.get(at) ?? 0) + (hash & 0x40000000 ? -1 : 1));
  };
  plain.forEach((word, i) => {
    count(`w:${word}`);
    count(`b:${plain[i - 1] ?? ""} ${word}`);
    for (let k = 0; k + 3 <= word.length + 2; k++) count(`t:${` ${word} `.slice(k, k + 3)}`);
  });
  const length = Math.hypot(...counts.values()) || 1;
  return [...counts].map(([at, value]) => [at, value / length]);
}

let weights: Int8Array | null = null;
export function guess(words: readonly string[]): { kind: GuessKind; score: number } | null {
  weights ??= Int8Array.from(atob(learned.weights), (letter) => (letter.charCodeAt(0) << 24) >> 24);
  const seen = features(words);
  const raw = learned.kinds.map((_, k) => {
    const from = k * (HASHED + 1);
    return seen.reduce((sum, [at, value]) => sum + weights![from + at] * value, weights![from + HASHED]) * learned.scale;
  });
  const top = Math.max(...raw);
  const score = 1 / raw.reduce((sum, value) => sum + Math.exp(value - top), 0);
  return score < learned.floor ? null : { kind: learned.kinds[raw.indexOf(top)] as GuessKind, score };
}
