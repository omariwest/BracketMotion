// V1-02a in the live viewer.   BM_OLD=<V1-01> BM_NEW=<V1-02a> node chain-live.mjs <case> <others|chain>
//   others: every mesh that is not a chain against V1-01, byte for byte, in both bites and after tooth edits
//   chain:  colours, edits, reset, both bites and removal give back exactly what was there
import { start, helpers, settle, watchdog, relevant, crownName, STRESS, NEW, OLD, everything, differs } from "./v1lib.mjs";
const [c = "1", part = "chain"] = process.argv.slice(2); let bad = 0, good = 0; const ok = (v, n, x = "") => { v ? good++ : bad++; console.log(v ? "PASS" : "FAIL", `case ${c} ${part} |`, n, x); };
const mk = async (base) => { const s = await start({ width: 1280, height: 800, dpr: 1, init: watchdog }); const h = helpers(s.page); await h.open(c, base); await h.watch(); await h.biteChecked(); return { ...s, h }; };
const CHAIN = /BM_PowerChain_/, ELASTIC = /BM_InterarchElastic_/, COIL = /BM_CoilSpring_/, TIE = /BM_OTie_/;
const nudge = async (s, f, m, turn) => { await s.h.deselect(); await s.h.pick(f); await s.page.evaluate(([n, m, r]) => { const { scene } = window.__bm3; let k = null; scene.traverse((o) => { if (o.controls?.object) k = o.controls; }); const t = scene.getObjectByName(n); if (k?.object !== t) throw new Error("tooth not attached"); t.position.x += m[0]; t.position.y += m[1]; t.position.z += m[2]; t.rotateZ(r); k.dispatchEvent({ type: "objectChange" }); }, [crownName(f), m, turn]); await s.page.waitForTimeout(500); };
const only = (o, re, not = false) => Object.fromEntries(Object.entries(o).filter(([k]) => re.test(k) !== not));
if (part === "others") {
  const P = await Promise.all([OLD, NEW].map(mk)); const each = (f) => Promise.all(P.map(f));
  const compare = async (n) => { const [a, b] = await each(async (s) => { await settle(s.page); return everything(s.page); }); const d = differs(a, b), rest = d.filter((x) => !CHAIN.test(x) && !ELASTIC.test(x) && !COIL.test(x)); const v = Object.entries(b).filter(([k]) => !CHAIN.test(k)).reduce((s, [, m]) => s + m.n, 0);
    ok(!rest.length && Object.keys(b).length > 60, `${n}: teeth, gums, brackets, wires, ligatures and pads identical to V1-01`, `${Object.keys(b).length} meshes, ${v} vertices ${rest.slice(0, 4).join("; ")}`);
    const K = (o) => Object.entries(only(o, COIL)).map(([k, m]) => `${k.split("_").pop()} ${m.shown ? "shown" : "not shown"}`).join(", "); ok(K(a) === K(b), `${n}: same springs on show`, `${K(b)}; ${d.some((x) => COIL.test(x)) ? "seated against the wider rim: " + d.filter((x) => COIL.test(x)).map((x) => x.split("_").pop().split(":")[0]).join(", ") : "identical"}`);
    const E = (o) => Object.entries(only(o, ELASTIC)).map(([k, m]) => `${k.split("_").pop()} ${m.shown ? "shown" : "not shown"}`).join(", "); ok(E(a) === E(b), `${n}: same elastics on show`, `${E(b)}; paths ${d.some((x) => ELASTIC.test(x)) ? "re-planned round the new chain: " + d.filter((x) => ELASTIC.test(x)).map((x) => x.split("_").pop().split(":")[0]).join(", ") : "identical"}`); };
  await compare("as opened"); await each((s) => s.h.build(STRESS)); await compare("everything applied, original bite, Class II");
  await each((s) => s.h.bite("raised")); await each((s) => s.page.waitForTimeout(500)); await compare("bite-raiser preview, Class II");
  await each((s) => s.h.bite("original")); await each(async (s) => { for (const k of ["right", "left"]) await s.h.elastic(k, "class3"); }); await compare("original bite, Class III");
  await each((s) => nudge(s, "14", [.12, -.3, .08], .05)); await each((s) => nudge(s, "46", [-.1, .25, .1], -.06)); await each((s) => s.h.deselect()); await compare("14 and 46 moved and turned");
  for (const s of P) { const g = await s.h.guard(); ok(!g.blank && !g.lost && !g.glErrors && !g.notFinite.length && !relevant(s.logs).length, "no blank frame, WebGL error, bad number or console message", `${g.drawn} frames`); }
  await each((s) => s.browser.close());
} else {
  const s = await mk(NEW), { h, page } = s; const now = async () => { await page.waitForTimeout(350); await settle(page); return everything(page); };
  const none = async (a, n, keys) => { const b = await now(); const d = differs(a, b, keys); ok(!d.length, n, `${Object.keys(b).length} meshes ${d.slice(0, 4).join("; ")}`); return b; };
  await h.lig("Upper", "Blue"); await h.lig("Lower", "steel"); await h.closeLig(); const ties = await now();
  await h.chain("upper", "15", "25", "Pink"); await h.chain("lower", "45", "35", "Pink"); await h.closeChain(); const pink = await now();
  ok(Object.values(only(pink, CHAIN)).filter((m) => m.shown && m.n > 30000).length === 2, "both chains drawn, 15–25 and 45–35", Object.values(only(pink, CHAIN)).map((m) => m.n).join(" and ") + " vertices");
  ok(Object.values(only(pink, TIE)).every((m) => !m.shown), "no ligature shows under a chain");
  ok(!differs(only(ties, /BM_(OTie|PowerChain)_/, true), only(pink, /BM_(OTie|PowerChain)_/, true)).length, "nothing but ligatures and chains changed");
  for (const [arch, colour] of [["upper", "Teal"], ["lower", "Purple"]]) await h.chain(arch, arch === "upper" ? "15" : "45", arch === "upper" ? "25" : "35", colour); await h.closeChain();
  const tinted = await now(); ok(!differs(pink, tinted, ["shown", "n", "shape", "own", "world"]).length, "new colours: same shapes"); ok(differs(pink, tinted, ["mat"]).length === 2 && differs(pink, tinted, ["mat"]).every((x) => CHAIN.test(x)), "new colours: only the two chains", differs(pink, tinted, ["mat"]).join("; "));
  const chainOf = (o, a) => Object.entries(o).find(([k]) => k.includes("PowerChain_" + a))[1];
  for (const [f, a, other] of [["12", "upper", "lower"], ["41", "lower", "upper"]]) { await nudge(s, f, [.1, -.2, .12], .08); const e = await now(); ok(chainOf(e, a).shape !== chainOf(tinted, a).shape && chainOf(e, a).n === chainOf(tinted, a).n, `${f} moved: the ${a} chain follows in one piece`); ok(chainOf(e, other).shape === chainOf(tinted, other).shape, `${f} moved: the ${other} chain is untouched`); await h.reset(); await h.deselect(); await none(tinted, `${f} reset: everything exactly as before`); }
  await h.view("Front"); await settle(page); for (let i = 0; i < 3; i++) { await h.bite("raised"); await h.bite("original"); } await none(tinted, "three bite-raiser previews: original bite exactly as before");
  await h.bite("raised"); const up = await now(); ok(["upper", "lower"].every((a) => chainOf(up, a).shape === chainOf(tinted, a).shape && chainOf(up, a).shown), "preview: both chains keep their shape and stay on show"); await h.bite("original");
  await h.removeChain("upper"); await h.removeChain("lower"); await h.closeChain(); const back = await now(), left = differs(ties, back).filter((x) => { const m = back[x.split(": ")[0]]; return !(CHAIN.test(x) && m && !m.n && !m.shown); }); ok(!left.length && Object.values(only(back, CHAIN)).every((m) => !m.n && !m.shown), "chains removed: empty, and every saved ligature back exactly", `${Object.keys(back).length} meshes ${left.slice(0, 4).join("; ")}`);
  const g = await h.guard(); ok(!g.blank && !g.lost && !g.glErrors && !g.notFinite.length && !relevant(s.logs).length, "no blank frame, WebGL error, bad number or console message", `${g.drawn} frames`); await s.browser.close();
}
console.log(`${good} passed, ${bad} failed`);
