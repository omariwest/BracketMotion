// Turns the rendered frames into the loop, the posters and the film. Local FFmpeg, silent, no other material.
//
//   node compose.mjs loop   <frames> <public/film>                       loop and its posters
//   node compose.mjs film   <frames> <public/film>                       public film and the arch
//   node compose.mjs review <frames> <viewer frames> <folder outside>    LOCAL Case 0 review film
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const [kind, frames, a, b] = process.argv.slice(2);
const run = (...args) => {
  const r = spawnSync(ffmpeg, ["-y", "-v", "error", ...args.map(String)], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
};
// The studio's white is 252 to 255. The page's is 255, and so is the film's.
const WHITE = "lutrgb=r='min(255,val*1.016)':g='min(255,val*1.016)':b='min(255,val*1.016)'";
const TO_VIDEO = "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p";
const H264 = (crf) => ["-c:v", "libx264", "-preset", "slower", "-crf", crf, "-profile:v", "high", "-g", 48, "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-an", "-map_metadata", -1];
const shot = (name, start = 0) => ["-framerate", 24, "-start_number", start, "-i", `${frames}/${name}_%04d.png`];

// Words of the film, drawn once by the browser in the product's own type.
async function words(dir, list) {
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=block"><style>
    body{margin:0;font-family:Inter;color:#111827;background:transparent}
    p{position:absolute;left:96px;bottom:84px;line-height:1;margin:0;font-size:52px;font-weight:700;letter-spacing:-.05em}
    h1{position:absolute;left:0;right:0;top:318px;margin:0;text-align:center;font-size:132px;font-weight:400;letter-spacing:-.055em}
    h1 b{font-weight:800} h2{position:absolute;left:0;right:0;top:500px;margin:0;text-align:center;font-size:32px;font-weight:600;letter-spacing:-.02em;color:#52525b;line-height:1.5}</style><div></div>`);
  await page.evaluate(() => Promise.all(["400 100px Inter", "600 32px Inter", "700 50px Inter", "800 100px Inter"].map((f) => document.fonts.load(f))));
  for (const [name, html] of Object.entries(list)) {
    await page.evaluate((h) => { document.querySelector("div").innerHTML = h; }, html);
    await page.screenshot({ path: `${dir}/${name}.png`, omitBackground: true });
  }
  await browser.close();
}
const NAME = "<h1>bracket<b>motion</b></h1>";

// One still, in the format its name asks for.
const still = (file, input, vf) => run("-i", input, "-vf", vf, "-frames:v", 1, ...(file.endsWith("webp") ? ["-c:v", "libwebp", "-quality", 88, "-pix_fmt", "yuv420p"] : ["-q:v", 3, "-pix_fmt", "yuvj420p"]), file);
fs.mkdirSync(kind === "review" ? b : a, { recursive: true });

if (kind === "loop") {
  const out = a, TALL = "crop=900:900:480:180";
  run(...shot("opening"), "-frames:v", 192, "-vf", `${WHITE},${TO_VIDEO}`, ...H264(21), `${out}/opening-wide.mp4`);
  run(...shot("opening"), "-frames:v", 192, "-vf", `${WHITE},${TALL},${TO_VIDEO}`, ...H264(22), `${out}/opening-tall.mp4`);
  still(`${out}/opening-wide.webp`, `${frames}/opening_0000.png`, WHITE); still(`${out}/opening-tall.webp`, `${frames}/opening_0000.png`, `${WHITE},${TALL}`);
  still(`${out}/opening-wide.jpg`, `${frames}/opening_0000.png`, `${WHITE},crop=1920:1008:0:72`);
} else if (kind === "film") {
  const out = a, dir = `${frames}/words`;
  still(`${out}/arch.webp`, `${frames}/chain_0191.png`, WHITE);
  // The page has already played the whole opening. The film takes three seconds of it, along the wire to the
  // seated slot, and cuts from there to the empty one.
  const FROM = 40;
  still(`${out}/film-poster.webp`, `${frames}/opening_${String(FROM).padStart(4, "0")}.png`, WHITE);
  const cues = [["slot", "Slot"], ["archwire", "Archwire"], ["ligature", "Ligature"], ["chain", "Continuous chain"]];
  await words(dir, { ...Object.fromEntries(cues.map(([k, t]) => [k, `<p>${t}</p>`])), end: NAME });
  // [shot, frames, words, first and last frame of the words]. "Archwire" waits until the wire has crossed its corner.
  const cut = [["opening", 72], ["slot", 96, "slot", 8, 96], ["archwire", 96, "archwire", 44, 96], ["ligature", 108, "ligature", 8, 108], ["chain", 192, "chain", 8, 92, "end", 136, 999]];
  const inputs = [], graph = []; let n = 0;
  cut.forEach(([name, length, ...say], i) => {
    inputs.push(...shot(name, name === "opening" ? FROM : 0)); let last = `[s${i}]`;
    graph.push(`[${n++}]trim=end_frame=${length},setpts=PTS-STARTPTS,${WHITE},format=gbrp${name === "chain" ? ",tpad=stop_mode=clone:stop=24" : ""}${last}`);
    for (let k = 0; k < say.length; k += 3) {
      const [word, from, to] = say.slice(k, k + 3), t = (f) => (f / 24).toFixed(4);
      inputs.push("-loop", 1, "-framerate", 24, "-t", (length + 24) / 24, "-i", `${dir}/${word}.png`);
      graph.push(`[${n++}]format=rgba,fade=in:st=${t(from)}:d=${word === "end" ? 0.7 : 0.25}:alpha=1${to < length ? `,fade=out:st=${t(to - 8)}:d=0.33:alpha=1` : ""}[w${i}${k}]`);
      graph.push(`${last}[w${i}${k}]overlay=shortest=1:format=gbrp[o${i}${k}]`); last = `[o${i}${k}]`;
    }
    cut[i].last = last;
  });
  graph.push(`${cut.map((c) => c.last).join("")}concat=n=${cut.length}:v=1,${TO_VIDEO}[v]`);
  run(...inputs, "-filter_complex", graph.join(";"), "-map", "[v]", ...H264(20), `${out}/bracketmotion-film.mp4`);
} else {
  const viewer = a, out = b, dir = `${out}/words`, { frames: length } = JSON.parse(fs.readFileSync(`${viewer}/viewer.json`));
  if (/BracketMotion-live/i.test(fs.realpathSync.native(out))) throw new Error("The review film stays outside the repository.");
  await words(dir, { end: `${NAME}<h2>Prepared example. Findings describe this setup only.<br>Photo-guided approximation · clinician review required.</h2>` });
  // The opening up to the slot, a half-second match into the viewer's own bracket, the viewer, the name.
  const OPEN = 118, MIX = 10, END = 66, s = (f) => (f / 24).toFixed(4);
  run(...shot("opening"), "-framerate", 24, "-i", `${viewer}/viewer_%04d.jpg`, "-f", "lavfi", "-i", "color=white:s=1920x1080:r=24", "-loop", 1, "-framerate", 24, "-i", `${dir}/end.png`, "-filter_complex", [
    `[0]trim=end_frame=${OPEN + MIX},setpts=PTS-STARTPTS,${WHITE},format=gbrp,settb=1/24[a]`, `[1]scale=1920:1080,setsar=1,format=gbrp,settb=1/24[b]`,
    `[a]setsar=1[a1];[a1][b]xfade=transition=fade:duration=${s(MIX)}:offset=${s(OPEN)}[c]`,
    `[2]format=gbrp[w];[w][3]overlay=format=gbrp,trim=end_frame=${END},setpts=PTS-STARTPTS,setsar=1,settb=1/24[d]`,
    `[c][d]xfade=transition=fade:duration=${s(10)}:offset=${s(OPEN + length - 10)},${TO_VIDEO}[v]`].join(";"), "-map", "[v]", ...H264(17), `${out}/bracketmotion-case0-review-film.mp4`);
}
const made = kind === "review" ? b : a;
for (const f of fs.readdirSync(made)) { const st = fs.statSync(`${made}/${f}`); if (st.isFile()) console.log(f, st.size); }
