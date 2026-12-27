// Final review evidence: real browser screenshots of the live viewer.
import { launch, openPreview, view, setLayer } from "./lib.mjs";
import { findPixels, drag as dragFrom } from "./pixels.mjs";

const out = process.argv[2];
const { browser, page } = await launch();
const box = async () => page.locator(".clinical-viewer canvas").boundingBox();
async function orbit(dx, dy, button = "left") {
  const b = await box(); const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await page.mouse.move(c.x, c.y); await page.mouse.down({ button });
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 25 }); await page.mouse.up({ button });
  await page.waitForTimeout(600);
}
async function zoom(n) {
  const b = await box(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
}
const layers = async (gums, appliances) => {
  await setLayer(page, "Gums", gums); await setLayer(page, "Brackets", appliances); await setLayer(page, "Wire", appliances);
};

// Boards 1-2: matching cameras, three layer states.
for (const c of ["0", "1"]) {
  await openPreview(page, c);
  for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) {
    await view(page, v);
    await layers(false, true); await page.screenshot({ path: `${out}/c${c}-${v}-a-gumsoff.png` });
    await layers(true, false); await page.screenshot({ path: `${out}/c${c}-${v}-b-gums.png` });
    await layers(true, true); await page.screenshot({ path: `${out}/c${c}-${v}-c-gums-appliances.png` });
  }
}

// Board 3: edit -> tissue hidden -> reset -> restored (case 0).
await openPreview(page, "0");
await view(page, "Front");
await page.screenshot({ path: `${out}/i-translate-0-original.png` });
await page.mouse.click(575, 360); await page.waitForTimeout(400);
await page.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(250);
await dragFrom(page, await findPixels(page, "red"), 60, 0);
await page.screenshot({ path: `${out}/i-translate-1-edited.png` });
await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/i-translate-2-reset.png` });
await page.mouse.click(640, 230); await page.waitForTimeout(300); // deselect via tissue click
await view(page, "Right");
await page.screenshot({ path: `${out}/i-rotate-0-original.png` });
await page.mouse.click(742, 434); await page.waitForTimeout(400);
await page.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(300);
await dragFrom(page, await findPixels(page, "blue"), 0, 45);
await page.screenshot({ path: `${out}/i-rotate-1-edited.png` });
await page.getByRole("button", { name: "Reset tooth", exact: true }).click(); await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/i-rotate-2-reset.png` });

// Board 4: inspection close-ups (ordinary orbit / pan / zoom input).
const close = [
  ["0", "facial-43-44", "Front", [[120, 10], [210, -10, "right"]], 7, true],
  ["0", "lingual-33-37", "Lower", [[615, 0], [0, -250], [-150, 0]], 6],
  ["0", "lingual-43-47", "Lower", [[615, 0], [0, -250], [150, 0]], 6],
  ["0", "left-37-26", "Left", [[-40, -40], [220, 0, "right"]], 5],
  ["0", "right-47-16", "Right", [[40, -40], [-220, 0, "right"]], 5],
  ["0", "upper-palatal", "Upper", [[615, 0], [0, 230]], 2],
  ["1", "lingual-behind", "Lower", [[615, 0], [0, -230]], 2],
  ["1", "left-37-26", "Left", [[-40, -40], [220, 0, "right"]], 5],
];
let current = null;
for (const [c, name, v, drags, z, gumsOff] of close) {
  if (current !== c) { await openPreview(page, c); current = c; }
  await view(page, v);
  for (const [dx, dy, button] of drags) await orbit(dx, dy, button || "left");
  if (z) await zoom(z);
  await page.screenshot({ path: `${out}/close-c${c}-${name}.png` });
  if (gumsOff) { await setLayer(page, "Gums", false); await page.screenshot({ path: `${out}/close-c${c}-${name}-gumsoff.png` }); await setLayer(page, "Gums", true); }
}
await browser.close();
