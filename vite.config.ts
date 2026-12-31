import { rm } from "node:fs/promises";
import path from "node:path";
import { defineConfig, type Plugin, type ResolvedConfig } from "vite";
import react from "@vitejs/plugin-react";

// The prepared cases and the landmark data are for development and the research
// build. Their right to be published is not settled, so an ordinary build does
// not contain them: an address that is only unlisted can still be downloaded.
const RESEARCH_FOLDERS = ["appliance-preview", "research"];

function leaveOutResearch(): Plugin {
  let config: ResolvedConfig;
  return {
    name: "leave-out-research",
    apply: "build",
    configResolved(resolved) { config = resolved; },
    async closeBundle() {
      if (config.env.VITE_BM_RESEARCH_PREVIEW === "1") return;
      for (const folder of RESEARCH_FOLDERS) {
        await rm(path.resolve(config.root, config.build.outDir, folder), { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), leaveOutResearch()],
});
