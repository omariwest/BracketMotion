// Deliberately incorrect tissue / manifest inputs served to the real viewer via request interception.
import fs from "node:fs";
import { launch, openPreview, relevantLogs } from "./lib.mjs";

const repo = process.argv[2];
const out = process.argv[3];
const pub = (name) => fs.readFileSync(`${repo}/public/appliance-preview/${name}`);
const { browser, page, logs } = await launch();

function editGlbJson(bytes, from, to) {
  if (from.length !== to.length) throw new Error("same-length edit required");
  const copy = Buffer.from(bytes);
  const length = copy.readUInt32LE(12);
  const json = copy.subarray(20, 20 + length).toString("utf8");
  if (!json.includes(from)) throw new Error("pattern not found: " + from);
  copy.write(json.replace(from, to), 20, "utf8");
  return copy;
}
const flip = (hex) => hex.slice(0, -1) + (hex.endsWith("0") ? "1" : "0");
const meta = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8")).nodes[0].extras;

const up0 = pub("case0.gingiva-upper.glb");
const lo0 = pub("case0.gingiva-lower.glb");
const lo1 = pub("case1.gingiva-lower.glb");
const manifest = pub("case0.appliance-frames.json").toString("utf8");
const lf = manifest.replace(/\r\n/g, "\n");
const crlf = lf.replace(/\n/g, "\r\n");
const changedManifest = lf.replace(/("facial_centre": \[\s*-?\d+\.\d*?)(\d)(\d)/, (_, a, b, c) => `${a}${b}${(Number(c) + 1) % 10}`);
if (changedManifest === lf) throw new Error("manifest edit failed");
const badGlbHashManifest = lf.replace(/"glb_sha256": "([0-9a-f]+)"/, (_, h) => `"glb_sha256": "${flip(h)}"`);

const glb = (body) => ({ status: 200, contentType: "model/gltf-binary", body });
const scenarios = [
  ["valid (served CRLF manifest)", {}],
  ["valid with LF manifest", { manifest: { status: 200, contentType: "application/json", body: lf } }],
  ["valid with CRLF manifest", { manifest: { status: 200, contentType: "application/json", body: crlf } }],
  ["missing upper gums (404)", { upper: { status: 404, body: "" } }],
  ["corrupt lower gums", { lower: glb(Buffer.from("not a glb at all, corrupted payload")) }],
  ["truncated upper gums", { upper: glb(up0.subarray(0, Math.floor(up0.length / 2))) }],
  ["wrong case (case 1 lower as case 0)", { lower: glb(lo1) }],
  ["wrong arch (lower served as upper)", { upper: glb(lo0) }],
  ["wrong crown binding", { upper: glb(editGlbJson(up0, meta(up0).bm_crown_glb_sha256, flip(meta(up0).bm_crown_glb_sha256))) }],
  ["wrong frame binding", { lower: glb(editGlbJson(lo0, meta(lo0).bm_frames_sha256, flip(meta(lo0).bm_frames_sha256))) }],
  ["clinical approval flag true", { upper: glb(editGlbJson(up0, '"bm_clinical_approval":false', '"bm_clinical_approval":true ')) }],
  ["modified manifest content", { manifest: { status: 200, contentType: "application/json", body: changedManifest } }],
  ["invalid appliance manifest (strict)", { manifest: { status: 200, contentType: "application/json", body: badGlbHashManifest } }],
];

for (const [label, routes] of scenarios) {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  for (const [key, response] of Object.entries(routes)) {
    const pattern = key === "manifest" ? "**/case0.appliance-frames.json" : `**/case0.gingiva-${key}.glb`;
    await page.route(pattern, (route) => route.fulfill(response));
  }
  logs.length = 0;
  await page.goto(`${process.env.BM_BASE || "http://localhost:5317"}/appliance-preview?case=0`);
  await page.waitForSelector(".clinical-viewer canvas, .clinical-viewer__message.is-error");
  await page.waitForFunction(() => !document.querySelector(".clinical-viewer__message[role=status]"));
  await page.waitForTimeout(600);
  const state = await page.evaluate(() => ({
    canvas: Boolean(document.querySelector(".clinical-viewer canvas")),
    notice: document.querySelector(".clinical-viewer__notice")?.textContent || null,
    fatal: document.querySelector(".clinical-viewer__message.is-error")?.textContent || null,
    gumsEnabled: !document.querySelector('[aria-label="Model layers"] button')?.hasAttribute("disabled"),
  }));
  console.log(`${label.padEnd(38)} canvas=${state.canvas} gumsToggle=${state.gumsEnabled} ` +
    `notice=${state.notice ?? "-"}${state.fatal ? ` FATAL=${state.fatal}` : ""}`);
  const slug = label.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  await page.screenshot({ path: `${out}/fail-${slug}.png` });
  const errs = relevantLogs(logs).filter((l) => l.startsWith("[error]") || l.startsWith("[pageerror]"));
  if (errs.length) console.log("   console errors:", errs.join(" | "));
}
await browser.close();

