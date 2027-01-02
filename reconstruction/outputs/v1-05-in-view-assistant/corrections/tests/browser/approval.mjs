// V1-05 correction: what a typed answer does to a preview that is open and ready.
// Every phrase meets its own fresh preview, over a chain that is already applied,
// so that both the preview and the existing assignment can be seen to survive.
//   node approval.mjs <phrases | commands | asked | stale | families> <case> [picture dir] [share, as 1/2]
// Runs in one folder with asklib.mjs and the inherited harness.
import { start, changed, checker } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [part, c = "0", out, share = "1/1"] = process.argv.slice(2);
const [which, of] = share.split("/").map(Number);
const shared = (list) => list.filter((_, i) => i % of === which - 1);
if (out) mkdirSync(out, { recursive: true });
const check = checker();
const { browser, page, a, logs } = await start({ width: 1366, height: 768 });
const shot = (name) => out && page.screenshot({ path: `${out}/${part}-${c}-${name}.png` });
const rows = async () => (await a.state()).ui.rows;
const chainRow = async () => (await rows()).find((row) => /^Power chain/.test(row));
const approveButton = () => page.locator(".viewer-assistant__preview").getByRole("button", { name: "Approve" });
const ready = async () => (await approveButton().count()) === 1 && approveButton().isEnabled();
const same = (name, x, y) => { const d = changed(x, y); return check(name, !d.length, d.slice(0, 6)); };
const pickByHand = async (fdi) => { await a.toothPage(); await page.locator(".clinical-viewer__tooth-pick select").selectOption(fdi); await page.waitForTimeout(300); await a.quiet(); };
const FIRST = "preview a blue chain from 12 to 22", NEXT = "preview a purple chain from 13 to 23";

