// Test-only: lets `node --test` load src/*.ts modules that import their
// siblings without an extension, as Vite and tsc ("moduleResolution":
// "Bundler") allow. Usage: node --import ./scripts/node-ts-resolve.mjs --test …
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // Fall through to the specifier as written.
      }
    }
    return nextResolve(specifier, context);
  },
});
