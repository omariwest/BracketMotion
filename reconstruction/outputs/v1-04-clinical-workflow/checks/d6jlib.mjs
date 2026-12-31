// D6J browser harness: the D6I harness plus the Elastics control and hook cameras.
import { helpers as coilHelpers } from "./d6ilib.mjs";
export { start, bracketFrame, bracketCamera, relevant, settle, selectTooth, findColour, dragFrom, BASE, DIRS } from "./d6ilib.mjs";
export const ENDS = { right: { class2: ["13", "46"], class3: ["43", "16"] }, left: { class2: ["23", "36"], class3: ["33", "26"] } };
export function helpers(page, out) {
  const h = coilHelpers(page, out); const panel = () => page.locator(".clinical-viewer__elastic-panel:not([data-leaving])");
  return Object.assign(h, {
    elasticTrigger: () => page.locator(".clinical-viewer__elastic-trigger"),
    async elasticPanel() { if ((await panel().count()) === 0) await h.elasticTrigger().click(); await page.waitForTimeout(150); },
    async closeElastic() { if ((await panel().count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(120); } },
    choice: (side, cls) => page.getByRole("radiogroup", { name: `Patient ${side} elastic` }).getByRole("radio", { name: cls === "off" ? "Off" : cls === "class2" ? /^Class II,/ : /^Class III,/ }),
    async elastic(side, cls, keep = false) { await h.elasticPanel(); await page.waitForFunction((c) => !/checking/i.test(document.querySelector(c)?.textContent || ""), ".clinical-viewer__elastic-panel", { timeout: 60000 }); await h.choice(side, cls).click({ force: true }); await page.waitForTimeout(250); const st = await page.getByRole("status").filter({ hasText: /Class|None/ }).allTextContents(); if (!keep) await h.closeElastic(); return st; },
    elasticMesh: (side) => page.evaluate((side) => { const m = window.__bm3.scene.getObjectByName("BM_InterarchElastic_" + side); if (!m) return null; const p = m.geometry.getAttribute("position"); let shown = true; for (let q = m; q; q = q.parent) if (!q.visible) shown = false; return { visible: shown, vertices: p ? p.count : 0, id: m.geometry.id, sum: p ? Array.from(p.array).reduce((a, x, i) => a + x * ((i % 97) + 1), 0) : 0 }; }, side),
    // Look at a tooth's hook, or the middle of an elastic, from a world direction.
    async look(target, dir, dist, up = [0, 1, 0]) {
      const t = Array.isArray(target) ? target : await page.evaluate((f) => { let o = null; window.__bm3.scene.traverse((x) => { if (/^BM_Approved_/.test(x.name) && x.name.endsWith("_" + f)) o = x; }); const d = +f[1]; const e = o.matrix.elements;
        // hook side from the neighbours: distal
        const n = []; window.__bm3.scene.traverse((x) => { if (/^BM_Approved_/.test(x.name) && x.name.endsWith("_" + f[0] + (d + 1))) n.push(x); }); const V = window.__T.Vector3; const dn = new V().setFromMatrixPosition(n[0].matrix).applyMatrix4(o.matrix.clone().invert()); const sg = Math.sign(dn.x);
        return new V(...(d === 3 ? [sg * 8.66, 13, -8] : [sg * 7.4, -8, -8])).applyMatrix4(o.matrix).toArray(); }, target);
      const n = Math.hypot(...dir); await h.camera({ target: t, position: t.map((x, i) => x + dir[i] / n * dist), up }); return t;
    },
    canvas: async () => { const b = await h.box(); return b; },
  });
}
export async function sheet(browser, items, path, cols = 3, w = 620) { // items: [label, png buffer]
  const p = await browser.newPage({ viewport: { width: cols * w, height: 400 } }); await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);font:13px sans-serif">${items.map(([l, b]) => `<div><div style="padding:2px 6px">${l}</div><img style="width:${w}px;display:block" src="data:image/png;base64,${b.toString("base64")}"></div>`).join("")}</body>`); await p.screenshot({ path, fullPage: true }); await p.close();
}
