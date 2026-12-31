// D6H browser harness: the D6G harness (read-only three.js exposure, bracket
// cameras, real tooth picking, Ligatures control) plus the Power chain control.
import { helpers as ligHelpers } from "./d6glib.mjs";
export { start, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, BASE, DIRS } from "./d6glib.mjs";

export function helpers(page, out) {
  const h = ligHelpers(page, out);
  const panel = () => page.locator(".clinical-viewer__chain-panel:not([data-leaving])");
  return Object.assign(h, {
    chainTrigger: () => page.locator(".clinical-viewer__chain-trigger"),
    async chainPanel() { if ((await panel().count()) === 0) await h.chainTrigger().click(); await page.waitForTimeout(120); },
    async closeChain() { if ((await panel().count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } },
    chainStatus: () => page.locator(".clinical-viewer__chain-status").textContent(),
    async chainArch(arch) {
      await h.chainPanel();
      await page.getByRole("radiogroup", { name: "Power chain arch" }).getByRole("radio", { name: arch === "upper" ? "Upper" : "Lower", exact: true }).click();
    },
    async chainEnds(arch, first, last) {
      await h.chainArch(arch);
      if (first) await page.getByRole("radiogroup", { name: `First tooth of the ${arch} chain` }).getByRole("radio", { name: new RegExp(`^Tooth ${first}`) }).click();
      if (last) await page.getByRole("radiogroup", { name: `Last tooth of the ${arch} chain` }).getByRole("radio", { name: new RegExp(`^Tooth ${last}`) }).click();
    },
    // The active swatch's check mark (CSS ::after) joins its accessible name.
    async chainColour(label) { await page.getByRole("group", { name: /^Colour of the/ }).getByRole("button", { name: new RegExp(`^${label}\\W*$`) }).click(); },
    // Choose and apply (or update) one arch's chain; colour is a label.
    async chain(arch, first, last, colour) {
      await h.chainEnds(arch, first, last);
      if (colour) await h.chainColour(colour);
      await page.waitForFunction((c) => !/checking/i.test(document.querySelector(c)?.textContent || ""), ".clinical-viewer__chain-status", { timeout: 60000 });
      const apply = page.locator(".clinical-viewer__chain-apply");
      const told = await h.chainStatus();
      if (await apply.isEnabled()) await apply.click();
      await page.waitForTimeout(250);
      return told;
    },
    async removeChain(arch) {
      await h.chainArch(arch);
      const remove = page.locator(".clinical-viewer__chain-remove");
      if (await remove.isEnabled()) { await remove.click(); await page.waitForTimeout(250); }
    },
  });
}
