// V1-01 browser harness: the BFP-3 harness plus the Bite control and world-space helpers for a turned lower arch.
import { helpers as base } from "./d6klib.mjs";
export * from "./d6klib.mjs";
export const NEW = process.env.BM_NEW || "http://localhost:5410"; export const OLD = process.env.BM_OLD || "http://localhost:5411";
export function helpers(page, out) {
  const h = base(page, out); const panel = () => page.locator(".clinical-viewer__bite-panel:not([data-leaving])");
  return Object.assign(h, {
    biteTrigger: () => page.locator(".clinical-viewer__bite-trigger"),
    async bitePanel() { if ((await panel().count()) === 0) await h.biteTrigger().click(); await page.waitForTimeout(80); },
    async closeBite() { if ((await panel().count()) > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(330); } },
    async bite(which, keep = false) { await h.bitePanel(); await page.getByRole("radiogroup", { name: "Bite shown" }).getByRole("radio", { name: which === "raised" ? /^Bite-raiser preview/ : /^Original bite/ }).click(); await page.waitForTimeout(650); if (!keep) await h.closeBite(); },
    async biteChecked() { await page.waitForFunction(() => /conflict|contact|not shown/.test(document.querySelector(".clinical-viewer__bite-label > span:last-child")?.textContent || ""), null, { timeout: 30000 }); },
    // V1-04 also lists there what is hidden just now, which is not a finding.
    biteText: async () => { await page.evaluate(() => document.querySelectorAll(".clinical-viewer__bite-panel .clinical-viewer__unfold[aria-expanded=false]").forEach((b) => b.click())); await page.waitForTimeout(80); return (await panel().innerText()).replace(/\n?Hidden now[\s\S]*?(?=Findings of the model|Illustration chosen|$)/, "\n").replace(/\n+/g, "\n").trim(); }, // V1-04 adds the crown overlaps and drops the dot; the inherited checks read the part they know.
    biteLabel: async () => (await page.locator(".clinical-viewer__bite-label > span:last-child").innerText()).replace(/\s+/g, " ").trim().replace(/ (\d+ crown overlaps?|comparing crowns.)$/, "").replace(/^(Bite: \w+) /, "$1 · "),
    jaw: () => page.evaluate(() => { const s = window.__bm3.scene; return ["BM_Lower_Jaw", "BM_Lower_Appliances"].map((n) => s.getObjectByName(n).matrix.elements.slice()); }),
    pads: () => page.evaluate(() => ["36", "46"].map((f) => { const m = window.__bm3.scene.getObjectByName("BM_BiteRaiser_" + f); let shown = true; for (let q = m; q; q = q.parent) if (!q.visible) shown = false; const p = m.geometry.getAttribute("position"); return { f, shown, n: p ? p.count : 0 }; })),
    cam: () => page.evaluate(() => { const o = window.__orbit, c = window.__bm3.camera; return { p: c.position.toArray(), q: c.quaternion.toArray(), t: o.target.toArray(), v: c.view?.enabled ? { ...c.view } : null, z: c.zoom }; }),
  });
}

// Everything on screen: each mesh's own shape, its place in its own arch and in the world, visibility and material.
export const everything = (page) => page.evaluate(() => { const { scene } = window.__bm3; scene.updateMatrixWorld(true); const F = new Float64Array(16); const hash = (a) => { if (!a) return "-"; const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2); let h = 2166136261; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return (h >>> 0).toString(16); }; const m64 = (m) => { F.set(m.elements); return hash(F); };
  const o = {}; scene.traverse((m) => { if (!m.isMesh) return; let shown = m.visible, path = [], gizmo = false, low = false; for (let q = m; q; q = q.parent) { if (!q.visible) shown = false; if (/TransformControls/.test(q.type)) gizmo = true; if (/^BM_Lower_/.test(q.name)) low = true; else path.unshift(q.name || (q.userData.pathKey ? "Wire" : "")); } if (gizmo) return; let key = path.join("/").replace(/^\/+/, ""); while (key in o) key += "+"; const g = m.geometry, x = m.material;
    o[key] = { shown, low: low || /Gingiva_lower/i.test(m.name), n: g.getAttribute("position")?.count ?? 0, shape: hash(g.getAttribute("position")?.array) + hash(g.getAttribute("normal")?.array) + hash(g.index?.array), own: m64(m.matrix), world: m64(m.matrixWorld), mat: [x.name, x.color?.getHexString(), x.emissive?.getHexString(), x.metalness, x.roughness, x.opacity].join() }; }); return o; });
export const differs = (a, b, keys = ["shown", "n", "shape", "own", "world", "mat"]) => { const names = new Set([...Object.keys(a), ...Object.keys(b)]); const out = []; for (const n of names) { const d = !a[n] || !b[n] ? ["present"] : keys.filter((k) => a[n][k] !== b[n][k]); if (d.length) out.push(`${n}: ${d}`); } return out; };
