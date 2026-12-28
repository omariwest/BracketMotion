// D6H evidence captures (genuine viewer screenshots, hardware WebGL):
//   BM_BASE=<D6H> BM_D6G=<D6G> node captures-d6h.mjs <out-dir> [board...]
// Every camera is set exactly (bracket-relative or a settled preset) so the
// same pose repeats on the D6G build (git archive f5e8b28) for Board 1.
import fs from "node:fs";
import { start, helpers, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, DIRS } from "./d6hlib.mjs";

const [out, ...only] = process.argv.slice(2);
const D6H = process.env.BM_BASE || "http://localhost:5340";
const D6G = process.env.BM_D6G || "http://localhost:5341";
fs.mkdirSync(out, { recursive: true });
const want = (b) => !only.length || only.includes(b);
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
// Aimed at the junction between two neighbouring brackets (the bridge root
// on `fdi`'s side), in `fdi`'s frame.
async function junction(page, h, fdi, other, dir, dist = 1.5, toward = 0.32) {
  const a = await bracketFrame(page, fdi); const b = await bracketFrame(page, other);
  const target = a.slot.map((s, k) => s + (b.slot[k] - s) * toward);
  const cam = bracketCamera({ ...a, slot: target }, DIRS[dir] || dir, dist);
  await h.camera(cam); await settle(page);
}
async function group(page, h, fdis, dist = 1.0, dir = [0, 0.05, -1]) {
  const frames = []; for (const fdi of fdis) frames.push(await bracketFrame(page, fdi));
  const mid = [0, 1, 2].map((k) => frames.reduce((s, f) => s + f.slot[k], 0) / frames.length);
  const f = { ...frames[Math.floor(frames.length / 2)], slot: mid };
  const span = Math.max(...frames.map((a) => Math.max(...frames.map((b) => Math.hypot(...[0, 1, 2].map((k) => a.slot[k] - b.slot[k]))))));
  const cam = bracketCamera(f, dir, 1); const d = cam.position.map((p, k) => p - mid[k]); const n = Math.hypot(...d);
  await h.camera({ target: mid, position: mid.map((m, k) => m + d[k] / n * span * dist * 1.25), up: [0, 1, 0] }); await settle(page);
}
const shot = (page, name, clip) => page.screenshot({ path: `${out}/${name}.png`, clip, animations: "disabled" });
const VIEW = (w, h) => ({ x: 0, y: 62, width: w, height: h - 62 - 26 });
const B1_CAMS = async (page, h, c, tag) => {
  await preset(page, h, "Front"); await shot(page, `b1-c${c}-front-${tag}`, VIEW(1100, 760));
  await group(page, h, ["12", "11", "21", "22"], 1.05); await shot(page, `b1-c${c}-incisors-${tag}`, VIEW(1100, 760));
  await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b1-c${c}-lowerright-${tag}`, VIEW(1100, 760));
};

// ---------------------------------------------------------------- Board 1 + parity
if (want("b1")) {
  for (const [label, base] of [["d6g", D6G], ["d6h", D6H]]) {
    await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
      for (const c of ["1", "0"]) {
        await h.open(c, base);
        await B1_CAMS(page, h, c, `${label}-off`);
        await h.lig("Both arches", "Pearl"); await h.closeLig(); await B1_CAMS(page, h, c, `${label}-pearl`);
        await h.lig("Both arches", "steel"); await h.closeLig(); await B1_CAMS(page, h, c, `${label}-steel`);
        if (label === "d6h") {
          await h.lig("Both arches", null); await h.closeLig();
          await h.chain("upper", "15", "25", "Pink"); await h.chain("lower", "45", "35", "Pink"); await h.closeChain();
          await B1_CAMS(page, h, c, "d6h-pink");
          await close(page, h, "11", "oblique", 2.6); await shot(page, `b1-c${c}-11-oblique-d6h-pink`, VIEW(1100, 760));
          await close(page, h, "13", "oblique", 2.6); await shot(page, `b1-c${c}-13-oblique-d6h-pink`, VIEW(1100, 760));
          await close(page, h, "41", "front", 2.8); await shot(page, `b1-c${c}-41-front-d6h-pink`, VIEW(1100, 760));
        }
      }
    });
  }
}

// ---------------------------------------------------------------- Board 2: chain anatomy (PRIMARY)
if (want("b2")) {
  const V = ["front", "oblique", "side", "occlusal"];
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6H);
    await h.chain("upper", "11", "21", "Pink"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain();
    for (const v of V) { await close(page, h, "11", v, 2.5); await shot(page, `b2-1121-11-${v}`, VIEW(900, 760)); }
    await junction(page, h, "11", "21", "oblique", 1.25, 0.5); await shot(page, "b2-1121-junction-oblique", VIEW(900, 760));
    await junction(page, h, "21", "11", "occlusal", 1.3, 0.5); await shot(page, "b2-1121-junction-occlusal", VIEW(900, 760));
    await close(page, h, "21", "obliqueM", 2.5); await shot(page, "b2-1121-21-obliqueM", VIEW(900, 760));
    await close(page, h, "43", "oblique", 2.5); await shot(page, "b2-4333-43-oblique", VIEW(900, 760));
    await close(page, h, "33", "obliqueM", 2.5); await shot(page, "b2-4333-33-obliqueM", VIEW(900, 760));
    await close(page, h, "41", "front", 2.6); await shot(page, "b2-4333-41-front", VIEW(900, 760));
    await close(page, h, "31", "occlusal", 2.6); await shot(page, "b2-4333-31-occlusal", VIEW(900, 760));
  });
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6H);
    await h.chain("upper", "13", "23", "Pink"); await h.closeChain();
    for (const v of V) { await close(page, h, "13", v, 2.5); await shot(page, `b2-1323-13-${v}`, VIEW(900, 760)); }
    await junction(page, h, "13", "12", "oblique", 1.3); await shot(page, "b2-1323-junction-13-12", VIEW(900, 760));
    await junction(page, h, "12", "13", "obliqueM", 1.3, 0.5); await shot(page, "b2-1323-junction-12-13-mesial", VIEW(900, 760));
    await close(page, h, "23", "obliqueM", 2.5); await shot(page, "b2-1323-23-obliqueM", VIEW(900, 760));
    await close(page, h, "23", "sideM", 2.5); await shot(page, "b2-1323-23-sideM", VIEW(900, 760));
  });
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6H);
    await h.chain("upper", "15", "13", "Pink"); await h.chain("lower", "45", "43", "Pink"); await h.closeChain();
    await close(page, h, "14", "front", 2.9); await shot(page, "b2-1513-14-front", VIEW(900, 760));
    await close(page, h, "15", "oblique", 2.5); await shot(page, "b2-1513-15-oblique", VIEW(900, 760));
    await close(page, h, "14", "side", 2.5); await shot(page, "b2-1513-14-side", VIEW(900, 760));
    await close(page, h, "14", "occlusal", 2.5); await shot(page, "b2-1513-14-occlusal", VIEW(900, 760));
    await junction(page, h, "14", "13", "oblique", 1.3, 0.5); await shot(page, "b2-1513-junction-14-13", VIEW(900, 760));
    await close(page, h, "13", "obliqueM", 2.5); await shot(page, "b2-1513-13-terminal", VIEW(900, 760));
    await close(page, h, "44", "front", 2.9); await shot(page, "b2-4543-44-front", VIEW(900, 760));
    await close(page, h, "45", "oblique", 2.5); await shot(page, "b2-4543-45-oblique", VIEW(900, 760));
  });
}

// ---------------------------------------------------------------- Board 3: colours and spans
if (want("b3")) {
  const COLOURS = ["Pearl", "Silver grey", "Blue", "Teal", "Purple", "Pink", "Red", "Black"];
  await session({ width: 900, height: 700, dpr: 2 }, async (page, h) => {
    await h.open("1", D6H);
    for (const colour of COLOURS) {
      await h.chain("upper", "13", "23", colour); await h.closeChain();
      await group(page, h, ["13", "12", "11", "21", "22", "23"], 0.78); await shot(page, `b3-colour-${colour.replace(" ", "-").toLowerCase()}`, VIEW(900, 700));
    }
    for (const colour of ["Pink", "Purple"]) {
      await h.chain("upper", "13", "23", colour); await h.closeChain();
      await close(page, h, "12", "oblique", 3.2); await shot(page, `b3-ref-${colour.toLowerCase()}-12`, VIEW(900, 700));
    }
  });
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6H);
    for (const [arch, a, b, cam] of [["upper", "11", "21", ["12", "11", "21", "22"]], ["upper", "13", "23", ["13", "12", "11", "21", "22", "23"]], ["upper", "15", "25", null],
      ["lower", "43", "33", ["43", "42", "41", "31", "32", "33"]], ["lower", "45", "43", ["45", "44", "43", "42"]]]) {
      await h.removeChain("upper"); await h.removeChain("lower");
      await h.chain(arch, a, b, "Purple"); await h.closeChain();
      if (cam) await group(page, h, cam, 0.95, arch === "lower" && a === "45" ? [0.3, 0.05, -1] : [0, 0.05, -1]); else await preset(page, h, "Front");
      await shot(page, `b3-span-${a}-${b}`, VIEW(1100, 760));
    }
    await h.chain("upper", "15", "25", "Purple"); await h.chain("lower", "45", "35", "Teal"); await h.closeChain();
    await preset(page, h, "Front"); await shot(page, "b3-two-colours", VIEW(1100, 760));
  });
}

// ---------------------------------------------------------------- Board 4: ligatures and restoration
if (want("b4")) {
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6H);
    const cams = async (tag) => {
      await group(page, h, ["14", "13", "12", "11", "21", "22", "23", "24"], 0.82); await shot(page, `b4-${tag}-arch`, VIEW(1100, 760));
      await close(page, h, "13", "oblique", 2.7); await shot(page, `b4-${tag}-13`, VIEW(1100, 760));
    };
    await h.lig("Both arches", "Blue"); await h.closeLig();
    await preset(page, h, "Front");
    for (const fdi of ["13", "23"]) { await selectTooth(page, fdi); await h.lig(null, "steel"); await h.closeLig(); }
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await cams("1-ligatures");
    await h.chain("upper", "13", "23", "Purple"); await h.closeChain(); await cams("2-chain-13-23");
    await h.chain("upper", "12", "22", null); await h.closeChain(); await cams("3-chain-12-22");
    await h.removeChain("upper"); await h.closeChain(); await cams("4-removed");
    // Alongside: lower 43–33 Pink chain with Red O-ties on 44/45 and steel on 34/35.
    await h.chain("upper", "12", "22", "Purple");
    await h.chain("lower", "43", "33", "Pink"); await h.closeChain();
    await preset(page, h, "Front");
    for (const [fdi, choice] of [["44", "Red"], ["45", "Red"], ["34", "steel"], ["35", "steel"]]) {
      try { await selectTooth(page, fdi); } catch { notes.push(`b4: ${fdi} not clickable from Front, skipped`); continue; }
      await h.lig(null, choice); await h.closeLig();
    }
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await preset(page, h, "Front"); await shot(page, "b4-5-alongside-front", VIEW(1100, 760));
    await group(page, h, ["45", "44", "43", "42"], 1.0, [0.3, 0.05, -1]); await shot(page, "b4-5-alongside-lowerright", VIEW(1100, 760));
    await group(page, h, ["32", "33", "34", "35"], 1.0, [-0.3, 0.05, -1]); await shot(page, "b4-5-alongside-lowerleft", VIEW(1100, 760));
    await close(page, h, "23", "obliqueM", 2.7); await shot(page, "b4-5-alongside-23", VIEW(1100, 760));
  });
}

// ---------------------------------------------------------------- Board 5: both cases, full arches, wires
if (want("b5")) {
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    for (const c of ["1", "0"]) {
      await h.open(c, D6H);
      await h.chain("upper", "15", "25", "Pink"); await h.chain("lower", "45", "35", "Pink"); await h.closeChain();
      for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await preset(page, h, v); await shot(page, `b5-c${c}-${v.toLowerCase()}`, VIEW(1100, 760)); }
      await h.chain("lower", "43", "45", null); await h.closeChain();
      await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b5-c${c}-lowerright`, VIEW(1100, 760));
    }
  });
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6H);
    await h.chain("upper", "13", "23", "Pink"); await h.closeChain();
    for (const [wire, tag] of [[["niti", ".016"], "016"], [["ss", ".019 × .025"], "019x025"]]) {
      await h.bothWires(...wire);
      for (const [fdi, v] of [["12", "oblique"], ["11", "occlusal"], ["13", "side"]]) {
        await close(page, h, fdi, v, 2.5);
        await h.layer("Wire", true); await settle(page); await shot(page, `b5-wire-${fdi}-${v}-${tag}-wire`, VIEW(900, 760));
        await h.layer("Wire", false); await settle(page); await shot(page, `b5-wire-${fdi}-${v}-${tag}-nowire`, VIEW(900, 760));
        await h.layer("Wire", true);
      }
    }
  });
}

