// D6E evidence captures from the real viewer: node ev6.mjs <base> <out> <closeups|views|ui|c4344> [baselineBase]
// Each close-up camera is set once with the default wire; every wire option is then chosen through
// the popover with no further camera input, so all options of one camera share an identical pose.
import fs from "node:fs";
import { start, helpers, relevant } from "./d6elib.mjs";
import { findPixels, drag } from "./pixels.mjs";

const [base, out, mode, baseline] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const pan = (fx, fy) => [Math.round((640 - fx) / 0.78), Math.round((400 - fy) / 0.78), "right"];
// name: [preset, drags, zoom steps, brackets visible]
const CAMERAS = {
  frontClose: ["Front", [[0, 40, "right"]], 14, true],
  rightClose: ["Right", [[0, -10, "right"]], 10, true],
  obliqueBuccal: ["Upper", [[300, 250], [0, 260, "right"]], 20, true],
  obliqueAnterior: ["Upper", [[0, 230]], 20, true],
  molarTube: ["Right", [pan(452, 350)], 18, true],
  occlusal: ["Upper", [pan(420, 200)], 30, true],
  endSection: ["Upper", [[300, 250], [520, 330, "right"]], 22, false],
};
const SIZE = { "014": ".014", "016": ".016", "018": ".018", "016x022": ".016 × .022", "017x025": ".017 × .025", "019x025": ".019 × .025" };
// option id -> [upper [material, size], lower [material, size]]
const OPTIONS = {};
for (const s of Object.keys(SIZE)) for (const m of ["niti", "ss"]) OPTIONS[`${m}-${s}`] = [[m, s], [m, s]];
OPTIONS.mix = [["ss", "019x025"], ["niti", "016"]];

const settle = async (page, clip) => {
  let last = await page.screenshot({ clip });
  for (let i = 0; i < 24; i++) { await page.waitForTimeout(250); const next = await page.screenshot({ clip }); if (next.equals(last)) return; last = next; }
};
async function choose(h, [[um, us], [lm, ls]]) {
  await h.wire("upper", um, SIZE[us]); await h.wire("lower", lm, SIZE[ls]);
}

if (mode === "closeups") {
  const { browser, page, logs } = await start({ dpr: 2 });
  const h = helpers(page, base, out);
  for (const c of ["0", "1"]) {
    for (const [cam, [preset, drags, zoom, brackets]] of Object.entries(CAMERAS)) {
      await h.open(c); // fresh page per camera: same starting pose for every camera
      await h.layers(true, brackets, true);
      await h.camera([preset, drags, zoom]);
      await page.waitForTimeout(1500); await settle(page);
      for (const [id, spec] of Object.entries(OPTIONS)) {
        await choose(h, spec); await settle(page);
        await h.shot(`c${c}-${cam}-${id}`);
      }
      console.log(`case ${c} ${cam} done`);
    }
  }
  console.log(relevant(logs).join("\n") || "console clean");
  await browser.close();
}

if (mode === "views") {
  const { browser, page, logs } = await start({ dpr: 1 });
  const h = helpers(page, base, out);
  const COMBOS = { mix: OPTIONS.mix, alt: [["niti", "014"], ["ss", "017x025"]] };
  for (const c of ["0", "1"]) {
    await h.open(c);
    for (const [id, spec] of Object.entries(COMBOS)) {
      await choose(h, spec);
      for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) {
        await h.view(v); await page.waitForTimeout(900); await settle(page);
        await h.shot(`views-c${c}-${id}-${v}`);
      }
      console.log(`case ${c} ${id}: ${(await h.trigger().textContent()).replace("Archwire settings: ", "")}`);
    }
  }
  console.log(relevant(logs).join("\n") || "console clean");
  await browser.close();
}

if (mode === "ui") {
  {
    const { browser, page, logs } = await start({ dpr: 1 });
    const h = helpers(page, base, out);
    await h.open("0");
    await h.trigger().click(); await page.waitForTimeout(300);
    await h.shot("ui-popover-default");
    // Independent selections made in the open popover.
    for (const [group, name] of [["Upper wire material", /SS/], ["Upper wire size, nominal inches", ".019 × .025"],
      ["Lower wire material", /NiTi/], ["Lower wire size, nominal inches", ".016"]]) {
      await page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: typeof name === "string" }).click();
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(300);
    await h.shot("ui-popover-mixed");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await h.shot("ui-closed-mixed");
    // Rectangular wire during a tooth rotation and after Reset tooth.
    await h.view("Front"); await page.waitForTimeout(900);
    await page.mouse.click(430, 362); await page.waitForTimeout(500);
    await h.shot("edit-selected");
    await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
    const ring = await findPixels(page, "blue"); if (!ring) throw new Error("rotate gizmo not found");
    await drag(page, ring, 0, 45); await page.waitForTimeout(400);
    await h.shot("edit-rotated");
    await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    const red = await findPixels(page, "red"); if (!red) throw new Error("translate gizmo not found");
    await drag(page, red, 50, 0); await page.waitForTimeout(400);
    await h.shot("edit-rotated-moved");
    await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(500);
    await h.shot("edit-reset");
    await page.mouse.click(1180, 700); await page.waitForTimeout(400);
    await h.shot("edit-reset-deselected");
    console.log(relevant(logs).join("\n") || "console clean");
    await browser.close();
  }
  for (const [w, hgt] of [[390, 844], [768, 1024]]) {
    const { browser, page } = await start({ width: w, height: hgt, dpr: 2 });
    const h = helpers(page, base, out);
    await h.open("1");
    await h.wire("upper", "ss", ".019 × .025");
    await h.trigger().click(); await page.waitForTimeout(400);
    await h.shot(`ui-narrow-${w}`);
    await browser.close();
  }
}

if (mode === "c4344") {
  // Case 0 lower 43-44: D6D-5 baseline and D6E with the same input, then D6E options in place.
  const cam = ["Right", [pan(875, 420)], 18];
  for (const [label, url] of [["d6d5", baseline], ["d6e", base]]) {
    const { browser, page, logs } = await start({ dpr: 2 });
    const h = helpers(page, url, out);
    await h.open("0"); await h.camera(cam); await page.waitForTimeout(1500); await settle(page);
    await h.shot(`c4344-${label}-default`);
    if (label === "d6e") {
      for (const id of ["niti-019x025", "ss-019x025", "niti-018"]) {
        await h.wire("lower", ...OPTIONS[id][1].map((v, i) => (i ? SIZE[v] : v))); await settle(page);
        await h.shot(`c4344-d6e-L-${id}`);
      }
    }
    console.log(label, relevant(logs).join("\n") || "console clean");
    await browser.close();
  }
}
