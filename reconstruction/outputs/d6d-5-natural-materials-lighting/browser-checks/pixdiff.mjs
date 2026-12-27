// Pixel comparison of two PNG screenshots, decoded in Chrome: node pixdiff.mjs a.png b.png
import fs from "node:fs";
import { chromium } from "playwright-core";
const [a, b] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const result = await page.evaluate(async ([pa, pb]) => {
  const load = async (b64) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
    return x.getImageData(0, 0, bmp.width, bmp.height);
  };
  const [ia, ib] = [await load(pa), await load(pb)];
  if (ia.width !== ib.width || ia.height !== ib.height) return { sizeMismatch: [ia.width, ia.height, ib.width, ib.height] };
  let differing = 0, max = 0;
  for (let i = 0; i < ia.data.length; i += 4) {
    const d = Math.max(Math.abs(ia.data[i] - ib.data[i]), Math.abs(ia.data[i + 1] - ib.data[i + 1]), Math.abs(ia.data[i + 2] - ib.data[i + 2]));
    if (d > 0) differing++; if (d > max) max = d;
  }
  return { pixels: ia.width * ia.height, differing, maxChannelDelta: max };
}, [fs.readFileSync(a).toString("base64"), fs.readFileSync(b).toString("base64")]);
console.log(`${a.split(/[\\/]/).pop()}: ${JSON.stringify(result)}`);
await browser.close();
