import type { APIRoute } from "astro";
import { HIDDEN, LIGHTS_PATH, LIGHTS_TEXT_PATH, SITE_URL } from "../config";
import { LANGS, lp } from "../i18n";

/**
 * While the site is hidden only the manual of the dynamic memories can be read by a program: a person gives its address
 * to an artificial intelligence, which asks here first. Every page still says `noindex`, so no search engine lists it.
 */
const readable = [...LANGS.flatMap((l) => [lp(l, LIGHTS_PATH), lp(l, LIGHTS_TEXT_PATH)]), "/llms.txt"].map((p) => `Allow: ${p}$\n`).join("");

export const GET: APIRoute = () =>
  new Response(HIDDEN ? `User-agent: *\n${readable}Disallow: /\n` : `User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", SITE_URL).href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
