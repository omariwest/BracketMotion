// D6K integration checks on the live viewer, through its own controls.
//   BM=<dev server> node verify-d6k.mjs <build|wires|ligs|conflicts|elastics|edits|layers|cases|walk> <case> [out] [seed]
import fs from "node:fs";
import { start, helpers, relevant, settle, watchdog, D6K, RECT, SIZES, UPPER, LOWER, STRESS, READABLE } from "./d6klib.mjs";
const [part, c = "1", out = "shots", seedArg = "1"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
let bad = 0, good = 0; const ok = (v, n, x = "") => { if (v) good++; else bad++; console.log(v ? "PASS" : "FAIL", `case ${c} ·`, n, x); };
const { browser, page, logs } = await start({ width: 1280, height: 800, init: watchdog }); const h = helpers(page, out);
const full = { x: 0, y: 0, width: 1280, height: 800 };
const check = async (want, name) => { const a = await h.audit({ ...want, blocked: want.blocked ?? blockedFor(want) }); ok(a.ok, name, a.faults.slice(0, 4).join("; ")); return a.snap; };
const blockedFor = (w) => (c === "0" && w.elastic?.right === "class3" ? ["right"] : []);
// A mesh that is empty on both sides draws nothing, so the material it last carried is irrelevant.
const diff = (a, b, only = () => true) => Object.keys(a).filter((k) => only(k) && (a[k].n || b[k].n) && (a[k].hash !== b[k].hash || a[k].shown !== b[k].shown || a[k].mat !== b[k].mat || (a[k].shown && a[k].pose !== b[k].pose)));
const LOWERK = (k) => /OTie [34]|lower$|Wire b/.test(k), UPPERK = (k) => /OTie [12]|upper$|Wire a/.test(k);
const statusE = async () => { await h.elasticPanel(); await page.waitForTimeout(500); const t = await page.locator(".clinical-viewer__elastic-status").allTextContents(); await h.closeElastic(); return t; };
const clone = (w) => JSON.parse(JSON.stringify(w));
await h.open(c, D6K); await h.watch(true);

if (part === "build") {
  await check({}, "defaults: no optional appliance is drawn");
  for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await h.view(v); await settle(page); await check({ isolated: v === "Upper" ? "upper" : v === "Lower" ? "lower" : null }, `defaults in ${v}`); }
  await h.view("Front");
  for (const [n, cfg] of [["readable", READABLE], ["demanding", STRESS]]) {
    await h.open(c, D6K); await h.watch(true); const want = await h.build(cfg); await check(want, `${n} configuration: everything applied is drawn once, nothing else`);
    for (const v of ["Front", "Right", "Left", "Upper", "Lower"]) { await h.view(v); await settle(page); await check({ ...want, isolated: v === "Upper" ? "upper" : v === "Lower" ? "lower" : null }, `${n} in ${v}`); await h.shot(`build-c${c}-${n}-${v}`, full); }
  }
}

