// What an ordinary production build contains, and what its addresses answer. Every source file of the prepared cases and
// the landmark data is looked for by content, not by name, and asked for over a server that answers as the live site
// does: the file if it exists, otherwise index.html with status 200.
//
//   node packaging.mjs <public build> <gated build> [earlier public build, as a control]
import { createHash } from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [publicBuild, gated, earlier] = process.argv.slice(2);
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../../../public");
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll("\\", "/"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const research = files(source).filter((f) => /^(appliance-preview|research)\//.test(f)).map((f) => ({ file: f, bytes: fs.readFileSync(path.join(source, f)) }));
const others = files(source).filter((f) => !/^(appliance-preview|research)\//.test(f));
let bad = 0, n = 0;
const ok = (pass, what, seen = "") => { n++; if (!pass) bad++; console.log(`${pass ? "ok  " : "FAIL"} ${what}${seen === "" ? "" : ` (${seen})`}`); };

const serve = (dir) => new Promise((done) => {
  const server = http.createServer((q, r) => {
    const p = path.join(dir, decodeURIComponent(new URL(q.url, "http://x").pathname)), found = p.startsWith(path.resolve(dir)) && fs.existsSync(p) && fs.statSync(p).isFile();
    r.writeHead(200, { "content-type": found ? "application/octet-stream" : "text/html" }); fs.createReadStream(found ? p : path.join(dir, "index.html")).pipe(r);
  }).listen(0, "localhost", () => done({ server, base: `http://localhost:${server.address().port}` }));
});
// Model bytes, whatever the status or the type says: the file itself, a GLB header, or a manifest or landmark JSON.
const answers = async (dir) => {
  const { server, base } = await serve(dir), leaked = [];
  for (const { file, bytes } of research) for (const address of [`/${file}`, `/${file}?x=1`, `/${file}/`, `//${file}`, `/${file.replace("/", "/./")}`]) {
    const got = Buffer.from(await (await fetch(base + address)).arrayBuffer());
    if (sha(got) === sha(bytes) || got.subarray(0, 4).toString("latin1") === "glTF" || /^\s*[{[]/.test(got.subarray(0, 40).toString("utf8")) || !/^<!doctype html>/i.test(got.subarray(0, 40).toString("utf8"))) leaked.push(address);
  }
  server.closeAllConnections(); await new Promise((done) => server.close(done)); return leaked;
};
const holds = (dir) => { const kept = new Set(files(dir).map((f) => sha(fs.readFileSync(path.join(dir, f))))); return research.filter((r) => kept.has(sha(r.bytes))).map((r) => r.file); };

ok(research.length === 9, "nine research files in the source, untouched", `${research.length}, ${(research.reduce((a, r) => a + r.bytes.length, 0) / 1e6).toFixed(1)} MB`);
ok(!holds(publicBuild).length, "none is in the public build under any name", holds(publicBuild).join());
const leaked = await answers(publicBuild); ok(!leaked.length, "no case or landmark address returns their bytes: each answers the page", leaked.join() || `${research.length * 5} addresses`);
ok(files(publicBuild).filter((f) => f.endsWith(".glb")).every((f) => f.startsWith("appliances/")), "the only models are BracketMotion's own appliances", files(publicBuild).filter((f) => f.endsWith(".glb")).length);
ok(others.every((f) => fs.existsSync(path.join(publicBuild, f)) && fs.statSync(path.join(publicBuild, f)).size === fs.statSync(path.join(source, f)).size), "every other public file is still there", others.length);
const text = files(publicBuild).filter((f) => /\.(js|css|html|json|webmanifest)$/.test(f)).map((f) => [f, fs.readFileSync(path.join(publicBuild, f), "utf8")]);
ok(!text.some(([, t]) => /seg\/valid\/image|bm_landmark_version|"faces_sha256"|case[01]\.(glb|gingiva)/.test(t)), "no case data, photograph address or case file name inside the code", text.filter(([, t]) => /seg\/valid\/image|case[01]\.(glb|gingiva)/.test(t)).map(([f]) => f).join());
ok(holds(gated).length === 9, "the gated research build holds all nine, byte for byte");
ok((await answers(gated)).length >= 9, "and its addresses return them");
if (earlier) ok(holds(earlier).length === 9 && (await answers(earlier)).length >= 9, "control: this check finds all nine in the build before the correction");
console.log(`${n - bad} of ${n}`); process.exitCode = bad ? 1 : 0;
