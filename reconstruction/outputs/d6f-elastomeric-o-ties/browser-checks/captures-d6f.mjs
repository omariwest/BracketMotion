// D6F evidence captures (genuine viewer screenshots, hardware WebGL):
//   node captures-d6f.mjs <out-dir> [board...]
// Every camera is set exactly (bracket-relative or a settled preset) so the
// same pose can be repeated on the D6E build (BM_D6E base) for Board 1.
import fs from "node:fs";
import { start, helpers, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom } from "./d6flib.mjs";

const [out, ...only] = process.argv.slice(2);
const D6F = process.env.BM_BASE || "http://localhost:5320";
const D6E = process.env.BM_D6E || "http://localhost:5321";
fs.mkdirSync(out, { recursive: true });
const want = (b) => !only.length || only.includes(b);
const DIRS = { front: [0, 0, -1], oblique: [0.75, 0.3, -1], obliqueM: [-0.75, 0.3, -1], side: [1, 0.08, -0.35], sideM: [-1, 0.08, -0.35], occlusal: [0.1, -1, -0.55] };
const notes = [];

async function session({ width = 1100, height = 760, dpr = 2 } = {}, body) {
  const { browser, page, logs } = await start({ width, height, dpr });
  try { await body(page, helpers(page, out)); } finally {
    const bad = relevant(logs); if (bad.length) notes.push("console: " + bad.join(" | "));
    await browser.close();
  }
}
async function preset(page, h, name) { await h.view(name); await settle(page); }
async function close(page, h, fdi, dir, dist) {
  const f = await bracketFrame(page, fdi);
  await h.camera(bracketCamera(f, DIRS[dir] || dir, dist)); await settle(page);
}
// A world camera that frames several brackets from the front (matched across builds).
async function group(page, h, fdis, dist = 1.0, dir = [0, 0.05, -1]) {
  const frames = []; for (const fdi of fdis) frames.push(await bracketFrame(page, fdi));
  const mid = [0, 1, 2].map((k) => frames.reduce((s, f) => s + f.slot[k], 0) / frames.length);
  const f = { ...frames[Math.floor(frames.length / 2)], slot: mid };
  const span = Math.max(...frames.map((a) => Math.max(...frames.map((b) => Math.hypot(...[0, 1, 2].map((k) => a.slot[k] - b.slot[k]))))));
  const cam = bracketCamera(f, dir, 1); const d = cam.position.map((p, k) => p - mid[k]); const n = Math.hypot(...d);
  await h.camera({ target: mid, position: mid.map((m, k) => m + d[k] / n * span * dist * 1.25), up: [0, 1, 0] }); await settle(page);
}
const shot = (page, name, clip) => page.screenshot({ path: `${out}/${name}.png`, clip, animations: "disabled" });
const VIEW = (w, h) => ({ x: 0, y: 62, width: w, height: h - 62 - 26 }); // below the toolbar, above the credit line

// ---------------------------------------------------------------- Board 1
if (want("b1")) {
  for (const [label, base] of [["d6e", D6E], ["d6f", D6F]]) {
    await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
      for (const c of ["1", "0"]) {
        await h.open(c, base);
        if (label === "d6f") { await h.ties("Both arches", "Pearl"); await h.closeTies(); }
        await preset(page, h, "Front"); await shot(page, `b1-c${c}-front-${label}`, VIEW(1100, 760));
        await group(page, h, ["12", "11", "21", "22"], 1.05); await shot(page, `b1-c${c}-incisors-${label}`, VIEW(1100, 760));
        await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b1-c${c}-lowerright-${label}`, VIEW(1100, 760));
        if (label === "d6f") {
          // Same cameras with ties off, for a pixel comparison against D6E.
          await h.ties("Both arches", null); await h.closeTies();
          await preset(page, h, "Front"); await shot(page, `b1-c${c}-front-d6f-tiesoff`, VIEW(1100, 760));
          await group(page, h, ["12", "11", "21", "22"], 1.05); await shot(page, `b1-c${c}-incisors-d6f-tiesoff`, VIEW(1100, 760));
          await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b1-c${c}-lowerright-d6f-tiesoff`, VIEW(1100, 760));
        }
      }
    });
  }
}

// ---------------------------------------------------------------- Board 2: ligation anatomy
if (want("b2")) {
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1"); await h.ties("Both arches", "Pearl"); await h.closeTies();
    for (const fdi of ["11", "13", "14"]) for (const v of ["front", "oblique", "side", "occlusal"]) {
      await close(page, h, fdi, v, 2.5); await shot(page, `b2-${fdi}-${v}`, VIEW(900, 760));
    }
    // Handed and lower variants, and the steepest real wire crossing (45).
    for (const [fdi, v] of [["23", "front"], ["33", "oblique"], ["44", "front"], ["45", "oblique"]]) {
      await close(page, h, fdi, v, 2.6); await shot(page, `b2-var-${fdi}-${v}`, VIEW(900, 760));
    }
  });
}

// ---------------------------------------------------------------- Board 3: wires, wire hidden
if (want("b3")) {
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1"); await h.ties("Both arches", "Silver grey"); await h.closeTies();
    const rows = [["11", "oblique"], ["13", "occlusal"], ["14", "side"]];
    for (const [wire, tag] of [[["niti", ".016"], "016"], [["ss", ".019 × .025"], "019x025"]]) {
      await h.bothWires(...wire);
      for (const [fdi, v] of rows) {
        await close(page, h, fdi, v, 2.4);
        await h.layer("Wire", true); await settle(page); await shot(page, `b3-${fdi}-${v}-${tag}-wire`, VIEW(900, 760));
        await h.layer("Wire", false); await settle(page); await shot(page, `b3-${fdi}-${v}-${tag}-nowire`, VIEW(900, 760));
        await h.layer("Wire", true);
      }
    }
  });
}

