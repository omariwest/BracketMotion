// node serve.mjs <root> <port> <cacheDir>   dev server with its own dependency cache, so two checkouts never share one
import { pathToFileURL } from "node:url";
const [root, port, cacheDir] = process.argv.slice(2);
const { createServer } = await import(pathToFileURL(root + "/node_modules/vite/dist/node/index.js").href);
const s = await createServer({ root, cacheDir, server: { port: +port, strictPort: true, host: "localhost", fs: { strict: false }, watch: process.argv[5] === "still" ? null : { ignored: ["**/reconstruction/**"] } }, clearScreen: false });
await s.listen(); console.log("serving", root, port, process.pid);
