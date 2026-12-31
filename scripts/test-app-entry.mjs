import assert from "node:assert/strict";
import test from "node:test";
import { installRoute, opensInstallPrompt, prefersPoster, readAccountLink, withoutAccountLink } from "../src/appEntry.ts";

const APP = "https://bracketmotion.com/app";
const TOKENS = "#access_token=SECRET&expires_in=3600&refresh_token=SECRET2&token_type=bearer&type=signup";

test("an account link is recognised by kind and carries no token out", () => {
  assert.equal(readAccountLink(APP), null);
  assert.equal(readAccountLink(APP + "?case=1#part"), null);
  assert.equal(readAccountLink(APP + TOKENS), "link");
  assert.equal(readAccountLink(APP + "?code=abc"), "link");
  assert.equal(readAccountLink(APP + "#error=access_denied&error_code=otp_expired"), "failed");
  assert.equal(readAccountLink(APP + "?error=access_denied" + TOKENS), "failed");
});

test("the address keeps nothing of an account link and everything else", () => {
  assert.equal(withoutAccountLink(APP + TOKENS), "/app");
  assert.equal(withoutAccountLink(APP + "#"), "/app");
  assert.equal(withoutAccountLink(APP + "?from=mail&code=abc&state=x#error=a&error_description=b"), "/app?from=mail");
  assert.equal(withoutAccountLink("https://bracketmotion.com/terms?x=1#part"), "/terms?x=1#part");
});

const agent = (os, rest) => `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) ${rest}`;
const WIN = "Windows NT 10.0; Win64; x64";
const MAC = "Macintosh; Intel Mac OS X 10_15_7";
for (const [name, ua, touch, route] of [
  ["Chrome on Windows", agent(WIN, "Chrome/143.0.0.0 Safari/537.36"), 0, "chrome"],
  ["Chrome on a Windows touch laptop", agent(WIN, "Chrome/143.0.0.0 Safari/537.36"), 10, "chrome"],
  ["Edge on Windows", agent(WIN, "Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"), 0, "edge"],
  ["Chrome on macOS", agent(MAC, "Chrome/143.0.0.0 Safari/537.36"), 0, "chrome"],
  ["Edge on macOS", agent(MAC, "Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"), 0, "edge"],
  ["Safari on macOS", agent(MAC, "Version/18.0 Safari/605.1.15"), 0, "safari"],
  ["Safari on iPadOS, which calls itself a Mac", agent(MAC, "Version/18.0 Safari/605.1.15"), 5, "other-device"],
  ["Firefox on Windows", "Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0", 0, "other-browser"],
  ["Opera on Windows", agent(WIN, "Chrome/140.0.0.0 Safari/537.36 OPR/120.0"), 0, "other-browser"],
  ["Chrome on Android", agent("Linux; Android 15; Pixel 9", "Chrome/143.0.0.0 Mobile Safari/537.36"), 5, "other-device"],
  ["Safari on iPhone", agent("iPhone; CPU iPhone OS 18_0 like Mac OS X", "Version/18.0 Mobile/15E148 Safari/604.1"), 5, "other-device"],
  ["Chrome on ChromeOS", agent("X11; CrOS x86_64 14541.0.0", "Chrome/143.0.0.0 Safari/537.36"), 0, "other-device"],
  ["Chrome on an Android tablet asking for desktop sites", agent("X11; Linux x86_64", "Chrome/143.0.0.0 Safari/537.36"), 5, "other-device"],
  ["Edge on Android", agent("Linux; Android 15; Pixel 9", "Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0"), 5, "other-device"],
]) test(`install route: ${name}`, () => assert.equal(installRoute(ua, touch), route));

test("only Chrome and Edge on a computer may open an install prompt", () => {
  const routes = ["chrome", "edge", "safari", "other-browser", "other-device"];
  assert.deepEqual(routes.filter(opensInstallPrompt), ["chrome", "edge"]);
});

test("the picture stays still for less motion, less data and slow connections", () => {
  assert.equal(prefersPoster(false), false);
  assert.equal(prefersPoster(false, { effectiveType: "4g", saveData: false }), false);
  assert.equal(prefersPoster(true, { effectiveType: "4g" }), true);
  assert.equal(prefersPoster(false, { effectiveType: "4g", saveData: true }), true);
  for (const effectiveType of ["slow-2g", "2g", "3g"]) assert.equal(prefersPoster(false, { effectiveType }), true);
});