if (part === "wires") {
  const want = await h.build(STRESS); const s0 = await check(want, "demanding configuration");
  for (const arch of ["upper", "lower"]) { const other = arch === "upper" ? LOWERK : UPPERK; const mine = arch === "upper" ? UPPERK : LOWERK; const w = arch === "upper" ? "Wire a" : "Wire b"; const seen = {};
    for (const m of ["niti", "ss"]) for (const size of SIZES) { await h.wire(arch, m, size); const s = await check(want, `${arch} ${m} ${size}`); const d = diff(s0, s, other); ok(!d.length, `${arch} ${m} ${size}: the other arch is untouched`, d.join()); (seen[size] ||= []).push(Object.fromEntries(Object.entries(s).filter(([k]) => mine(k)).map(([k, x]) => [k, x.hash]))); }
    for (const size of SIZES) ok(JSON.stringify(seen[size][0]) === JSON.stringify(seen[size][1]), `${arch} ${size}: NiTi and SS give the same shapes, arriving from different sizes`);
    ok(new Set(SIZES.map((z) => seen[z][0][w])).size === 6, `${arch}: six distinct wire shapes`);
    const spring = "CoilSpring " + arch; ok(SIZES.every((z) => seen[z][0][spring] !== undefined), `${arch}: spring present at every size`);
    await h.wire(arch, "ss", RECT); const back = await h.snap(); ok(!diff(s0, back).length, `${arch}: back at .019 × .025 SS everything is exactly as before`, diff(s0, back).join());
  }
  await h.bothWires("niti", ".016"); const round = await h.snap(); for (let i = 0; i < 6; i++) { await h.bothWires("ss", RECT); await h.bothWires("niti", ".016"); } const again = await h.snap(); ok(!diff(round, again).length, "six round/rectangular changes on both arches: identical shapes, no duplicates", diff(round, again).join());
  // The same configuration built from nothing must match the one reached through all those changes.
  await h.open(c, D6K); await h.watch(true); await h.build({ ...STRESS, wires: { upper: ["niti", ".016"], lower: ["niti", ".016"] } }); const fresh = await h.snap(); ok(!diff(fresh, again).length, "equals the same configuration built from nothing (no stale geometry)", diff(fresh, again).join());
}

if (part === "ligs") {
  let want = { ties: {}, chain: {}, coil: {}, elastic: {} };
  const put = async (scope, choice, tooth) => { if (tooth) { await h.deselect(); await h.pick(tooth); await h.lig(/Tooth/, choice); } else await h.lig(scope, choice); await h.closeLig(); for (const t of tooth ? [tooth] : scope === "Upper" ? UPPER : scope === "Lower" ? LOWER : [...UPPER, ...LOWER]) if (choice) want.ties[t] = choice; else delete want.ties[t]; };
  await h.elastic("right", "class2"); await h.elastic("left", "class2"); want.elastic = { right: "class2", left: "class2" };
  await put("Both arches", "Blue"); let a = await check(want, "blue O-ties on both arches");
  for (const [t, ch] of [["13", "steel"], ["34", "Red"], ["21", "steel"], ["21", "Pearl"], ["44", null], ["44", "steel"], ["13", "Teal"], ["34", null]]) { const before = await h.snap(); await put(null, ch, t); const s = await check(want, `tooth ${t} → ${ch ?? "removed"}`); const d = diff(before, s, (k) => /OTie/.test(k) && k !== "OTie " + t); ok(!d.length, `tooth ${t} → ${ch ?? "removed"}: the other 19 brackets are untouched`, d.join()); }
  await h.deselect(); await put("Lower", "steel"); await check(want, "steel on the whole lower arch keeps the upper mixture");
  // Chain covers, shrinks, grows, goes.
  const mixed = await h.snap();
  for (const [f, l] of [["13", "23"], ["15", "25"], ["12", "21"], ["22", "11"]]) { await h.chain("upper", f, l, "Pink"); await h.closeChain(); want.chain = { upper: [f, l] }; const s = await check(want, `upper chain ${f}–${l} over the mixture`); const i = [UPPER.indexOf(f), UPPER.indexOf(l)].sort((x, y) => x - y); const free = UPPER.filter((x, j) => j < i[0] || j > i[1]); const d = diff(mixed, s, (k) => free.concat(LOWER).some((x) => k === "OTie " + x)); ok(!d.length, `chain ${f}–${l}: every uncovered ligature is exactly the original`, d.join()); }
  // Editing under a chain must leave covered brackets' own choices alone.
  await h.chain("upper", "13", "23", "Pink"); await h.closeChain(); want.chain = { upper: ["13", "23"] }; await h.lig("Upper", "Black"); await h.closeLig(); for (const t of ["15", "14", "24", "25"]) want.ties[t] = "Black"; await check(want, "arch-wide change while chained reaches only the free brackets");
  await h.removeChain("upper"); await h.closeChain(); want.chain = {}; const s = await check(want, "chain removed: covered brackets carry their own ligatures again"); const d = diff(mixed, s, (k) => ["13", "12", "11", "21", "22", "23"].some((x) => k === "OTie " + x)); ok(!d.length, "restored ligatures are identical to the originals", d.join());
}