// ---------------------------------------------------------------- Board 4: colours, mixed
if (want("b4")) {
  await session({ width: 900, height: 700, dpr: 2 }, async (page, h) => {
    await h.open("1");
    for (const colour of ["Pearl", "Silver grey", "Blue", "Teal", "Purple", "Pink", "Red", "Black"]) {
      await h.ties("Both arches", colour); await h.closeTies();
      await group(page, h, ["12", "11", "21", "22"], 0.95); await shot(page, `b4-${colour.replace(/ /g, "")}`, VIEW(900, 700));
    }
  });
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("1");
    // Mixed: upper blue / lower pink; then alternating per tooth (selected-tooth flow).
    await h.ties("Upper", "Blue"); await h.ties("Lower", "Pink"); await h.closeTies();
    await preset(page, h, "Front"); await shot(page, "b4-mixed-arches", VIEW(1100, 760));
    // Alternating per tooth through the selected-tooth flow (a click on each crown).
    await h.ties("Both arches", "Red"); await preset(page, h, "Front"); await h.tiesPanel();
    for (const fdi of ["11", "13", "22", "24", "31", "33", "42", "44"]) {
      try { await selectTooth(page, fdi); } catch { notes.push(`b4: ${fdi} not clickable from the Front preset, skipped`); continue; }
      await page.getByRole("group", { name: new RegExp(`O-tie colour for tooth ${fdi}`) }).getByRole("button", { name: "Blue", exact: true }).click();
      await page.waitForTimeout(120);
    }
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await preset(page, h, "Front"); await shot(page, "b4-mixed-alternating", VIEW(1100, 760));
    await group(page, h, ["13", "12", "11", "21", "22", "23"], 0.9); await shot(page, "b4-mixed-alternating-close", VIEW(1100, 760));
  });
}

// ---------------------------------------------------------------- Board 5: both cases, 5 views
if (want("b5")) {
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    for (const c of ["1", "0"]) {
      await h.open(c); await h.ties("Upper", "Teal"); await h.ties("Lower", "Purple"); await h.closeTies();
      for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await preset(page, h, v); await shot(page, `b5-c${c}-${v.toLowerCase()}`, VIEW(1100, 760)); }
    }
  });
}

// ---------------------------------------------------------------- Board 6: controls and editing
if (want("b6")) {
  await session({ width: 1280, height: 800, dpr: 1.5 }, async (page, h) => {
    await h.open("1"); await preset(page, h, "Front");
    const top = { x: 640, y: 0, width: 640, height: 290 };
    const full = { x: 0, y: 0, width: 1280, height: 800 };
    await shot(page, "b6-toolbar-default", { x: 560, y: 0, width: 720, height: 60 });
    await h.tiesPanel(); await page.waitForTimeout(250); await shot(page, "b6-panel-default", top);
    await page.getByRole("group", { name: /O-tie colour/ }).getByRole("button", { name: "Pearl", exact: true }).click(); await page.waitForTimeout(250);
    await shot(page, "b6-panel-all-pearl", top);
    await selectTooth(page, "34");
    await page.getByRole("group", { name: /O-tie colour for tooth 34/ }).getByRole("button", { name: "Red", exact: true }).click(); await page.waitForTimeout(300);
    await shot(page, "b6-tooth-34-red", full);
    await selectTooth(page, "12"); await page.locator(".clinical-viewer__ties-remove").click(); await page.waitForTimeout(300);
    await shot(page, "b6-tooth-12-removed", full);
    await selectTooth(page, "36");
    const molar = await page.locator(".clinical-viewer__ties-foot [role=status]").textContent();
    if (molar !== "Tooth 36 has a molar tube: no O-tie.") throw new Error("molar selection failed: " + molar);
    await shot(page, "b6-molar-36", top);
    // Editing: translate then rotate 13 with blue ties (contrast on the
    // selection tint); then Reset tooth.
    await h.ties("Upper", "Blue"); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    await group(page, h, ["14", "13", "12", "11"], 1.0, [0.2, 0.05, -1]);
    await selectTooth(page, "13");
    await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    const red = await findColour(page, "r > 200 && g < 60 && b < 60"); if (!red) throw new Error("translate gizmo not found");
    await dragFrom(page, red, 45, 0); await shot(page, "b6-edit-translate", full);
    await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
    const ring = await findColour(page, "b > 200 && r < 60 && g < 90"); if (!ring) throw new Error("rotate gizmo not found");
    await dragFrom(page, ring, 0, 45); await shot(page, "b6-edit-rotate", full);
    await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
    await shot(page, "b6-edit-reset", full);
  });
  for (const [w, hh] of [[390, 844], [768, 1024]]) {
    await session({ width: w, height: hh, dpr: 2 }, async (page, h) => {
      await h.open("1"); await h.ties("Upper", "Blue"); await h.ties("Lower", "Pink");
      await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}`, { x: 0, y: 0, width: w, height: hh });
    });
  }
}

fs.writeFileSync(`${out}/captures-notes.txt`, notes.join("\n") + "\n");
console.log("captures done", notes.join(" ; "));
