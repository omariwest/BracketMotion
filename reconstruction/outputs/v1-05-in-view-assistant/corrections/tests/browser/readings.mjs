// V1-05 correction: the six requests of set G that did the wrong thing, and their
// neighbours, typed in the real viewer. What is looked at is the scene, not the
// reading.
//   node readings.mjs <case> [picture dir]
import { start, changed, checker } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [c = "0", out] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
const check = checker();
const { browser, page, a, logs } = await start({ width: 1366, height: 768 });
const shot = (name) => out && page.screenshot({ path: `${out}/readings-${c}-${name}.png` });
const ui = async () => (await a.state()).ui;
const on = (rows, name) => rows.some((row) => row.startsWith(`${name}|true`));
const same = (name, x, y) => { const d = changed(x, y); check(name, !d.length, d.slice(0, 6)); };
// Where a tooth stands on the screen, from 0 to 1 each way.
const at = (fdi) => page.evaluate((n) => {
  const { scene, camera } = window.__bm3; let found = null;
  scene.traverse((o) => { if (!found && o.isMesh && new RegExp(`(^|\\D)${n}$`).test(String(o.userData.structureId || o.name || ""))) found = o; });
  if (!found) return null;
  found.geometry.computeBoundingSphere(); const p = found.geometry.boundingSphere.center.clone().applyMatrix4(found.matrixWorld).project(camera);
  return [(p.x + 1) / 2, (1 - p.y) / 2];
}, fdi);
const inView = async (fdi) => { const p = await at(fdi); return Boolean(p && p.every((value) => value > 0.05 && value < 0.95)); };
try {
  await a.case(c);
  const begin = await a.state();
  // A chain on show in the lower arch; 43-33 itself cannot be drawn in Case 0.
  await a.say("preview a chain from 42 to 33"); await a.say("approve");
  const chained = await a.state(); check("a lower chain is on show", (await a.snap())["PowerChain lower"].shown);

  let t = await a.say("would a chain from 43 to 33 clear the teeth");
  check("clearing the teeth: the chain is not hidden", (await a.snap())["PowerChain lower"].shown, t);
  check("and it is answered from the check", c === "0" ? /43–33 is blocked.*44/.test(t) : /Nothing stands in the way of power chain 43–33/.test(t), t); console.log("NOTE clear the teeth:", t); await shot("clear-the-teeth");
  if (c === "0") await a.say("put it back"); same("and put back", chained, await a.state());

  t = await a.say("does the chain clear the teeth"); check("the applied chain is explained by itself", /42–33/.test(t) && (await a.snap())["PowerChain lower"].shown, t); console.log("NOTE applied:", t); if (changed(chained, await a.state()).length) await a.say("put it back");
  await a.say("clear the gums"); check("clear the gums still hides them", !on((await ui()).rows, "Gums")); await a.say("put it back"); same("and put back", chained, await a.state());
  await a.say("undo everything"); same("all undone", begin, await a.state());

  await a.say("show me 43 with the brackets off");
  let now = await ui(); check("43 with the brackets off: at the tooth", /Tooth 43 selected/.test(now.selected), now.selected); check("and the brackets are off", !on(now.rows, "Brackets") && on(now.rows, "Gums"), now.rows); await shot("43-brackets-off");
  await a.say("put it back"); same("both parts are put back at once", begin, await a.state());

  for (const said of ["the patient is 13", "she is 14", "he just turned 16"]) { t = await a.say(said); check(`${said}: nothing moves`, /did not understand/.test(t), t); same(`${said}: nothing changed`, begin, await a.state()); }

  t = await a.say("tell me about the problem at 14"); check("the problem at 14 is explained", /\b14\b/.test(t) && /original bite/.test(t), t); console.log("NOTE 14:", t); await shot("problem-at-14"); await a.say("put it back"); same("and put back", begin, await a.state());

  t = await a.say("I'd like to see a power chain"); check("a chain not yet chosen is asked about", /From which tooth to which/.test(t), t); same("and nothing is drawn", begin, await a.state()); await shot("which-chain");
  t = await a.say("13 to 23"); check("the answer previews it", /Preview, not applied/.test(t) && /13–23/.test(t), t); await a.say("decline"); same("declined", begin, await a.state());

  await a.say("focus 13"); await a.say("compare it with 23");
  check("13 and 23 are both in view", await inView("13") && await inView("23"), [await at("13"), await at("23")]); check("and the bite is as it was", (await a.biteLabel()).startsWith("Bite: original"), await a.biteLabel()); await shot("13-and-23");
  await a.say("compare the bites"); check("comparing bites still does", (await a.biteLabel()).startsWith("Bite: raisers"), await a.biteLabel());
  await a.say("undo everything"); same("all undone again", begin, await a.state());

  t = await a.say("compare 44 in both bites"); check("one tooth in both bites: counted at the tooth", /At 44: \d+ findings? in the original bite, \d+ in the raised bite/.test(t), t); console.log("NOTE 44 in both:", t); await a.say("undo everything"); same("undone", begin, await a.state());
  await a.say("show 13 with the bite raised"); now = await ui(); check("tooth and bite together", /Tooth 13 selected/.test(now.selected) && (await a.biteLabel()).startsWith("Bite: raisers"), [now.selected, await a.biteLabel()]); await a.say("put it back"); same("put back together", begin, await a.state());
  const bad = logs.filter((line) => /\[(error|pageerror)\]/.test(line)); check("no error in the console", !bad.length, bad.slice(0, 3));
} catch (error) { check("ran to its end", false, error.message.slice(0, 500)); await shot("failed"); }
await browser.close();
console.log(`== readings ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
