// Tooth editing, stationary-tissue hiding/restoring, isolation and selection in the real viewer.
import { launch, openPreview, view, setLayer, relevantLogs } from "./lib.mjs";
import { findPixels, drag } from "./pixels.mjs";

const out = process.argv[2];
const caseId = process.argv[3] || "0";
const T = JSON.parse(process.argv[4] || '{"upper":[575,360],"lower":[440,455]}');
const { browser, page, logs } = await launch();
const notice = async () => (await page.locator(".clinical-viewer__notice").count())
  ? (await page.locator(".clinical-viewer__notice").textContent()).slice(0, 40) : "(none)";
const selected = async () => (await page.locator(".clinical-viewer__controls").count()) > 0;
const shot = async (name) => page.screenshot({ path: `${out}/case${caseId}-${name}.png` });
const report = async (label) => console.log(`${label.padEnd(44)} selected=${await selected()} notice=${await notice()}`);

async function select([x, y]) {
  await page.mouse.click(x, y);
  await page.waitForTimeout(400);
}
async function translate(dx, dy) {
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await page.waitForTimeout(250);
  const red = await findPixels(page, "red");
  if (!red) throw new Error("translate gizmo not found");
  await drag(page, red, dx, dy);
}
async function rotate(dx, dy) {
  await page.getByRole("button", { name: "Rotate", exact: true }).click();
  await page.waitForTimeout(300);
  const ring = await findPixels(page, "blue");
  if (!ring) throw new Error("rotate gizmo not found");
  await drag(page, ring, dx, dy);
}
async function reset() {
  await page.getByRole("button", { name: "Reset tooth", exact: true }).click();
  await page.waitForTimeout(400);
}

await openPreview(page, caseId);
await view(page, "Front");
await shot("i0-original"); await report("original");

// Translation of one upper tooth hides only the upper tissue.
await select(T.upper); await shot("i1-upper-selected"); await report("upper tooth selected");
await translate(70, 0); await shot("i2-upper-translated"); await report("upper tooth translated");
await reset(); await shot("i3-upper-reset"); await report("upper tooth reset");

// Rotation of a lower tooth hides only the lower tissue.
await select(T.lower); await rotate(0, 50); await shot("i4-lower-rotated"); await report("lower tooth rotated");
await reset(); await report("lower tooth reset");

// Several edited teeth and a partial reset.
await select(T.upper); await translate(-50, 0);
await select(T.lower); await rotate(0, 40);
await shot("i5-both-edited"); await report("upper + lower edited");
await select(T.upper); await reset(); await shot("i6-partial-reset"); await report("upper reset, lower still edited");
await select(T.lower); await reset(); await shot("i7-all-reset"); await report("all reset");

// An intentional Gums-off choice survives an edit and its reset.
await select(T.lower); await rotate(0, 40);
await setLayer(page, "Gums", false); await report("lower edited, gums switched off");
await reset(); await report("lower reset while gums off");
await shot("i8-gums-off-after-reset");
await setLayer(page, "Gums", true); await report("gums switched on again");

// Isolation clears a hidden selection; the hidden arch cannot be picked.
await select(T.lower); await report("lower tooth selected (front)");
await view(page, "Upper"); await report("upper view: lower selection cleared?");
await select(T.lower); await report("upper view: click where lower tooth was");
await shot("i9-upper-isolated-after-click");
await view(page, "Lower"); await select([638, 640]); await report("lower view: click a lower incisor");
await shot("i10-lower-selected");
await view(page, "Front"); await report("front view again");

// Clicking visible tissue never selects a tooth behind it.
await select(T.upper); await report("upper tooth selected before tissue click"); await page.mouse.click(640, 230); await page.waitForTimeout(300); await report("click upper tissue (should deselect)");
await shot("i11-after-tissue-click");
console.log(relevantLogs(logs).filter((l) => !l.includes("Service Worker")).join("\n") || "console: clean");
await browser.close();