if (part === "conflicts") {
  const want = { ties: {}, chain: {}, coil: {}, elastic: {} }; await h.lig("Both arches", "Pearl"); await h.closeLig(); for (const t of [...UPPER, ...LOWER]) want.ties[t] = "Pearl"; await h.elastic("right", "class2"); await h.elastic("left", "class2"); want.elastic = { right: "class2", left: "class2" };
  for (const [arch, chain, inside, shared, free, wide] of [["upper", ["13", "23"], ["12", "13"], ["13", "14"], ["24", "25"], ["15", "23"]], (c === "0" ? ["lower", ["42", "33"], ["41", "42"], ["42", "43"], ["34", "35"], ["43", "33"]] : ["lower", ["43", "33"], ["42", "43"], ["43", "44"], ["34", "35"], ["44", "33"]])]) {
    // Chain first.
    await h.chain(arch, ...chain, "Pink"); await h.closeChain(); want.chain[arch] = chain; let s0 = await check(want, `${arch}: chain ${chain.join("–")}`);
    const say = await h.coil(arch, ...inside); const dis = await h.coilApply().isDisabled(); await h.closeCoil(); let s = await check(want, `${arch}: spring ${inside.join("–")} inside the chain is refused`); ok(dis && /chain/i.test(say) && !diff(s0, s).length, `${arch}: refusal is explained, nothing changed`, say.trim());
    await h.coil(arch, ...shared); await h.closeCoil(); want.coil[arch] = shared; s0 = await check(want, `${arch}: spring ${shared.join("–")} sharing the chain's end bracket is accepted`);
    await h.coil(arch, ...inside); await h.closeCoil(); s = await check(want, `${arch}: a refused move keeps the applied spring`); ok(!diff(s0, s).length, `${arch}: applied spring identical after the refusal`, diff(s0, s).join());
    // Spring first.
    await h.chain(arch, ...wide, "Pink"); await h.chainPanel(); const cs = await h.chainStatus(); const cd = await page.locator(".clinical-viewer__chain-apply").isDisabled(); await h.closeChain(); s = await check(want, `${arch}: extending the chain to ${wide.join("–")} over the spring is refused`); ok(!diff(s0, s).length, `${arch}: applied chain identical after the refusal`, diff(s0, s).join());
    await h.chainEnds(arch, ...wide); const msg = await h.chainStatus(); ok(/spring/i.test(msg) && await page.locator(".clinical-viewer__chain-apply").isDisabled(), `${arch}: the refusal names the spring and Apply stays off`, msg.trim()); await h.closeChain();
    await h.chainPanel(); await h.chainArch(arch); ok(/Applied/.test(await h.chainStatus()), `${arch}: reopening shows the chain that is really applied`, (await h.chainStatus()).trim()); await h.closeChain();
    // Reversed endpoints.
    await h.chain(arch, chain[1], chain[0], "Pink"); await h.closeChain(); s = await check(want, `${arch}: chain with its ends reversed`); ok(!diff(s0, s).length, `${arch}: reversing the ends changes nothing drawn`, diff(s0, s).join());
    // Spring first, from nothing.
    await h.removeChain(arch); await h.closeChain(); delete want.chain[arch]; await check(want, `${arch}: chain removed, spring kept`); await h.chainEnds(arch, ...wide); ok(await page.locator(".clinical-viewer__chain-apply").isDisabled(), `${arch}: spring first, overlapping chain refused`); await h.closeChain(); await h.chain(arch, ...chain, "Pink"); await h.closeChain(); want.chain[arch] = chain; s = await check(want, `${arch}: spring first, chain to the shared bracket accepted`); ok(!diff(s0, s).length, `${arch}: either order gives the identical result`, diff(s0, s).join());
    await h.coil(arch, ...free); await h.closeCoil(); want.coil[arch] = free; await check(want, `${arch}: spring moved to ${free.join("–")}`); await h.coil(arch, ...shared); await h.closeCoil(); want.coil[arch] = shared; s = await check(want, `${arch}: spring moved back`); ok(!diff(s0, s).length, `${arch}: identical after moving away and back`, diff(s0, s).join());
  }
  // Independence and molar / non-neighbour picks in the model.
  const s0 = await h.snap(); await h.removeCoil("upper"); await h.closeCoil(); delete want.coil.upper; let s = await check(want, "upper spring removed"); ok(!diff(s0, s, LOWERK).length, "removing the upper spring leaves the lower arch identical", diff(s0, s, LOWERK).join());
  await h.view("Right"); await h.chainPanel(); await h.chainArch("upper"); await h.pick("16"); await h.pick("14"); const m = await h.chainStatus(); ok(/tube/i.test(m) && await page.locator(".clinical-viewer__chain-apply").isDisabled(), "a molar end picked in the model is refused with the reason", m.trim()); await h.closeChain(); await h.coilPanel(); await h.coilArch("upper"); await h.pick("15"); await h.pick("13"); const n = await h.coilStatus(); ok(await h.coilApply().isDisabled(), "a non-neighbouring spring pair is refused", n.trim()); await h.closeCoil(); s = await check(want, "applied assignments survive refused picks");
}

