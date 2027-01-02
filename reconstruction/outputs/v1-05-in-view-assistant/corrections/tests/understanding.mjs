// V1-05 correction: every held-out set again, with the corrected assistant.
// A to G are the delivery's own, read where they lie and not changed: they are
// regression checks now. Later sets are in ../held-out and were written after the
// language code they test; each was run once before anything was changed for it.
//
//   node --import ./scripts/node-ts-resolve.mjs <this file> [out.csv] [letters]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { conversation } = await import(pathToFileURL(join(here, "../../../../../scripts/assistant-reader.mjs")).href);
const [out, letters = "abcdefghij"] = process.argv.slice(2);
const KINDS = ["right", "right after one tap", "asked or declined", "acted wrongly", "approved wrongly"];
const lines = [["set", "group", "said", "expected", "understood", "offered", "outcome"]];
const quoted = (value) => `"${String(value).replace(/"/g, '""')}"`;
for (const letter of letters) {
  const path = [`../../held-out/requests-${letter}.json`, `../held-out/requests-${letter}.json`].map((name) => join(here, name)).find((name) => existsSync(name));
  if (!path) continue;
  const file = readFileSync(path);
  const count = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
  const notes = [];
  for (const talk of JSON.parse(file).conversations) for (const turn of conversation(talk)) {
    const wanted = [turn.expected].flat();
    const approves = (got) => /(^|, )approve(,|$)/.test(got);
    const outcome = turn.ok ? "right"
      : approves(turn.got) && !wanted.some(approves) ? "approved wrongly"
        : turn.offered && wanted.includes(turn.offered) ? "right after one tap"
          : /^(ask \w+|keep|decline \w+)$/.test(turn.got) ? "asked or declined" : "acted wrongly";
    count[outcome]++;
    lines.push([letter, talk.group ?? "", turn.said, wanted.join(" | "), turn.got, turn.offered ?? "", outcome]);
    if (outcome !== "right") notes.push(`   ${outcome}: "${turn.said}" wanted ${wanted.join(" | ")}, got ${turn.got}${turn.offered ? `, offered ${turn.offered}` : ""}`);
  }
  const total = Object.values(count).reduce((a, b) => a + b, 0);
  console.log(`${letter.toUpperCase()}: ${total} turns, ${KINDS.map((kind) => `${count[kind]} ${kind}`).join(", ")}  sha256 ${createHash("sha256").update(file.toString("utf8").replace(/\r\n/g, "\n")).digest("hex").slice(0, 16)}`);
  notes.forEach((note) => console.log(note));
}
if (out) writeFileSync(out, lines.map((line) => line.map(quoted).join(",")).join("\n") + "\n");
