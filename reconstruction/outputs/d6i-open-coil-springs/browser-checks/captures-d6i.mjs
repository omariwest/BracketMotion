// D6I evidence captures (genuine viewer screenshots, hardware WebGL):
//   BM_BASE=<D6I> BM_D6H=<D6H> node captures-d6i.mjs <out-dir> [board...]
// Every camera is set exactly (bracket-relative, spring-centred in a bracket
// frame, or a settled preset) so the same pose repeats on the D6H build
// (git archive 62f8a6c) for Board 1.
import fs from "node:fs";
import { start, helpers, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, DIRS } from "./d6ilib.mjs";

const [out, ...only] = process.argv.slice(2);
const D6I = process.env.BM_BASE || "http://localhost:5330";
const D6H = process.env.BM_D6H || "http://localhost:5331";
fs.mkdirSync(out, { recursive: true });
const want = (b) => !only.length || only.includes(b);
const notes = [];

async function session({ width = 1100, height = 760, dpr = 2 } = {}, body) {
  const { browser, page, logs } = await start({ width, height, dpr });
  try { await body(page, helpers(page, out)); } finally {
    const bad = relevant(logs); if (bad.length) { notes.push("console: " + bad.join(" | ")); console.log("console:", bad.join(" | ")); }
    await browser.close();
  }
}
async function preset(page, h, name) { await h.view(name); await settle(page); }
async function close(page, h, fdi, dir, dist) {
  const f = await bracketFrame(page, fdi);
  await h.camera(bracketCamera(f, DIRS[dir] || dir, dist)); await settle(page);
}
// Aimed at the midpoint of two neighbouring slots, in `fdi`'s frame (the same
// pose with or without a spring, so it repeats on D6H).
async function between(page, h, fdi, other, dir, dist = 2.2, toward = 0.5) {
  const a = await bracketFrame(page, fdi); const b = await bracketFrame(page, other);
  const target = a.slot.map((s, k) => s + (b.slot[k] - s) * toward);
  await h.camera(bracketCamera({ ...a, slot: target }, DIRS[dir] || dir, dist)); await settle(page);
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
// The Front preset frames the whole bite small: crop to the dentition.
const FRONT = { x: 210, y: 175, width: 680, height: 400 };
const B1_CAMS = async (page, h, c, tag) => {
  await preset(page, h, "Front"); await shot(page, `b1-c${c}-front-${tag}`, FRONT);
  await group(page, h, ["15", "14", "13", "12"], 1.05, [0.25, 0.05, -1]); await shot(page, `b1-c${c}-upperright-${tag}`, VIEW(1100, 760));
  await group(page, h, ["43", "44", "45"], 1.1, [0.25, 0.05, -1]); await shot(page, `b1-c${c}-lowerright-${tag}`, VIEW(1100, 760));
  await between(page, h, "13", "14", "oblique", 4.6); await shot(page, `b1-c${c}-1314-oblique-${tag}`, VIEW(1100, 760));
};

// ---------------------------------------------------------------- Board 1 + parity
if (want("b1")) {
  for (const [label, base] of [["d6h", D6H], ["d6i", D6I]]) {
    await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
      for (const c of ["1", "0"]) {
        await h.open(c, base);
        await B1_CAMS(page, h, c, `${label}-off`);
        await h.lig("Both arches", "Pearl"); await h.closeLig(); await B1_CAMS(page, h, c, `${label}-pearl`);
        await h.lig("Both arches", null); await h.closeLig();
        await h.chain("upper", "12", "22", "Pink"); await h.closeChain(); await B1_CAMS(page, h, c, `${label}-chain`);
        await h.removeChain("upper"); await h.closeChain();
        if (label === "d6i") {
          await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil();
          await B1_CAMS(page, h, c, "d6i-on");
        }
      }
    });
  }
}

