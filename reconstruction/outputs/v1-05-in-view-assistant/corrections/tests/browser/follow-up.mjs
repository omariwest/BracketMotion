// V1-05 follow-up: assent after the talk has moved on, and going back to a view
// after something was approved. Every phrase starts from the same scene: a chain
// 12-22 applied, and a chain 13-23 on preview (subject) or approved (back).
//   node follow-up.mjs <subject | families | back | camera> <case> [picture dir] [share, as 1/2]
import { start, changed, checker, camApart } from "./asklib.mjs";
import { mkdirSync } from "node:fs";
const [part, c = "0", out, share = "1/1"] = process.argv.slice(2);
const [which, of] = share.split("/").map(Number), shared = (list) => list.filter((_, i) => i % of === which - 1);
if (out) mkdirSync(out, { recursive: true });
const check = checker();
const { browser, page, a, logs } = await start({ width: 1366, height: 768 });
const shot = (name) => out && page.screenshot({ path: `${out}/follow-${part}-${c}-${name}.png` });
const row = async (name = "Power chain") => (await a.state()).ui.rows.find((text) => text.startsWith(name));
const approveButton = () => page.locator(".viewer-assistant__preview").getByRole("button", { name: "Approve" });
const ready = async () => (await approveButton().count()) === 1 && approveButton().isEnabled();
const same = (name, x, y) => { const d = changed(x, y); return check(name, !d.length, d.slice(0, 6)); };
// What is applied, as the viewer's own rows say it.
const applied = async () => (await a.state()).ui.rows.filter((text) => /^(Power chain|Coil spring|Elastics)/.test(text)).map((text) => text.replace(/\|.*/, "")).join(" / ");
const FIRST = "preview a blue chain from 12 to 22", NEXT = "preview a purple chain from 13 to 23";
const WAITS = /^This preview is still awaiting approval\./;

