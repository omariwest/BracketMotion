// Pixel comparison of every same-named PNG in two folders, ignoring the top
// toolbar band (which gained the wire settings trigger): node dirdiff.mjs <a> <b> [skipTop=50]
import fs from "node:fs";
import { chromium } from "playwright-core";
const [dirA, dirB, skip = "50"] = process.argv.slice(2);
const skipTop = Number(skip);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const names = fs.readdirSync(dirA).filter((f) => f.endsWith(".png") && fs.existsSync(`${dirB}/${f}`)).sort();
let identical = 0;
for (const name of names) {
  const result = await page.evaluate(async ([pa, pb, top]) => {
    const load = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
      return x.getImageData(0, 0, bmp.width, bmp.height);
    };
    const [ia, ib] = [await load(pa), await load(pb)];
    if (ia.width !== ib.width || ia.height !== ib.height) return { sizeMismatch: true };
    let differing = 0, max = 0;
    for (let i = top * ia.width * 4; i < ia.data.length; i += 4) {
      const d = Math.max(Math.abs(ia.data[i] - ib.data[i]), Math.abs(ia.data[i + 1] - ib.data[i + 1]), Math.abs(ia.data[i + 2] - ib.data[i + 2]));
      if (d > 0) differing++; if (d > max) max = d;
    }
    return { differing, maxChannelDelta: max };
  }, [fs.readFileSync(`${dirA}/${name}`).toString("base64"), fs.readFileSync(`${dirB}/${name}`).toString("base64"), skipTop]);
  if (result.differing === 0) identical += 1;
  console.log(`${name.padEnd(40)} ${JSON.stringify(result)}`);
}
console.log(`${identical}/${names.length} identical below y=${skipTop}`);
await browser.close();
