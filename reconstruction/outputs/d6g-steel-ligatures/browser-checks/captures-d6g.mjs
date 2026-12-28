// D6G evidence captures (genuine viewer screenshots, hardware WebGL):
//   BM_BASE=<D6G> BM_D6F=<D6F> node captures-d6g.mjs <out-dir> [board...]
// Every camera is set exactly (bracket-relative or a settled preset) so the
// same pose repeats on the D6F build (git archive 2fa7e89) for Board 1.
import fs from "node:fs";
import { start, helpers, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, DIRS } from "./d6glib.mjs";

const [out, ...only] = process.argv.slice(2);
const D6G = process.env.BM_BASE || "http://localhost:5332";
const D6F = process.env.BM_D6F || "http://localhost:5331";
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
// Aimed at the steel twist: the mesio-gingival corner (local -X in quadrants
// 1 and 3, +X in 2 and 4, measured in sides.mjs), closer in.
async function twist(page, h, fdi, dir, dist = 1.15) {
  const f = await bracketFrame(page, fdi);
  const cam = bracketCamera(f, DIRS[dir] || dir, dist);
  const lx = ("13".includes(fdi[0]) ? -1 : 1) * 15, ly = 13, lz = -2 + 4.8;
  const off = [0, 1, 2].map((k) => (f.x[k] * lx + f.y[k] * ly + f.z[k] * lz) * f.scale);
  cam.target = cam.target.map((t, k) => t + off[k]);
  cam.position = cam.position.map((p, k) => p + off[k]);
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
  for (const [label, base] of [["d6f", D6F], ["d6g", D6G]]) {
    await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
      for (const c of ["1", "0"]) {
        await h.open(c, base);
        await B1_CAMS(page, h, c, `${label}-off`);
        await h.ties("Both arches", "Pearl"); await h.closeTies(); await B1_CAMS(page, h, c, `${label}-pearl`);
        await h.ties("Both arches", "Silver grey"); await h.closeTies(); await B1_CAMS(page, h, c, `${label}-silver`);
        if (label === "d6g") { await h.lig("Both arches", "steel"); await h.closeLig(); await B1_CAMS(page, h, c, "d6g-steel"); }
      }
    });
  }
}

// ---------------------------------------------------------------- Board 2: steel anatomy
if (want("b2")) {
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6G); await h.lig("Both arches", "steel"); await h.closeLig();
    for (const fdi of ["11", "13", "14"]) {
      for (const v of ["front", "oblique", "side", "occlusal"]) { await close(page, h, fdi, v, 2.5); await shot(page, `b2-${fdi}-${v}`, VIEW(900, 760)); }
      for (const v of ["front", "oblique", "side"]) { await twist(page, h, fdi, v); await shot(page, `b2-${fdi}-twist-${v}`, VIEW(900, 760)); }
    }
    // Left and lower variants (mirrored twist and hook), and 45's steep real crossing.
    for (const [fdi, v] of [["21", "front"], ["23", "oblique"], ["33", "front"], ["41", "oblique"], ["44", "front"], ["45", "oblique"]]) {
      await close(page, h, fdi, v, 2.6); await shot(page, `b2-var-${fdi}-${v}`, VIEW(900, 760));
    }
    for (const [fdi, v] of [["21", "front"], ["23", "oblique"], ["33", "oblique"], ["41", "front"]]) {
      await twist(page, h, fdi, v); await shot(page, `b2-var-${fdi}-twist-${v}`, VIEW(900, 760));
    }
  });
}

// ---------------------------------------------------------------- Board 3: twist and engagement, wires
if (want("b3")) {
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6G); await h.lig("Both arches", "steel"); await h.closeLig();
    const rows = [["11", "oblique", false], ["13", "occlusal", false], ["14", "side", false], ["13", "oblique", true]];
    for (const [wire, tag] of [[["niti", ".016"], "016"], [["ss", ".019 × .025"], "019x025"]]) {
      await h.bothWires(...wire);
      for (const [fdi, v, tw] of rows) {
        if (tw) await twist(page, h, fdi, v, 1.3); else await close(page, h, fdi, v, 2.4);
        const name = `b3-${fdi}-${tw ? "twist-" : ""}${v}-${tag}`;
        await h.layer("Wire", true); await settle(page); await shot(page, `${name}-wire`, VIEW(900, 760));
        await h.layer("Wire", false); await settle(page); await shot(page, `${name}-nowire`, VIEW(900, 760));
        await h.layer("Wire", true);
      }
    }
  });
}