// ---------------------------------------------------------------- Board 2: spring anatomy
if (want("b2")) {
  const V = ["front", "oblique", "side", "occlusal"];
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6I);
    await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil();
    for (const v of V) { await between(page, h, "14", "13", v === "side" ? [1, 0.1, -0.75] : v, 4.6); await shot(page, `b2-1314-${v}`, VIEW(900, 760)); }
    await between(page, h, "14", "13", "obliqueM", 2.4); await shot(page, "b2-1314-obliqueM", VIEW(900, 760));
    await between(page, h, "14", "13", [0.35, -0.55, -1], 1.6); await shot(page, "b2-1314-lumen-close", VIEW(900, 760));
    await between(page, h, "14", "13", "oblique", 1.8, 0.15); await shot(page, "b2-1314-seat-14", VIEW(900, 760));
    await between(page, h, "13", "14", "obliqueM", 1.8, 0.15); await shot(page, "b2-1314-seat-13", VIEW(900, 760));
    await between(page, h, "13", "14", "front", 8); await shot(page, "b2-1314-normal-zoom", VIEW(900, 760));
    for (const v of ["front", "oblique", "occlusal"]) { await between(page, h, "44", "43", v, 4.6); await shot(page, `b2-4344-${v}`, VIEW(900, 760)); }
    await between(page, h, "43", "44", "obliqueM", 1.8, 0.15); await shot(page, "b2-4344-seat-43", VIEW(900, 760));
  });
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6I);
    await h.lig("Both arches", "Pearl"); await h.closeLig();
    await h.coil("upper", "13", "14"); await h.closeCoil();
    await between(page, h, "14", "13", "oblique", 4.2); await shot(page, "b2-1314-pearl-oblique", VIEW(900, 760));
    await between(page, h, "14", "13", "occlusal", 4.2); await shot(page, "b2-1314-pearl-occlusal", VIEW(900, 760));
    await h.lig("Both arches", "steel"); await h.closeLig();
    await between(page, h, "14", "13", "oblique", 4.2); await shot(page, "b2-1314-steel-oblique", VIEW(900, 760));
    await between(page, h, "14", "13", "occlusal", 4.2); await shot(page, "b2-1314-steel-occlusal", VIEW(900, 760));
  });
}

// ---------------------------------------------------------------- Board 3: locations
if (want("b3")) {
  await session({ width: 1000, height: 720, dpr: 2 }, async (page, h) => {
    await h.open("1", D6I);
    for (const [arch, a, b, cam, dir] of [
      ["upper", "11", "21", ["12", "11", "21", "22"], [0, 0.05, -1]], ["upper", "12", "13", ["13", "12", "11"], [0.2, 0.05, -1]],
      ["upper", "13", "14", ["14", "13", "12"], [0.3, 0.05, -1]], ["upper", "14", "15", ["15", "14", "13"], [0.45, 0.05, -1]],
      ["upper", "23", "24", ["22", "23", "24"], [-0.3, 0.05, -1]],
      ["lower", "41", "31", ["42", "41", "31", "32"], [0, 0.05, -1]], ["lower", "32", "33", ["31", "32", "33"], [-0.2, 0.05, -1]],
      ["lower", "43", "44", ["42", "43", "44"], [0.3, 0.05, -1]], ["lower", "44", "45", ["43", "44", "45"], [0.45, 0.05, -1]],
      ["lower", "33", "34", ["32", "33", "34"], [-0.3, 0.05, -1]],
    ]) {
      await h.removeCoil("upper"); await h.removeCoil("lower");
      await h.coil(arch, a, b); await h.closeCoil();
      await group(page, h, cam, 1.15, dir); await shot(page, `b3-${a}-${b}`, VIEW(1000, 720));
      await between(page, h, a, b, "oblique", 4.0); await shot(page, `b3-${a}-${b}-close`, VIEW(1000, 720));
    }
  });
  // Case 0, including the lower right (inherited 43–44 wire/crown deviation).
  await session({ width: 1000, height: 720, dpr: 2 }, async (page, h) => {
    await h.open("0", D6I);
    for (const [arch, a, b, cam, dir] of [["lower", "43", "44", ["42", "43", "44", "45"], [0.35, 0.05, -1]], ["lower", "44", "45", ["43", "44", "45"], [0.45, 0.05, -1]],
      ["upper", "11", "21", ["12", "11", "21", "22"], [0, 0.05, -1]], ["upper", "13", "14", ["14", "13", "12"], [0.3, 0.05, -1]]]) {
      await h.removeCoil("upper"); await h.removeCoil("lower");
      await h.coil(arch, a, b); await h.closeCoil();
      await group(page, h, cam, 1.15, dir); await shot(page, `b3-c0-${a}-${b}`, VIEW(1000, 720));
      await between(page, h, a, b, "oblique", 4.0); await shot(page, `b3-c0-${a}-${b}-close`, VIEW(1000, 720));
    }
    await h.removeCoil("upper"); await h.coil("lower", "43", "44"); await h.closeCoil();
    await preset(page, h, "Lower"); await shot(page, "b3-c0-lower-preset", VIEW(1000, 720));
    await preset(page, h, "Right"); await shot(page, "b3-c0-right-preset", VIEW(1000, 720));
  });
}