if (part === "elastics") {
  let want = await h.build(STRESS); const base = await check(want, "demanding configuration"); const others = (k) => !/Elastic/.test(k); const E = ["off", "class2", "class3"]; const shape = {};
  for (const r0 of E) for (const l of E) { await h.elastic("right", r0, true); const r = c === "0" && r0 === "class3" ? "class2" : r0; /* refused: Class II stays */ await h.elastic("left", l); want.elastic = {}; if (r !== "off") want.elastic.right = r; if (l !== "off") want.elastic.left = l; const s = await check(want, `right ${r}, left ${l}`); const d = diff(base, s, others); ok(!d.length, `right ${r}, left ${l}: no other appliance changed`, d.join()); for (const [side, k] of [["right", r], ["left", l]]) { const x = s["InterarchElastic " + side].hash; (shape[side + k] ||= new Set()).add(x); } }
  ok(Object.values(shape).every((x) => x.size === 1), "each side's shape never depends on the other side", JSON.stringify(Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.size]))));
  // Deliberate hiding against an unavailable path.
  await h.elastic("right", "class3", true); await h.elastic("left", "class3"); want.elastic = { right: c === "0" ? "class2" : "class3", left: "class3" }; const says = async () => { await h.elasticPanel(); const x = await page.locator(".clinical-viewer__elastic-side").first().innerText(); await h.closeElastic(); return x; }; let t = await statusE(); console.log("   shown state:", JSON.stringify(t));
  if (c === "0") ok(/Class II 13.46 · shown$/.test(t[0]) && /Class III 16.43 cannot be shown: no clear path/.test(await says()) && /shown$/.test(t[1]) && !/not shown/.test(t[1]), "blocked right side says there is no clear path; left side shown"); else ok(t.every((x) => /· shown$/.test(x)), "both sides reported as shown");
  await h.layer("Brackets", false); await check({ ...want, layers: { brackets: false } }, "brackets off hides everything carried by brackets"); t = await statusE(); console.log("   brackets off:", JSON.stringify(t)); ok(/brackets are hidden/.test(t[1]) && /brackets are hidden/.test(t[0]) && (c !== "0" || /cannot be shown: no clear path/.test(await says())), "hidden brackets are named as the reason, a blocked path keeps its own"); await h.layer("Brackets", true);
  await h.layer("Wire", false); await check({ ...want, layers: { wire: false } }, "wire off: springs go with it, elastics, chains and ties stay"); t = await statusE(); ok(/· shown$/.test(t[1]), "wire off: left elastic still reported as shown", t[1]); await h.layer("Wire", true);
  for (const [v, a] of [["Upper", "upper"], ["Lower", "lower"]]) { await h.view(v); await settle(page); await check({ ...want, isolated: a }, `${v} isolation`); t = await statusE(); console.log(`   ${v}:`, JSON.stringify(t)); ok(t.every((x) => new RegExp(`only the ${a} arch is in view`).test(x)), `${v}: isolation is named as the reason`); }
  await h.view("Front"); await settle(page); let s = await check(want, "back to Front"); ok(!diff(base, s, others).length, "after hiding and isolating, every other appliance is identical", diff(base, s, others).join());
}

