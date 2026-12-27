// D6D-4: binding and rest-pose contracts for the stationary research gingiva.
// Runs the production module directly: node --test scripts/test-research-gingiva.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import {
  archesAtRest,
  gingivaBindingProblem,
  manifestDigests,
} from "../src/researchGingiva.ts";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const CASES = ["0", "1"];
const ARCHES = ["upper", "lower"];

function nodeExtras(path) {
  const glb = read(path);
  assert.equal(glb.toString("ascii", 0, 4), "glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  assert.equal(json.nodes.length, 1, `${path} must hold one tissue node`);
  return json.nodes[0].extras;
}

const fixtures = Object.fromEntries(await Promise.all(CASES.map(async (caseId) => {
  const text = read(`public/appliance-preview/case${caseId}.appliance-frames.json`).toString("utf8");
  const lf = text.replace(/\r\n/g, "\n");
  return [caseId, {
    crownSha256: sha(read(`public/appliance-preview/case${caseId}.glb`)),
    lf,
    crlf: lf.replace(/\n/g, "\r\n"),
    extras: Object.fromEntries(ARCHES.map((arch) =>
      [arch, nodeExtras(`public/appliance-preview/case${caseId}.gingiva-${arch}.glb`)])),
  }];
})));

async function binding(caseId, arch, manifestText = fixtures[caseId].lf) {
  return {
    caseId,
    arch,
    crownSha256: fixtures[caseId].crownSha256,
    frameSha256: await manifestDigests(manifestText),
  };
}

test("served tissue is byte-identical to the accepted R2 exports", () => {
  for (const caseId of CASES) for (const arch of ARCHES) {
    const name = `case${caseId}.gingiva-${arch}.glb`;
    assert.ok(read(`public/appliance-preview/${name}`).equals(
      read(`reconstruction/outputs/d6d-3r2-posterior-fit/case${caseId}/${name}`)), name);
  }
});

test("each arch binds to its own crowns and manifest with LF or CRLF line endings", async () => {
  for (const caseId of CASES) for (const arch of ARCHES) {
    const { extras, lf, crlf } = fixtures[caseId];
    assert.notEqual(sha(lf), sha(crlf));
    assert.equal(gingivaBindingProblem(extras[arch], await binding(caseId, arch, lf)), null);
    assert.equal(gingivaBindingProblem(extras[arch], await binding(caseId, arch, crlf)), null);
    // Mixed line endings are the same manifest too.
    const mixed = lf.replace("\n", "\r\n");
    assert.equal(gingivaBindingProblem(extras[arch], await binding(caseId, arch, mixed)), null);
  }
});

test("a genuinely modified manifest is rejected in both line-ending forms", async () => {
  const { extras, lf } = fixtures["0"];
  const changed = lf.replace(/(\d)(\d)(,|\])/, (_, a, b, end) => `${a}${(Number(b) + 1) % 10}${end}`);
  assert.notEqual(changed, lf);
  for (const text of [changed, changed.replace(/\n/g, "\r\n"), lf + " "]) {
    assert.match(gingivaBindingProblem(extras.upper, await binding("0", "upper", text)) || "",
      /different appliance frame manifest/);
  }
});

test("wrong case, arch, crown or frame binding is rejected", async () => {
  const case0 = fixtures["0"];
  const case1 = fixtures["1"];
  assert.match(gingivaBindingProblem(case1.extras.upper, await binding("0", "upper")), /belongs to case 1/);
  assert.match(gingivaBindingProblem(case0.extras.lower, await binding("0", "upper")), /lower arch/);
  assert.match(gingivaBindingProblem(case0.extras.upper,
    { ...(await binding("0", "upper")), crownSha256: case1.crownSha256 }), /different crowns/);
  assert.match(gingivaBindingProblem(case0.extras.upper, await binding("0", "upper", case1.lf)),
    /different appliance frame manifest/);
  assert.match(gingivaBindingProblem(case0.extras.upper, await binding("0", "upper", case1.crlf)),
    /different appliance frame manifest/);
});

test("identity, tooth list and illustrative flags are required", async () => {
  const expected = await binding("1", "lower");
  const good = fixtures["1"].extras.lower;
  assert.equal(gingivaBindingProblem(good, expected), null);
  for (const [change, pattern] of [
    [{ bm_schema: "other" }, /schema/],
    [{ bm_arch_fdi: "47,46,45" }, /tooth list/],
    [{ bm_illustrative_soft_tissue_only: false }, /illustrative/],
    [{ bm_not_biological_prediction: undefined }, /illustrative/],
    [{ bm_clinical_approval: true }, /clinical approval/],
    [{ bm_clinical_approval: undefined }, /clinical approval/],
    [{ bm_units: "mm" }, /unverified/],
    [{ bm_frames_sha256: undefined }, /frame manifest/],
  ]) {
    assert.match(gingivaBindingProblem({ ...good, ...change }, expected) || "", pattern, JSON.stringify(change));
  }
  assert.match(gingivaBindingProblem(undefined, expected), /missing/);
  assert.match(gingivaBindingProblem({}, expected), /schema/);
});

test("no binding hash is hard-coded in the application source", () => {
  const source = ["src/ClinicalViewer.tsx", "src/researchGingiva.ts", "src/App.tsx"]
    .map((path) => read(path).toString("utf8")).join("\n");
  for (const caseId of CASES) {
    for (const value of [fixtures[caseId].crownSha256, fixtures[caseId].extras.upper.bm_frames_sha256,
      sha(fixtures[caseId].lf)]) {
      assert.ok(!source.includes(value), value);
    }
  }
});

test("arch rest state follows the actual tooth edits", () => {
  const zero = { position: [0, 0, 0], rotation: [0, 0, 0] };
  const moved = { position: [0.2, 0, 0], rotation: [0, 0, 0] };
  const rotated = { position: [0, 0, 0], rotation: [0, 0.1, 0] };
  assert.deepEqual(archesAtRest({}, []), { upper: true, lower: true });
  assert.deepEqual(archesAtRest(undefined, undefined), { upper: true, lower: true });
  // A zeroed entry is restored; existence of an entry alone is not displacement.
  assert.deepEqual(archesAtRest({ 45: zero, 11: zero }, []), { upper: true, lower: true });
  assert.deepEqual(archesAtRest({ 45: moved }, []), { upper: true, lower: false });
  assert.deepEqual(archesAtRest({ 21: rotated }, []), { upper: false, lower: true });
  assert.deepEqual(archesAtRest({ 45: moved, 16: rotated }, []), { upper: false, lower: false });
  // Partial reset: 16 restored while 45 is still edited.
  assert.deepEqual(archesAtRest({ 45: moved, 16: zero }, []), { upper: true, lower: false });
  assert.deepEqual(archesAtRest({ 37: { position: [0, 0, 0.00005], rotation: [0, 0, 0] } }, []),
    { upper: true, lower: true });
  assert.deepEqual(archesAtRest({ 37: { position: [Number.NaN, 0, 0], rotation: [0, 0, 0] } }, []),
    { upper: true, lower: false });
  assert.deepEqual(archesAtRest({}, ["26"]), { upper: false, lower: true });
});