// ---------------------------------------------------------------- Board 4: wire compatibility
if (want("b4")) {
  await session({ width: 900, height: 760, dpr: 2 }, async (page, h) => {
    await h.open("1", D6I);
    await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil();
    for (const [mat, size, tag] of [["niti", ".014", "014"], ["niti", ".016", "016"], ["niti", ".018", "018"], ["ss", ".016 × .022", "016x022"], ["ss", ".017 × .025", "017x025"], ["ss", ".019 × .025", "019x025"]]) {
      await h.bothWires(mat, size);
      await between(page, h, "14", "13", "oblique", 3.6); await shot(page, `b4-${tag}-oblique`, VIEW(900, 760));
      await between(page, h, "14", "13", "occlusal", 3.6); await shot(page, `b4-${tag}-occlusal`, VIEW(900, 760));
      await between(page, h, "14", "13", [0.35, -0.55, -1], 1.3); await shot(page, `b4-${tag}-lumen`, VIEW(900, 760));
      if (tag === "016" || tag === "019x025") { await between(page, h, "44", "43", "oblique", 3.6); await shot(page, `b4-${tag}-lower-oblique`, VIEW(900, 760)); }
    }
  });
}

// ---------------------------------------------------------------- Board 5: combined appliances
if (want("b5")) {
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6I);
    await h.lig("Both arches", "Pearl"); await h.closeLig();
    await preset(page, h, "Front");
    for (const fdi of ["13", "43"]) { await selectTooth(page, fdi); await h.lig(null, "steel"); await h.closeLig(); }
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil();
    await preset(page, h, "Front"); await shot(page, "b5-1-ties-front", FRONT);
    await between(page, h, "14", "13", "oblique", 4.0); await shot(page, "b5-1-ties-1314", VIEW(1100, 760));
    await between(page, h, "44", "43", "oblique", 4.0); await shot(page, "b5-1-ties-4344", VIEW(1100, 760));
    // Compatible chain beside the spring.
    await h.chain("upper", "13", "23", "Purple"); await h.chain("lower", "43", "33", "Pink"); await h.closeChain();
    await preset(page, h, "Front"); await shot(page, "b5-2-chain-front", FRONT);
    await between(page, h, "14", "13", "oblique", 4.0); await shot(page, "b5-2-chain-1314", VIEW(1100, 760));
    await group(page, h, ["14", "13", "12", "11"], 1.0, [0.3, 0.05, -1]); await shot(page, "b5-2-chain-group", VIEW(1100, 760));
    await between(page, h, "44", "43", "oblique", 4.0); await shot(page, "b5-2-chain-4344", VIEW(1100, 760));
    // Conflicts, both directions (panel shots).
    const panelClip = { x: 500, y: 0, width: 600, height: 520 };
    await h.coilPair("upper", "12", "13"); await page.waitForTimeout(200); await shot(page, "b5-3-spring-under-chain", panelClip);
    await h.closeCoil();
    await h.removeChain("upper"); await h.closeChain();
    await h.coil("upper", "11", "21"); await h.closeCoil();
    await h.chainEnds("upper", "13", "23"); await h.chainColour("Purple"); await page.waitForTimeout(200); await shot(page, "b5-3-chain-over-spring", panelClip);
    await h.closeChain();
    await preset(page, h, "Front"); await shot(page, "b5-3-after-refusals", FRONT);
    // Removing the chain restores the ligatures and re-seats the spring.
    await h.removeChain("lower"); await h.closeChain();
    await between(page, h, "44", "43", "oblique", 4.0); await shot(page, "b5-4-chain-removed-4344", VIEW(1100, 760));
  });
  await session({ width: 1100, height: 760, dpr: 1.5 }, async (page, h) => {
    await h.open("0", D6I);
    await h.lig("Both arches", "steel"); await h.closeLig();
    await h.coil("lower", "43", "44"); await h.coil("upper", "12", "13"); await h.closeCoil();
    await h.chain("lower", "42", "32", "Pink"); await h.closeChain();
    await preset(page, h, "Front"); await shot(page, "b5-c0-front", FRONT);
    await group(page, h, ["42", "43", "44", "45"], 1.1, [0.35, 0.05, -1]); await shot(page, "b5-c0-lowerright", VIEW(1100, 760));
  });
}

