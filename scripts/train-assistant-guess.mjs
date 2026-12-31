// Learns src/assistantGuessWeights.ts from scripts/assistant-examples.json. The same
// examples always give the same file.
//
//   node --import ./scripts/node-ts-resolve.mjs scripts/train-assistant-guess.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { wordsOf } from "../src/assistantLanguage.ts";

const HARMLESS = new Set(["treatment", "loops", "move", "record", "settings", "unknown", "keep"]);
const SHARPNESS = 8;

// `features` is passed in: the module that holds it also loads the result.
export function learn(examples, features, HASHED) {
  const kinds = Object.keys(examples);
  const taught = kinds.flatMap((kind, k) => examples[kind].map((text) => ({ k, seen: features(wordsOf(text)) })));
  // Kinds alternate, so that none has the last word in every pass.
  const order = taught.map((_, i) => (i * 7919) % taught.length);
  if (new Set(order).size !== taught.length) throw new Error("the examples need another stride");
  const fit = (some) => {
    const weights = kinds.map(() => new Float64Array(HASHED + 1));
    const read = (seen) => {
      const raw = weights.map((w) => seen.reduce((sum, [at, value]) => sum + w[at] * value, w[HASHED]) * SHARPNESS);
      const top = Math.max(...raw);
      const exp = raw.map((value) => Math.exp(value - top));
      const all = exp.reduce((a, b) => a + b, 0);
      return exp.map((value) => value / all);
    };
    for (let pass = 0; pass < 100; pass++) for (const { k, seen } of some) {
      const p = read(seen);
      weights.forEach((w, i) => {
        const error = (p[i] - Number(i === k)) * 0.05;
        for (const [at, value] of seen) w[at] -= error * value + 1e-5 * w[at];
        w[HASHED] -= error;
      });
    }
    return { weights, read };
  };
  const shuffled = order.map((i) => taught[i]);
  // How sure it has to be is set on examples it was not taught, four parts in
  // turn; a wrong suggestion costs what two right ones gain.
  const held = [];
  for (let part = 0; part < 4; part++) {
    const { read } = fit(shuffled.filter((_, i) => i % 4 !== part));
    shuffled.forEach(({ k, seen }, i) => { if (i % 4 === part) { const p = read(seen); const at = p.indexOf(Math.max(...p)); held.push({ right: at === k, kind: kinds[at], score: p[at] }); } });
  }
  let floor = { at: 0, value: -Infinity };
  for (let at = 0.2; at < 0.95; at += 0.05) {
    const value = held.reduce((sum, { right, kind, score }) => sum + (score < at ? 0 : right ? 1 : HARMLESS.has(kind) ? 0 : -2), 0);
    if (value > floor.value) floor = { at: +at.toFixed(2), value };
  }
  const { weights } = fit(shuffled);
  const largest = Math.max(...weights.flatMap((w) => [...w].map(Math.abs)));
  const bytes = Int8Array.from(weights.flatMap((w) => [...w].map((value) => Math.round((value / largest) * 127))));
  return {
    kinds, floor: floor.at, scale: +((largest / 127) * SHARPNESS).toPrecision(6), weights: Buffer.from(bytes.buffer).toString("base64"),
    heldBack: { of: held.length, right: held.filter(({ right, score }) => right && score >= floor.at).length, wrong: held.filter(({ right, kind, score }) => !right && score >= floor.at && !HARMLESS.has(kind)).length },
  };
}

export const moduleOf = ({ kinds, floor, scale, weights }) => `// Written by scripts/train-assistant-guess.mjs from scripts/assistant-examples.json.
export const learned = {
  kinds: ${JSON.stringify(kinds)},
  floor: ${floor}, scale: ${scale},
  weights: ${JSON.stringify(weights)},
};
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = new URL("../src/assistantGuessWeights.ts", import.meta.url);
  if (!existsSync(target)) writeFileSync(target, "export const learned = { kinds: [], floor: 1, scale: 1, weights: \"\" };\n");
  const { features, HASHED } = await import("../src/assistantGuess.ts");
  const { heldBack, ...file } = learn(JSON.parse(readFileSync(new URL("./assistant-examples.json", import.meta.url), "utf8")), features, HASHED);
  writeFileSync(target, moduleOf(file));
  console.log(JSON.stringify({ kinds: file.kinds.length, floor: file.floor, bytes: JSON.stringify(file).length, heldBack }));
}