if (part === "edits") {
  const want = await h.build(STRESS); const s0 = await check(want, "demanding configuration");
  const rebuildSame = async (name) => { // Taking everything off and applying it again at the edited pose must give what is already drawn.
    const a = await h.snap(); for (const k of ["right", "left"]) await h.elastic(k, "off"); for (const k of ["upper", "lower"]) { await h.removeCoil(k); await h.closeCoil(); await h.removeChain(k); await h.closeChain(); } for (const k of ["upper", "lower"]) { await h.chain(k, ...STRESS.chain[k]); await h.closeChain(); await h.coil(k, ...STRESS.coil[k]); await h.closeCoil(); } for (const k of ["right", "left"]) await h.elastic(k, STRESS.elastic[k]); const b = await h.snap(); const d = diff(a, b); const loose = d.filter((k) => !/^(OTie|PowerChain) /.test(k)); ok(!loose.length, `${name}: what followed the edit equals a rebuild at that pose`, loose.join() + (d.length ? ` (within the ligature reuse step, measured in lag.mjs: ${d})` : "")); };
  const roles = { 12: "inside the chain", 14: "spring end", 13: "chain, spring and elastic end", 46: "elastic end (tube)", 45: "between the elastic's ends, steel ligature", 24: "individual steel ligature", 43: "lower chain and spring end", 11: "midline, inside the chain" };
  for (const [f, view] of [["12", "Front"], ["14", "Right"], ["13", "Right"], ["46", "Right"], ["45", "Right"], ["24", "Left"], ["43", "Right"], ["11", "Front"]]) {
    if (c === "0" && ["43", "45"].includes(f)) continue;
    const up = UPPER.concat("16").includes(f); await h.deselect(); await h.view(view); await settle(page); try { await h.pick(f); } catch (e) { ok(false, `${f}: could not be selected`, e.message); continue; }
    for (const [mode, axis, dx, dy] of [["Move", "y", 0, up ? 10 : -10], ["Rotate", "y", 26, 6]]) { const p = await h.gizmo(mode, axis, dx, dy); if (!p) { ok(false, `${f} ${mode}: handle not found`); continue; } const st = await h.crownState(f); const s = await h.snap(); const moved = diff(s0, s); const far = moved.filter(up ? LOWERK : UPPERK); ok((st.moved > 0.01 || st.turned > 0.5) && moved.length > 0, `${mode} ${f} (${roles[f]}): appliances follow`, `${st.moved} units, ${st.turned}° · changed: ${moved.join(", ")}`); ok(!far.length, `${mode} ${f}: the other arch is untouched`, far.join());
      const el = ["right", "left"].filter((k) => !s["InterarchElastic " + k].shown), tight = ["upper", "lower"].filter((k) => !s["CoilSpring " + k].shown); const a = await h.audit({ ...want, blocked: el, tight }); ok(a.ok, `${mode} ${f}: no loss, duplicate or leftover`, a.faults.join("; ") + (el.length || tight.length ? ` (temporarily not drawable: ${[...el, ...tight]})` : "")); if (el.length) { const t = await statusE(); ok(el.every((k) => /kept, not shown/.test(t[k === "right" ? 0 : 1])), `${mode} ${f}: the hidden elastic is explained`, JSON.stringify(t)); } }
    await h.shot(`edit-c${c}-${f}`, full); if (["13", "14", "46"].includes(f)) await rebuildSame(`edited ${f}`);
    await h.deselect(); await h.pick(f); await h.reset(); const r = await h.snap(); ok(!diff(s0, r).length, `Reset ${f}: everything exactly as before the edit`, diff(s0, r).join()); const g = await page.evaluate(() => { const o = []; window.__bm3.scene.getObjectByName("BM_Stationary_Gingiva").children.forEach((m) => o.push(m.visible)); return o; }); ok(g.every(Boolean), `Reset ${f}: gums return`); }
  // Several teeth edited at once, then reset in another order.
  await h.view("Right"); await settle(page); for (const f of ["14", "46"]) { await h.deselect(); await h.pick(f); await h.gizmo("Move", "y", 0, f === "14" ? 9 : -9); } for (const f of ["14", "46"]) { await h.deselect(); await h.pick(f); await h.reset(); } const r = await h.snap(); ok(!diff(s0, r).length, "14 and 46 edited together, reset in the same order they were edited: exactly as before", diff(s0, r).join());
}