try {
  await a.case(c);
  const empty = await a.state();
  if (part === "subject") {
    await a.say(FIRST); await a.say("approve"); const begin = await applied(), scene = await a.state();
    check("four brackets to begin with", /4 brackets/.test(begin), begin);
    for (const [other, said] of shared([["Why is 16\u201343 blocked?", "yes"], ["Why is 16\u201343 blocked?", "do it"], ["Why is 16\u201343 blocked?", "apply it"], ["Why is 16\u201343 blocked?", "ok go ahead"], ["would a chain from 43 to 33 clear the teeth", "yes please"], ["can a spring go between 44 and 45", "sure, do it"], ["which elastic should I use", "yes"], ["tell me about 44", "keep it"]])) {
      const name = `${other} / ${said}`;
      await a.say(NEXT); await a.say(other); const before = await a.state();
      check(`${name} | the preview is open and ready`, await ready());
      const answer = await a.say(said);
      check(`${name} | nothing is applied`, (await applied()) === begin, await applied());
      check(`${name} | the preview still waits, and it says so`, await ready() && WAITS.test(answer), answer);
      same(`${name} | nothing in the viewer changed`, before, await a.state());
      if (said === "yes" && /16/.test(other)) await shot("yes");
      // The act by name, or the button, is as good as ever.
      if (/^(yes|apply it|yes please|keep it)$/.test(said)) { const t = await a.say(said === "yes" ? "approve" : "approve the chain"); check(`${name} | approved by name, it is applied`, /6 brackets/.test(await applied()) && /13\u201323 applied/.test(t), [await applied(), t]); }
      else { await a.chip("Approve"); check(`${name} | the button applies it`, /6 brackets/.test(await applied()), await applied()); }
      await a.say("undo"); check(`${name} | and undo gives back the first chain`, (await applied()) === begin, await applied());
      if (changed(scene, await a.state()).some((line) => /^camera/.test(line))) await a.say("front view");
    }
  }
  if (part === "families") {
    for (const [shown, mesh, other, kept] of [["preview a spring between 13 and 14", "CoilSpring upper", "why is 16-43 blocked", "does the spring between 13 and 14 fit"], ["preview the 23-36 elastic", "InterarchElastic left", "would a chain from 43 to 33 fit", "does the 23-36 elastic fit"], ["preview a chain from 13 to 23", "PowerChain upper", "can a spring go between 13 and 14", "does a chain from 13 to 23 fit"]]) {
      await a.say(shown); check(`${shown} | open and ready`, await ready(), await a.text());
      await a.say(other); const t = await a.say("yes"); check(`${shown} | yes after another appliance applies nothing`, /None.*None.*None/.test(await applied()) && WAITS.test(t) && await ready(), [await applied(), t]);
      const wrong = await a.say(mesh.startsWith("Inter") ? "approve the chain" : "approve the elastic"); check(`${shown} | nor does approving by another name`, /None.*None.*None/.test(await applied()) && await ready(), [await applied(), wrong]);
      await a.say(shown); await a.say(kept); const y = await a.say("yes"); check(`${shown} | yes after asking about this very one applies it`, /applied/.test(y) && (await a.snap())[mesh].shown && !/None.*None.*None/.test(await applied()), [y, await applied()]);
      const on = await applied();
      for (const said of ["zoom back out", "previous view", "return to the front view", "go back to the right side"]) { await a.say(said); check(`${shown} | ${said}: it stays applied`, (await applied()) === on && (await a.snap())[mesh].shown, await applied()); }
      await a.say("undo everything"); same(`${shown} | undo everything still ends it all`, empty, await a.state());
    }
  }
  if (part === "back") {
    await a.say(FIRST); await a.say("approve"); const begin = await applied();
    for (const [said, view] of shared([["zoom back out", "Front"], ["previous view", null], ["return to front view", "Front"], ["go back to front", "Front"], ["go back to the left side", "Left"], ["return to the upper view", "Upper"], ["take me back to the whole model", "Front"], ["undo the zoom", null], ["back to the previous angle", null], ["too close, go back out", "Front"]])) {
      await a.say(NEXT); await a.say("approve"); const on = await applied(); check(`${said} | the replacement is applied`, /6 brackets/.test(on), on);
      await a.say(said); check(`${said} | and stays applied`, (await applied()) === on && (await a.snap())["PowerChain upper"].shown, await applied());
      if (view) check(`${said} | the view asked for is shown`, (await a.state()).ui.view === view, (await a.state()).ui.view);
      if (said === "return to front view") await shot("front");
      for (let i = 0; i < 4 && (await applied()) !== begin; i++) await a.say("undo");
      check(`${said} | undo still gives back the first chain`, (await applied()) === begin, await applied());
      await a.say("front view");
    }
    // "Go back", and nothing more: it is asked, not done.
    await a.say(NEXT); await a.say("approve"); const on = await a.state(); const t = await a.say("go back"); same("go back | changes nothing that was approved", on, await a.state());
    check("go back | offers Undo", /take back what you approved/.test(t) && (await a.chips()).includes("Undo"), [t, await a.chips()]); await shot("go-back");
    await a.chip("Undo"); check("and Undo does it", (await applied()) === begin, await applied());
    for (const said of ["undo", "put it back", "undo that please"]) { await a.say(NEXT); await a.say("approve"); await a.say(said); check(`${said} | takes the replacement back at once`, (await applied()) === begin, await applied()); }
  }
  if (part === "camera") {
    const cam = async () => (await a.state()).cam, near = (x, y) => camApart(x, y) < 1e-3;
    check("with no earlier view it says so", /no earlier view/.test(await a.say("previous view"))); same("and nothing moves", empty, await a.state());
    await a.say(NEXT); await a.say("approve"); const on = await applied();
    await a.say("left view"); const left = await cam(); await a.say("focus 24"); const close = await cam(); check("closer", !near(left, close));
    await a.say("previous view"); check("previous view: where the camera was", near(left, await cam()), camApart(left, await cam())); check("tooth 24 stays selected, as with Back", /Tooth 24/.test((await a.state()).ui.selected)); check("the chain stays", (await applied()) === on, await applied());
    await a.say("previous view"); check("and the one before that", (await a.state()).ui.view === "Front", (await a.state()).ui.view); check("the chain stays again", (await applied()) === on, await applied());
    await a.say("undo"); check("undo then takes back the selection", /No tooth/.test((await a.state()).ui.selected) && (await applied()) === on, [(await a.state()).ui.selected, await applied()]);
    await a.say("undo"); check("and undo after that the chain: none of them does nothing", /Power chain ?None/.test(await applied()), await applied());
    await a.say("undo everything"); same("all as it began", empty, await a.state());
    // Zoomed out and back in, and by the viewer's own Focus.
    await a.say("focus 13"); const at13 = await cam(); await a.say("zoom back out"); await a.say("zoom back in"); check("zoom back in: at 13 again", near(at13, await cam()), camApart(at13, await cam())); await a.say("undo everything"); same("undone", empty, await a.state());
    await a.toothPage(); await page.locator(".clinical-viewer__tooth-pick select").selectOption("21"); await a.quiet(); const before = await cam(); await page.getByRole("button", { name: "Focus on tooth 21" }).click(); await page.waitForTimeout(150); await a.quiet(); check("focused by hand", !near(before, await cam()));
    await a.say("previous view"); check("previous view then does what Back does", near(before, await cam()) && !(await a.state()).ui.back, camApart(before, await cam()));
    // With a preview open it stays open.
    await a.say(NEXT); await a.say("focus 24"); await a.say("previous view"); check("an open preview stays open", await ready()); const first = await applied(); await a.say("decline"); check("and declines cleanly", (await applied()) === first && !(await a.snap())["PowerChain upper"].n);
  }
  const bad = logs.filter((line) => /\[(error|pageerror)\]/.test(line)); check("no error in the console", !bad.length, bad.slice(0, 3));
} catch (error) { check("ran to its end", false, error.message.slice(0, 500)); await shot("failed"); }
await browser.close();
console.log(`== follow-up ${part} ${c}: ${check.tally.pass} pass, ${check.tally.fail} fail`);
