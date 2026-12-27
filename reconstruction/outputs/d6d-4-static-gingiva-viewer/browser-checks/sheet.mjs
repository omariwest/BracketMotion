// Compose real browser screenshots into a labelled board (HTML -> JPEG via Chrome).
import fs from "node:fs";
import { chromium } from "playwright-core";

// spec: { title, subtitle, columns: [..], rows: [{ label, note?, cells: [path|null] }], footer: [..], cellWidth, crop? }
export async function makeSheet(spec, outPath) {
  const cw = spec.cellWidth || 420;
  const crop = spec.crop || null; // {x,y,w,h} fraction of source to show
  const img = (p) => p && fs.existsSync(p)
    ? `<td><div class="cell"><img src="data:image/png;base64,${fs.readFileSync(p).toString("base64")}"></div></td>`
    : `<td><div class="cell empty"></div></td>`;
  const ratio = crop ? (crop.h / crop.w) * (800 / 1280) : 800 / 1280;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:18px 20px;background:#f6f7f9;font-family:Segoe UI,Arial,sans-serif;color:#1d2330}
    h1{font-size:20px;margin:0 0 4px} .sub{font-size:12px;color:#5b6472;margin-bottom:12px}
    table{border-collapse:separate;border-spacing:6px} th{font-size:12px;text-align:left;padding:0 2px;color:#3a4250}
    td.label{width:118px;font-size:12px;font-weight:600;vertical-align:middle} td.label span{display:block;font-weight:400;color:#6b7380;font-size:10.5px}
    .cell{width:${cw}px;height:${Math.round(cw * ratio)}px;overflow:hidden;position:relative;background:#e9edf3;border-radius:4px}
    .cell img{position:absolute;${crop ? `width:${cw / crop.w}px;left:${-crop.x * cw / crop.w}px;top:${-crop.y * (cw / crop.w) * 800 / 1280}px` : "width:100%;left:0;top:0"}}
    .foot{font-size:11px;color:#5b6472;margin-top:8px;line-height:1.5}
  </style></head><body>
  <h1>${spec.title}</h1><div class="sub">${spec.subtitle || ""}</div>
  <table><tr><th></th>${spec.columns.map((c) => `<th>${c}</th>`).join("")}</tr>
  ${spec.rows.map((r) => `<tr><td class="label">${r.label}${r.note ? `<span>${r.note}</span>` : ""}</td>${r.cells.map(img).join("")}</tr>`).join("")}
  </table><div class="foot">${(spec.footer || []).join("<br>")}</div></body></html>`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 140 + (cw + 6) * spec.columns.length + 40, height: 400 } });
  await page.setContent(html);
  await page.waitForTimeout(300);
  await page.screenshot({ path: outPath, fullPage: true, type: "jpeg", quality: spec.quality || 84 });
  await browser.close();
}

if (process.argv[2] === "--contact") {
  const dir = process.argv[3]; const out = process.argv[4]; const filter = process.argv[5] || "";
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png") && f.includes(filter)).sort();
  const rows = [];
  for (let i = 0; i < files.length; i += 3) rows.push({ label: "", cells: files.slice(i, i + 3).map((f) => `${dir}/${f}`) });
  await makeSheet({ title: filter || dir, subtitle: files.join(" · "), columns: ["", "", ""], rows, cellWidth: 400 }, out);
}
