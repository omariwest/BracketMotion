// V1-04 final public interface corrections: ../../checks/site.mjs with the corrected words, film, footer, reading
// pages and install eligibility, in the installed Chrome. Synthetic accounts only: every
// request to the shared Supabase project is answered here and any other host but the fonts is refused.
// Installation is emulated here (synthetic browser events and display modes). real-install.mjs does it for real.
//
//   node site.mjs <base url> <public|gated|dev> [part,part] [evidence folder]
import { chromium } from "playwright-core";
import fs from "node:fs";

const [base, build = "dev", only, shots] = process.argv.slice(2);
const HOST = "hlvkbqpesiqjxbastxux.supabase.co", STORE = "sb-hlvkbqpesiqjxbastxux-auth-token";
const UA = {
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
  opera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 OPR/120.0",
  androidDesktop: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  chromebook: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "clinician@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: { full_name: "Test Clinician" }, created_at: "2026-01-01T00:00:00Z" };
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, exp: 4102444800, role: "authenticated" })}.c2ln`;
const LINK = `#access_token=${TOKEN}&expires_at=4102444800&expires_in=3600&refresh_token=REFRESHSECRET&token_type=bearer&type=signup`;
const EXPIRED = "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";

const results = [];
const browser = await chromium.launch({ channel: "chrome" });