// ---------------------------------------------------------------- Board 4: none / Pearl / Silver grey / steel, mixed
if (want("b4")) {
  await session({ width: 900, height: 700, dpr: 2 }, async (page, h) => {
    await h.open("1", D6G);
    for (const [choice, tag] of [[null, "none"], ["Pearl", "pearl"], ["Silver grey", "silver"], ["steel", "steel"]]) {
      if (choice) { await h.lig("Both arches", choice); await h.closeLig(); } // default: none

      await group(page, h, ["12", "11", "21", "22"], 0.95); await shot(page, `b4-incisors-${tag}`, VIEW(900, 700));
      await close(page, h, "13", "oblique", 2.5); await shot(page, `b4-13-${tag}`, VIEW(900, 700));
    }
  });
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6G);
    await h.lig("Upper", "steel"); await h.lig("Lower", "Pearl"); await h.closeLig();
    await preset(page, h, "Front"); await shot(page, "b4-mixed-arches", VIEW(1100, 760));
    // Alternating per tooth through the selected-tooth flow.
    await h.lig("Both arches", "steel"); await preset(page, h, "Front"); await h.ligPanel();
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

// ---------------------------------------------------------------- Board 5: both cases, 20 steel, five views
if (want("b5")) {
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    for (const c of ["1", "0"]) {
      await h.open(c, D6G); await h.lig("Both arches", "steel"); await h.closeLig();
      for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await preset(page, h, v); await shot(page, `b5-c${c}-${v.toLowerCase()}`, VIEW(1100, 760)); }
      await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b5-c${c}-lowerright`, VIEW(1100, 760));
    }
  });
}

// ---------------------------------------------------------------- Board 6: controls and editing
if (want("b6")) {
  await session({ width: 1280, height: 800, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6G); await preset(page, h, "Front");
    const top = { x: 640, y: 0, width: 640, height: 340 };
    const full = { x: 0, y: 0, width: 1280, height: 800 };
    await shot(page, "b6-toolbar-default", { x: 560, y: 0, width: 720, height: 60 });
    await h.ligPanel(); await page.waitForTimeout(250); await shot(page, "b6-panel-default", top);
    await page.getByRole("group", { name: /Steel ligature for/ }).getByRole("button", { name: "Stainless steel" }).click(); await page.waitForTimeout(250);
    await shot(page, "b6-panel-all-steel", top);
    await h.lig("Upper", "Pearl"); await h.lig("Both arches", "steel");
    await h.lig("Lower", "Silver grey");
    await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Both arches" }).click(); await page.waitForTimeout(200);
    await shot(page, "b6-panel-mixed", top);
    await h.lig("Both arches", "steel");
    await selectTooth(page, "34");
    await page.getByRole("group", { name: /O-tie colour for tooth 34/ }).getByRole("button", { name: "Red", exact: true }).click(); await page.waitForTimeout(300);
    await shot(page, "b6-tooth-34-red", full);
    await selectTooth(page, "12"); await page.locator(".clinical-viewer__ties-remove").click(); await page.waitForTimeout(300);
    await shot(page, "b6-tooth-12-removed", full);
    await selectTooth(page, "36");
    const molar = await page.locator(".clinical-viewer__ties-foot [role=status]").textContent();
    if (molar !== "Tooth 36 has a molar tube: no ligature.") throw new Error("molar selection failed: " + molar);
    await shot(page, "b6-molar-36", top);
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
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
      await h.open("1", D6G); await h.lig("Upper", "steel"); await h.lig("Lower", "Pearl");
      await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: "Both arches" }).click();
      await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}-panel`, { x: 0, y: 0, width: w, height: hh });
      await h.closeLig(); await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}`, { x: 0, y: 0, width: w, height: hh });
    });
  }
}

fs.writeFileSync(`${out}/captures-notes.txt`, notes.join("\n") + "\n");
console.log("captures done", notes.join(" ; "));
