// V1-03: unretouched pictures of the live viewer at its own normal distance, with where each tooth lies in them.
// Run beside the existing browser harness (V1-02 checks/README "Reproduce").   BM_NEW=<dev> node captures.mjs <case> <out>
import fs from "node:fs"; import { start, helpers, settle, crownName, NEW } from "./v1lib.mjs";
const [c, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const { browser, page } = await start({ width: 1000, height: 760, dpr: 1.5 }); const h = helpers(page, out); await h.open(c, NEW); await h.biteChecked();
const TEETH = [1, 2, 3, 4].flatMap((q) => [1, 2, 3, 4, 5, 6, 7].map((d) => `${q}${d}`));
for (const bite of ["original", "raised"]) {
  await h.bite(bite);
  for (const view of ["Front", "Right", "Left"]) {
    await h.view(view); await h.deselect(); await settle(page); await page.waitForTimeout(300);
    // Each crown's middle on screen, and whether the ray to it meets that crown before any other.
    const marks = await page.evaluate((names) => { const { scene, camera } = window.__bm3, T = window.__T, el = document.querySelector(".clinical-viewer canvas").getBoundingClientRect(), ray = new T.Raycaster(), all = names.map(([f, n]) => [f, scene.getObjectByName(n)]);
      return all.map(([f, m]) => { const b = new T.Box3().setFromObject(m), p = b.getCenter(new T.Vector3()), s = p.clone().project(camera); ray.setFromCamera({ x: s.x, y: s.y }, camera); const hits = all.flatMap(([g, o]) => { const l = []; T.Mesh.prototype.raycast.call(o, ray, l); return l.map((x) => [x.distance, g]); }).sort((a, b) => a[0] - b[0]); return { f, x: el.left + (s.x + 1) / 2 * el.width, y: el.top + (1 - s.y) / 2 * el.height, seen: hits[0]?.[1] === f }; }); }, TEETH.map((f) => [f, crownName(f)]));
    const box = await page.locator(".clinical-viewer canvas").boundingBox(); const name = `case${c}-${bite}-${view.toLowerCase()}`;
    await page.screenshot({ path: `${out}/${name}.png` }); fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ marks, box })); console.log(name, marks.filter((m) => m.seen).length, "crowns in sight");
  }
}
await browser.close();