// mode is what the browser says about its window; it can change while the page is open.
const windowMode = (mode) => {
  const real = window.matchMedia.bind(window), kept = [];
  window.__mode = mode;
  window.matchMedia = (query) => {
    const asked = /display-mode:\s*([\w-]+)/.exec(query)?.[1];
    if (!asked) return real(query);
    const list = new EventTarget();
    Object.defineProperties(list, { matches: { get: () => window.__mode === asked }, media: { value: query } });
    kept.push(list);
    return list;
  };
  window.__setMode = (next) => { window.__mode = next; kept.forEach((l) => l.dispatchEvent(new Event("change"))); };
};
const offerPrompt = (outcome) => {
  const e = new Event("beforeinstallprompt", { cancelable: true });
  window.__prompts ??= 0;
  Object.assign(e, { prompt: async () => { window.__prompts++; }, userChoice: Promise.resolve({ outcome, platform: "web" }) });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

async function open(path, { mode = "browser", init, initArg, auth = "ok", block = [], ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block", ...options });
  const page = await context.newPage(), asked = [], said = [], errors = [];
  page.setDefaultTimeout(12000);
  page.on("console", (m) => said.push(m.text())); page.on("pageerror", (e) => errors.push(String(e)));
  await context.addInitScript(windowMode, mode);
  // Current Chrome has navigator.install, which opens a real browser dialog. Browsers without it are the default here.
  await context.addInitScript(() => { delete Navigator.prototype.install; });
  if (init) await context.addInitScript(init, initArg);
  await context.route(/.*/, async (route) => {
    const q = route.request(), u = new URL(q.url());
    asked.push({ url: q.url(), type: q.resourceType(), referer: q.headers().referer ?? "" });
    if (["localhost", "127.0.0.1"].includes(u.hostname)) return block.some((r) => r.test(u.pathname)) ? route.abort() : route.continue();
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return route.continue();
    if (u.hostname !== HOST) return route.abort();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" };
    if (q.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (u.pathname === "/auth/v1/user") return auth === "down" ? route.abort() : auth === "ok" ? route.fulfill({ status: 200, headers, body: JSON.stringify(USER) }) : route.fulfill({ status: 403, headers, body: JSON.stringify({ code: "bad_jwt", msg: "invalid JWT" }) });
    return route.fulfill({ status: u.pathname.startsWith("/storage") ? 404 : 200, headers, body: "[]" });
  });
  await page.goto(base + path); await page.waitForSelector("main");
  return { page, context, asked, said, errors, install: page.getByRole("button", { name: /Install BracketMotion|How to open|Preparing|Installing/ }).first(), films: () => asked.filter((a) => /film\/.*\.mp4/.test(a.url)) };
}
const workspace = (page) => page.locator(".clinical-app").count();

const parts = {
  async tab(ok) {
    for (const path of ["/app", "/app/", "/app?case=1#x"]) {
      const s = await open(path);
      ok(await workspace(s.page) === 0, `${path} in a tab does not mount the workspace`);
      ok(await s.page.getByRole("heading", { name: "BracketMotion opens in its own window." }).isVisible(), `${path} explains itself`);
      ok(await s.install.isVisible(), `${path} offers the install`);
      ok(!s.asked.some((a) => /ClinicalViewer|PhotoMatch|CephAnalysis|\.glb|\.wasm|rest\/v1/.test(a.url)), `${path} loads nothing clinical`);
      if (path === "/app") {
        await s.page.evaluate(offerPrompt, "accepted"); await s.page.evaluate(() => window.dispatchEvent(new Event("appinstalled"))); await s.page.waitForTimeout(400);
        ok(await workspace(s.page) === 0, "an install event does not unlock the tab");
        ok(/How to open/.test(await s.install.innerText()), "after it, the button says how to open the app");
        await s.install.click(); ok(await s.page.getByRole("dialog", { name: "BracketMotion is installed" }).isVisible(), "and does so");
        await s.page.evaluate(() => window.__setMode("fullscreen")); await s.page.waitForTimeout(100);
        ok(await workspace(s.page) === 0, "nor does full screen");
        ok(!s.errors.length, "no page errors", s.errors[0]);
      }
      await s.context.close();
    }
    const f = await open("/app", { mode: "fullscreen" }); ok(await workspace(f.page) === 0, "a full-screen tab, reloaded, is still a tab"); await f.context.close();
  },
  async standalone(ok) {
    const s = await open("/app", { mode: "standalone" });
    ok(await workspace(s.page) === 1, "the app's window opens the workspace");
    await s.page.getByPlaceholder("Patient name or case ID").fill("Demo patient A");
    for (const m of ["fullscreen", "browser"]) { await s.page.evaluate((x) => window.__setMode(x), m); await s.page.waitForTimeout(120); ok(await s.page.getByPlaceholder("Patient name or case ID").inputValue() === "Demo patient A", `work survives a change to ${m}`); }
    await s.context.close();
    const h = await open("/", { mode: "standalone" }); await h.page.waitForURL("**/app"); ok(await workspace(h.page) === 1, "the public page in the app's window goes to the workspace"); await h.context.close();
    const t = await open("/app"); await t.page.evaluate(() => window.__setMode("standalone")); await t.page.waitForSelector(".clinical-app"); ok(true, "a tab the browser moves into an app window opens it"); await t.context.close();
    const r = await open("/app", { mode: "standalone" });
    await r.context.addInitScript(() => window.__setMode("fullscreen")); await r.page.reload(); await r.page.waitForSelector("main");
    ok(await workspace(r.page) === 1, "the app's own window reloads in full screen"); await r.context.close();
    const l = await open("/privacy", { mode: "standalone" }); ok(await l.page.getByRole("heading", { name: "Privacy Policy" }).isVisible(), "information pages stay readable in the app"); await l.context.close();
  },
  async install(ok) {
    const s = await open("/"), dialog = s.page.getByRole("dialog");
    ok(await s.page.evaluate(offerPrompt, "dismissed"), "the browser's own banner is held back");
    await s.install.click(); await s.page.waitForTimeout(200);
    ok(await s.page.evaluate(() => window.__prompts) === 1 && await dialog.count() === 0, "one press opens the browser's prompt");
    ok(await s.install.innerText() === "Install BracketMotion", "dismissed: the button is simply there again");
    await s.page.evaluate(offerPrompt, "accepted"); await s.install.click(); await s.page.waitForTimeout(150); await s.page.evaluate(() => window.dispatchEvent(new Event("appinstalled"))); await s.page.waitForTimeout(150);
    ok(await s.page.getByRole("status").first().innerText() === "BracketMotion is installed.", "accepted: said once the browser confirms it");
    ok((await s.page.evaluate(() => location.pathname)) === "/", "and no pretended launch");
    await s.page.evaluate(offerPrompt, "accepted"); await s.page.waitForTimeout(100); ok(await s.install.innerText() === "Install BracketMotion", "uninstalled later: offered again"); await s.context.close();

    const late = await open("/"); await late.install.click(); ok(/Preparing/.test(await late.install.innerText()), "pressed early: preparing"); await late.page.evaluate(offerPrompt, "accepted"); await late.page.waitForTimeout(350); ok(await late.page.evaluate(() => window.__prompts) === 1, "then the prompt, from the same press"); await late.context.close();

    for (const [name, userAgent, words, extra = {}] of [["Chrome, Windows", undefined, /Install page as app[\s\S]*Start menu/], ["Edge, Windows", UA.edge, /Apps[\s\S]*Start menu/], ["Chrome, macOS", UA.macChrome, /Install page as app[\s\S]*Launchpad/], ["Safari, macOS", UA.safari, /Add to Dock/], ["Firefox", UA.firefox, /cannot install[\s\S]*Chrome or Edge/], ["Android", UA.android, /Windows or Mac computer/, { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }]]) {
      const g = await open("/", { ...(userAgent && { userAgent }), ...extra }); await g.install.click();
      const box = g.page.getByRole("dialog", { name: "Install BracketMotion" }); await box.waitFor();
      ok(words.test(await box.innerText()), `no prompt in ${name}: useful steps`, (await box.innerText()).replace(/\s+/g, " "));
      if (shots) await g.page.screenshot({ path: `${shots}/steps-${name.replace(/\W+/g, "-")}.png` });
      await g.page.keyboard.press("Escape"); await g.page.waitForTimeout(120);
      ok(await box.count() === 0 && await g.install.evaluate((e) => e === document.activeElement), `${name}: Escape closes, focus returns`); await g.context.close();
    }
    for (const [what, wait, check] of [["ok", null, (t) => /How to open/.test(t)], ["AbortError", null, (t, d) => t === "Install BracketMotion" && !d], ["NotAllowedError", null, (t, d) => t === "Install BracketMotion" && d]]) {
      const w = await open("/", { init: (k) => { navigator.install = async () => { if (k !== "ok") throw new DOMException("x", k); return {}; }; }, initArg: what });
      await w.install.click(); await w.page.waitForTimeout(250); ok(check(await w.install.innerText(), await w.page.getByRole("dialog").count()), `newer install interface: ${what}`); await w.context.close();
    }
  },
  // What a browser offers does not decide whether BracketMotion can be used there. Every device is given an install
  // event, then the newer interface, then neither, from the page, from /app and with the guide already open.
  async eligible(ok) {
    const phone = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }, tablet = { hasTouch: true, viewport: { width: 820, height: 1180 } };
    const newer = () => { window.__newer = 0; navigator.install = async () => { window.__newer++; return {}; }; };
    const count = (p) => p.evaluate(() => (window.__prompts ?? 0) + (window.__newer ?? 0));
    const touch5 = () => Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 });
    const COMPUTER = /Windows or Mac computer[\s\S]*Chrome or Edge/, OTHER = /cannot install[\s\S]*Chrome or Edge/;
    await Promise.all([["Android phone", UA.android, phone, COMPUTER], ["iPhone", UA.iphone, phone, COMPUTER], ["iPad, calling itself a Mac", UA.safari, tablet, COMPUTER, touch5], ["Android tablet, desktop site", UA.androidDesktop, tablet, COMPUTER], ["Chromebook", UA.chromebook, {}, COMPUTER], ["Firefox, Windows", UA.firefox, {}, OTHER], ["Opera, Windows", UA.opera, {}, OTHER]].map(async ([name, userAgent, extra, words, also]) => {
      for (const [offer, path] of [["event", "/"], ["event", "/app"], ["newer", "/"], ["both", "/"], ["none", "/"]]) {
        const what = `${name}, ${offer} at ${path}`, s = await open(path, { userAgent, ...extra, init: also }), box = s.page.getByRole("dialog", { name: "Install BracketMotion" });
        if (offer === "newer" || offer === "both") await s.page.evaluate(newer);
        const held = offer === "event" || offer === "both" ? await s.page.evaluate(offerPrompt, "accepted") : true;
        await s.page.evaluate(() => { window.__said = []; const at = {}; document.addEventListener("click", () => { at.press ??= performance.now(); }, true); new MutationObserver(() => { const b = [...document.querySelectorAll(".site-button")].map((e) => e.textContent).find((x) => /Preparing|Installing/.test(x)); if (b) window.__said.push(b); if (document.querySelector("dialog")) window.__took ??= performance.now() - at.press; }).observe(document.body, { subtree: true, childList: true, characterData: true }); }); await s.install.click(); await box.waitFor(); const [wait, said] = await s.page.evaluate(() => [Math.round(window.__took), window.__said.join()]);
        ok(held && await count(s.page) === 0, `${what}: no prompt is opened`, await count(s.page)); ok(words.test(await box.innerText()), `${what}: says where it can be installed`, (await box.innerText()).replace(/\s+/g, " ")); ok(!said && wait < 1500, `${what}: at once, with no "Preparing" on the way`, `${wait} ms ${said}`);
        if (offer !== "none") await s.page.evaluate(offerPrompt, "accepted"); await s.page.waitForTimeout(120);
        ok(await box.getByRole("button", { name: /Install/ }).count() === 0, `${what}: the guide has no second install action`);
        if (shots && offer === "both" && userAgent === UA.android) await s.page.screenshot({ path: `${shots}/eligible-android.png` });
        await s.page.keyboard.press("Escape"); await s.page.waitForTimeout(80); await s.install.click(); await s.page.waitForTimeout(80); ok(await count(s.page) === 0 && await box.isVisible(), `${what}: nor on a second press`); await s.context.close();
      }
    }));
    await Promise.all([["Chrome, Windows"], ["Edge, Windows", UA.edge], ["Chrome, macOS", UA.macChrome], ["Edge, macOS", UA.macChrome + " Edg/143.0.0.0"]].map(async ([name, userAgent]) => {
      for (const offer of ["event", "newer"]) for (const path of ["/", "/app"]) {
        const s = await open(path, userAgent && { userAgent }); if (offer === "newer") await s.page.evaluate(newer); else await s.page.evaluate(offerPrompt, "accepted");
        await s.install.click(); await s.page.waitForTimeout(250); ok(await count(s.page) === 1, `${name}, ${offer} at ${path}: one press, one prompt`, await count(s.page)); await s.context.close();
      }
      const g = await open("/", userAgent && { userAgent }); await g.install.click(); const box = g.page.getByRole("dialog", { name: "Install BracketMotion" }); await box.waitFor(); ok(await box.getByRole("button", { name: /Install/ }).count() === 0, `${name}: the guide has no dead install action`);
      await g.page.evaluate(offerPrompt, "accepted"); await box.getByRole("button", { name: "Install BracketMotion" }).click(); await g.page.waitForTimeout(150); ok(await count(g.page) === 1, `${name}: the guide offers the prompt once the browser has it`); await g.context.close();
    }));
  },
  async account(ok) {
    const clean = async (s, name) => {
      const seen = await s.page.evaluate(() => location.href + document.body.innerText + JSON.stringify(history.state));
      ok(!/access_token|REFRESHSECRET|error_code|error=/.test(seen) && !seen.includes(TOKEN), `${name}: nothing of the link stays in the address or the page`);
      ok(!s.said.join("\n").includes("REFRESHSECRET") && !s.said.join("\n").includes(TOKEN), `${name}: nor in the console`);
      ok(!s.asked.some((a) => a.type !== "document" && !a.url.includes(HOST) && (a.url + a.referer).includes("REFRESHSECRET")), `${name}: nor sent anywhere else`);
    };
    for (const [name, path, auth, title, stored] of [
      ["confirmed", "/app" + LINK, "ok", "Your account is confirmed.", true], ["confirmed, at the front page", "/" + LINK, "ok", "Your account is confirmed.", true],
      ["expired", "/app" + EXPIRED, "ok", "This link did not work.", false], ["expired, in the query", "/app?error=access_denied&error_description=x", "ok", "This link did not work.", false],
      ["refused token", "/app" + LINK, "bad", "This link did not work.", false], ["service unreachable", "/app" + LINK, "down", "The account service could not be reached.", false],
    ]) {
      const s = await open(path, { auth }); await s.page.getByRole("heading", { name: title }).waitFor({ timeout: 45000 }); ok(true, `${name}: ${title}`);
      ok(await workspace(s.page) === 0, `${name}: no workspace in the tab`); ok(await s.install.isVisible(), `${name}: a way on`);
      ok(Boolean(await s.page.evaluate((k) => localStorage.getItem(k), STORE)) === stored, `${name}: ${stored ? "the session is kept for the app" : "no session"}`); await clean(s, name);
      if (shots && !name.includes(",")) await s.page.screenshot({ path: `${shots}/account-${name.replace(/\W+/g, "-")}.png` }); await s.context.close();
    }
    const a = await open("/app" + LINK, { mode: "standalone" }); await a.page.getByRole("button", { name: /^Account: Test Clinician/ }).waitFor(); ok(await workspace(a.page) === 1, "in the app's window: signed in, straight to work"); await clean(a, "app window"); await a.context.close();
    const f = await open("/app" + EXPIRED, { mode: "standalone" }); await f.page.getByRole("heading", { name: "This link did not work." }).waitFor(); await f.page.getByRole("button", { name: "Open BracketMotion" }).click(); await f.page.waitForSelector(".clinical-app"); ok(true, "in the app's window: a failed link is said, then the workspace"); await clean(f, "app window, failed"); await f.context.close();
    const p = await open("/app" + LINK, { auth: "ok" }); await p.page.getByRole("heading", { name: "Your account is confirmed." }).waitFor(); await p.page.reload(); await p.page.getByRole("heading", { name: "BracketMotion opens in its own window." }).waitFor(); ok(true, "a reload does not repeat the link"); await p.context.close();
  },
  async film(ok) {
    const s = await open("/"); const loop = s.page.locator(".opening video"), film = () => s.asked.filter((a) => /bracketmotion-film/.test(a.url));
    await s.page.waitForSelector(".opening video.is-shown"); ok(await loop.evaluate((v) => v.muted && v.loop && v.playsInline && !v.controls), "the loop plays by itself: muted, inline");
    ok(!film().length, "the full film is not fetched before it is asked for"); ok(!s.asked.some((a) => /\.glb|ClinicalViewer|OrbitControls|\.wasm/.test(a.url)), "no clinical 3D on the public page");
    await s.page.getByRole("button", { name: "Pause the moving picture" }).click(); ok(await loop.evaluate((v) => v.paused), "it can be paused"); await s.page.getByRole("button", { name: "Play the moving picture" }).click(); await s.page.waitForTimeout(200); ok(!(await loop.evaluate((v) => v.paused)), "and played");
    const watch = s.page.getByRole("button", { name: "Watch the film" }); await watch.focus(); await s.page.keyboard.press("Enter"); const d = s.page.getByRole("dialog", { name: "The BracketMotion film" }); await d.waitFor();
    await s.page.waitForFunction(() => { const v = document.querySelector(".film-dialog video"); return v?.currentTime > 0.2 && v.videoWidth === 1920; }); ok(film().length > 0, "it opens from the keyboard and plays real footage");
    const cut = await d.locator("video").evaluate((v) => [v.duration, v.poster]); ok(Math.abs(cut[0] - 24.5) < 0.05, "the film runs 24.5 seconds", cut[0]); ok(/film-poster\.webp$/.test(cut[1]), "and waits on its own first frame", cut[1]);
    const inside = []; for (let i = 0; i < 12; i++) { await s.page.keyboard.press("Tab"); inside.push(await s.page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest("dialog")))); } ok(inside.every(Boolean), "Tab stays in the dialog");
    await d.locator("summary").click(); ok(await d.getByText("The film has no sound.").isVisible(), "the text alternative can be read");
    await s.page.keyboard.press("Escape"); await s.page.waitForTimeout(150); ok(await d.count() === 0 && await watch.evaluate((e) => e === document.activeElement), "Escape closes it, focus returns");
    await watch.click(); await d.waitFor(); await s.page.mouse.click(6, 6); await s.page.waitForTimeout(150); ok(await d.count() === 0, "a press outside closes it"); await watch.click(); await d.getByRole("button", { name: "Close" }).click(); await s.page.waitForTimeout(150); ok(await d.count() === 0, "and so does Close"); ok(!s.errors.length, "no page errors", s.errors[0]); await s.context.close();

    for (const [name, options] of [["less motion", { reducedMotion: "reduce" }], ["data saving", { init: () => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }) }], ["slow connection", { init: () => Object.defineProperty(navigator, "connection", { value: { saveData: false, effectiveType: "2g" } }) }]]) {
      const q = await open("/", options); await q.page.waitForTimeout(900); ok(!q.films().length && await q.page.locator(".opening img").evaluate((i) => i.complete && i.naturalWidth > 0), `${name}: the picture, no video fetched`);
      await q.page.getByRole("button", { name: "Play the moving picture" }).click(); await q.page.waitForSelector(".opening video.is-shown"); ok(true, `${name}: plays when asked`); await q.context.close();
    }
    const n = await open("/", { init: () => { HTMLMediaElement.prototype.play = async () => { throw new DOMException("x", "NotAllowedError"); }; Object.defineProperty(HTMLMediaElement.prototype, "autoplay", { set() {}, get: () => false }); const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (k.toLowerCase() !== "autoplay") set.call(this, k, v); }; } });
    await n.page.waitForTimeout(1200); ok(await n.page.locator(".opening video.is-shown").count() === 0 && await n.page.getByRole("button", { name: "Play the moving picture" }).isVisible(), "autoplay refused: the picture and a play button"); await n.page.getByRole("button", { name: "Play the moving picture" }).click(); await n.page.waitForTimeout(150); ok(!n.errors.length, "a second refusal is quiet", n.errors[0]); await n.context.close();
    const m = await open("/", { block: [/\.mp4$/] }); await m.page.waitForTimeout(1200); ok(await m.page.locator(".opening video").count() === 0 && await m.page.locator(".opening__toggle").count() === 0 && await m.page.locator(".opening img").evaluate((i) => i.naturalWidth > 0), "video missing: the picture stays, no dead button");
    await m.page.getByRole("button", { name: "Watch the film" }).click(); await m.page.getByText("The film did not load.").waitFor(); ok(true, "film missing: said plainly"); if (shots) await m.page.screenshot({ path: `${shots}/film-missing.png` });
    await m.context.unroute(/.*/); await m.page.getByRole("button", { name: "Try again" }).click(); await m.page.waitForFunction(() => document.querySelector(".film-dialog video")?.currentTime > 0.1); ok(true, "Try again recovers"); await m.context.close();
  },
  async routes(ok) {
    for (const [path, title] of [["/privacy", "Privacy Policy"], ["/terms", "Terms of Use"], ["/clinical-disclaimer", "Clinical Disclaimer"], ["/nowhere", "Page not found."]]) { const s = await open(path); ok(await s.page.getByRole("heading", { name: title, level: 1 }).isVisible(), `${path} opens directly`); ok(await s.page.locator("footer a[href='mailto:support@bracketmotion.com']").count() === 1 && (await s.page.locator("footer nav a").evaluateAll((l) => l.map((a) => a.getAttribute("href")).join())) === "mailto:support@bracketmotion.com,/privacy,/terms,/clinical-disclaimer", `${path}: support, Privacy, Terms, Clinical Disclaimer`);
      ok(await s.page.locator("header .wordmark").getAttribute("href") === "/" && await s.page.locator("main").getByRole("link", { name: "Back to home" }).getAttribute("href") === "/", `${path}: the way home`); ok(!s.films().length && !s.asked.some((a) => /\/film\//.test(a.url)), `${path}: no film on a reading page`);
      ok(await s.page.locator("footer [aria-current=page]").count() === (path === "/nowhere" ? 0 : 1), `${path}: the footer marks this page`); const levels = await s.page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4")].map((h) => +h.tagName[1])); ok(levels[0] === 1 && levels.filter((n) => n === 1).length === 1 && levels.every((n, i) => !i || n <= levels[i - 1] + 1), `${path}: headings in order`);
      if (path !== "/nowhere") { ok(await s.page.title() === `${title} · BracketMotion`, `${path}: its own title`); ok(/Last updated: 31 December 2026/.test(await s.page.locator("main").innerText()), `${path}: dated`); } await s.context.close(); }
    for (const path of ["/", "/app", "/terms"]) { const s = await open(path), list = await s.page.locator("footer ul[aria-label='BracketMotion on social media'] a").evaluateAll((l) => l.map((a) => ({ href: a.href, target: a.target, rel: a.rel, name: a.getAttribute("aria-label"), box: a.getBoundingClientRect().width })));
      ok(list.map((a) => a.href).join() === "https://www.linkedin.com/company/bracketmotion/,https://x.com/BracketMotion,https://www.facebook.com/people/BracketMotion/61597614335653/,https://www.instagram.com/bracket_motion/", `${path}: the four accounts`, list.map((a) => a.href).join()); ok(list.every((a) => a.target === "_blank" && /noopener/.test(a.rel) && /noreferrer/.test(a.rel) && /BracketMotion on .+, opens in a new tab/.test(a.name) && a.box >= 48), `${path}: named, safe and large enough`);
      ok(await s.page.locator("footer iframe, footer img, footer script").count() === 0 && !s.asked.some((a) => /linkedin|x\.com|twitter|facebook|instagram|fbcdn/.test(new URL(a.url).hostname)), `${path}: nothing is fetched from them`); ok(await s.page.getByText("Photo-guided approximation · clinician review required.").count() === 1, `${path}: the clinical boundary, once`); await s.context.close(); }
    const w = await open("/"), said = await w.page.evaluate(async () => { const m = await (await fetch(document.querySelector("link[rel=manifest]").href)).json(), get = (q) => document.querySelector(q).content; return { page: document.querySelector("main").innerText, head: [document.title, get("meta[name=description]"), get("meta[property='og:title']"), get("meta[property='og:description']"), m.description].join(" | "), theme: [get("meta[name=theme-color]"), m.theme_color] }; });
    for (const words of ["See how the wire sits.", "A clinical workspace for conventional fixed-appliance orthodontics.", "From records to treatment planning.", "Install it once.", "still in development"]) ok(said.page.replace(/\s+/g, " ").includes(words), `the page says "${words}"`); ok(!/in 3D|explore|patient-specific|predicts/i.test(said.head) && !/in 3D|explore/i.test(said.page), "no 3D example or prediction is promised", said.head); ok(said.theme.join() === "#ffffff,#ffffff", "one white theme colour", said.theme.join()); await w.context.close();
    for (const path of ["/appliance-preview?case=0", "/research-correction", "/research-landmark-picker"]) { const s = await open(path); await s.page.waitForTimeout(500); const closed = await s.page.getByRole("heading", { name: "Page not found." }).count() === 1; ok(closed === (build === "public"), `${path} is ${build === "public" ? "not in the public build" : "open in the gated build"}`); await s.context.close(); }
    const a = await open("/app", { mode: "standalone" }); await a.page.getByRole("button", { name: "Settings" }).click(); const link = a.page.getByRole("link", { name: "Open prepared example" });
    ok(await link.count() === (build === "public" ? 0 : 1), build === "public" ? "no example link in the public build" : "the installed research build has a way to the example");
    if (build !== "public") { const [example] = await Promise.all([a.context.waitForEvent("page"), link.click()]); await example.waitForFunction(() => /conflict/.test(document.querySelector(".clinical-viewer__bite-label")?.textContent ?? ""), null, { timeout: 40000 }); ok(/Prepared case 1/.test(await example.locator("body").innerText()), "the example opens without uploads"); ok(await a.page.getByRole("button", { name: "Sign in" }).first().isVisible() && !a.asked.some((q) => /rest\/v1|functions\/v1/.test(q.url)), "and touches no patient record"); }
    await a.context.close();
  },
  async sizes(ok) {
    await Promise.all([[1366, 768], [1366, 641], [1920, 1080], [2560, 1080], [1024, 768], [768, 1024], [390, 844], [360, 640], [844, 390], [667, 375], [683, 384], [960, 540]].map(async ([width, height]) => { // the last two are 1366 x 768 and 1920 x 1080 at 200% zoom
      const n = `${width}x${height}`, touch = width < 1000, s = await open("/", { viewport: { width, height }, reducedMotion: "reduce", hasTouch: touch });
      const m = await s.page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), small = [...document.querySelectorAll("button,footer a")].filter((e) => { const b = e.getBoundingClientRect(); return b.height < 44; }).map((e) => e.textContent); return { over: document.documentElement.scrollWidth - innerWidth, install: r(".hero .site-button").bottom, watch: r(".hero .site-link").bottom, metal: r(".opening").top + r(".opening").height * 0.45, toggle: r(".opening__toggle"), small, text: Math.min(...[...document.querySelectorAll("p,a,button")].map((e) => parseFloat(getComputedStyle(e).fontSize))) }; });
      ok(m.over <= 0, `${n}: nothing runs off the side`, m.over); ok(m.install <= height && m.watch <= height, `${n}: both actions on the first screen`); ok(m.metal < height, `${n}: the bracket is on the first screen`, Math.round(m.metal)); ok(m.toggle.bottom <= height && m.toggle.right <= width, `${n}: the pause control is in reach`); ok(!m.small.length, `${n}: controls are 44 pixels or more`, m.small.join()); ok(m.text >= 14, `${n}: no small print`, m.text);
      if (touch) await s.page.getByRole("button", { name: "Watch the film" }).tap(); else await s.page.getByRole("button", { name: "Watch the film" }).click(); await s.page.waitForTimeout(700);
      const d = await s.page.evaluate(() => { const b = document.querySelector("dialog").getBoundingClientRect(), v = document.querySelector("dialog video").getBoundingClientRect(); return { in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, seen: v.bottom <= innerHeight, w: v.width }; }); ok(d.in, `${n}: the film window fits`); ok(d.seen || height < 420, `${n}: the whole picture shows`, Math.round(d.w)); if (shots) await s.page.screenshot({ path: `${shots}/film-${n}.png` }); await s.context.close();
      const e = await open("/app", { viewport: { width, height } }); ok(await e.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await e.install.isVisible(), `${n}: the entry page fits`); if (shots) await e.page.screenshot({ path: `${shots}/entry-${n}.png` }); await e.context.close();
    }));
  },
  // The footer and the three reading pages at every size: fit, targets, line length, and what can be reached by keyboard.
  async reading(ok) {
    await Promise.all([[1366, 768], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [360, 640], [320, 568], [844, 390], [683, 384], [960, 540]].map(async ([width, height]) => {
      const n = `${width}x${height}`; for (const path of ["/", "/privacy", "/terms", "/clinical-disclaimer"]) {
        const s = await open(path, { viewport: { width, height }, reducedMotion: "reduce" }), p = s.page; await p.evaluate(() => document.fonts.ready);
        const m = await p.evaluate(() => { const W = innerWidth, out = [], box = (e) => e.getBoundingClientRect(); for (const e of document.querySelectorAll("footer *, .legal-page *")) { const b = box(e); if (b.width && (b.right > W + 0.5 || b.left < -0.5) && !e.matches(".footer-wire")) out.push(e.className || e.tagName); }
          const c = document.createElement("canvas").getContext("2d"), t = document.querySelector(".legal-article p:not(.legal-intro)"); let line = 0; if (t) { const s = getComputedStyle(t); c.font = `${s.fontSize} ${s.fontFamily}`; line = box(t).width / (c.measureText("Clinical records may contain personal information about treatment").width / 65); }
          const small = [...document.querySelectorAll("footer nav a, footer .footer-wire a, .legal-header a")].filter((e) => box(e).height < 44).map((e) => e.textContent); const icons = [...document.querySelectorAll(".footer-wire a")].map((e) => Math.round(box(e).left)), mark = box(document.querySelector(".footer-wordmark"));
          return { over: document.documentElement.scrollWidth - W, out: [...new Set(out)], line, small, gap: Math.min(...icons.slice(1).map((x, i) => x - icons[i] - 52)), aligned: Math.abs(icons[0] - box(document.querySelector(".footer-base p")).left), mark: mark.width, body: t ? parseFloat(getComputedStyle(t).fontSize) : 17, video: document.querySelectorAll(".legal-page video").length }; });
        ok(m.over <= 0 && !m.out.length, `${n} ${path}: nothing runs off the side`, m.out.join() || m.over); ok(!m.small.length, `${n} ${path}: links are 44 pixels or more`, m.small.join()); ok(m.gap >= 8 && m.aligned < 1.5, `${n} ${path}: four accounts apart and in line with the page`, [m.gap, m.aligned].join()); ok(m.mark >= Math.min(width * 0.38, 280), `${n} ${path}: the name is prominent`, Math.round(m.mark));
        if (path !== "/") { ok(m.line <= 85, `${n} ${path}: line length`, Math.round(m.line)); ok(m.body >= 16 && !m.video, `${n} ${path}: comfortable type, no video`); }
        if (width === 1366 || width === 683) { await p.locator("body").press("Tab"); const seen = []; for (let i = 0; i < 40; i++) { const f = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e), b = e.getBoundingClientRect(); return e === document.body ? null : { name: e.getAttribute("aria-label") || e.textContent.trim(), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2, on: b.top < innerHeight && b.bottom > 0, foot: Boolean(e.closest("footer")) }; }); if (!f) break; seen.push(f); await p.keyboard.press("Tab"); }
          ok(seen.filter((f) => f.foot).map((f) => f.name.replace(/, opens.*/, "")).join() === "BracketMotion home,support@bracketmotion.com,Privacy,Terms,Clinical Disclaimer,BracketMotion on LinkedIn,BracketMotion on X,BracketMotion on Facebook,BracketMotion on Instagram", `${n} ${path}: the footer in reading order by keyboard`, seen.filter((f) => f.foot).map((f) => f.name).join()); ok(seen.every((f) => f.ring && f.on), `${n} ${path}: focus is always visible`, seen.filter((f) => !f.ring || !f.on).map((f) => f.name).join()); }
        await s.context.close(); }
    }));
  },
  // The words against what is really behind them, through the whole loop: the worst pixel, not the average.
  async contrast(ok) {
    await Promise.all([[1366, 768], [1366, 641], [1920, 1080], [2560, 1080], [1024, 768], [768, 1024], [390, 844], [360, 640], [844, 390], [667, 375], [900, 700]].map(async ([width, height]) => {
      const s = await open("/", { viewport: { width, height }, reducedMotion: "reduce" }), p = s.page;
      await p.getByRole("button", { name: "Play the moving picture" }).click(); await p.waitForSelector(".opening video.is-shown"); await p.locator(".opening video").evaluate((v) => v.pause()); await p.evaluate(() => document.fonts.ready);
      const words = await p.evaluate(() => { const own = (e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()); return [...document.querySelectorAll(".site-header *, .hero *")].filter((e) => own(e) && !e.closest(".site-button, .visually-hidden, .opening")).map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { text: e.textContent.trim(), colour: getComputedStyle(e).color, big: parseFloat(getComputedStyle(e).fontSize) >= 24, x: b.x, y: b.y, width: b.width, height: b.height }; }); });
      await p.evaluate(() => { for (const e of document.querySelectorAll(".site-header *, .hero *")) if (!e.closest(".opening") && !e.querySelector(".opening")) { e.style.visibility = "hidden"; } });
      const worst = words.map(() => 99);
      for (let at = 0; at < 8; at += 0.5) {
        await p.locator(".opening video").evaluate((v, x) => new Promise((d) => { v.addEventListener("seeked", () => requestAnimationFrame(() => requestAnimationFrame(d)), { once: true }); v.currentTime = x + 0.02; }), at);
        const shot = (await p.screenshot()).toString("base64");
        const seen = await p.evaluate(async ({ shot, words }) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext("2d"); c.drawImage(image, 0, 0);
          const light = (r, g, b) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
          return words.map((w) => { const ink = light(...w.colour.match(/[\d.]+/g).slice(0, 3).map(Number)), d = c.getImageData(w.x, w.y, Math.max(1, w.width), Math.max(1, w.height)).data; let low = 99; for (let i = 0; i < d.length; i += 4) { const back = light(d[i], d[i + 1], d[i + 2]); low = Math.min(low, (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05)); } return low; });
        }, { shot, words });
        seen.forEach((v, i) => { worst[i] = Math.min(worst[i], v); });
      }
      ok(words.length >= 3, `${width}x${height}: the words were found`, words.length); words.forEach((w, i) => ok(worst[i] >= (w.big ? 3 : 4.5), `${width}x${height}: "${w.text}" stays readable`, worst[i].toFixed(1)));
      console.log(`     ${width}x${height}: lowest contrast ${Math.min(...worst).toFixed(1)} to 1`); await s.context.close();
    }));
  },
};

if (shots) fs.mkdirSync(shots, { recursive: true });
const chosen = only && only !== "all" ? only.split(",") : Object.keys(parts);
await Promise.all(chosen.map(async (name) => {
  const ok = (pass, what, seen) => { results.push({ part: name, pass: Boolean(pass), what, seen }); if (!pass) console.log(`FAIL ${name}: ${what}${seen === undefined ? "" : ` (${seen})`}`); };
  try { await parts[name](ok); } catch (e) { ok(false, "ran to the end", String(e).split("\n").slice(0, 3).join(" ")); }
}));
await browser.close();
for (const name of chosen) { const r = results.filter((x) => x.part === name); console.log(`${name}: ${r.filter((x) => x.pass).length} of ${r.length}`); }
const failed = results.filter((x) => !x.pass).length;
console.log(`${build}: ${results.length - failed} of ${results.length}`);
process.exitCode = failed ? 1 : 0;
