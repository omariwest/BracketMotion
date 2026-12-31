// The held-out conversations, end to end: what was expected and what the
// assistant understood, every parameter included.
//
//   node --import ./scripts/node-ts-resolve.mjs <this file> [out.json]
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { conversation } = await import(pathToFileURL(join(here, "../../../../scripts/assistant-reader.mjs")).href);
const result = {};
for (const letter of ["a", "b", "c", "d", "e", "f", "g"]) {
  const file = readFileSync(join(here, `../held-out/requests-${letter}.json`));
  const turns = JSON.parse(file).conversations.flatMap((talk) => conversation(talk).map((turn) => {
    const wanted = [turn.expected].flat();
    const outcome = turn.ok ? "right"
      : turn.offered && wanted.includes(turn.offered) ? "right after one tap"
        : /^(ask|keep|decline (unknown|settings|record|treatment|loops|move|tooth|span)$)/.test(turn.got) ? "nothing done"
          : "acted wrongly";
    return { group: talk.group, said: turn.said, expected: wanted, understood: turn.got, ...(turn.offered ? { offered: turn.offered } : {}), outcome };
  }));
  const count = (outcome) => turns.filter((turn) => turn.outcome === outcome).length;
  result[letter] = {
    sha256: createHash("sha256").update(file).digest("hex"), turns: turns.length, right: count("right"), rightAfterOneTap: count("right after one tap"),
    nothingDone: count("nothing done"), actedWrongly: count("acted wrongly"), detail: turns,
  };
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 1) + "\n");
for (const [letter, { detail, sha256, ...counts }] of Object.entries(result)) {
  console.log(letter, JSON.stringify(counts));
  detail.filter(({ outcome }) => outcome !== "right").forEach((turn) => console.log(`   ${turn.outcome}: "${turn.said}" wanted ${turn.expected.join(" | ")}, got ${turn.understood}${turn.offered ? `, offered ${turn.offered}` : ""}`));
}
