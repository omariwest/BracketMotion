// Which way of telling requests apart is worth its size: the assistant's rules,
// a lexical nearest example, or all-MiniLM-L6-v2 through ONNX Runtime Web.
//
//   node --import ./scripts/node-ts-resolve.mjs <this file> <model directory> [sentences <out.json> | reference <in.json>]
//
// All three name the kind of request (its slots are read by the same rules in
// every case, so only the kind is compared). The two nearest-example matchers
// share one bank and set their thresholds on the development conversations.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { wordpiece } from "./wordpiece.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../../..");
const load = (path) => JSON.parse(readFileSync(path, "utf8"));
const { conversation } = await import(pathToFileURL(join(root, "scripts/assistant-reader.mjs")).href);
const { wordsOf } = await import(pathToFileURL(join(root, "src/assistantLanguage.ts")).href);

const REFUSED = ["treatment", "loops", "move", "record", "settings", "unknown"];
// The kind of request behind what was expected, or null where it is a question,
// several requests at once, or a fragment that means nothing alone.
export function kindOf(expected) {
  const kinds = [expected].flat().map((line) => {
    if (/^ask/.test(line)) return null;
    const parts = line.split(", ").map((part) => (/^elastic/.test(part) ? "preview" : part.split(" ")[0]));
    if (new Set(parts).size > 1) return null;
    if (parts[0] === "decline" && line !== "decline") return REFUSED.find((kind) => line.endsWith(kind)) ?? null;
    return parts[0] === "select" ? "focus" : parts[0] === "open" ? "settings" : parts[0];
  });
  return kinds.includes(null) ? null : [...new Set(kinds)];
}
const FRAGMENT = /^(and |same |what about|now its|class|left|right|upper|lower|the |in |14 to|\d\d$|make it|can it|actually|is it any)/i;
function turns(file) {
  return (load(file).conversations ?? load(file)).flatMap((talk) => conversation(talk).flatMap((turn, i) => {
    const kinds = kindOf(turn.expected);
    return kinds && !(i && FRAGMENT.test(turn.said)) ? [{ text: turn.said, kinds, rules: kindOf(turn.got)?.[0] ?? "ask" }] : [];
  }));
}
const sets = {
  development: turns(join(root, "scripts/assistant-conversations.json")),
  "held-out A": turns(join(here, "../../held-out/requests-a.json")),
  "held-out B": turns(join(here, "../../held-out/requests-b.json")),
  "held-out C": turns(join(here, "../../held-out/requests-c.json")),
  "held-out D": turns(join(here, "../../held-out/requests-d.json")),
};
// What the matchers are taught; the last set is what they are judged on.
const SEEN = ["development", "held-out A", "held-out B", ...(process.env.JUDGED_ON === "C" ? [] : ["held-out C"])];
const bank = Object.entries(load(join(here, "bank.json"))).flatMap(([kind, texts]) => texts.map((text) => ({ kind, text })));
// Teeth and classes are slots, not meaning.
const masked = (text) => wordsOf(text).join(" ").replace(/#\d\d to #\d\d/g, "tooth to tooth").replace(/#\d\d/g, "the tooth").replace(/class\d/g, "class II").replace(/<n>/g, "ten degrees").replace(/ ([,;.?!])/g, "$1");

const everything = [...bank.map(({ text }) => text), ...Object.values(sets).flatMap((set) => set.map(({ text }) => masked(text)))];
const [, , modelDir, mode, file] = process.argv;
if (mode === "sentences") {
  writeFileSync(file, JSON.stringify([...everything, "Café naïve—RÉSUMÉ", "16–43 can’t fit?", "o-tie & T-loop (0.019×0.025)", "字 mixed 13", "supercalifragilisticexpialidocious"]));
  process.exit(0);
}

// --- MiniLM through ONNX Runtime Web, one thread, as a worker would run it.
const ort = await import(pathToFileURL(join(root, "node_modules/onnxruntime-web/dist/ort.wasm.min.mjs")).href);
ort.env.wasm.numThreads = 1;
const tokenize = wordpiece(readFileSync(join(modelDir, "vocab.txt"), "utf8"));
const began = performance.now();
const session = await ort.InferenceSession.create(readFileSync(join(modelDir, "model_quint8_avx2.onnx")), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
const loaded = performance.now() - began;
const times = [];
async function embed(text) {
  const ids = tokenize(text);
  const start = performance.now();
  const tensor = (fill) => new ort.Tensor("int64", BigInt64Array.from(ids, fill), [1, ids.length]);
  const output = await session.run({ input_ids: tensor((id) => BigInt(id)), attention_mask: tensor(() => 1n), token_type_ids: tensor(() => 0n) });
  const { data, dims } = output[Object.keys(output)[0]];
  const vector = new Float32Array(dims[2]);
  for (let i = 0; i < data.length; i++) vector[i % dims[2]] += data[i] / dims[1];
  const length = Math.hypot(...vector);
  times.push(performance.now() - start);
  return vector.map((v) => v / length);
}
if (mode === "reference") {
  const texts = [...everything, "Café naïve—RÉSUMÉ", "16–43 can’t fit?", "o-tie & T-loop (0.019×0.025)", "字 mixed 13", "supercalifragilisticexpialidocious"];
  const reference = load(file);
  let same = 0, least = 1;
  for (const [i, text] of texts.entries()) {
    if (JSON.stringify(tokenize(text)) === JSON.stringify(reference[i].ids)) same++;
    else console.log("token ids differ:", text);
    const vector = await embed(text);
    least = Math.min(least, vector.reduce((sum, v, k) => sum + v * reference[i].vector[k], 0));
  }
  console.log(JSON.stringify({ sentences: texts.length, sameTokenIds: same, leastCosineToReference: +least.toFixed(5) }));
  process.exit(0);
}

// --- The lexical matcher: word and letter-triple counts, weighted by rarity.
const features = (text) => {
  const words = text.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean);
  const all = [...words.map((word) => "w:" + word), ...words.slice(1).map((word, i) => `b:${words[i]} ${word}`)];
  for (const word of words) for (let i = 0; i + 3 <= word.length + 2; i++) all.push("t:" + ` ${word} `.slice(i, i + 3));
  const counts = new Map();
  for (const feature of all) counts.set(feature, (counts.get(feature) ?? 0) + 1);
  return counts;
};
const inBank = new Map();
bank.forEach(({ text }) => features(text).forEach((_, feature) => inBank.set(feature, (inBank.get(feature) ?? 0) + 1)));
const weigh = (text) => {
  const vector = new Map([...features(text)].map(([feature, count]) => [feature, (1 + Math.log(count)) * Math.log(1 + bank.length / (inBank.get(feature) ?? 0.5))]));
  const length = Math.hypot(...vector.values());
  vector.forEach((v, feature) => vector.set(feature, v / length));
  return vector;
};
const dotMap = (a, b) => { let sum = 0; a.forEach((v, feature) => { sum += v * (b.get(feature) ?? 0); }); return sum; };
const dot = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; };

