import type { APIRoute } from "astro";
import { HIDDEN, SITE_URL } from "../config";

export const GET: APIRoute = () =>
  new Response(HIDDEN ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", SITE_URL).href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
