// ../../checks/network.mjs, unchanged but for the update to the corrected page: the earlier build is dda4d7e.
// Updating, working offline, and a first visit on a slow connection. Serves the builds itself, compressed, with
// every unknown address answered by index.html as the live site does. "Offline" is the server being gone.
//
//   node network.mjs <new production build> <earlier production build> [evidence folder]
import { chromium } from "playwright-core";
import http from "node:http";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";

const [fresh, earlier, shots] = process.argv.slice(2);
if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
let folder = earlier, sent = [];
const server = http.createServer((q, r) => {
  const asked = decodeURIComponent(new URL(q.url, "http://x").pathname); let file = path.join(folder, asked);
  if (!file.startsWith(path.resolve(folder)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(folder, "index.html");
  const ext = path.extname(file), whole = fs.readFileSync(file), range = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "");
  const headers = { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": asked.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate", "accept-ranges": "bytes" };
  if (range) { const from = +range[1], to = range[2] ? +range[2] : whole.length - 1; r.writeHead(206, { ...headers, "content-range": `bytes ${from}-${to}/${whole.length}`, "content-length": to - from + 1 }); return r.end(whole.subarray(from, to + 1)); }
  const body = /\.(html|js|mjs|css|svg|webmanifest)$/.test(ext) ? zlib.gzipSync(whole) : whole;
  if (body !== whole) headers["content-encoding"] = "gzip";
  sent.push({ asked, bytes: body.length }); r.writeHead(200, { ...headers, "content-length": body.length }); r.end(body);
});
await new Promise((done) => server.listen(5720, "localhost", done));
const base = "http://localhost:5720";
let bad = 0;
const ok = (pass, what, seen = "") => { if (!pass) bad++; console.log(`${pass ? "ok  " : "FAIL"} ${what}${seen === "" ? "" : ` (${seen})`}`); };
const asApp = () => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => /display-mode/.test(q) ? Object.assign(new EventTarget(), { matches: /standalone/.test(q), media: q }) : real(q); };
const browser = await chromium.launch({ channel: "chrome" });
const only = (context) => context.route((u) => !["localhost"].includes(u.hostname) && !/^fonts\./.test(u.hostname), (r) => r.abort());

// ---------- a first visit on a slow connection, nothing kept from before; the earlier build beside it for scale
const LAPTOP = { width: 1366, height: 768 }, PHONE = { width: 390, height: 844 };
for (const [name, viewport, down, delay, cpu, build = fresh] of [["earlier build, computer, 1.6 Mbit/s", LAPTOP, 1.6, 150, 1, earlier], ["computer, 1.6 Mbit/s", LAPTOP, 1.6, 150, 1], ["earlier build, phone, 1.6 Mbit/s, slower processor", PHONE, 1.6, 150, 4, earlier], ["phone, 1.6 Mbit/s, slower processor", PHONE, 1.6, 150, 4], ["computer, 10 Mbit/s", LAPTOP, 10, 40, 1]]) {
  folder = build;
  const context = await browser.newContext({ viewport, serviceWorkers: "block" }); await only(context);
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: delay, downloadThroughput: down * 125000, uploadThroughput: 93750, connectionType: "cellular4g" }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.addInitScript(() => {
    window.__t = {}; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__t.largest = { at: Math.round(e.startTime), what: e.element?.tagName }; }).observe({ type: "largest-contentful-paint", buffered: true });
    window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true });
    document.addEventListener("playing", () => { window.__t.moving ??= Math.round(performance.now()); }, true);
  });
  const order = []; page.on("request", (q) => { if (/opening-.*mp4/.test(q.url())) order.push("loop asked for"); }); page.on("requestfinished", (q) => { if (/opening-.*webp/.test(q.url())) order.push("picture arrived"); });
  sent = []; await page.goto(base + "/"); await page.waitForSelector("h1"); await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0); await page.waitForTimeout(400);
  if (build === fresh) await page.waitForFunction(() => window.__t.moving, null, { timeout: 30000 }).catch(() => {});
  const t = await page.evaluate(() => ({ first: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1), picture: Math.round(performance.getEntriesByType("resource").find((e) => /opening-.*webp/.test(e.name))?.responseEnd ?? -1), ...window.__t, shift: +window.__shift.toFixed(4) }));
  const kb = (list) => Math.round(list.reduce((n, x) => n + x.bytes, 0) / 1000);
  console.log(`     ${name}: words ${t.first} ms, picture ${t.picture} ms, largest ${t.largest?.at} ms ${t.largest?.what}, moving ${t.moving ?? "none"} ms, layout shift ${t.shift}; code, styles and pictures ${kb(sent)} kB`);
  if (build === fresh) { ok(order.join() === "picture arrived,loop asked for", `${name}: the loop is asked for after the picture has arrived`, order.join(", ")); ok(t.shift < 0.05, `${name}: nothing jumps`, t.shift); }
  if (shots) await page.screenshot({ path: `${shots}/slow-${viewport.width}-${down}${build === fresh ? "" : "-earlier"}.png` });
  await context.close();
}

