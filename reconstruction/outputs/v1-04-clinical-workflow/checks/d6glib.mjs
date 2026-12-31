// D6G browser harness: the D6F harness (d6flib.mjs, read-only three.js
// exposure, bracket-relative cameras, real tooth picking) plus the unified
// Ligatures control.
import { helpers as baseHelpers } from "./d6flib.mjs";
export { start, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, BASE } from "./d6flib.mjs";

export const DIRS = {
  front: [0, 0, -1], oblique: [0.75, 0.3, -1], obliqueM: [-0.75, 0.3, -1],
  side: [1, 0.08, -0.35], sideM: [-1, 0.08, -0.35], occlusal: [0.1, -1, -0.55],
};

export function helpers(page, out) {
  const h = baseHelpers(page, out);
  const panel = () => page.locator(".clinical-viewer__ties-panel:not([data-leaving])");
  return Object.assign(h, {
    ligTrigger: () => page.locator(".clinical-viewer__ties-trigger"),
    async ligPanel() { if ((await panel().count()) === 0) await h.ligTrigger().click(); await page.waitForTimeout(120); },
    // scope: "Both arches" | "Upper" | "Lower" | /Tooth/ ; choice: "steel" | O-tie colour label | null (remove)
    async lig(scope, choice) {
      await h.ligPanel();
      if (scope) await page.getByRole("radiogroup", { name: "Apply ligatures to" }).getByRole("radio", { name: scope }).click();
      if (choice === "steel") await page.getByRole("group", { name: /Steel ligature for/ }).getByRole("button", { name: "Stainless steel" }).click();
      else if (choice) await page.getByRole("group", { name: /O-tie colour for/ }).getByRole("button", { name: choice, exact: true }).click();
      else await page.locator(".clinical-viewer__ties-remove").click();
      await page.waitForTimeout(220);
    },
    async closeLig() { if ((await panel().count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } },
    status: () => page.locator(".clinical-viewer__ties-foot [role=status]").textContent(),
    // Also kept for the D6F O-tie flows in the comparison builds.
    async ties(scope, colour) {
      const d6f = (await page.getByRole("radiogroup", { name: "Apply O-ties to" }).count()) > 0 ||
        (await page.locator(".clinical-viewer__ties-trigger", { hasText: "O-ties" }).count()) > 0;
      if (!d6f) return h.lig(scope, colour);
      if ((await panel().count()) === 0) await h.ligTrigger().click();
      await page.getByRole("radiogroup", { name: "Apply O-ties to" }).getByRole("radio", { name: scope }).click();
      if (colour) await page.getByRole("group", { name: /O-tie colour/ }).getByRole("button", { name: colour, exact: true }).click();
      else await page.locator(".clinical-viewer__ties-remove").click();
      await page.waitForTimeout(200);
    },
    closeTies() { return h.closeLig(); },
  });
}