// ---------------------------------------------------------------- Board 6: controls and editing
if (want("b6")) {
  await session({ width: 1280, height: 800, dpr: 1.5 }, async (page, h) => {
    await h.open("1", D6I); await preset(page, h, "Front");
    const top = { x: 760, y: 0, width: 520, height: 470 };
    const full = { x: 0, y: 0, width: 1280, height: 800 };
    const centre = { x: 250, y: 170, width: 780, height: 470 }; // a preset's dentition
    const quad = { x: 120, y: 120, width: 1040, height: 560 }; // a group view's middle
    await shot(page, "b6-toolbar-default", { x: 480, y: 0, width: 800, height: 60 });
    await h.coilPanel(); await page.waitForTimeout(250); await shot(page, "b6-panel-default", top);
    await h.coilPair("upper", "13", "14"); await shot(page, "b6-panel-proposed", top);
    await h.coilApply().click(); await page.waitForTimeout(400); await shot(page, "b6-panel-applied", top);
    await h.closeCoil(); await preset(page, h, "Right"); await h.coilArch("upper");
    await selectTooth(page, "16"); await page.waitForTimeout(200); await shot(page, "b6-panel-invalid-molar", top);
    await h.closeCoil(); await preset(page, h, "Front"); await h.coilArch("upper");
    await selectTooth(page, "13"); await selectTooth(page, "11"); await page.waitForTimeout(200); await shot(page, "b6-panel-invalid-non-adjacent", top);
    await h.coilPair("upper", "21", "22"); await shot(page, "b6-panel-relocate-proposed", top);
    await h.coilApply().click(); await page.waitForTimeout(400); await shot(page, "b6-panel-relocated", top);
    await h.closeCoil(); await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await preset(page, h, "Front"); await shot(page, "b6-relocated-front", centre);
    await h.coil("upper", "13", "14"); await h.closeCoil();
    // Tooth movement at a spring end.
    await group(page, h, ["15", "14", "13", "12"], 1.0, [0.3, 0.05, -1]);
    await shot(page, "b6-edit-before", full);
    await selectTooth(page, "14");
    await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
    let red = await findColour(page, "r > 200 && g < 60 && b < 60"); if (!red) throw new Error("translate gizmo not found");
    await dragFrom(page, red, 45, 0); await shot(page, "b6-edit-translate", full);
    await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
    const ring = await findColour(page, "b > 200 && r < 60 && g < 90"); if (!ring) throw new Error("rotate gizmo not found");
    await dragFrom(page, ring, 0, 45); await shot(page, "b6-edit-rotate", full);
    await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(600);
    await shot(page, "b6-edit-reset", full);
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    // Crowd 14 onto 13 until no room is left (the assignment stays, explained).
    // Harness-only: the crown object moves straight toward 13's slot, 20 % of
    // the gap at a time (the gizmo's world axes cross the arch here), then back.
    const crowd = (f) => page.evaluate((f) => {
      const { scene } = window.__bm3; const s = {};
      scene.traverse((o) => { for (const k of ["13", "14"]) if (/^BM_Approved_/.test(o.name) && o.name.endsWith("_" + k)) s[k] = new window.__T.Vector3(0, 0, -4.8).applyMatrix4(o.matrixWorld); });
      const tooth = scene.getObjectByName("upper-right-first-premolar");
      if (f === null) { tooth.position.copy(window.__crowd0); return; }
      window.__crowd0 ||= tooth.position.clone();
      const gap = s["13"].clone().sub(s["14"]);
      tooth.position.add(gap.clone().transformDirection(tooth.parent.matrixWorld.clone().invert()).multiplyScalar(gap.length() * f)); tooth.updateMatrixWorld(true);
    }, f);
    const visible = () => page.evaluate(() => window.__bm3.scene.getObjectByName("BM_CoilSpring_upper").visible);
    for (let i = 0; i < 3; i++) { await crowd(0.2); await page.waitForTimeout(300); }
    await shot(page, "b6-crowding", quad);
    for (let i = 0; i < 8 && (await visible()); i++) { await crowd(0.2); await page.waitForTimeout(300); }
    await shot(page, "b6-no-room", quad);
    await h.coilArch("upper"); await page.waitForTimeout(250); await shot(page, "b6-no-room-status", top);
    await h.closeCoil();
    await crowd(null); await page.waitForTimeout(500);
    await shot(page, "b6-reset-restored", quad);
    // Isolation and removal.
    await h.coil("lower", "43", "44"); await h.closeCoil();
    await preset(page, h, "Upper"); await shot(page, "b6-isolate-upper", centre);
    await preset(page, h, "Lower"); await shot(page, "b6-isolate-lower", centre);
    await preset(page, h, "Front");
    await h.removeCoil("upper"); await h.closeCoil(); await page.waitForTimeout(250); await shot(page, "b6-removed-upper", centre);
  });
  for (const [w, hh] of [[390, 844], [768, 1024]]) {
    await session({ width: w, height: hh, dpr: 2 }, async (page, h) => {
      await h.open("1", D6I); await h.coil("upper", "13", "14"); await h.coilPair("lower", "43", "44");
      await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}-panel`, { x: 0, y: 0, width: w, height: hh });
      await h.closeCoil(); await page.waitForTimeout(300); await shot(page, `b6-narrow-${w}`, { x: 0, y: 0, width: w, height: hh });
    });
  }
}

fs.writeFileSync(`${out}/captures-notes.txt`, notes.join("\n") + "\n");
console.log("captures done", notes.join(" ; "));