// The mean of the two nearest examples of each kind.
function nearest(scores) {
  const byKind = new Map();
  scores.forEach((score, i) => byKind.set(bank[i].kind, [...(byKind.get(bank[i].kind) ?? []), score]));
  const ranked = [...byKind].map(([kind, list]) => { const [a, b = a] = list.sort((x, y) => y - x); return { kind, score: a * 0.7 + b * 0.3 }; }).sort((a, b) => b.score - a.score);
  return { kind: ranked[0].kind, score: ranked[0].score, margin: ranked[0].score - ranked[1].score };
}
const ACTIONS = new Set(["focus", "view", "hide", "show", "bite", "compare", "explain", "findings", "preview", "undo", "approve", "decline"]);
const lexicalBank = bank.map(({ text }) => weigh(text));
const modelBank = [];
for (const { text } of bank) modelBank.push(await embed(text));
const guesses = {};
// For the linear readings: [MiniLM vector, kind, hashed words and letter triples].
const HASHED = 1024;
const hashed = (text) => {
  const vector = new Float32Array(HASHED);
  weigh(text).forEach((v, feature) => { let h = 2166136261; for (const c of feature) h = Math.imul(h ^ c.charCodeAt(0), 16777619); vector[(h >>> 0) % HASHED] += h & 0x40000000 ? -v : v; });
  const length = Math.hypot(...vector) || 1;
  return vector.map((v) => v / length);
};
const learned = [];
bank.forEach(({ kind, text }, i) => learned.push([modelBank[i], kind, hashed(text)]));
for (const [name, set] of Object.entries(sets)) {
  guesses[name] = [];
  for (const item of set) {
    const text = masked(item.text);
    const lexical = weigh(text), model = await embed(text);
    const words = hashed(text);
    if (SEEN.includes(name)) learned.push([model, item.kinds[0], words]);
    guesses[name].push({ ...item, vector: model, words, lexical: nearest(lexicalBank.map((v) => dotMap(lexical, v))), model: nearest(modelBank.map((v) => dot(model, v))) });
  }
}
// A softmax reading of the embeddings, taught everything that has been seen:
// the most the compact model is given to work with.
const kinds = [...new Set(learned.map(([, kind]) => kind))];
function linear(examples) {
  const size = examples[0][0].length;
  const weights = kinds.map(() => new Float64Array(size + 1));
  const probabilities = (vector) => {
    const raw = weights.map((w) => { let sum = w[size]; for (let i = 0; i < size; i++) sum += w[i] * vector[i]; return sum * 8; });
    const top = Math.max(...raw), exp = raw.map((v) => Math.exp(v - top)), all = exp.reduce((a, b) => a + b, 0);
    return exp.map((v) => v / all);
  };
  for (let epoch = 0; epoch < 120; epoch++) for (const [vector, kind] of examples) {
    const p = probabilities(vector), rate = 0.05;
    kinds.forEach((name, k) => { const error = p[k] - Number(name === kind); for (let i = 0; i < size; i++) weights[k][i] -= rate * (error * vector[i] + 2e-4 * weights[k][i]); weights[k][size] -= rate * error; });
  }
  return (vector) => { const p = probabilities(vector); const at = p.indexOf(Math.max(...p)); return { kind: kinds[at], score: p[at] }; };
}
// The threshold is set on what it was not taught (four parts, each in turn).
function reading(examples) {
  const heldBack = examples.map(() => null);
  for (let part = 0; part < 4; part++) {
    const some = linear(examples.filter((_, i) => i % 4 !== part));
    examples.forEach(([vector], i) => { if (i % 4 === part) heldBack[i] = some(vector); });
  }
  let floor = { value: -Infinity, at: 0 };
  for (let at = 0.2; at < 0.95; at += 0.05) {
    const value = heldBack.reduce((sum, { kind, score }, i) => sum + (score < at ? 0 : kind === examples[i][1] ? 1 : ["treatment", "loops", "move", "record", "settings", "unknown", "keep"].includes(kind) ? 0 : -3), 0);
    if (value > floor.value) floor = { value, at };
  }
  const taught = linear(examples);
  return (vector) => { const { kind, score } = taught(vector); return score < floor.at ? "unknown" : kind; };
}
const byModel = reading(learned.map(([vector, kind]) => [vector, kind]));
const byWords = reading(learned.map(([, kind, words]) => [words, kind]));
const saysLinear = (item) => byModel(item.vector);
const saysWords = (item) => byWords(item.words);
// Below the threshold a matcher says it did not understand.
const judge = (set, say) => {
  let right = 0, wrong = 0, silent = 0;
  for (const item of set) {
    const said = say(item);
    if (item.kinds.includes(said)) right++;
    else if (said === "unknown" || said === "ask" || said === "keep" || REFUSED.includes(said)) silent++;
    else wrong++; // it would act, and not as asked
  }
  return { right, wrong, silent, of: set.length };
};
const best = (which) => {
  let chosen = null;
  for (let floor = 0; floor < 0.95; floor += 0.025) for (let margin = 0; margin < 0.12; margin += 0.02) {
    const say = (item) => (item[which].score < floor || (ACTIONS.has(item[which].kind) && item[which].margin < margin) ? "unknown" : item[which].kind);
    const { right, wrong } = judge(SEEN.flatMap((name) => guesses[name]), say);
    // Acting wrongly costs three times what a missed request does.
    if (!chosen || right - 3 * wrong > chosen.value) chosen = { value: right - 3 * wrong, floor: +floor.toFixed(3), margin: +margin.toFixed(2), say };
  }
  return chosen;
};
const lexical = best("lexical"), model = best("model");
const ways = {
  "rules": (item) => item.rules,
  "lexical nearest example": lexical.say,
  "MiniLM nearest example": model.say,
  "MiniLM, linear reading": saysLinear,
  "lexical, linear reading": saysWords,
  "rules, then lexical linear": (item) => (item.rules === "unknown" || item.rules === "ask" ? saysWords(item) : item.rules),
  "rules, then MiniLM linear": (item) => (item.rules === "unknown" || item.rules === "ask" ? saysLinear(item) : item.rules),
  "rules, then MiniLM": (item) => (item.rules === "unknown" ? model.say(item) : item.rules),
  "rules, then lexical": (item) => (item.rules === "unknown" ? lexical.say(item) : item.rules),
};
const table = Object.fromEntries(Object.entries(ways).map(([name, say]) => [name, Object.fromEntries(Object.entries(guesses).map(([set, list]) => [set, judge(list, say)]))]));
const sorted = [...times].sort((a, b) => a - b);
const detail = Object.entries(guesses).filter(([name]) => name !== "development").flatMap(([name, list]) => list
  .filter((item) => !item.kinds.includes(item.rules)).map((item) => ({ set: name, text: item.text, expected: item.kinds, rules: item.rules, MiniLM: model.say(item), linear: saysLinear(item), words: saysWords(item), nearest: `${item.model.kind} ${item.model.score.toFixed(2)}` })));
console.log(JSON.stringify({
  thresholds: { lexical: { floor: lexical.floor, margin: lexical.margin }, MiniLM: { floor: model.floor, margin: model.margin } },
  table, sessionMs: Math.round(loaded), embedMs: { median: +sorted[sorted.length >> 1].toFixed(1), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1) }, whereRulesFail: detail,
}, null, 1));