// ---------------------------------------------------------------- Board 6: controls and editing
if (want("b6")) {
  await session({ width: 1280, height: 800, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6H); await preset(page, h, "Front");
    const top = { x: 820, y: 0, width: 460, height: 470 };
    const full = { x: 0, y: 0, width: 1280, height: 800 };
    await shot(page, "b6-toolbar-default", { x: 560, y: 0, width: 720, height: 60 });
    await h.chainPanel(); await page.waitForTimeout(250); await shot(page, "b6-panel-default", top);
    await h.chainEnds("upper", "23", "13"); await h.chainColour("Purple"); await page.waitForTimeout(150);
    await shot(page, "b6-panel-proposed", top);
    await page.locator(".clinical-viewer__chain-apply").click(); await page.waitForTimeout(400);
    await shot(page, "b6-panel-applied", top);
    await h.chainEnds("upper", "13", "13"); await page.waitForTimeout(150); await shot(page, "b6-panel-invalid-same", top);
    await h.closeChain(); await preset(page, h, "Right"); await h.chainArch("upper");
    await selectTooth(page, "16"); await shot(page, "b6-panel-invalid-molar", top);
    await h.closeChain(); await preset(page, h, "Front");
    await h.chain("upper", null, null, "Teal"); await shot(page, "b6-panel-colour-teal", top);
    await h.chain("upper", null, null, "Purple"); await h.closeChain();
    await h.lig("Both arches", "Blue"); await page.waitForTimeout(200); await shot(page, "b6-ligatures-coverage", { x: 640, y: 0, width: 640, height: 470 });
    await h.closeLig();
    await selectTooth(page, "13"); await h.ligPanel(); await page.waitForTimeout(200);
    await shot(page, "b6-ligatures-covered-tooth", { x: 640, y: 0, width: 640, height: 470 });
    await h.closeLig(); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    await group(page, h, ["13", "12", "11", "21"], 1.0, [0.15, 0.05, -1]);
    await selectTooth(page, "11");
    await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    const red = await findColour(page, "r > 200 && g < 60 && b < 60"); if (!red) throw new Error("translate gizmo not found");
    await dragFrom(page, red, 45, 0); await shot(page, "b6-edit-translate", full);
    await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
    const ring = await findColour(page, "b > 200 && r < 60 && g < 90"); if (!ring) throw new Error("rotate gizmo not found");
    await dragFrom(page, ring, 0, 45); await shot(page, "b6-edit-rotate", full);
    await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
    await shot(page, "b6-edit-reset", full);
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    await h.removeChain("upper"); await page.waitForTimeout(250); await shot(page, "b6-removed", full);
  });
  for (const [w, hh] of [[390, 844], [768, 1024]]) {
    await session({ width: w, height: hh, dpr: 2 }, async (page, h) => {
      await h.open("1", D6H); await h.chain("upper", "13", "23", "Purple"); await h.chainEnds("lower", "45", null);
      await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}-panel`, { x: 0, y: 0, width: w, height: hh });
      await h.closeChain(); await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}`, { x: 0, y: 0, width: w, height: hh });
    });
  }
}

fs.writeFileSync(`${out}/captures-notes.txt`, notes.join("\n") + "\n");
console.log("captures done", notes.join(" ; "));