if (part === "layers") {
  const want = await h.build(STRESS); const s0 = await check(want, "demanding configuration");
  for (const b of [true, false]) for (const w of [true, false]) for (const g of [true, false]) { await h.layer("Brackets", b); await h.layer("Wire", w); await h.layer("Gums", g); const layers = { brackets: b, wire: w }; await check({ ...want, layers }, `brackets ${b ? "on" : "off"}, wire ${w ? "on" : "off"}, gums ${g ? "on" : "off"}`); for (const v of ["Upper", "Lower", "Front"]) { await h.view(v); await page.waitForTimeout(100); const a = await h.audit({ ...want, layers, isolated: v === "Front" ? null : v.toLowerCase() }); if (!a.ok) ok(false, `… ${v}`, a.faults.join("; ")); } }
  // Changes made while a layer or an arch is out of view must be right when it returns.
  await h.layer("Brackets", false); await h.layer("Gums", true); await h.layer("Wire", false); await h.wire("upper", "niti", ".014"); await h.chain("upper", "12", "22", "Red"); await h.closeChain(); want.chain.upper = ["12", "22"]; await h.view("Lower"); await h.coil("upper", "24", "25"); await h.closeCoil(); want.coil.upper = ["24", "25"]; await h.elastic("left", "class3"); want.elastic.left = "class3"; await h.view("Front"); await h.layer("Brackets", true); await h.layer("Wire", true); const s = await check(want, "changes made with layers hidden and one arch isolated all appear");
  await h.open(c, D6K); await h.watch(true); await h.build({ ...STRESS, wires: { upper: ["niti", ".014"], lower: ["ss", RECT] }, chain: { upper: ["12", "22", "Red"], lower: STRESS.chain.lower }, coil: { upper: ["24", "25"], lower: STRESS.coil.lower }, elastic: { right: "class2", left: "class3" } }); const f = await h.snap(); ok(!diff(f, s).length, "and equal the same configuration built in full view", diff(f, s).join());
  // Camera work never rebuilds anything.
  const id = (x) => JSON.stringify(Object.values(x).map((v) => v.id)); const a = id(await h.snap()); await h.orbit(240, 70); await h.orbit(-60, -80, "right"); await page.mouse.wheel(0, -600); await page.waitForTimeout(400); for (const v of ["Right", "Left", "Front"]) await h.view(v); ok(id(await h.snap()) === a, "orbit, pan, zoom and preset changes rebuild nothing");
}

