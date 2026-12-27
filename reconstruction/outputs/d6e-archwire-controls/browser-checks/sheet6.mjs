// Compose real browser screenshots into a labelled board (HTML -> JPEG via Chrome).
// A cell is a PNG path or { path, crop: {x, y, w}, fit: "contain", caption }. Crops are fractions of
// the source; the cell aspect (spec.ratio, default 0.625) sets the visible height. The source
// size is read from the PNG header, so DPR 2 and narrow-viewport shots compose correctly.
import fs from "node:fs";
import { chromium } from "playwright-core";

const size = (p) => { const b = fs.readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

export async function makeBoard(spec, outPath) {
  const cw = spec.cellWidth || 420;
  const ch = Math.round(cw * (spec.ratio || 0.625));
  const cell = (c) => {
    if (!c) return `<td><div class="cell empty"></div></td>`;
    const o = typeof c === "string" ? { path: c } : c;
    if (!fs.existsSync(o.path)) throw new Error(`missing ${o.path}`);
    const src = `data:image/png;base64,${fs.readFileSync(o.path).toString("base64")}`;
    const [sw, sh] = size(o.path);
    let style;
    if (o.fit === "contain") style = `max-width:100%;max-height:100%;left:50%;top:50%;transform:translate(-50%,-50%)`;
    else {
      const crop = o.crop || { x: 0, y: 0, w: 1 };
      const scale = cw / (crop.w * sw);
      style = `width:${sw * scale}px;left:${-crop.x * sw * scale}px;top:${-crop.y * sh * scale}px`;
    }
    return `<td><div class="cell${o.fit === "contain" ? " contain" : ""}"><img style="${style}" src="${src}"></div>${o.caption ? `<div class="cap">${o.caption}</div>` : ""}</td>`;
  };
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:18px 20px;background:#f6f7f9;font-family:Segoe UI,Arial,sans-serif;color:#1d2330}
    h1{font-size:20px;margin:0 0 4px} .sub{font-size:12px;color:#5b6472;margin-bottom:12px;max-width:${130 + (cw + 6) * spec.columns.length}px;line-height:1.45}
    table{border-collapse:separate;border-spacing:6px} th{font-size:12px;text-align:left;padding:0 2px;color:#3a4250}
    td{vertical-align:top} td.label{width:118px;font-size:12px;font-weight:600;vertical-align:middle}
    td.label span{display:block;font-weight:400;color:#6b7380;font-size:10.5px;margin-top:2px}
    .cell{width:${cw}px;height:${ch}px;overflow:hidden;position:relative;background:#e9edf3;border-radius:4px}
    .cell.contain{background:#dfe3ea} .cell img{position:absolute}
    .cap{font-size:10.5px;color:#5b6472;margin-top:3px;width:${cw}px}
    .foot{font-size:11px;color:#5b6472;margin-top:8px;line-height:1.5;max-width:${130 + (cw + 6) * spec.columns.length}px}
  </style></head><body>
  <h1>${spec.title}</h1><div class="sub">${spec.subtitle || ""}</div>
  <table><tr><th></th>${spec.columns.map((c) => `<th>${c}</th>`).join("")}</tr>
  ${spec.rows.map((r) => `<tr><td class="label">${r.label}${r.note ? `<span>${r.note}</span>` : ""}</td>${r.cells.map(cell).join("")}</tr>`).join("")}
  </table><div class="foot">${(spec.footer || []).join("<br>")}</div></body></html>`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 150 + (cw + 6) * spec.columns.length + 40, height: 400 } });
  await page.setContent(html);
  await page.waitForTimeout(400);
  await page.screenshot({ path: outPath, fullPage: true, type: "jpeg", quality: spec.quality || 84 });
  await browser.close();
}
