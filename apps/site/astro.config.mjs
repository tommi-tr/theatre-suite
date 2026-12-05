import { defineConfig } from "astro/config";

// Static site: every page is built to plain HTML, nothing runs on a server.
export default defineConfig({
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
