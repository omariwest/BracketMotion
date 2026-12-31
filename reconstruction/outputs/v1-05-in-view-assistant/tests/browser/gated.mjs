// V1-05 on the gated production build. Nothing is patched here: only what the
// page shows is read, and "exactly as before" is the same picture, pixel for pixel.
//   node gated.mjs <base> <case> <part: talk | manual | offline | latency> [out dir]
import { chromium } from "playwright-core";
import { checker } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [base, c, part, out = "../../shots/gated"] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const check = checker();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
const page = await context.newPage(); page.setDefaultTimeout(10000);
const asked = [], errors = [];
page.on("request", (r) => asked.push(r.url())); page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const label = () => page.locator(".clinical-viewer__bite-label").innerText();
const compared = () => page.waitForFunction(() => /\d+ crown overlap/.test(document.querySelector(".clinical-viewer__bite-label")?.textContent ?? ""), null, { timeout: 40000 });
const open = async () => { const t = Date.now(); await page.goto(`${base}/appliance-preview?case=${c}`); await page.locator(".viewer-assistant__ask").waitFor({ timeout: 40000 }); const at = Date.now() - t; await compared(); await page.waitForTimeout(500); return at; };
const bubble = () => page.locator(".viewer-assistant__bubble"); const input = () => page.getByRole("textbox", { name: "Ask the viewer" });
const text = async () => ((await bubble().count()) ? (await bubble().locator("p").allInnerTexts()).join(" | ") : "");
// Until two pictures of the model, a moment apart, are the same.
const still = async () => { await page.waitForFunction(() => !/Checking…/.test(document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""), null, { timeout: 30000 }); await compared(); let last = null; for (let i = 0; i < 40; i++) { const now = (await page.locator(".clinical-viewer canvas").screenshot()).toString("base64"); if (now === last) return; last = now; await page.waitForTimeout(150); } };
const say = async (words) => { if (await page.locator(".viewer-assistant__ask").count()) await page.locator(".viewer-assistant__ask").click(); await input().fill(words); await page.keyboard.press("Enter"); await page.waitForTimeout(120); await still(); return text(); };
const rows = () => page.locator(".clinical-viewer__layers .clinical-viewer__row-button").allInnerTexts().then((l) => l.map((x) => x.replace(/\s+/g, " ")).join(" / "));
// The model alone: the assistant and its line are put away for the picture.
const picture = async () => { const close = page.getByRole("button", { name: "Close the assistant" }); if (await close.count()) await close.click(); await page.mouse.move(5, 5); await still(); return { png: (await page.locator(".clinical-viewer__stage").screenshot()).toString("base64"), rows: await rows(), bite: await label() }; };
const same = (name, a, b) => check(name, a.png === b.png && a.rows === b.rows && a.bite === b.bite, { picture: a.png === b.png, rows: a.rows === b.rows, bite: a.bite === b.bite });
const shot = (name) => page.screenshot({ path: `${out}/case${c}-${name}.png` });
try {
  await open();
  if (part === "talk") {
    const zero = await picture(); const loaded = asked.length;
    check("it does not open by itself", (await input().count()) === 0);
    await say("Focus 13 and hide the upper chain for a moment."); check("no chain: said, and none made", /no upper power chain to hide/.test(await text()) && /Power chain None/.test(await rows()), await text()); await say("Put it back."); same("as before", zero, await picture());
    await say("preview a purple chain from 13 to 23"); check("a preview, not applied", /Preview, not applied/.test(await text()) && /Power chain None/.test(await rows()), await rows()); await say("approve"); check("approved", /Power chain 6 brackets/.test(await rows()), await rows());
    const chained = await picture(); await say("Focus 13 and hide the upper chain for a moment."); await shot("hidden"); check("hidden, still applied", /chain hidden/.test(await text()) && /Power chain 6 brackets/.test(await rows()), await text()); await say("Put it back."); same("exactly as before, with the chain", chained, await picture());
    await say("undo everything"); same("undone: exactly as at the start", zero, await picture());
    const why = await say("Why is 16–43 blocked?"); if (c === "0") check("why: tooth 44", /blocked in the original bite.*tooth 44/.test(why), why); else check("why: nothing stands in its way", /Nothing stands in the way/.test(why), why);
    await shot("why"); const both = await say("compare both"); if (c === "0") check("seven clear, 44 remains", /7 in the original bite, 0 raised/.test(both) && /stays blocked in both/.test(both), both); else check("compared", /Attachment conflicts: 0/.test(both), both);
    await say("undo everything"); same("and back", zero, await picture());
    for (const words of ["show the canine", "don't hide the wire", "focus on the upper left 13", "which elastic should I use for this patient?", "add a T-loop between 13 and 14"]) { const t = await say(words); console.log(`NOTE ${words} -> ${t}`); same(`${words}: nothing changed`, zero, await picture()); }
    const since = asked.slice(loaded).filter((url) => !/^(data|blob):/.test(url)); check("the whole conversation sent no request, here or elsewhere", !since.length, since.slice(0, 5)); console.log(`NOTE other addresses while the page loaded: ${[...new Set(asked.filter((url) => !url.startsWith(base) && !/^(data|blob):/.test(url)).map((url) => new URL(url).host))].join(", ")}`); check("no model was fetched", !asked.some((url) => /\.onnx|ort-wasm|huggingface/.test(url)));
  }
  if (part === "manual") {
    // The same tasks by the viewer's own controls and by asking, each from the
    // same start. Presses, keys typed and the machine's time are counted; the
    // clinician's own reading and typing time is not in it.
    let presses = 0, typed = 0; const click = async (l) => { presses++; await l.click(); };
    const btn = (name) => page.getByRole("button", { name }); const radio = (group, name) => page.getByRole("radiogroup", { name: group }).getByRole("radio", { name });
    const settled = (raised) => page.waitForFunction((r) => { const l = document.querySelector(".clinical-viewer__bite-label")?.textContent ?? ""; return (r ? /Bite: raisers/ : /Bite: original/).test(l) && !/opening|closing/.test(l) && /\d+ attachment/.test(l); }, raised);
    const answered = (r) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""), r.source);
    const ask = async (words) => { if (await page.locator(".viewer-assistant__ask").count()) { presses++; await page.keyboard.press("/"); } typed += words.length; await input().fill(words); presses++; await page.keyboard.press("Enter"); };
    const eye = (name) => page.locator(".clinical-viewer__row").filter({ hasText: name }).locator(".clinical-viewer__eye"); const row = (name) => page.locator(".clinical-viewer__layers .clinical-viewer__row-button").filter({ hasText: name }).first();
    // What is on the model: the plain layers and every row's own eye.
    const shown = () => page.evaluate(() => [...document.querySelectorAll(".clinical-viewer__layer"), ...document.querySelectorAll(".clinical-viewer__row > .clinical-viewer__eye")].map((b) => `${(b.closest(".clinical-viewer__row") ?? b).querySelector(".clinical-viewer__row-name").textContent}=${b.getAttribute("aria-pressed")}`).join(" "));
    const chain = () => row("Power chain").innerText().then((x) => x.replace(/\s+/g, " "));
    const selected = (fdi) => page.waitForFunction((n) => document.querySelector(".clinical-viewer__focusbar")?.textContent.includes(n), fdi);
    const tasks = [
      ["see both bites and return", { manual: async () => { if (!(await page.getByRole("radiogroup", { name: "Bite shown" }).count())) await click(page.locator(".clinical-viewer__bite-trigger")); await click(radio("Bite shown", /^Bite-raiser preview/)); await settled(true); const n = /(\d+) attachment/.exec(await label())[1]; await click(radio("Bite shown", /^Original bite/)); await settled(false); return n; },
        asked: async () => { await ask("compare bites"); await answered(/raised\./); const n = /, (\d+) raised/.exec(await text())[1]; presses++; await page.getByRole("button", { name: "Back to original bite" }).click(); await settled(false); return n; } }],
      ["why 16-43 cannot be shown, at the tooth", { manual: async () => { await click(row("Elastics")); await page.waitForFunction(() => !/hecking/.test(document.querySelector(".clinical-viewer__elastic-panel")?.textContent ?? "hecking")); if (c === "0") { await click(page.locator(".clinical-viewer__elastic-panel").getByRole("button", { name: /44/ }).first()); await selected("44"); return "44"; } return "none"; },
        asked: async () => { await ask("why is 16-43 blocked"); await answered(/16–43/); if (c === "0") { await selected("44"); return "44"; } return "none"; } }],
      ["purple upper chain 13 to 23, seen and applied", { manual: async () => { await click(row("Power chain")); await click(radio("Power chain arch", "Upper")); await click(radio("First tooth of the upper chain", /^Tooth 13/)); await click(radio("Last tooth of the upper chain", /^Tooth 23/)); await click(page.getByRole("group", { name: /^Colour of the/ }).getByRole("button", { name: /^Purple\W*$/ })); await page.waitForFunction(() => !/hecking/.test(document.querySelector(".clinical-viewer__chain-status")?.textContent ?? "hecking")); await click(page.locator(".clinical-viewer__chain-apply")); await page.waitForFunction(() => /6 brackets/.test(document.querySelector(".clinical-viewer__layers")?.textContent ?? "")); return chain(); },
        asked: async () => { await ask("preview a purple chain from 13 to 23"); await answered(/Nothing stands in its way/); presses++; await page.getByRole("button", { name: "Approve" }).click(); await page.waitForFunction(() => /6 brackets/.test(document.querySelector(".clinical-viewer__layers")?.textContent ?? "")); return chain(); } }],
      ["look at 13 without gums and wire, then all back", { manual: async () => { await click(row("Tooth")); presses++; await page.locator(".clinical-viewer__tooth-pick select").selectOption("13"); await click(page.locator(".clinical-viewer__focusbar").getByRole("button", { name: /Focus/ })); await click(row("Gums")); await click(eye("Archwire")); await still(); const mid = await shown(); await click(row("Gums")); await click(eye("Archwire")); await click(btn("Back to previous view")); await still(); return `${mid} then ${await shown()}`; },
        asked: async () => { await ask("focus 13 and hide the gums and wire"); await selected("13"); await still(); const mid = await shown(); await ask("put it back"); await still(); return `${mid} then ${await shown()}`; } }],
    ];
    for (const [name, ways] of tasks) { const got = {}; for (const how of ["manual", "asked", "asked", "manual"]) { await open(); presses = 0; typed = 0; const t = performance.now(); let errors = 0, r = null; try { r = await ways[how](); } catch (e) { errors++; console.log(`NOTE ${name} ${how}: ${e.message.slice(0, 260)}`); } (got[how] ||= []).push({ presses, typed, ms: Math.round(performance.now() - t), errors, r }); }
      const sum = (l) => ({ presses: l[0].presses, typed: l[0].typed, ms: l.map((x) => x.ms), errors: l.reduce((a, x) => a + x.errors, 0) }); console.log(`NOTE ${JSON.stringify({ case: c, task: name, manual: sum(got.manual), asked: sum(got.asked) })}`); check(`${name}: both ways give the same`, new Set([...got.manual, ...got.asked].map((x) => x.r)).size === 1 && got.manual[0].r !== null, [got.manual.map((x) => x.r), got.asked.map((x) => x.r)]); console.log(`NOTE both end: ${got.manual[0].r}`); }
  }
  if (part === "offline") {
    const zero = await picture(); await context.setOffline(true);
    check("answers without a connection", /Preview, not applied/.test(await say("preview a chain from 13 to 23"))); await say("decline"); check("and explains", /16–43/.test(await say("why is 16-43 blocked"))); await say("put it back"); same("and puts back", zero, await picture());
    await context.setOffline(false);
    // The assistant's own file never arrives: the viewer goes on without it.
    await page.route(/ViewerAssistant-.*\.js/, (r) => r.abort()); await page.goto(`${base}/appliance-preview?case=${c}`); await compared(); check("no Ask where its file did not load", (await page.locator(".viewer-assistant__ask").count()) === 0);
    await page.locator(".clinical-viewer__row > .clinical-viewer__eye").first().click(); await page.getByRole("button", { name: /^Left$/ }).click(); await page.waitForTimeout(600); check("the viewer's own controls all work", (await page.locator(".clinical-viewer__views [aria-pressed=true]").innerText()) === "Left" && (await page.locator(".clinical-viewer__notice.is-error").count()) === 0); await shot("without");
  }
  if (part === "latency") {
    const cold = await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /ViewerAssistant/.test(r.name)).map((r) => ({ start: Math.round(r.startTime), ms: Math.round(r.duration), bytes: r.encodedBodySize })));
    console.log(`NOTE its file: ${JSON.stringify(cold)}`); const first = [], later = [];
    // From Enter to the first frame that shows the answer.
    const timed = (words) => page.evaluate((said) => new Promise((done) => { const field = document.querySelector(".viewer-assistant input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(field, said); field.dispatchEvent(new Event("input", { bubbles: true })); requestAnimationFrame(() => { const old = document.querySelector(".viewer-assistant__bubble")?.textContent; const t = performance.now(); field.form.requestSubmit(); const look = () => { const now = document.querySelector(".viewer-assistant__bubble")?.textContent; if (now && now !== old && !/Checking…/.test(now)) requestAnimationFrame(() => done(performance.now() - t)); else if (performance.now() - t > 8000) done(NaN); else requestAnimationFrame(look); }; requestAnimationFrame(look); }); }), words);
    await page.locator(".viewer-assistant__ask").click(); await page.waitForTimeout(400); first.push(await timed("which elastic should I use"));
    for (let i = 0; i < 6; i++) for (const words of ["show the canine", "why?", "add a T-loop", "is there something odd about zebras"]) { later.push(await timed(words)); await page.waitForTimeout(60); }
    const why = []; for (let i = 0; i < 4; i++) { why.push(await timed("why is 16-43 blocked")); await page.waitForTimeout(700); why.push(await timed("what did you find")); await page.waitForTimeout(500); }
    const stat = (l) => { const s = l.filter(Number.isFinite).sort((a, b) => a - b); return { n: s.length, lost: l.length - s.length, median: Math.round(s[s.length >> 1]), p95: Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]), max: Math.round(s[s.length - 1]) }; };
    console.log(`NOTE first answer ${Math.round(first[0])} ms`); console.log(`NOTE later answers ${JSON.stringify(stat(later))}`); console.log(`NOTE answers that read the checks and move the camera ${JSON.stringify(stat(why))}`); check("every one was answered", [...first, ...later, ...why].every(Number.isFinite));
  }
  check("no error in the console", part === "offline" || !errors.length, errors.slice(0, 3));
} catch (e) { check("ran to its end", false, e.message.slice(0, 500)); await shot(`failed-${part}`); }
await browser.close(); console.log(`== gated ${part} ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
