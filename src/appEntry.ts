// V1-04: how BracketMotion is entered. The workspace opens in the installed app;
// a browser tab offers to install or reopen it. This is a choice about the
// experience, never access control: accounts and data are protected elsewhere.

export type AccountLink = "link" | "failed";

// What an account email or a sign-in provider put in the address. Only the kind
// is kept: a token or an address never leaves the URL through here.
export function readAccountLink(href: string): AccountLink | null {
  const url = new URL(href);
  const given = [url.searchParams, new URLSearchParams(url.hash.slice(1))];
  const has = (name: string) => given.some((params) => params.has(name));
  if (has("error") || has("error_code") || has("error_description")) return "failed";
  return has("access_token") || has("code") ? "link" : null;
}

const ACCOUNT_KEYS = [
  "access_token", "refresh_token", "provider_token", "provider_refresh_token",
  "expires_in", "expires_at", "token_type", "type", "code", "state", "sb",
  "error", "error_code", "error_description",
];

// The same address without anything an account link added.
export function withoutAccountLink(href: string) {
  const url = new URL(href);
  for (const key of ACCOUNT_KEYS) url.searchParams.delete(key);
  const hash = new URLSearchParams(url.hash.slice(1));
  if (ACCOUNT_KEYS.some((key) => hash.has(key))) url.hash = "";
  return url.pathname + url.search + url.hash;
}

// What can install BracketMotion here. Chrome and Edge on Windows and macOS are
// supported; Safari can add it to the Dock; everything else is told where to go.
export type InstallRoute = "chrome" | "edge" | "safari" | "other-browser" | "other-device";

export function installRoute(userAgent: string, touchPoints = 0): InstallRoute {
  const mac = /Macintosh/.test(userAgent);
  // iPadOS calls itself a Mac; no Mac has a touch screen.
  if (/Android|iPhone|iPad|iPod/.test(userAgent) || (mac && touchPoints > 1)) return "other-device";
  if (!mac && !/Windows NT/.test(userAgent)) return "other-device";
  if (/Edg\//.test(userAgent)) return "edge";
  if (/OPR\/|Firefox\//.test(userAgent)) return "other-browser";
  if (/Chrome\//.test(userAgent)) return "chrome";
  return mac && /Safari\//.test(userAgent) ? "safari" : "other-browser";
}

// The browsers whose own install prompt BracketMotion may open. A phone can offer
// one too: it is left alone, because the workspace needs a computer.
export const opensInstallPrompt = (route: InstallRoute) => route === "chrome" || route === "edge";

// Still pictures for people who asked for less motion or less data, and for
// connections on which the loop would arrive late.
export function prefersPoster(
  reducedMotion: boolean,
  connection?: { saveData?: boolean; effectiveType?: string },
) {
  return reducedMotion || Boolean(connection?.saveData) ||
    /(^|-)2g$|^3g$/.test(connection?.effectiveType ?? "");
}

export const APP_WINDOW = "(display-mode: standalone)";
const APP_WINDOW_KEY = "bracketmotion-app-window";

// The window of the installed app. Full screen looks the same in a tab and in
// the app, so the app's own window remembers what it is.
export function isAppWindow() {
  const standalone = window.matchMedia(APP_WINDOW).matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  try {
    if (standalone) sessionStorage.setItem(APP_WINDOW_KEY, "1");
    return standalone || (window.matchMedia("(display-mode: fullscreen)").matches &&
      sessionStorage.getItem(APP_WINDOW_KEY) === "1");
  } catch {
    return standalone;
  }
}