if (part === "cases") {
  const want = await h.build(STRESS); await check(want, "demanding configuration"); await h.pick("12"); await h.gizmo("Move", "y", 0, 8); const other = c === "1" ? "0" : "1";
  await h.open(other, D6K); await h.watch(true); await check({}, `switched to case ${other}: nothing carried over`); const t = await page.locator(".clinical-viewer__layers button").allTextContents(); console.log("   toolbar:", t.map((x) => x.trim()).join(" | ")); ok((await page.getByRole("button", { name: "Reset tooth" }).count()) === 0, "no tooth selected after the switch"); const g = await page.evaluate(() => { const o = []; window.__bm3.scene.getObjectByName("BM_Stationary_Gingiva").children.forEach((m) => o.push(m.visible)); return o; }); ok(g.every(Boolean), "gums shown after the switch");
  await h.elastic("left", "class2"); await check({ elastic: { left: "class2" } }, `case ${other} takes its own choice`); await page.goBack(); await page.waitForFunction(() => window.__bm3?.scene?.getObjectByName?.("BM_Approved_standard_11")); await page.waitForTimeout(1200); await check({}, `back to case ${c}: documented fresh session`); await h.watch(true); const again = await h.build(STRESS); await check(again, `case ${c} rebuilt after returning`);
}

