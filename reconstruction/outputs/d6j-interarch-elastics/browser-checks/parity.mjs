// D6I against D6J with elastics OFF: the same states at the same cameras, canvas pixels compared exactly.
//   node parity.mjs <case>
import { start, helpers, relevant, settle } from "./d6jlib.mjs";
const c = process.argv[2]; const bases = [process.env.D6I || "http://localhost:5341", process.env.D6J || "http://localhost:5340"];
const sessions = await Promise.all(bases.map(async (b) => { const s = await start({ width: 1280, height: 800 }); const h = helpers(s.page); await h.open(c, b); return { ...s, h }; }));
const states = [["no auxiliaries", async () => {}], ["O-ties and steel", async (h) => { await h.lig("Upper", "Blue"); await h.lig("Lower", "steel"); await h.closeLig(); }],
  ["chains 13-23, 43-33", async (h) => { await h.chain("upper", "13", "23", "Pink"); await h.chain("lower", "43", "33", "Purple"); await h.closeChain(); }],
  ["coils 13-14, 43-44, .019x.025 SS", async (h) => { await h.removeChain("upper"); await h.removeChain("lower"); await h.closeChain(); await h.coil("upper", "13", "14"); await h.coil("lower", "43", "44"); await h.closeCoil(); await h.bothWires("ss", ".019 × .025"); }]];
let total = 0;
for (const [name, go] of states) { for (const s of sessions) await go(s.h);
  for (const v of ["Front", "Right", "Left"]) { const shots = []; for (const s of sessions) { await s.h.view(v); await settle(s.page); await s.page.mouse.move(2, 2); await s.page.addStyleTag({ content: ".clinical-viewer > *:not(:has(canvas)), .clinical-viewer__toolbar, .clinical-viewer__views, [class*='trigger'] { visibility: hidden !important }" }); await s.page.waitForTimeout(250); const b = await s.h.box(); shots.push([JSON.stringify(b), await s.page.screenshot({ clip: b })]); await s.page.evaluate(() => document.head.lastElementChild.remove()); }
    const r = await sessions[0].page.evaluate(async ([a, b]) => { const L = async (x) => { const m = await createImageBitmap(await (await fetch("data:image/png;base64," + x)).blob()); const k = new OffscreenCanvas(m.width, m.height), g = k.getContext("2d"); g.drawImage(m, 0, 0); return g.getImageData(0, 0, m.width, m.height); }; const [p, q] = [await L(a), await L(b)]; let n = 0, d = 0; for (let i = 0; i < p.data.length; i++) { const e = Math.abs(p.data[i] - q.data[i]); if (e) { n++; d = Math.max(d, e); } } return { size: `${p.width}x${p.height}`, same: p.width === q.width && p.height === q.height, n, d }; }, shots.map((x) => x[1].toString("base64")));
    total += r.n; console.log(`${r.n === 0 && r.same ? "PASS" : "DIFF"} case ${c} | ${name} | ${v} | ${r.size} | channel values differing ${r.n} (max ${r.d})${shots[0][0] === shots[1][0] ? "" : " | canvas boxes " + shots.map((x) => x[0]).join(" ")}`); } }
for (const s of sessions) { const l = relevant(s.logs); if (l.length) console.log("console:", l.slice(0, 3)); await s.browser.close(); }
console.log(total ? "DIFFERENCES" : "IDENTICAL");
