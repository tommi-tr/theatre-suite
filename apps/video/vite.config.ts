import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { pdfjsData as pdfjsFiles } from "../../packages/ui/pdfjs-data";

/**
 * pdf.js data served from the app itself, never from the network (which files: packages/ui/pdfjs-data.ts).
 * Development: served under /pdfjs/; build: copied to dist/pdfjs/.
 */
function pdfjsData(): Plugin {
  const files = pdfjsFiles(import.meta.url);
  return {
    name: "video-pdfjs-data",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = /^\/pdfjs\/([^?]+)/.exec(req.url ?? "")?.[1];
        const file = path && files.get(path);
        if (!file) return next();
        res.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "application/octet-stream");
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [path, file] of files) this.emitFile({ type: "asset", fileName: `pdfjs/${path}`, source: readFileSync(file) });
    },
  };
}

// Tauri expects a fixed port in development and a static build in dist/.
// Video uses 1427 (see docs/suite/01_architettura_e_stack.md for the others).
export default defineConfig({
  plugins: [react(), pdfjsData()],
  clearScreen: false,
  server: {
    port: 1427,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  preview: {
    port: 1427,
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
