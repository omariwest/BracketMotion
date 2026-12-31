// V1-05 required demonstrations, typed and pressed in the real viewer.
//   node demos.mjs <part> <case>     parts: putback why preview decline words stale pending families keys
import { start, changed, checker, camApart } from "./asklib.mjs";
const [part, c = "0"] = process.argv.slice(2);
const check = checker();
const { browser, page, a, logs } = await start({ width: 1366, height: 768 });
const same = (name, x, y) => { const d = changed(x, y); check(name, !d.length, d.slice(0, 6)); };
const drawn = async (name) => (await a.snap())[name];
const chainNow = () => a.snap().then((s) => [s["PowerChain upper"], s["PowerChain lower"]].map((m) => m.shown));
try {
  await a.case(c);
  if (part === "putback") {
    // With an upper chain, from a camera turned by hand, a selected tooth, the raised bite.
    await a.say("preview a purple chain from 13 to 23"); await a.say("approve"); await a.chip(/Close the assistant/).catch(() => {});
    await a.bite("raised", true); await a.quiet();
    await a.toothPage(); await page.locator(".clinical-viewer__tooth-pick select").selectOption("24"); await page.waitForTimeout(300); const b = await a.box(); await page.mouse.move(b.x + 260, b.y + 600); await page.mouse.down(); await page.mouse.move(b.x + 330, b.y + 575, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(900); await a.quiet();
    for (let last = "", i = 0; i < 60; i++) { const now = JSON.stringify(await a.cam()); if (now === last) break; last = now; await page.waitForTimeout(200); } // the turn by hand has run out, exactly
    const before = await a.state(); check("the chain is on show to begin with", (await chainNow())[0]);
    const text = await a.say("Focus 13 and hide the upper chain for a moment.");
    const during = await a.state();
    check("tooth 13 is selected", /Tooth 13 selected/.test(during.ui.selected), during.ui.selected);
    check("the upper chain is hidden", !(await chainNow())[0]); check("and still applied", during.ui.rows.some((r) => /^Power chain\s*\S* ?6 brackets/.test(r) || /^Power chain.*6/.test(r)), during.ui.rows);
    check("the camera went to the tooth", camApart(before.cam, during.cam) > 1); check("it says what it hid", /Upper power chain hidden/.test(text), text);
    check("the bite stays raised", (await a.biteLabel()).startsWith("Bite: raisers"));
    await a.say("Put it back.");
    same("camera, selection, assignment, bite and everything drawn are exactly as before", before, await a.state());
    // Without one.
    await a.chain("upper", null).catch(() => {}); await page.locator(".clinical-viewer__chain-remove, .clinical-viewer__chain-panel button:has-text('Remove')").first().click().catch(() => {}); await a.closeChain(); await a.quiet();
    const none = await a.state(); check("the chain was removed by hand", !(await a.snap())["PowerChain upper"].n);
    const said = await a.say("Focus 13 and hide the upper chain for a moment.");
    check("it says there is none", /There is no upper power chain to hide/.test(said), said); check("tooth 13 is selected all the same", /Tooth 13 selected/.test((await a.state()).ui.selected));
    check("no chain was made", !(await a.snap())["PowerChain upper"].n && (await a.state()).ui.rows.some((r) => /^Power chain ?None/.test(r)), (await a.state()).ui.rows);
    await a.say("Put it back."); same("and all is as before", none, await a.state());
  }
  if (part === "why") {
    const before = await a.state();
    const text = await a.say("Why is 16–43 blocked?");
    if (c === "0") {
      check("tooth 44 is named as the obstruction", /blocked in the original bite\. No clear path between its hooks while tooth 44/.test(text), text);
      check("and inspected", /Tooth 44 selected/.test((await a.state()).ui.selected)); check("nothing was applied", !(await a.snap())["InterarchElastic right"].n);
      const cmp = await a.say("compare both");
      check("seven attachment conflicts clear", /7 in the original bite, 0 raised/.test(cmp), cmp); check("and the obstruction remains", /16–43 stays blocked in both.*tooth 44/.test(cmp), cmp);
      check("the raised bite is on show", (await a.biteLabel()).startsWith("Bite: raisers · 0 attachment conflicts"), await a.biteLabel());
      await a.chip("Back to original bite"); check("back in the original bite", (await a.biteLabel()).startsWith("Bite: original · 7"), await a.biteLabel());
      await a.say("put it back"); same("and then exactly as before the question", before, await a.state());
      // After an edit that bears on it.
      await a.say("why is 16-43 blocked"); await a.toothPage(); await page.getByRole("radio", { name: /Occlusal/ }).click({ force: true }); await page.waitForTimeout(200);
      for (let i = 0; i < 6; i++) { await page.getByRole("button", { name: "One step: gingival" }).click(); await page.waitForTimeout(40); }
      check("the answer says the model has changed", /has changed since/.test(await a.text()), await a.text());
      const locked = await a.say("why is 16-43 blocked"); check("while a movement is open it asks for that first", /Keep or cancel it first/.test(locked), locked);
      await page.getByRole("button", { name: /Keep/ }).first().click(); await page.waitForTimeout(100);
      const after = await a.say("why is 16-43 blocked"); check("after the edit it is answered from the teeth as they now stand", /16–43/.test(after) && !/Checking/.test(after), after); console.log("NOTE after the edit:", after);
    } else {
      check("Case 1 has its own answer", /16–43/.test(text) && !/tooth 44/.test(text), text); console.log("NOTE case 1:", text);
      const cmp = await a.say("compare both"); console.log("NOTE case 1 compared:", cmp); check("both bites are counted", /Attachment conflicts: \d+ in the original bite, \d+ raised/.test(cmp), cmp);
      const label = await a.biteLabel(); check("the count is the panel's own", label.includes(`${/(\d+) raised/.exec(cmp)?.[1]} attachment conflict`), label);
      await a.say("put it back"); await a.say("put it back"); same("exactly as before", before, await a.state());
    }
  }
  if (part === "preview") {
    const before = await a.state();
    const text = await a.say(c === "0" ? "Preview a class II elastic on the right" : "Preview a class II elastic on the left");
    check("it is named as a preview", /Preview, not applied/.test(text), text); const side = c === "0" ? "right" : "left";
    check("the elastic is drawn", (await drawn(`InterarchElastic ${side}`)).shown); check("nothing is applied yet", (await a.state()).ui.rows.some((r) => /^Elastics ?None/.test(r)));
    await a.chip("Approve"); check("approve applies it", (await a.state()).ui.rows.some((r) => /^Elastics ?1/.test(r)), (await a.state()).ui.rows); check("and it stays drawn", (await drawn(`InterarchElastic ${side}`)).shown);
    await a.chip("Undo"); same("undo leaves everything as before the preview", before, await a.state());
    // Replacing one already there.
    await a.say("preview a blue chain 13 to 23"); await a.say("yes"); const applied = await a.state();
    const rep = await a.say("preview a chain 12 to 22 in pink"); check("it says what it would replace", /Replaces 13–23/.test(rep), rep); await a.say("no"); same("no leaves the first chain exactly as it was", applied, await a.state());
    await a.say("preview a chain 12 to 22 in pink"); await a.say("approve"); await a.say("undo"); same("undo gives back the replaced chain", applied, await a.state());
    const purple = await a.say("make it purple"); console.log("NOTE purple:", purple); check("a colour is previewed, not applied", /purple/i.test(purple) && /Preview, not applied/.test(purple), purple); await page.keyboard.press("Escape"); await a.quiet(); same("Escape declines", applied, await a.state());
  }
  if (part === "decline") {
    await a.pick("23"); await a.quiet(); const before = await a.state();
    await a.say("preview chain 13 to 23"); await a.chip("Decline"); same("decline restores all of it", before, await a.state());
    await a.say("preview chain 13 to 23"); await page.keyboard.press("Escape"); await a.quiet(); same("Escape restores all of it", before, await a.state());
    // The selection changes while it is open.
    await a.say("preview chain 13 to 23"); check("the preview keeps the selection", /Tooth 23 selected/.test((await a.state()).ui.selected)); const cam = (await a.state()).cam; const sel = page.locator(".clinical-viewer__tooth-pick select"); await a.toothPage(); await sel.selectOption("21"); await page.waitForTimeout(300); await a.quiet();
    const text = await a.text(); check("another tooth selected by hand withdraws it", /Preview withdrawn: another tooth was selected/.test(text), text); check("nothing of it stays drawn", !(await a.snap())["PowerChain upper"].n); check("the clinician's selection stays", /Tooth 21 selected/.test((await a.state()).ui.selected)); check("and the camera stays", camApart(cam, (await a.state()).cam) < 1e-6);
    // The bite changes under it.
    await a.say("preview chain 13 to 23"); await a.bite("raised", true); await a.quiet(); check("it is checked again in the other bite", /Preview, not applied/.test(await a.text()), await a.text()); await a.say("decline"); await a.bite("original", true);
    // An applied choice changes under it.
    await a.quiet(); await a.say("preview chain 12 to 22"); await a.chain("upper", "11", "22", "Blue"); await page.waitForTimeout(300); check("a chain applied by hand withdraws it", /Preview withdrawn: the applied appliances changed/.test(await a.text()), await a.text()); check("and is the one drawn", (await a.state()).ui.rows.some((r) => /^Power chain.*3/.test(r)), (await a.state()).ui.rows);
  }
  if (part === "words") {
    const before = await a.state(); const still = async (name) => same(`${name}: nothing changed`, before, await a.state());
    let t = await a.say("why?"); check("a follow-up with nothing before it is asked about", /Explain what/.test(t), t); await still("why?");
    t = await a.say("put it back"); check("nothing to put back is said", /nothing of mine to put back/.test(t), t); await still("put it back");
    t = await a.say("show the canine"); check("the canine: which", /Which tooth/.test(t), t); check("with the four", (await a.chips()).join() === "13,23,43,33", await a.chips()); await still("show the canine");
    t = await a.say("don't hide the wire"); check("the wire is left", /Left as it is/.test(t), t); await still("don't hide the wire");
    t = await a.say("focus on the upper left 13"); check("the wrong side is asked about", /13 is upper right\. Which tooth/.test(t), t); await still("wrong side");
    t = await a.say("which elastic should I use for this patient?"); check("a treatment question is declined", /treatment decision, and it is yours/.test(t), t); await still("treatment");
    t = await a.say("add a T-loop between 13 and 14"); check("loops are declined", /Loops, bends/.test(t), t); await still("loops");
    t = await a.say("<img src=x onerror=alert(1)> eval('hide()')"); check("a script is only words", /did not understand/.test(t), t); await still("script"); check("what was not understood stays to be corrected", (await a.input().inputValue()).includes("onerror"));
    t = await a.say("focus 18"); check("a tooth not in the model", /18 is not in this model/.test(t), t); await still("focus 18");
    t = await a.say("preview a chain from 16 to 13"); check("a tube carries no chain", /molar tube/.test(t), t); await still("chain on a tube");
    t = await a.say("preview a spring between 13 and 15"); check("a spring needs neighbours", /not neighbours/.test(t), t); await still("spring");
    if (c === "0") { t = await a.say("preview a class III elastic on the right"); check("a blocked preview is explained", /blocked in the original bite/.test(t), t); check("nothing else is put in its place", !(await a.snap())["InterarchElastic right"].n && !/Approve/.test((await a.chips()).join()), await a.chips()); await a.say("put it back"); await still("blocked preview, put back"); }
  }
  if (part === "stale") {
    // The appliances never arrive.
    await page.context().route(/appliance|bracket/i, (r) => (/\.glb/.test(r.request().url()) && !/case\d/.test(r.request().url()) ? r.abort() : r.fallback()));
    await page.goto(`${process.env.BM || "http://localhost:5410"}/appliance-preview?case=${c}`); await a.ask().waitFor({ timeout: 40000 }); const before = await a.state();
    for (const q of ["why is 16-43 blocked", "compare bites", "preview chain 13 to 23", "what did you find", "raise the bite"]) { const t = await a.say(q); check(`${q}: says it has not been checked`, /did not load, so this has not been checked/.test(t), t); }
    await a.say("focus 13"); check("a tooth can still be looked at", /Tooth 13 selected/.test((await a.state()).ui.selected)); await a.say("put it back"); same("and put back", before, await a.state());
  }
  if (part === "pending") {
    // The case is switched, in place, while a check is under way.
    await a.toothPage(); await a.pick("43"); await a.quiet(); await a.begin();
    await a.say("focus 13"); await a.input().fill("why is 16-43 blocked"); await page.keyboard.press("Enter");
    await page.evaluate((other) => { history.pushState({}, "", `/appliance-preview?case=${other}`); }, c === "0" ? "1" : "0");
    await page.locator(".clinical-viewer__layers .clinical-viewer__layer").first().click(); // any press renders the page again
    await page.waitForFunction((n) => document.querySelector(".clinical-viewer__case")?.textContent === `Prepared case ${n}`, c === "0" ? "1" : "0");
    await page.waitForSelector(".viewer-assistant__ask", { timeout: 40000 }); await a.biteChecked(); await a.quiet();
    check("no answer about the old case arrives", (await a.text()) === "" && (await a.input().count()) === 0); check("no selection from it", /No tooth selected/.test((await a.state()).ui.selected));
    const fresh = await a.state(); const t = await a.say("put it back"); check("nothing of the old case can be put back", /nothing of mine/.test(t), t); same("over the new one", fresh, await a.state());
    // A preview open when the case is switched.
    await a.say("preview chain 13 to 23"); await page.evaluate((other) => { history.pushState({}, "", `/appliance-preview?case=${other}`); }, c); await page.locator(".clinical-viewer__layers .clinical-viewer__layer").first().click();
    await page.waitForFunction((n) => document.querySelector(".clinical-viewer__case")?.textContent === `Prepared case ${n}`, c); await page.waitForSelector(".viewer-assistant__ask", { timeout: 40000 }); await a.biteChecked(); await page.waitForTimeout(600);
    check("the preview does not carry over", !(await a.snap())["PowerChain upper"].n && (await a.state()).ui.rows.some((r) => /^Power chain ?None/.test(r)), (await a.state()).ui.rows);
  }
  if (part === "families") {
    // A valid span, one to look at first and a blocked one, of each kind.
    const before = await a.state();
    for (const [kind, asked, mesh, want] of c === "0" ? [["chain, clear", "preview a chain from 13 to 23", "PowerChain upper", "clear"], ["chain, review", "preview a chain between 44 and 45", "PowerChain lower", "review"], ["chain, blocked", "preview a chain from 43 to 33", "PowerChain lower", "blocked"],
      ["spring, clear", "preview a spring between 13 and 14", "CoilSpring upper", "clear"], ["spring, review", "preview a spring between 42 and 43", "CoilSpring lower", "review"], ["spring, blocked", "preview a spring between 43 and 44", "CoilSpring lower", "blocked"],
      ["elastic, clear", "preview the 23-36 elastic", "InterarchElastic left", "clear"], ["elastic, blocked", "preview the 16-43 elastic", "InterarchElastic right", "blocked"]]
      : [["chain, clear", "preview a chain from 33 to 43", "PowerChain lower", "any"], ["spring, clear", "preview a coil between 24 and 25", "CoilSpring upper", "any"], ["elastic, clear", "preview class III on the right", "InterarchElastic right", "any"], ["elastic, both sides", "preview class II elastics on both sides", "InterarchElastic left", "any"]]) {
      const t = await a.say(asked); const m = await drawn(mesh); console.log(`NOTE ${kind}: ${t}`);
      if (want === "blocked") { check(`${kind}: refused with its reason`, /blocked/.test(t) && !m.n, t); await a.say("put it back"); same(`${kind}: put back`, before, await a.state()); continue; }
      check(`${kind}: drawn as a preview`, /Preview, not applied/.test(t) && m.shown, t); if (want !== "any") check(`${kind}: ${want}`, want === "review" ? /To look at first/.test(t) : /Nothing stands in its way/.test(t), t);
      await a.say("approve"); check(`${kind}: approved`, (await drawn(mesh)).shown && /applied/.test(await a.text()), await a.text()); await a.say("undo"); same(`${kind}: undone`, before, await a.state());
      await a.say(asked); await a.say("decline"); same(`${kind}: declined`, before, await a.state());
    }
  }
  if (part === "manual") {
    // What the clinician does in between is not undone.
    await a.say("preview chain 13 to 23"); await a.say("approve"); await a.say("hide the gums"); await a.bite("raised", true); await a.quiet();
    await a.say("put it back"); check("the gums are back", (await a.state()).ui.rows.some((r) => /^Gums\|true/.test(r)), (await a.state()).ui.rows); check("the bite raised by hand stays", (await a.biteLabel()).startsWith("Bite: raisers"));
    await a.say("raise the bite").then((t) => check("already raised is said", /already raised/.test(t), t)); await a.say("original bite"); await a.view("Left"); await a.quiet(); const cam = (await a.state()).cam; const t = await a.say("undo everything"); console.log("NOTE", t);
    check("a view chosen since stays", camApart(cam, (await a.state()).cam) < 1e-6 && (await a.state()).ui.view === "Left"); check("and that is said", /the view/.test(t), t); check("the chain it applied is gone", !(await a.snap())["PowerChain upper"].n);
    // Hiding one arch leaves the other.
    await a.say("preview chain 13 to 23"); await a.say("approve"); await a.say("preview chain 32 to 33"); await a.say("approve"); await a.say("hide the lower chain"); const [up, low] = await chainNow(); check("only the lower chain is hidden", up && !low, [up, low]);
    await a.say("show it again"); check("and shown again", (await chainNow()).every(Boolean), await chainNow());
    await a.say("hide the upper gums").then((x) => check("one arch's gums hide with the other's, and that is asked", /both arches hide together/.test(x), x));
    await a.say("hide everything"); await a.say("undo"); check("hide everything and undo", (await chainNow()).every(Boolean) && (await a.state()).ui.rows.some((r) => /^Gums\|true/.test(r)));
  }
  if (part === "cancel") {
    // Ended while the bite is on its way: by Escape, by its button, by closing. The button is
    // pressed where it stands: it is there for about half a second, less than Playwright waits.
    const before = await a.state(); const waiting = () => page.waitForFunction(() => /Checking…/.test(document.querySelector(".viewer-assistant__bubble")?.textContent ?? ""), null, { timeout: 6000, polling: 20 });
    for (const [how, end] of [["Escape", () => page.keyboard.press("Escape")], ["Cancel", () => page.locator(".viewer-assistant").getByRole("button", { name: "Cancel" }).click({ force: true })], ["closing it", () => page.getByRole("button", { name: "Close the assistant" }).click({ force: true })]]) {
      await a.say("compare bites", false); await waiting(); await end(); await page.waitForTimeout(120); await a.quiet();
      check(`${how}: no answer arrives`, (await a.text()) === "", await a.text()); same(`${how}: all as before`, before, await a.state());
    }
    // What the clinician does meanwhile stands.
    await a.say("focus 13 and compare bites", false); await waiting(); await a.toothPage(); await page.locator(".clinical-viewer__tooth-pick select").selectOption("21"); await page.waitForTimeout(200); await a.quiet(); check("a tooth picked meanwhile stays, with no late answer", /Tooth 21 selected/.test((await a.state()).ui.selected) && (await a.text()) === "", [(await a.state()).ui.selected, await a.text()]);
    await a.say("hide the gums"); await a.say("hide the wire"); await a.say("bring them both back"); const rows = (await a.state()).ui.eyes; check("both hidden parts come back", rows.filter((x) => /=false/.test(x)).length === 0, rows);
  }
  if (part === "keys") {
    // Keyboard alone.
    await page.keyboard.press("/"); check("/ opens it with the line focused", await a.input().evaluate((e) => e === document.activeElement)); await page.keyboard.type("why is 16-43 blocked"); await page.keyboard.press("Enter"); await a.quiet();
    check("the line keeps the focus", await a.input().evaluate((e) => e === document.activeElement)); const t = await a.text(); await page.keyboard.press("Escape"); check("Escape dismisses the answer", t && (await a.text()) === ""); check("and it does not come back", (await page.waitForTimeout(700), await a.text()) === "");
    await page.keyboard.press("Escape"); await page.waitForTimeout(120); check("Escape again closes it and Ask has the focus", await a.ask().evaluate((e) => e === document.activeElement)); await page.waitForTimeout(500); check("and it stays closed", (await a.input().count()) === 0);
    await page.keyboard.press("Enter"); await page.waitForTimeout(150); await page.keyboard.type("show the canine"); await page.keyboard.press("Enter"); await a.quiet(); await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); const on = await page.evaluate(() => document.activeElement?.textContent); await page.keyboard.press("Enter"); await a.quiet(); check("Tab reaches the choices and Enter takes one", new RegExp(`Tooth ${on} selected`).test((await a.state()).ui.selected), [on, (await a.state()).ui.selected]);
    await page.keyboard.type("preview chain 13 to 23"); await page.keyboard.press("Enter"); await a.quiet(); await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); check("Approve is reached by Tab", (await page.evaluate(() => document.activeElement?.textContent)) === "Approve", await page.evaluate(() => document.activeElement?.outerHTML)); await page.keyboard.press("Escape"); await a.quiet(); check("Escape declines", !(await a.snap())["PowerChain upper"].n);
    check("Escape there leaves the inspector open", (await a.state()).ui.panel !== null); const status = await a.spoken(); check("it is said for a screen reader", /as it was/.test(status), status);
  }
  const bad = logs.filter((l) => /\[(error|pageerror)\]/.test(l) && !/net::ERR_FAILED|Failed to load/.test(l)); check("no error in the console", !bad.length || part === "stale", bad.slice(0, 3));
} catch (e) { check("ran to its end", false, e.message.slice(0, 500)); await page.screenshot({ path: `demo-${part}-${c}.png` }); }
await browser.close(); console.log(`== ${part} ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