// ---------- an update from the earlier build, then no connection
folder = earlier;
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }); await only(context);
const tab = await context.newPage(); await tab.goto(base + "/"); await tab.evaluate(() => navigator.serviceWorker.ready); await tab.waitForTimeout(1500);
const words = () => tab.locator(".hero-copy > p").innerText(), old = await words(); folder = fresh;
await tab.reload(); await tab.waitForSelector("h1"); const now = await words();
ok(old !== now && now === "A clinical workspace for conventional fixed-appliance orthodontics.", "the next visit after an update shows the new page", `${old} -> ${now}`);
await tab.waitForSelector(".opening video.is-shown"); await tab.getByRole("button", { name: "Watch the film" }).click(); await tab.waitForFunction(() => document.querySelector(".film-dialog video")?.currentTime > 0.3); await tab.keyboard.press("Escape");
const app = await context.newPage(); await app.addInitScript(asApp); await app.goto(base + "/app"); await app.waitForSelector(".clinical-app"); ok(true, "the app's window opens the updated workspace"); await app.waitForTimeout(1200);
const kept = await app.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(k + " " + new URL(r.url).pathname); return out; });
ok(kept.length > 5 && !kept.some((x) => /\/film\//.test(x)), "no film is kept for offline use", `${kept.length} files, ${[...new Set(kept.map((x) => x.split(" ")[0]))].join(", ")}`);
// The earlier build's worker answers until the browser has swapped it for this one. Losing the connection before that
// can still show the earlier page; a worker already installed cannot be corrected from here.
const from = Date.now(); await app.waitForFunction(async () => /assets\/index-[^"]+js/.exec(await (await caches.match("/")).text())[0] === new URL([...document.scripts].find((x) => /index-/.test(x.src)).src).pathname.slice(1), null, { timeout: 30000, polling: 200 });
console.log(`     the new worker had replaced the earlier one ${Date.now() - from} ms after it was looked for`);
server.closeAllConnections(); await new Promise((done) => server.close(done));
await app.reload(); await app.waitForSelector(".clinical-app", { timeout: 15000 }); ok(true, "with no connection, the app's window opens the workspace again"); if (shots) await app.screenshot({ path: `${shots}/offline-app.png` });
await tab.goto(base + "/app"); await tab.waitForSelector("main"); ok(await tab.locator(".clinical-app").count() === 0 && await tab.getByRole("heading", { name: "BracketMotion opens in its own window." }).isVisible(), "with no connection, a tab still has no workspace");
await tab.goto(base + "/"); await tab.waitForSelector("h1"); await tab.waitForTimeout(500); ok(await words() === now, "with no connection, the public page still opens"); if (shots) await tab.screenshot({ path: `${shots}/offline-page.png` });
await tab.getByRole("button", { name: "Watch the film" }).click(); await tab.getByText("The film did not load.").waitFor(); ok(true, "and the film says it did not load");
await browser.close(); console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
