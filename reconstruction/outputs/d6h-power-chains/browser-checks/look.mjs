// Scratch: first look at chains. node look.mjs <out> [case] [colour]
import { start, helpers, bracketFrame, bracketCamera, DIRS, relevant } from "./d6hlib.mjs";
const out = process.argv[2] || "look";
const c = process.argv[3] || "1";
const colour = process.argv[4] || "Pink";
const spec = (process.env.SPEC || "upper:15:25,lower:45:35").split(",").map((s) => s.split(":"));
const shots = (process.env.SHOTS || "front;11:front;11:oblique;13:front;13:oblique;14:side;13:occlusal").split(";");
const { browser, page, logs } = await start({ width: Number(process.env.W || 1280), height: Number(process.env.H || 800) });
const h = helpers(page, out);
await h.open(c);
for (const [arch, a, b] of spec) await h.chain(arch, a, b, colour);
await h.closeChain();
if (process.env.WIRE) await h.bothWires(process.env.WIRE.split(" ")[0], process.env.WIRE.split(" ").slice(1).join(" "));
if (process.env.NOWIRE) await h.layer("Wire", false);
for (const s of shots) {
  if (s === "front" || s === "Right" || s === "Upper" || s === "Lower" || s === "Left") { await h.view(s === "front" ? "Front" : s); await page.waitForTimeout(700); await h.shot(`${c}-${s}`); continue; }
  const [fdi, dir, dist] = s.split(":");
  const f = await bracketFrame(page, fdi);
  const d = DIRS[dir] || dir.split(",").map(Number);
  await h.camera(bracketCamera(f, d, Number(dist || 3.2)));
  await h.shot(`${c}-${fdi}-${dir}`);
}
console.log(relevant(logs).join("\n") || "console clean");
await browser.close();