try {
  await a.case(c);
  if (part === "phrases") {
    await a.say(FIRST); await a.chip("Approve");
    const applied = await a.state(), row = await chainRow();
    check("a four-bracket chain is applied to begin with", /4 brackets/.test(row), row);
    for (const said of shared(["Is it approved?", "How do I approve this?", "Can I approve?", "Yes or no?", "Maybe yes", "I'm not sure", "Don't approve it", "Not yet", "yes, when the wire is off", "approve?", "can I undo this?", "how do I cancel"])) {
      await a.say(NEXT);
      check(`${said} | a ready preview is open`, await ready());
      const before = await a.state();
      const answer = await a.say(said);
      const now = await chainRow();
      check(`${said} | nothing is applied`, now === row, now);
      const open = check(`${said} | the preview is still open and ready`, await ready(), answer);
      if (open) same(`${said} | nothing in the viewer changed`, before, await a.state());
      console.log(`NOTE ${said} -> ${answer}`);
      if (said === "Is it approved?") await shot("is-it-approved");
      // Away with it, whichever way it went.
      await a.say(open ? "decline" : "undo");
      if (!same(`${said} | and then declined, all is as before`, applied, await a.state())) { await a.say("undo everything"); await a.say(FIRST); await a.say("approve"); }
    }
  }
  if (part === "commands") {
    await a.say(FIRST); await a.chip("Approve");
    const applied = await a.state();
    for (const said of shared(["approve", "Yes", "yes, apply it", "Approve it please", "go ahead", "Looks good, apply it", "approve the chain", null])) {
      const name = said ?? "the Approve button";
      await a.say(NEXT); check(`${name} | a ready preview is open`, await ready());
      const answer = said ? await a.say(said) : await a.chip("Approve");
      check(`${name} | applies it`, /6 brackets/.test(await chainRow()) && /Power chain 13–23 applied/.test(answer), [await chainRow(), answer]);
      check(`${name} | the preview is over`, (await approveButton().count()) === 0);
      await a.say("undo"); same(`${name} | undo gives back the first chain`, applied, await a.state());
    }
    for (const said of shared(["decline", "no", "No thanks", "cancel", "put it back", "can you put it back?", null])) {
      const name = said ?? "the Decline button";
      await a.say(NEXT); await (said ? a.say(said) : a.chip("Decline"));
      same(`${name} | leaves everything as before the preview`, applied, await a.state());
    }
  }
  if (part === "asked") {
    await a.say(FIRST); await a.chip("Approve");
    const applied = await a.state();
    // Asked about, then offered, then taken: a question is one press from the act.
    await a.say(NEXT); await a.say("can I undo this?"); check("a question offers the act", (await a.chips()).some((chip) => /^Decline the preview$/.test(chip)), await a.chips());
    await a.say("yes"); same("and yes to that offer declines; it does not approve", applied, await a.state());
    // Another question in between: yes is not about the preview then.
    await a.say(NEXT); await a.say("show the canine"); await a.say("yes");
    check("yes to another question approves nothing", /4 brackets/.test(await chainRow()) && await ready(), await chainRow()); await a.say("decline");
    // Nothing is approved that was not on show when it was approved.
    await a.say(`${NEXT} and approve it`); check("preview and approve in one breath: only previewed", /4 brackets/.test(await chainRow()) && await ready(), await chainRow()); await shot("one-breath");
    await a.say("decline"); same("declined", applied, await a.state());
    await a.say("approve"); check("approve with no preview open", /no preview to approve/.test(await a.text()), await a.text()); await a.say("is it approved?"); check("asked with none open", /no preview to approve/.test(await a.text()), await a.text());
    same("nothing changed", applied, await a.state());
  }
  if (part === "stale") {
    await a.say(FIRST); await a.chip("Approve");
    // The selection changes under it.
    await a.say(NEXT); await pickByHand("21"); check("another tooth selected withdraws it", /Preview withdrawn: another tooth was selected/.test(await a.text()), await a.text());
    const after = await a.state(); await a.say("yes"); check("yes afterwards approves nothing", /4 brackets/.test(await chainRow()) && /no preview to approve/.test(await a.text()), await a.text()); same("and changes nothing", after, await a.state());
    // The applied appliance changes under it, from its own settings.
    await a.say(NEXT); await a.chain("upper", "11", "22", "Blue"); await page.waitForTimeout(300); check("a chain applied by hand withdraws it", /Preview withdrawn: the applied appliances changed/.test(await a.text()), await a.text());
    await a.say("approve"); check("approve afterwards leaves the clinician's own chain", /3 brackets/.test(await chainRow()), await chainRow());
    // Out of view: what is not on show cannot be approved.
    await a.say(NEXT); await a.say("hide the brackets"); check("hidden, it is not ready", !(await ready())); await a.say("approve"); check("and approve does not apply it", /3 brackets/.test(await chainRow()), await chainRow()); await a.say("decline"); await a.say("show the brackets");
    // A blocked one is never open to approval.
    if (c === "0") { await a.say("preview the 16-43 elastic"); await a.say("yes"); check("a blocked elastic cannot be approved", (await rows()).some((row) => /^Elastics ?None/.test(row)), await rows()); }
    // A tooth is moved under it.
    await a.say(NEXT); await a.toothPage(); await pickByHand("24"); await a.say(NEXT); await a.toothPage();
    const step = page.getByRole("button", { name: /^One step/ }).first(); if (!(await step.count())) await page.getByRole("radio", { name: /Occlusal/ }).click({ force: true });
    await page.getByRole("button", { name: /^One step/ }).first().click(); await page.waitForTimeout(150); await a.say("yes");
    check("with a tooth movement open nothing is approved", /3 brackets/.test(await chainRow()), [await chainRow(), await a.text()]);
    await page.getByRole("button", { name: /Cancel/ }).last().click().catch(() => {}); await a.quiet(); await a.say("decline");
    // The case is switched under it.
    await a.say(NEXT); const other = c === "0" ? "1" : "0";
    await page.evaluate((to) => history.pushState({}, "", `/appliance-preview?case=${to}`), other); await page.locator(".clinical-viewer__layers .clinical-viewer__layer").first().click();
    await page.waitForFunction((n) => document.querySelector(".clinical-viewer__case")?.textContent === `Prepared case ${n}`, other); await page.waitForSelector(".viewer-assistant__ask", { timeout: 40000 }); await a.biteChecked(); await a.quiet();
    // Switched in place, which no control here does, the page keeps the chain set by hand.
    const fresh = await a.state(); await a.say("yes"); check("yes in the other case approves nothing", /3 brackets/.test(await chainRow()) && /no preview to approve/.test(await a.text()), [await chainRow(), await a.text()]); same("and changes nothing there", fresh, await a.state());
    // As it is switched in use: the other case's page is opened.
    await a.say(NEXT); await a.case(c); const opened = await a.state(); await a.say("approve"); check("approve on a newly opened case applies nothing", /Power chain ?None/.test(await chainRow()) && /no preview to approve/.test(await a.text()), [await chainRow(), await a.text()]); same("and changes nothing there either", opened, await a.state());
  }
  if (part === "families") {
    const start0 = await a.state();
    for (const [asked, mesh] of [["preview a chain from 13 to 23", "PowerChain upper"], ["preview a spring between 13 and 14", "CoilSpring upper"], ["preview the 23-36 elastic", "InterarchElastic left"], ...(c === "0" ? [["preview a chain between 44 and 45", "PowerChain lower"]] : [])]) {
      await a.say(asked); check(`${asked} | open and ready`, await ready(), await a.text());
      await a.say("is this one approved?"); check(`${asked} | a question leaves it open`, await ready() && (await a.snap())[mesh].shown, await a.text());
      await a.say("yes"); check(`${asked} | yes applies it`, /applied/.test(await a.text()) && (await a.snap())[mesh].shown, await a.text());
      const on = await a.state(); await a.say("is it approved?"); same(`${asked} | asked afterwards, it stays applied`, on, await a.state());
      await a.say("can I undo that?"); same(`${asked} | asking about undo undoes nothing`, on, await a.state());
      await a.say("undo that"); same(`${asked} | undo takes it away`, start0, await a.state());
      await a.say(asked); await a.say("no"); same(`${asked} | no leaves nothing behind`, start0, await a.state());
    }
  }
  const bad = logs.filter((line) => /\[(error|pageerror)\]/.test(line)); check("no error in the console", !bad.length, bad.slice(0, 3));
} catch (error) { check("ran to its end", false, error.message.slice(0, 500)); await shot("failed"); }
await browser.close();
console.log(`== approval ${part} ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
