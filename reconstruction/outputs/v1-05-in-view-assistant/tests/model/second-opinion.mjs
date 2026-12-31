// End to end: the rules alone, with the small lexical matcher, and with
// all-MiniLM-L6-v2 behind them. Both matchers are one linear layer taught the
// same examples (scripts/assistant-examples.json) and may only suggest.
//
//   node --import ./scripts/node-ts-resolve.mjs <this file> <model directory> <set letter> [cache.json]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { wordpiece } from "./wordpiece.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../../..");
const from = (path) => import(pathToFileURL(join(root, path)).href);
const { conversation } = await from("scripts/assistant-reader.mjs");
const { read, secondOpinion, understand, unplaced, wordsOf } = await from("src/assistantLanguage.ts");
const [, , modelDir, letter, cacheFile] = process.argv;
const load = (path) => JSON.parse(readFileSync(path, "utf8"));
const examples = load(join(root, "scripts/assistant-examples.json"));
const talks = load(join(here, `../../held-out/requests-${letter}.json`)).conversations;
const masked = (words) => words.join(" ").replace(/#\d\d to #\d\d/g, "tooth to tooth").replace(/#\d\d|digit\d/g, "the tooth").replace(/class\d/g, "class II").replace(/<n>/g, "ten degrees").replace(/ ([,;.?!])/g, "$1");

const cache = cacheFile && existsSync(cacheFile) ? load(cacheFile) : {};
const texts = [...new Set([...Object.values(examples).flat(), ...talks.flatMap(({ turns }) => turns.map(([said]) => said))].map((text) => masked(wordsOf(text))))];
if (texts.some((text) => !cache[text])) {
  const ort = await from("node_modules/onnxruntime-web/dist/ort.wasm.min.mjs");
  ort.env.wasm.numThreads = 1;
  const tokenize = wordpiece(readFileSync(join(modelDir, "vocab.txt"), "utf8"));
  const session = await ort.InferenceSession.create(readFileSync(join(modelDir, "model_quint8_avx2.onnx")), { executionProviders: ["wasm"] });
  for (const text of texts) {
    if (cache[text]) continue;
    const ids = tokenize(text);
    const tensor = (fill) => new ort.Tensor("int64", BigInt64Array.from(ids, fill), [1, ids.length]);
    const { data, dims } = Object.values(await session.run({ input_ids: tensor((id) => BigInt(id)), attention_mask: tensor(() => 1n), token_type_ids: tensor(() => 0n) }))[0];
    const vector = new Float64Array(dims[2]);
    for (let i = 0; i < data.length; i++) vector[i % dims[2]] += data[i];
    const length = Math.hypot(...vector);
    cache[text] = [...vector].map((v) => +(v / length).toFixed(5));
  }
  if (cacheFile) writeFileSync(cacheFile, JSON.stringify(cache));
}

// The same layer, passes and way of setting how sure it must be as the lexical one.
const { learn } = await from("scripts/train-assistant-guess.mjs");
const dense = (words) => cache[masked(words)].map((value, at) => [at, value]);
const learned = learn(examples, dense, 384);
const weights = Int8Array.from(Buffer.from(learned.weights, "base64"));
const byModel = (words) => {
  const vector = cache[masked(words)];
  const raw = learned.kinds.map((_, k) => vector.reduce((sum, v, i) => sum + weights[k * 385 + i] * v, weights[k * 385 + 384]) * learned.scale);
  const top = Math.max(...raw), score = 1 / raw.reduce((sum, v) => sum + Math.exp(v - top), 0);
  return score < learned.floor ? null : { kind: learned.kinds[raw.indexOf(top)] };
};
const ways = {
  "rules alone": (text, setting) => understand(wordsOf(text), setting),
  "rules, then the lexical matcher": read,
  "rules, then MiniLM": (text, setting) => {
    const words = wordsOf(text), reading = understand(words, setting);
    return unplaced(reading, setting) ? secondOpinion(reading, words, setting, byModel(words)) : reading;
  },
};
const result = { set: letter, MiniLM: { floor: learned.floor, heldBack: learned.heldBack } };
for (const [name, way] of Object.entries(ways)) {
  const tally = { right: 0, "right after one tap": 0, "nothing done": 0, "acted wrongly": 0, "wrong suggestion": 0, turns: 0 };
  const notes = [];
  for (const talk of talks) for (const turn of conversation(talk, way)) {
    const wanted = [turn.expected].flat();
    const outcome = turn.ok ? "right" : turn.offered && wanted.includes(turn.offered) ? "right after one tap"
      : /^(ask|keep|decline (unknown|settings|record|treatment|loops|move|tooth|span)$)/.test(turn.got) ? "nothing done" : "acted wrongly";
    tally[outcome]++;
    tally.turns++;
    if (turn.offered && !wanted.includes(turn.offered)) tally["wrong suggestion"]++;
    if (outcome !== "right") notes.push(`${outcome}: "${turn.said}" wanted ${wanted.join(" | ")}, got ${turn.got}${turn.offered ? `, offered ${turn.offered}` : ""}`);
  }
  result[name] = { ...tally, notes };
}
console.log(JSON.stringify(result, null, 1));
