// Finds tooth 11's click point in the Front view on the instrumented dev
// server (same camera framing as the production preview), for perf-d6h.
import { start, helpers, selectTooth } from "./d6hlib.mjs";
const { browser, page } = await start({ width: 1280, height: 800, dpr: 1 });
page.setDefaultTimeout(15000);
const h = helpers(page);
const click = page.mouse.click.bind(page.mouse);
let last = null;
page.mouse.click = async (x, y, o) => { last = { x: Math.round(x), y: Math.round(y) }; return click(x, y, o); };
try {
  for (const c of ["0", "1"]) {
    await h.open(c); await h.closeLig(); await h.closeChain(); await h.view("Front"); await page.waitForTimeout(700);
    await selectTooth(page, "11");
    console.log(`case ${c}: tooth 11 at ${JSON.stringify(last)}; Move shown: ${await page.getByRole("button", { name: "Move", exact: true }).count()}`);
  }
} finally { await browser.close(); }
