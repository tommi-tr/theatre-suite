import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";

// Every page is built to plain HTML. Only the addresses under /api/ run on demand (versions of the
// apps and online rehearsals), as one Vercel function: they say `prerender = false`.
export default defineConfig({
  // The files served by /api/download/ must not end with a slash; vercel.json adds it to the pages.
  trailingSlash: "ignore",
  build: { format: "directory" },
  devToolbar: { enabled: false },
  adapter: vercel({ maxDuration: 20 }),
  // Astro's own sessions (cookies) are not used.
  session: false,
  // Scripts stay in their own files: the pages of the rehearsals refuse the ones written in the page.
  vite: { build: { assetsInlineLimit: 0 } },
});
