// Reproduce the Board 6 translate step and report console errors / scene state.
import { start, helpers, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom } from "./d6ilib.mjs";
const full = process.argv[2] === "full";
const { browser, page, logs } = await start({ width: 1280, height: 800, dpr: 1.5 });
const h = helpers(page, "out-probe");
const state = (tag) => page.evaluate((tag) => {
  const { scene, camera } = window.__bm3; const t = scene.getObjectByName("upper-right-first-premolar");
  const c = scene.getObjectByName("BM_CoilSpring_upper");
  return { tag, cam: camera.position.toArray().map((v) => +v.toFixed(3)), tooth: t.position.toArray().map((v) => +v.toFixed(3)), coil: c && c.visible };
}, tag);
try {
  await h.open("1", process.env.BM_BASE);
  await h.view("Front"); await settle(page);
  if (full) {
    await h.coil("upper", "13", "14"); await h.coil("upper", "21", "22"); await h.closeCoil();
    await page.keyboard.press("Escape"); await page.mouse.click(1060, 700); await page.waitForTimeout(300);
    await h.view("Front"); await settle(page);
  }
  await h.coil("upper", "13", "14"); await h.closeCoil();
  const frames = []; for (const f of ["15", "14", "13", "12"]) frames.push(await bracketFrame(page, f));
  const mid = [0, 1, 2].map((k) => frames.reduce((s, f) => s + f.slot[k], 0) / 4);
  const span = Math.max(...frames.map((a) => Math.max(...frames.map((b) => Math.hypot(...[0, 1, 2].map((k) => a.slot[k] - b.slot[k]))))));
  const cam = bracketCamera({ ...frames[2], slot: mid }, [0.3, 0.05, -1], 1); const d = cam.position.map((p, k) => p - mid[k]); const n = Math.hypot(...d);
  await h.camera({ target: mid, position: mid.map((m, k) => m + d[k] / n * span * 1.25), up: [0, 1, 0] }); await settle(page);
  console.log(await state("before"));
  await selectTooth(page, "14");
  await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
  const red = await findColour(page, "r > 200 && g < 60 && b < 60"); console.log("red", red);
  await dragFrom(page, red, 45, 0);
  console.log(await state("after"));
  await page.screenshot({ path: "out-probe/after.png" });
} finally {
  console.log(relevant(logs).join("\n") || "no relevant console output");
  await browser.close();
}
