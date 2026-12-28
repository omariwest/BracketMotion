// Pixel comparison of PNG pairs (decoded in Chrome): node pixdiff.mjs <dir> a.png:b.png ...
import fs from "node:fs";
import { chromium } from "playwright-core";
const [dir, ...pairs] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true }); const page = await browser.newPage();
for (const pair of pairs) {
  const [a, b] = pair.split(":");
  const r = await page.evaluate(async ([pa, pb]) => {
    const load = async (b64) => { const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0); return { d: x.getImageData(0, 0, bmp.width, bmp.height).data, n: bmp.width * bmp.height }; };
    const [x, y] = [await load(pa), await load(pb)]; let diff = 0, maxd = 0;
    for (let i = 0; i < x.d.length; i += 4) { const m = Math.max(Math.abs(x.d[i] - y.d[i]), Math.abs(x.d[i + 1] - y.d[i + 1]), Math.abs(x.d[i + 2] - y.d[i + 2])); if (m) { diff++; maxd = Math.max(maxd, m); } }
    return { diff, total: x.n, maxd };
  }, [fs.readFileSync(`${dir}/${a}`).toString("base64"), fs.readFileSync(`${dir}/${b}`).toString("base64")]);
  console.log(`${a} vs ${b}: ${r.diff} of ${r.total} pixels differ (max channel delta ${r.maxd})`);
}
await browser.close();