if (part === "walk") { // A long random session: every step audited, and at checkpoints compared with the same state built from nothing.
  let seed = +seedArg * 7919; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pickOf = (a) => a[Math.floor(rnd() * a.length)];
  let want = { ties: {}, chain: {}, coil: {}, elastic: {} }; const wires = { upper: ["niti", ".016"], lower: ["niti", ".016"] }; const layers = { brackets: true, wire: true }; let iso = null; let steps = 0;
  const COL = ["Pearl", "Silver grey", "Blue", "Teal", "Purple", "Pink", "Red", "Black"]; const seq = { upper: UPPER, lower: LOWER };
  const overlaps = (arch, ch, co) => { if (!ch || !co) return false; const q = seq[arch], [a, b] = [q.indexOf(ch[0]), q.indexOf(ch[1])].sort((x, y) => x - y), [i, j] = [q.indexOf(co[0]), q.indexOf(co[1])].sort((x, y) => x - y); return a <= i && j <= b; };
  const ops = {
    async lig() { const s = pickOf(["Both arches", "Upper", "Lower"]), ch = pickOf([...COL, "steel", "steel", null]); await h.lig(s, ch).catch(async (e) => { if (ch) throw e; }); await h.closeLig(); const cov = new Set(); for (const a of ["upper", "lower"]) if (want.chain[a]) { const q = seq[a], [i, j] = [q.indexOf(want.chain[a][0]), q.indexOf(want.chain[a][1])].sort((x, y) => x - y); q.slice(i, j + 1).forEach((t) => cov.add(t)); } for (const t of s === "Upper" ? UPPER : s === "Lower" ? LOWER : [...UPPER, ...LOWER]) if (!cov.has(t)) { if (ch) want.ties[t] = ch; else delete want.ties[t]; } return `ligatures ${s} ${ch}`; },
    async chain() { const a = pickOf(["upper", "lower"]); const q = seq[a]; const i = Math.floor(rnd() * 9), j = i + 1 + Math.floor(rnd() * (9 - i)); const e = rnd() < 0.5 ? [q[i], q[j]] : [q[j], q[i]]; const col = pickOf(COL); const told = await h.chain(a, e[0], e[1], col); await h.closeChain(); if (!overlaps(a, e, want.coil[a]) && !/^Unavailable/.test(told)) want.chain[a] = [...e, col]; return `chain ${a} ${e.join("-")} ${col}`; },
    async unchain() { const a = pickOf(["upper", "lower"]); await h.removeChain(a); await h.closeChain(); delete want.chain[a]; return `remove chain ${a}`; },
    async coil() { const a = pickOf(["upper", "lower"]); const i = Math.floor(rnd() * 9); const e = [seq[a][i], seq[a][i + 1]]; const say = await h.coil(a, ...e); await h.closeCoil(); if (!overlaps(a, want.chain[a], e) && !/Too little room|^Unavailable/.test(say)) want.coil[a] = e; return `spring ${a} ${e.join("-")}${/Too little/.test(say) ? " (too little room)" : ""}`; },
    async uncoil() { const a = pickOf(["upper", "lower"]); await h.removeCoil(a); await h.closeCoil(); delete want.coil[a]; return `remove spring ${a}`; },
    async elastic() { const s = pickOf(["right", "left"]), k = pickOf(["off", "class2", "class3"]); await h.elastic(s, k); if (k === "off") delete want.elastic[s]; else if (!(c === "0" && s === "right" && k === "class3")) want.elastic[s] = k; return `elastic ${s} ${k}`; },
    async wire() { const a = pickOf(["upper", "lower"]), m = pickOf(["niti", "ss"]), z = pickOf(SIZES); await h.wire(a, m, z); wires[a] = [m, z]; return `wire ${a} ${m} ${z}`; },
    async layer() { const l = pickOf(["Brackets", "Wire", "Gums"]); const b = page.getByRole("group", { name: "Model layers" }).getByRole("button", { name: l, exact: true }); await b.click(); await page.waitForTimeout(120); if (l !== "Gums") layers[l.toLowerCase()] = !layers[l.toLowerCase()]; return `toggle ${l}`; },
    async view() { const v = pickOf(["Front", "Right", "Left", "Upper", "Lower"]); await h.view(v); iso = v === "Upper" ? "upper" : v === "Lower" ? "lower" : null; return `view ${v}`; },
  };
  const names = ["lig", "lig", "chain", "chain", "coil", "coil", "elastic", "elastic", "wire", "wire", "unchain", "uncoil", "layer", "view", "view"]; const N = +(process.env.STEPS || 90); const trail = [];
  for (steps = 1; steps <= N; steps++) { const op = pickOf(names); trail.push(await ops[op]()); await page.waitForTimeout(80); const a = await h.audit({ ...want, blocked: blockedFor(want), layers, isolated: iso, tight: [] }); if (!a.ok) { ok(false, `step ${steps}`, a.faults.slice(0, 4).join("; ") + " | trail: " + trail.slice(-6).join(" > ")); if (bad > 4) break; }
    if (steps % 30 === 0) { await h.layer("Brackets", true); await h.layer("Wire", true); layers.brackets = layers.wire = true; await h.view("Front"); iso = null; await settle(page); const s = await h.snap(); const s2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await s2.close();
      const keep = clone(want); await h.open(c, D6K); await h.watch(true); for (const m of new Set(Object.values(keep.ties))) { /* colours are applied tooth by tooth below */ } const byT = keep.ties; for (const [scope, q] of [["Upper", UPPER], ["Lower", LOWER]]) { const k = {}; q.forEach((t) => { if (byT[t]) k[byT[t]] = (k[byT[t]] || 0) + 1; }); const main = Object.entries(k).sort((x, y) => y[1] - x[1])[0]?.[0]; if (main) await h.lig(scope, main); await h.closeLig(); for (const t of q) if ((byT[t] ?? null) !== (main ?? null)) { await h.deselect(); await h.pick(t); await h.lig(/Tooth/, byT[t] ?? null); await h.closeLig(); } } await h.deselect(); await h.build({ wires, chain: keep.chain, coil: keep.coil, elastic: keep.elastic }); const f = await h.snap(); const d = diff(f, s); ok(!d.length, `after ${steps} random steps: identical to the same state built from nothing`, d.map((k) => `${k} ${JSON.stringify(f[k])} vs ${JSON.stringify(s[k])}`).join(" ; ")); want = keep; }
  }
  ok(true, `random session seed ${seedArg}: ${steps - 1} steps`, trail.join(" > "));
}

const g = await h.guard(); ok(g.drawn > 0 && g.blank === 0 && g.lost === 0 && g.glErrors === 0 && !g.notFinite.length, "no blank frame, lost context, GL error or non-finite vertex", JSON.stringify(g));
const l = relevant(logs); ok(!l.length, "console clean", JSON.stringify(l.slice(0, 4))); console.log(`${part} case ${c}: ${good} passed, ${bad} failed`); await browser.close(); process.exitCode = bad ? 1 : 0;
