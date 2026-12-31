// D6I browser harness: the D6H harness (read-only three.js exposure, bracket
// cameras, real tooth picking, Ligatures and Power chain controls) plus the
// Coil spring control.
import { helpers as chainHelpers } from "./d6hlib.mjs";
export { start, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, BASE, DIRS } from "./d6hlib.mjs";

// "13-14" style pair label as the control shows it ("12–13", "11–21").
// Midline pairs read in sequence order: upper 11–21, lower 41–31.
export const pairText = (a, b) => (a[0] !== b[0]
  ? ([a, b].find((f) => f[0] === "1" || f[0] === "4") + "–" + [a, b].find((f) => f[0] === "2" || f[0] === "3"))
  : Number(a) < Number(b) ? `${a}–${b}` : `${b}–${a}`);

export function helpers(page, out) {
  const h = chainHelpers(page, out);
  const panel = () => page.locator(".clinical-viewer__coil-panel:not([data-leaving])");
  return Object.assign(h, {
    coilTrigger: () => page.locator(".clinical-viewer__coil-trigger"),
    async coilPanel() { if ((await panel().count()) === 0) await h.coilTrigger().click(); await page.waitForTimeout(120); },
    async closeCoil() { if ((await panel().count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } },
    coilStatus: () => page.locator(".clinical-viewer__coil-status").textContent(),
    coilApply: () => page.locator(".clinical-viewer__coil-apply"),
    coilRemove: () => page.locator(".clinical-viewer__coil-remove"),
    async coilArch(arch) {
      await h.coilPanel();
      await page.getByRole("radiogroup", { name: "Coil spring arch" }).getByRole("radio", { name: arch === "upper" ? "Upper" : "Lower", exact: true }).click();
    },
    async coilPair(arch, a, b) {
      await h.coilArch(arch);
      const label = pairText(a, b);
      await page.getByRole("radiogroup", { name: `Neighbouring teeth for the ${arch} spring` })
        .getByRole("radio", { name: new RegExp(`^Teeth ${label.replace("–", " and ")}(,|$)`) }).click();
      await page.waitForTimeout(160);
    },
    // Choose and apply (or update) one arch's spring. Returns the status text.
    async coil(arch, a, b) {
      await h.coilPair(arch, a, b);
      await page.waitForTimeout(120);
      await page.waitForFunction((c) => !/checking/i.test(document.querySelector(c)?.textContent || ""), ".clinical-viewer__coil-status", { timeout: 60000 });
      const apply = h.coilApply();
      if (await apply.isEnabled()) { await apply.click(); await page.waitForTimeout(250); }
      return h.coilStatus();
    },
    async removeCoil(arch) {
      await h.coilArch(arch);
      const remove = h.coilRemove();
      if (await remove.isEnabled()) { await remove.click(); await page.waitForTimeout(250); }
    },
    // Scene facts about one arch's spring mesh.
    coilMesh: (arch) => page.evaluate((arch) => {
      const m = window.__bm3.scene.getObjectByName("BM_CoilSpring_" + arch);
      if (!m) return null;
      const p = m.geometry.getAttribute("position");
      let shown = m.visible; for (let q = m.parent; q; q = q.parent) if (!q.visible) shown = false;
      return { visible: m.visible, shown, vertices: p ? p.count : 0, triangles: m.geometry.index ? m.geometry.index.count / 3 : 0, uuid: m.geometry.uuid };
    }, arch),
  });
}
