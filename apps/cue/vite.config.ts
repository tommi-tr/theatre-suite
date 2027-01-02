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
    name: "cue-pdfjs-data",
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
// Cue uses 1425 (Diaframma 1420, Bardo 1421, Cantinella 1422, Granvelo 1423, launcher 1424).
export default defineConfig({
  plugins: [react(), pdfjsData()],
  clearScreen: false,
  server: {
    port: 1425,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  preview: {
    port: 1425,
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
